/**
 * Deterministic action guard (no LLM, no execution).
 *
 * Input: an audit (scope/rules/approvalPolicy), config, action object and
 * optional approval history. Output: `{decision: "allow"|"deny"|"ask", reason,
 * risk, approvalId?, hardDeny, fingerprint, targets}`.
 *
 * Rules:
 * - Explicit deny always wins (rules, dangerous commands, scope/metadata).
 * - argv allow rules only match a single simple command with an exact argv
 *   prefix (max 8 tokens); wrappers/pipes/redirections/subshells do not
 *   inherit allow.
 * - deny/ask rules inspect every simple command (including wrapper/pipeline
 *   commands and command substitutions).
 * - Cloud metadata is always denied; targets must be inside audit scope.
 */
import { checkScopeDecision, checkScopeResolved, parseTarget } from "./scope.mjs"
import { sha256 } from "../store.mjs"

const REDIRECTION_OPS = new Set([">", ">>", ">|", ">&", "&>", "<", "<<", "<<<"])
const SEPARATOR_OPS = new Set(["|", "||", "&&", ";", "&", "(", ")"])
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "fish", "ash"])
const INTERPRETERS = new Set(["sh", "bash", "zsh", "dash", "ksh", "fish", "ash", "python", "python3", "perl", "ruby", "node", "php", "deno", "bun", "pwsh", "powershell", "cmd"])
const NETWORK_COMMANDS = new Set([
  "curl", "curl.exe", "wget", "wget.exe", "http", "https", "httpie", "xh", "ping", "ping6",
  "nc", "ncat", "netcat", "telnet", "ssh", "scp", "sftp", "ftp", "dig", "nslookup", "host",
  "traceroute", "tracepath", "openssl", "nmap", "masscan", "ffuf", "gobuster", "feroxbuster",
  "dirb", "dirsearch", "nikto", "sqlmap", "httpx", "whatweb", "nuclei", "katana", "dnsx",
  "subfinder", "amass", "iwr", "invoke-webrequest", "invoke-restmethod", "irm",
  "socat", "rsync", "git",
])
const NETWORK_CAPABLE_COMMANDS = new Set([
  ...NETWORK_COMMANDS,
  ...INTERPRETERS,
  "powershell", "pwsh", "cmd", "su", "runuser", "watch", "script", "busybox", "eval",
  "python", "python3", "node", "deno", "bun", "perl", "ruby", "php", "go", "java",
  "npx", "npm", "pip", "pip3", "cargo", "gem", "composer", "docker", "kubectl",
  "aws", "gcloud", "az",
])
const FETCH_COMMANDS = new Set([
  "curl", "curl.exe", "wget", "wget.exe", "http", "https", "httpie", "xh",
  "iwr", "invoke-webrequest", "invoke-restmethod", "irm", "fetch", "nc", "ncat", "netcat", "socat",
])
const MAX_PARSE_DEPTH = 8
const COMMON_TLDS = new Set([
  "com", "net", "org", "edu", "gov", "mil", "int", "info", "biz", "io", "dev", "app", "cloud",
  "co", "br", "uk", "de", "fr", "jp", "cn", "ru", "in", "au", "ca", "nl", "se", "no", "es",
  "it", "pt", "us", "eu", "ai", "xyz", "online", "site", "tech", "me", "tv", "internal",
  "local", "localhost", "example",
])
const SENSITIVE_ACTION_TYPES = new Set(["shell", "http", "web", "sensitive", "tool"])

function baseName(token) {
  return String(token ?? "").split(/[\\/]/).pop() || ""
}

function readParenSubstitution(input, start) {
  let depth = 1
  let i = start
  let quote = null
  while (i < input.length) {
    const ch = input[i]
    if (quote) {
      if (ch === "\\" && quote === '"') {
        i += 2
        continue
      }
      if (ch === quote) quote = null
      i++
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      i++
      continue
    }
    if (ch === "(") depth++
    else if (ch === ")") {
      depth--
      if (depth === 0) return { inner: input.slice(start, i), end: i + 1 }
    }
    i++
  }
  return { inner: input.slice(start), end: input.length }
}

function decodeAnsiC(text) {
  let out = ""
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch !== "\\") {
      out += ch
      i++
      continue
    }
    i++
    if (i >= text.length) break
    const esc = text[i++]
    if (esc === "n") out += "\n"
    else if (esc === "r") out += "\r"
    else if (esc === "t") out += "\t"
    else if (esc === "a") out += "\x07"
    else if (esc === "b") out += "\b"
    else if (esc === "f") out += "\f"
    else if (esc === "v") out += "\v"
    else if (esc === "0") {
      let octal = ""
      while (octal.length < 3 && i < text.length && /[0-7]/.test(text[i])) octal += text[i++]
      out += String.fromCharCode(parseInt(octal || "0", 8))
    } else if (esc === "x") {
      let hex = ""
      while (hex.length < 2 && i < text.length && /[0-9a-fA-F]/.test(text[i])) hex += text[i++]
      if (hex) out += String.fromCharCode(parseInt(hex, 16))
      else out += "x"
    } else if (esc === "u" || esc === "U") {
      const max = esc === "u" ? 4 : 8
      let hex = ""
      while (hex.length < max && i < text.length && /[0-9a-fA-F]/.test(text[i])) hex += text[i++]
      if (hex) {
        const cp = Number.parseInt(hex, 16)
        if (Number.isFinite(cp) && cp <= 0x10ffff) out += String.fromCodePoint(cp)
      }
    } else {
      out += esc
    }
  }
  return out
}

/** Shell-like tokenizer with quotes, escapes, operators and substitutions. */
export function tokenizeShell(input) {
  const text = String(input ?? "")
  const tokens = []
  const substitutions = []
  let current = null
  let i = 0
  let hasVariableExpansion = false
  let hasAnsiC = false
  let untrustedSyntax = false
  const pushWord = () => {
    if (current !== null) {
      tokens.push({ type: "word", value: current })
      current = null
    }
  }
  const TWO_CHAR = ["&&", "||", "|&", ">>", "<<", ">&", "&>", ">|"]
  while (i < text.length) {
    const ch = text[i]
    if (ch === "'") {
      let j = i + 1
      while (j < text.length && text[j] !== "'") j++
      current = (current ?? "") + text.slice(i + 1, j)
      i = j < text.length ? j + 1 : j
      continue
    }
    if (ch === "$" && text[i + 1] === "'") {
      // ANSI-C quoting: decode escapes and mark the command as compound/untrusted.
      let j = i + 2
      let raw = ""
      while (j < text.length && text[j] !== "'") {
        if (text[j] === "\\" && j + 1 < text.length) {
          raw += text[j] + text[j + 1]
          j += 2
          continue
        }
        raw += text[j]
        j++
      }
      hasAnsiC = true
      untrustedSyntax = true
      current = (current ?? "") + decodeAnsiC(raw)
      i = j < text.length ? j + 1 : j
      continue
    }
    if (ch === "$" && text[i + 1] === '"') {
      // Locale-translated double quote behaves like a double quote.
      i++
      continue
    }
    if (ch === '"') {
      let j = i + 1
      let seg = ""
      while (j < text.length && text[j] !== '"') {
        if (text[j] === "\\" && j + 1 < text.length && ['"', "\\", "$", "`", "\n"].includes(text[j + 1])) {
          seg += text[j + 1]
          j += 2
          continue
        }
        if (text[j] === "`") {
          const end = text.indexOf("`", j + 1)
          if (end === -1) {
            substitutions.push(text.slice(j + 1))
            untrustedSyntax = true
            j = text.length
            break
          }
          substitutions.push(text.slice(j + 1, end))
          untrustedSyntax = true
          j = end + 1
          continue
        }
        if (text[j] === "$" && text[j + 1] === "(") {
          const sub = readParenSubstitution(text, j + 2)
          substitutions.push(sub.inner)
          untrustedSyntax = true
          j = sub.end
          continue
        }
        if (text[j] === "$" && (text[j + 1] === "{" || /[A-Za-z_0-9]/.test(text[j + 1] || ""))) {
          hasVariableExpansion = true
        }
        seg += text[j]
        j++
      }
      current = (current ?? "") + seg
      i = j < text.length ? j + 1 : j
      continue
    }
    if (ch === "\\" && i + 1 < text.length) {
      current = (current ?? "") + text[i + 1]
      i += 2
      continue
    }
    if (ch === "`") {
      pushWord()
      const end = text.indexOf("`", i + 1)
      untrustedSyntax = true
      if (end === -1) {
        substitutions.push(text.slice(i + 1))
        i = text.length
      } else {
        substitutions.push(text.slice(i + 1, end))
        i = end + 1
      }
      continue
    }
    if (ch === "$" && text[i + 1] === "(") {
      pushWord()
      const sub = readParenSubstitution(text, i + 2)
      substitutions.push(sub.inner)
      untrustedSyntax = true
      i = sub.end
      continue
    }
    if (ch === "$" && (text[i + 1] === "{" || /[A-Za-z_]/.test(text[i + 1] || ""))) {
      hasVariableExpansion = true
    }
    if (ch === "#" && current === null && (i === 0 || /\s/.test(text[i - 1]))) {
      while (i < text.length && text[i] !== "\n") i++
      continue
    }
    const two = text.slice(i, i + 2)
    if (TWO_CHAR.includes(two)) {
      pushWord()
      tokens.push({ type: "op", value: two })
      i += 2
      continue
    }
    if (SEPARATOR_OPS.has(ch) || REDIRECTION_OPS.has(ch) || ch === "\n") {
      pushWord()
      tokens.push({ type: "op", value: ch === "\n" ? ";" : ch })
      i++
      continue
    }
    if (/\s/.test(ch)) {
      pushWord()
      i++
      continue
    }
    current = (current ?? "") + ch
    i++
  }
  pushWord()
  return { tokens, substitutions, hasVariableExpansion, hasAnsiC, untrustedSyntax }
}

function splitTopLevel(tokens) {
  const commands = []
  let argv = []
  let currentSep = null
  let skipNextWord = false
  let hasRedirection = false
  let hasSubshell = false
  let hasBackground = false
  for (const token of tokens) {
    if (token.type === "word") {
      if (skipNextWord) {
        skipNextWord = false
        continue
      }
      argv.push(token.value)
      continue
    }
    const op = token.value
    if (REDIRECTION_OPS.has(op)) {
      hasRedirection = true
      skipNextWord = true
      continue
    }
    if (op === "(" || op === ")") hasSubshell = true
    if (op === "&") hasBackground = true
    if (argv.length) {
      commands.push({ argv, separatorBefore: currentSep })
      argv = []
    }
    currentSep = op
  }
  if (argv.length) commands.push({ argv, separatorBefore: currentSep })
  return { commands, hasRedirection, hasSubshell, hasBackground }
}

function parseShellCommand(command, depth = 0, state = null) {
  if (!state) {
    state = {
      hasWrapper: false,
      innerMeta: false,
      pipelines: [],
      depthExceeded: false,
      dynamicExpansion: false,
      untrustedSyntax: false,
    }
  }
  const text = String(command ?? "")
  if (depth > MAX_PARSE_DEPTH) {
    state.depthExceeded = true
    state.hasWrapper = true
    state.innerMeta = true
    return {
      raw: text,
      topLevel: [],
      commands: [],
      allCommands: [],
      pipes: [],
      substitutions: [],
      pipelines: state.pipelines,
      hasRedirection: false,
      hasSubshell: false,
      hasBackground: false,
      hasWrapper: true,
      hasMeta: true,
      depthExceeded: true,
    }
  }
  const tok = tokenizeShell(text)
  const { tokens, substitutions } = tok
  if (tok.hasVariableExpansion) state.dynamicExpansion = true
  if (tok.untrustedSyntax || tok.hasAnsiC) state.untrustedSyntax = true
  const { commands, hasRedirection, hasSubshell, hasBackground } = splitTopLevel(tokens)
  const topLevel = commands.map((c) => ({ argv: c.argv, separatorBefore: c.separatorBefore }))
  const allCommands = []
  const pipes = []

  // Record every pipeline chain (including nested ones) for pipe-to-shell checks.
  {
    let chain = []
    for (let i = 0; i < topLevel.length; i++) {
      const c = topLevel[i]
      const linked = i > 0 && (c.separatorBefore === "|" || c.separatorBefore === "|&")
      if (!linked) {
        if (chain.length > 1) state.pipelines.push(chain.map((a) => a.slice()))
        chain = [c.argv]
      } else {
        chain.push(c.argv)
      }
    }
    if (chain.length > 1) state.pipelines.push(chain.map((a) => a.slice()))
  }

  const parseNested = (innerText) => {
    if (typeof innerText !== "string" || !innerText.trim()) return null
    const inner = parseShellCommand(innerText, depth + 1, state)
    if (inner.depthExceeded) state.depthExceeded = true
    for (const c of inner.allCommands) allCommands.push({ ...c, viaWrapper: true })
    return inner
  }

  const expand = (argv, wrapped, level) => {
    if (!argv.length) return
    if (level > MAX_PARSE_DEPTH) {
      state.depthExceeded = true
      state.hasWrapper = true
      state.innerMeta = true
      return
    }
    let args = argv.slice()
    let wrapperHere = wrapped
    while (args.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(args[0])) {
      args.shift()
      wrapperHere = true
    }
    if (!args.length) return
    if (wrapperHere) state.hasWrapper = true
    const cmd = baseName(args[0]).toLowerCase()
    allCommands.push({ argv: args, originalArgv: argv, viaWrapper: wrapperHere })
    if (wrapperHere) state.hasWrapper = true

    if (cmd === "env") {
      let i = 1
      while (i < args.length && (args[i].startsWith("-") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(args[i]))) i++
      if (i < args.length) expand(args.slice(i), true, level + 1)
      return
    }
    if (cmd === "sudo" || cmd === "doas") {
      let i = 1
      while (i < args.length) {
        if (args[i] === "--") {
          i++
          break
        }
        if (args[i].startsWith("-")) {
          const opt = args[i]
          i++
          if (["-u", "-g", "-h", "-p", "-C", "-U", "-r", "-t"].includes(opt)) i++
          continue
        }
        break
      }
      if (i < args.length) expand(args.slice(i), true, level + 1)
      return
    }
    if (cmd === "su" || cmd === "runuser") {
      state.hasWrapper = true
      state.innerMeta = true
      let cmdText = null
      let i = 1
      while (i < args.length) {
        const a = args[i]
        if (a === "-c" || a === "--command") {
          if (args[i + 1]) {
            cmdText = args[i + 1]
            i += 2
            continue
          }
        }
        if (a.startsWith("--command=")) {
          cmdText = a.slice("--command=".length)
          i++
          continue
        }
        if (["-u", "-g", "-G", "-s", "-w", "--user", "--group", "--shell"].includes(a)) {
          i += 2
          continue
        }
        if (a === "--") {
          i++
          break
        }
        if (a.startsWith("-")) {
          i++
          continue
        }
        i++
      }
      if (cmdText) parseNested(cmdText)
      else if (i < args.length) parseNested(args.slice(i).join(" "))
      return
    }
    if (cmd === "eval") {
      state.hasWrapper = true
      state.innerMeta = true
      parseNested(args.slice(1).join(" "))
      return
    }
    if (["nohup", "time", "command", "builtin", "exec", "setsid"].includes(cmd)) {
      let i = 1
      while (i < args.length && args[i].startsWith("-")) i++
      if (i < args.length) expand(args.slice(i), true, level + 1)
      return
    }
    if (cmd === "nice") {
      let i = 1
      while (i < args.length) {
        if (args[i] === "-n" || args[i] === "-c") {
          i += 2
          continue
        }
        if (args[i].startsWith("-")) {
          i++
          continue
        }
        break
      }
      if (i < args.length) expand(args.slice(i), true, level + 1)
      return
    }
    if (cmd === "timeout") {
      let i = 1
      while (i < args.length && args[i].startsWith("-")) {
        if (["-s", "-k", "--signal", "--kill-after"].includes(args[i])) i += 2
        else i++
      }
      i++ // duration
      if (i < args.length) expand(args.slice(i), true, level + 1)
      return
    }
    if (cmd === "xargs") {
      let i = 1
      while (i < args.length) {
        const a = args[i]
        if (a === "--") {
          i++
          break
        }
        if (a.startsWith("-")) {
          if (["-I", "-n", "-P", "-L", "-s", "-d", "-E", "-a"].includes(a)) i += 2
          else i++
          continue
        }
        break
      }
      if (i < args.length) expand(args.slice(i), true, level + 1)
      return
    }
    if (cmd === "watch") {
      state.hasWrapper = true
      state.innerMeta = true
      let i = 1
      while (i < args.length && args[i].startsWith("-")) {
        const a = args[i]
        if (a === "-n" || a === "--interval") i += 2
        else i++
      }
      if (i < args.length) {
        const rest = args.slice(i)
        parseNested(rest.length === 1 ? rest[0] : rest.join(" "))
      }
      return
    }
    if (cmd === "script") {
      state.hasWrapper = true
      state.innerMeta = true
      let cmdText = null
      let i = 1
      while (i < args.length) {
        const a = args[i]
        if (a === "-c" || a === "--command") {
          cmdText = args[i + 1] || null
          i += 2
          continue
        }
        if (a.startsWith("--command=")) {
          cmdText = a.slice("--command=".length)
          i++
          continue
        }
        if (a.startsWith("-")) {
          i++
          continue
        }
        i++ // output file or positional
      }
      if (cmdText) parseNested(cmdText)
      return
    }
    if (cmd === "busybox") {
      state.hasWrapper = true
      if (args.length > 1) expand(args.slice(1), true, level + 1)
      return
    }
    if (SHELLS.has(cmd)) {
      const cIdx = args.findIndex((a, idx) => idx > 0 && (a === "-c" || /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a)))
      if (cIdx !== -1 && args[cIdx + 1]) {
        state.hasWrapper = true
        state.innerMeta = true
        parseNested(args[cIdx + 1])
      } else {
        state.hasWrapper = true
        state.innerMeta = true
      }
      return
    }
    if (cmd === "cmd") {
      const idx = args.findIndex((a, i) => i > 0 && /^\/[ck]$/i.test(a))
      if (idx !== -1 && args[idx + 1]) {
        state.hasWrapper = true
        state.innerMeta = true
        parseNested(args.slice(idx + 1).join(" "))
      } else {
        state.hasWrapper = true
        state.innerMeta = true
      }
      return
    }
    if (cmd === "powershell" || cmd === "pwsh") {
      state.hasWrapper = true
      state.innerMeta = true
      let encodedIdx = -1
      let commandIdx = -1
      for (let i = 1; i < args.length; i++) {
        const a = args[i]
        if (/^-(enc|encodedcommand|ec|e)$/i.test(a)) {
          encodedIdx = i
          break
        }
        if (/^-(c|command|cmd)$/i.test(a)) {
          commandIdx = i
          break
        }
      }
      if (encodedIdx !== -1 && args[encodedIdx + 1]) {
        try {
          const decoded = Buffer.from(args[encodedIdx + 1], "base64").toString("utf16le")
          if (decoded.trim()) parseNested(decoded)
        } catch {
          state.innerMeta = true
        }
      } else if (commandIdx !== -1 && args[commandIdx + 1]) {
        parseNested(args.slice(commandIdx + 1).join(" "))
      }
      return
    }
    if (INTERPRETERS.has(cmd)) {
      state.hasWrapper = true
      state.innerMeta = true
      const codeIdx = args.findIndex((a, i) => i > 0 && /^-(c|e|r)$/i.test(a))
      if (codeIdx !== -1 && args[codeIdx + 1]) parseNested(args[codeIdx + 1])
      return
    }
    if (cmd === "find") {
      for (let i = 1; i < args.length; i++) {
        if (["-exec", "-execdir", "-ok", "-okdir"].includes(args[i])) {
          const sub = []
          let j = i + 1
          while (j < args.length && args[j] !== ";" && args[j] !== "+") {
            sub.push(args[j])
            j++
          }
          if (sub.length) expand(sub, true, level + 1)
          i = j
        }
      }
    }
  }

  for (const c of topLevel) expand(c.argv, false, 0)
  for (const sub of substitutions) {
    if (!sub.trim()) continue
    state.hasWrapper = true
    state.innerMeta = true
    parseNested(sub)
  }

  // Pipeline detection on top-level commands (via separatorBefore).
  for (let i = 0; i < topLevel.length; i++) {
    const sep = topLevel[i].separatorBefore
    if (sep === "|" || sep === "|&") pipes.push(i)
  }

  const hasMeta =
    topLevel.length > 1 ||
    pipes.length > 0 ||
    hasRedirection ||
    hasSubshell ||
    hasBackground ||
    substitutions.length > 0 ||
    state.innerMeta ||
    state.hasWrapper ||
    state.dynamicExpansion ||
    state.untrustedSyntax

  return {
    raw: text,
    topLevel,
    commands: topLevel,
    allCommands,
    pipes,
    substitutions,
    pipelines: state.pipelines,
    hasRedirection,
    hasSubshell,
    hasBackground,
    hasWrapper: state.hasWrapper,
    hasMeta: hasMeta || state.hasWrapper,
    depthExceeded: Boolean(state.depthExceeded),
    hasVariableExpansion: Boolean(state.dynamicExpansion),
    hasAnsiC: Boolean(state.untrustedSyntax),
  }
}

export function parseShell(command) {
  const state = {
    hasWrapper: false,
    innerMeta: false,
    pipelines: [],
    depthExceeded: false,
    dynamicExpansion: false,
    untrustedSyntax: false,
  }
  return parseShellCommand(command, 0, state)
}

function stageCommandName(argv) {
  let args = Array.isArray(argv) ? argv.slice() : []
  const wrapperNames = new Set([
    "env", "sudo", "doas", "nohup", "time", "command", "builtin", "exec",
    "setsid", "nice", "timeout", "xargs", "runuser", "su", "watch", "script", "busybox",
  ])
  const optWithArg = new Set([
    "-u", "-g", "-h", "-p", "-C", "-U", "-r", "-t", "-n", "-c", "-k", "-s",
    "-I", "-P", "-L", "-d", "-E", "-a", "--signal", "--kill-after", "--user",
    "--group", "--interval",
  ])
  for (let guard = 0; guard < 12; guard++) {
    while (args.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(args[0])) args = args.slice(1)
    if (!args.length) return ""
    const name = baseName(args[0]).toLowerCase()
    if (!wrapperNames.has(name)) return name
    let i = 1
    if (name === "timeout") {
      // Skip options and duration.
      while (i < args.length && args[i].startsWith("-")) {
        if (optWithArg.has(args[i])) i += 2
        else i++
      }
      i++
      if (i >= args.length) return name
      args = args.slice(i)
      continue
    }
    while (i < args.length) {
      const a = args[i]
      if (a === "--") {
        i++
        break
      }
      if (a.startsWith("-")) {
        if (optWithArg.has(a)) i += 2
        else i++
        continue
      }
      break
    }
    if (i >= args.length) return name
    args = args.slice(i)
  }
  return args.length ? baseName(args[0]).toLowerCase() : ""
}

function pipelineHasPipeToShell(pipelines) {
  for (const pipeline of pipelines || []) {
    if (!Array.isArray(pipeline)) continue
    let fetchSeen = false
    for (const argv of pipeline) {
      const name = stageCommandName(argv)
      if (FETCH_COMMANDS.has(name)) {
        fetchSeen = true
        continue
      }
      if (fetchSeen && (INTERPRETERS.has(name) || SHELLS.has(name))) return true
    }
  }
  return false
}

function isDangerousShell(parsed, raw) {
  const textLower = raw.toLowerCase().replace(/\s+/g, " ")
  if (/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/.test(textLower)) return "fork bomb pattern"
  if (/\(\)\s*\{\s*\w+\s*\|\s*\w+\s*&\s*\}\s*;\s*\w+/.test(textLower)) return "fork bomb pattern"
  if (parsed.depthExceeded) return "command nesting depth limit exceeded"

  for (const cmd of parsed.allCommands) {
    const argv = cmd.argv
    const name = baseName(argv[0]).toLowerCase()
    const args = argv.slice(1)

    if (name === "rm") {
      const flags = args.filter((a) => a.startsWith("-") && a !== "--")
      const recursive = flags.some((f) => /r/i.test(f) || f === "--recursive")
      const force = flags.some((f) => /f/i.test(f) || f === "--force")
      const targets = args.filter((a) => !a.startsWith("-"))
      const catastrophic = targets.some((t) => {
        const clean = t.replace(/["']/g, "")
        return (
          clean === "/" ||
          clean === "/*" ||
          clean === "~" ||
          clean === "~/" ||
          clean === "/etc" ||
          clean === "/usr" ||
          clean === "/bin" ||
          clean === "/boot" ||
          clean === "/var" ||
          clean === "/root" ||
          clean === "/home" ||
          /^[a-zA-Z]:[\\/]?(\*)?$/.test(clean)
        )
      })
      if (recursive && catastrophic) return "recursive delete of system/root path"
      if (recursive && force && catastrophic) return "rm -rf root"
    }
    if (name === "mkfs" || name.startsWith("mkfs.")) return "filesystem format command (mkfs)"
    if (name === "dd" && args.some((a) => /^of=\/dev\//i.test(a) || /^of=\\\\\.\\physicaldrive/i.test(a))) {
      return "raw disk write (dd)"
    }
    if (name === "chmod") {
      const recursive = args.some((a) => a === "-R" || a === "--recursive")
      const mode = args.find((a) => /^[0-7]{3,4}$/.test(a))
      const targets = args.filter((a) => !a.startsWith("-") && a !== mode)
      if (recursive && mode && (mode === "777" || mode === "0777") && targets.some((t) => t === "/" || t === "/*")) {
        return "recursive chmod 777 on root"
      }
    }
    if (["shutdown", "reboot", "poweroff", "halt"].includes(name)) return "host power control command"
  }

  // Pipe-to-shell detection across every pipeline (including nested wrappers/substitutions).
  if (pipelineHasPipeToShell(parsed.pipelines)) {
    return "remote content piped directly into an interpreter"
  }
  return null
}

function extractHostLikeFromToken(token) {
  let t = String(token ?? "").trim()
  if (!t) return null
  // Strip trailing punctuation commonly attached in shell text.
  t = t.replace(/[),;]+$/, "")
  if (t.startsWith("--") || t.startsWith("-")) {
    const eq = t.indexOf("=")
    if (eq === -1) return null
    t = t.slice(eq + 1)
  } else if (t.includes("=") && !t.includes("://")) {
    const eq = t.indexOf("=")
    const key = t.slice(0, eq)
    if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) t = t.slice(eq + 1)
  }
  if (!t) return null
  // user@host (ssh/scp/rsync/git) — drop the account part.
  if (!t.includes("://") && t.includes("@")) {
    const at = t.lastIndexOf("@")
    if (at > 0 && at < t.length - 1) t = t.slice(at + 1)
  }
  const lower = t.toLowerCase()
  if (lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("ws://") || lower.startsWith("wss://")) {
    return t
  }
  if (t.includes("://")) return null
  // IPv4 (maybe with port/path)
  const v4 = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?(?:[/?#].*)?$/.exec(t)
  if (v4) return v4[2] ? `${v4[1]}:${v4[2]}` : v4[1]
  // Bracketed IPv6 with optional port
  const v6 = /^(\[[0-9a-fA-F:]+\])(?::(\d{1,5}))?(?:[/].*)?$/.exec(t)
  if (v6) return v6[2] ? `${v6[1]}:${v6[2]}` : v6[1]
  // ssh/scp/rsync style host:path (non-numeric after colon)
  const hostColonPath = /^([A-Za-z0-9.-]+\.[A-Za-z]{2,}|localhost):[^0-9/].*$/.exec(t)
  if (hostColonPath) return hostColonPath[1]
  // host:port(/path)
  const hp = /^([A-Za-z0-9.-]+):(\d{1,5})(?:[/?#].*)?$/.exec(t)
  if (hp && !/^\d+$/.test(hp[1])) return `${hp[1]}:${hp[2]}`
  // host/path without scheme
  const hostPath = /^([A-Za-z0-9.-]+\.[A-Za-z]{2,}|localhost)(\/.*)?$/.exec(t)
  if (hostPath) {
    const host = hostPath[1]
    const labels = host.toLowerCase().split(".")
    const tld = labels[labels.length - 1]
    if (host.toLowerCase() === "localhost" || COMMON_TLDS.has(tld)) return host
  }
  return null
}

const TARGET_FLAGS = new Set([
  "--url", "--connect", "--connect-to", "--address", "--host", "--hostname",
  "--destination", "--dst", "--source", "--src", "--remote", "--port-target",
])

function extractNetworkCommandTargets(argv) {
  if (!argv.length) return []
  const name = baseName(argv[0]).toLowerCase()
  if (!NETWORK_COMMANDS.has(name)) return []
  const out = []
  const args = argv.slice(1)
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (!arg) continue
    if (arg.startsWith("-")) {
      if (TARGET_FLAGS.has(arg) && args[i + 1]) {
        const candidate = extractHostLikeFromToken(args[i + 1])
        if (candidate) out.push(candidate)
        i++
        continue
      }
      const eq = arg.indexOf("=")
      if (eq !== -1) {
        const candidate = extractHostLikeFromToken(arg)
        if (candidate) out.push(candidate)
      }
      continue
    }
    if (arg.startsWith("./") || arg.startsWith("../") || arg.startsWith("/") || arg.startsWith("~/")) continue
    if (/^[A-Za-z]:[\\/]/.test(arg)) continue
    const candidate = extractHostLikeFromToken(arg)
    if (candidate) {
      out.push(candidate)
      continue
    }
    if (name === "curl" || name === "curl.exe" || name === "wget" || name === "wget.exe" || name === "ping" || name === "ping6" || name === "nc" || name === "ncat" || name === "netcat" || name === "telnet" || name === "ssh" || name === "scp" || name === "sftp" || name === "rsync" || name === "dig" || name === "nslookup" || name === "host") {
      // Bare hostname (intranet names) in a network command argument.
      const bare = arg.split(/[/?#]/)[0]
      if (/^[A-Za-z0-9-]+$/.test(bare) && !/^\d+$/.test(bare) && bare.length <= 253) {
        out.push(bare)
      }
    }
  }
  return out
}

export function extractActionTargets(action, parsedShell) {
  const targets = []
  const seen = new Set()
  const add = (value) => {
    if (typeof value !== "string") return
    const trimmed = value.trim()
    if (!trimmed) return
    if (seen.has(trimmed)) return
    seen.add(trimmed)
    targets.push(trimmed)
  }
  const details = action.details && typeof action.details === "object" ? action.details : {}
  for (const key of ["target", "url", "host", "endpoint", "hostname"]) {
    if (typeof action[key] === "string") add(action[key])
    if (typeof details[key] === "string") add(details[key])
  }
  if (action.type === "shell" || parsedShell) {
    const parsed = parsedShell || parseShell(action.command || "")
    for (const cmd of parsed.allCommands) {
      for (const candidate of extractNetworkCommandTargets(cmd.argv)) add(candidate)
    }
    // Also scan every word for URLs/IPs/host:port/known domain tokens.
    for (const cmd of parsed.allCommands) {
      for (const token of cmd.argv) {
        if (!token) continue
        const candidate = extractHostLikeFromToken(token)
        if (candidate) add(candidate)
      }
    }
  }
  return targets
}

function normalizeRule(rule) {
  if (!rule || typeof rule !== "object") return null
  const kind = rule.kind
  if (!["string", "regex", "argv"].includes(kind)) return null
  const effect = rule.effect
  if (!["allow", "deny", "ask"].includes(effect)) return null
  if (kind === "argv") {
    let tokens = rule.pattern
    if (typeof tokens === "string") {
      try {
        tokens = tokenizeShell(tokens).tokens.filter((t) => t.type === "word").map((t) => t.value)
      } catch {
        return null
      }
    }
    if (!Array.isArray(tokens) || tokens.length === 0) return null
    if (tokens.some((t) => typeof t !== "string" || !t.length)) return null
    if (tokens.length > 8) return { id: rule.id, kind, effect, argv: tokens, tooLong: true, scope: rule.scope }
    return { id: rule.id, kind, effect, argv: tokens, tooLong: false, scope: rule.scope }
  }
  if (typeof rule.pattern !== "string" || !rule.pattern.length) return null
  if (kind === "regex") {
    let source = rule.pattern
    let flags = "i"
    const slashMatch = /^\/(.*)\/([a-z]*)$/s.exec(source)
    if (slashMatch) {
      source = slashMatch[1]
      flags = slashMatch[2] || "i"
    }
    try {
      const regex = new RegExp(source, flags)
      return { id: rule.id, kind, effect, regex, source: rule.pattern, scope: rule.scope }
    } catch {
      return null
    }
  }
  return { id: rule.id, kind, effect, pattern: rule.pattern.toLowerCase(), scope: rule.scope }
}

function ruleScopeMatches(ruleScope, action, targets) {
  if (ruleScope === undefined || ruleScope === null || ruleScope === "") return true
  if (typeof ruleScope !== "string") return false
  const s = ruleScope.trim().toLowerCase()
  if (!s) return true
  if (s === action.type) return true
  const candidates = []
  if (typeof action.target === "string") candidates.push(action.target)
  for (const t of targets) candidates.push(t)
  for (const candidate of candidates) {
    const parsed = parseTarget(candidate)
    const host = String(parsed.host ?? "").toLowerCase()
    if (!host) continue
    if (s.startsWith("*.")) {
      const base = s.slice(2)
      if (host !== base && host.endsWith(`.${base}`)) return true
    } else if (host === s || host.endsWith(`.${s}`)) return true
  }
  return false
}

function matchRule(rule, action, parsedShell, rawText, targets) {
  if (rule.tooLong) return false
  if (!ruleScopeMatches(rule.scope, action, targets)) return false
  if (rule.kind === "string") {
    const haystack = action.type === "shell" ? String(action.command ?? "") : rawText
    return haystack.toLowerCase().includes(rule.pattern)
  }
  if (rule.kind === "regex") {
    const haystack = action.type === "shell" ? String(action.command ?? "") : rawText
    rule.regex.lastIndex = 0
    return rule.regex.test(haystack)
  }
  if (rule.kind === "argv") {
    if (action.type !== "shell" || !parsedShell) return false
    if (rule.effect === "allow") {
      // Allow requires a single simple command with no meta/wrappers.
      if (parsedShell.hasMeta || parsedShell.hasWrapper || parsedShell.allCommands.length !== 1) return false
      const argv = parsedShell.topLevel.length === 1 ? parsedShell.topLevel[0].argv : null
      if (!argv || argv.length < rule.argv.length) return false
      return rule.argv.every((tok, idx) => argv[idx] === tok)
    }
    // deny/ask inspect every simple command (including nested wrapper commands).
    for (const cmd of parsedShell.allCommands) {
      const argv = cmd.argv
      if (argv.length < rule.argv.length) continue
      if (rule.argv.every((tok, idx) => argv[idx] === tok)) return true
    }
    return false
  }
  return false
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === "object") {
    const out = {}
    for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key])
    return out
  }
  return value
}

export function actionFingerprint(action = {}) {
  const source = action && typeof action === "object" ? action : {}
  const normalized = {
    type: typeof source.type === "string" ? source.type : "",
    command: typeof source.command === "string" ? source.command.trim() : "",
    target: typeof source.target === "string" ? source.target.trim() : "",
    tool: typeof source.tool === "string" ? source.tool.trim() : "",
    details: source.details === undefined ? null : canonicalize(source.details),
  }
  return sha256(JSON.stringify(normalized))
}

export function normalizeGuardRules(rules) {
  if (!Array.isArray(rules)) return []
  const out = []
  for (const rule of rules) {
    const normalized = normalizeRule(rule)
    if (normalized) out.push(normalized)
  }
  return out
}

/**
 * Evaluate an action against scope, guard rules, dangerous patterns and
 * approval history.
 */
export function evaluateAction({
  audit = {},
  config = {},
  action,
  approvalId,
  approvals = [],
  checkScope,
} = {}) {
  if (!action || typeof action !== "object" || !["shell", "http", "web", "tool", "sensitive"].includes(action.type)) {
    return {
      decision: "deny",
      reason: 'invalid action type (expected "shell", "http", "web", "tool" or "sensitive")',
      risk: 80,
      hardDeny: true,
      fingerprint: actionFingerprint(action ?? {}),
      targets: [],
    }
  }
  const fingerprint = actionFingerprint(action)
  const rawText = [action.command, action.target, action.tool, action.details ? JSON.stringify(action.details) : ""]
    .filter((v) => typeof v === "string" && v)
    .join(" ")

  const scopeObj = audit && audit.scope !== undefined ? audit.scope : undefined
  const check = typeof checkScope === "function"
    ? checkScope
    : (target) =>
        scopeObj !== undefined
          ? checkScopeDecision(scopeObj, target, { action: action.type })
          : { allowed: false, decision: "deny", normalized: String(target), reason: "no scope configured" }

  const parsedShell = action.type === "shell" ? parseShell(typeof action.command === "string" ? action.command : "") : null
  const targets = extractActionTargets(action, parsedShell)
  const networkCapableShell = Boolean(
    action.type === "shell" &&
    parsedShell &&
    parsedShell.allCommands.some((cmd) => {
      const name = baseName(cmd.argv[0]).toLowerCase()
      return NETWORK_CAPABLE_COMMANDS.has(name) || FETCH_COMMANDS.has(name)
    }),
  )
  const zeroTargetNetwork = networkCapableShell && targets.length === 0

  // --- Hard denies: scope, metadata, dangerous shell ---
  const hardDenyReasons = []
  if (action.type === "shell" && (typeof action.command !== "string" || !action.command.trim())) {
    hardDenyReasons.push("shell action requires a non-empty command")
  }
  if (action.type === "shell" && parsedShell) {
    if (parsedShell.depthExceeded) hardDenyReasons.push("dangerous shell pattern: command nesting depth limit exceeded")
    const danger = isDangerousShell(parsedShell, action.command)
    if (danger) hardDenyReasons.push(`dangerous shell pattern: ${danger}`)
  }
  if (action.type === "http" || action.type === "web") {
    if (targets.length === 0) hardDenyReasons.push(`${action.type} action requires a target`)
  }
  for (const target of targets) {
    const decision = check(target)
    if (!decision || !decision.allowed) {
      const reason = decision?.reason || "target outside authorized scope"
      const normalized = decision?.normalized || target
      if (/metadata|link-local/i.test(reason)) {
        hardDenyReasons.push(`cloud metadata/link-local target blocked (${normalized}): ${reason}`)
      } else {
        hardDenyReasons.push(`target blocked (${normalized}): ${reason}`)
      }
      break
    }
  }

  // --- Rules ---
  const combinedRules = [...(Array.isArray(config?.rules) ? config.rules : []), ...(Array.isArray(audit?.rules) ? audit.rules : [])]
  const rules = normalizeGuardRules(combinedRules)
  const matched = { allow: [], ask: [], deny: [] }
  for (const rule of rules) {
    if (matchRule(rule, action, parsedShell, rawText, targets)) {
      matched[rule.effect].push(rule)
    }
  }

  let decision
  let reason
  let risk
  let hardDeny = false
  let matchedRuleId = undefined

  if (hardDenyReasons.length) {
    decision = "deny"
    reason = hardDenyReasons[0]
    risk = /metadata|link-local/i.test(reason) ? 100 : /dangerous shell/i.test(reason) ? 100 : 95
    hardDeny = true
  } else if (matched.deny.length) {
    decision = "deny"
    matchedRuleId = matched.deny[0].id
    reason = `denied by rule${matchedRuleId ? ` ${matchedRuleId}` : ""}`
    risk = 90
    hardDeny = true
  } else if (matched.ask.length) {
    decision = "ask"
    matchedRuleId = matched.ask[0].id
    reason = `requires approval by rule${matchedRuleId ? ` ${matchedRuleId}` : ""}`
    risk = action.type === "sensitive" ? 70 : 60
  } else if (matched.allow.length) {
    decision = "allow"
    matchedRuleId = matched.allow[0].id
    reason = `allowed by rule${matchedRuleId ? ` ${matchedRuleId}` : ""}`
    risk = 8
  } else {
    const policy = ["allow", "ask", "deny"].includes(audit.approvalPolicy)
      ? audit.approvalPolicy
      : ["allow", "ask", "deny"].includes(config.approvalPolicy)
        ? config.approvalPolicy
        : "ask"
    if (policy === "deny") {
      decision = "deny"
      reason = "default approval policy is deny"
      risk = 80
      hardDeny = false
    } else if (policy === "allow") {
      decision = "allow"
      reason = "allowed by default approval policy"
      risk = SENSITIVE_ACTION_TYPES.has(action.type) ? 25 : 10
    } else {
      decision = "ask"
      reason = `requires human approval (${action.type} action)`
      risk = action.type === "sensitive" ? 65 : action.type === "shell" ? 55 : 45
    }
  }

  // --- Approval checks ---
  let approvalResult = null
  if (approvalId !== undefined && approvalId !== null && approvalId !== "") {
    const approval = approvals.find((a) => a && a.id === approvalId)
    const approvalFingerprint = approval ? approval.fingerprint || approval.actionFingerprint : undefined
    if (!approval) {
      approvalResult = { decision: "deny", reason: `approval ${approvalId} not found` }
    } else if (approvalFingerprint && approvalFingerprint !== fingerprint) {
      approvalResult = { decision: "deny", reason: `approval ${approvalId} does not match this action` }
    } else if (approval.status === "denied") {
      approvalResult = { decision: "deny", reason: `action denied by approver${approval.decidedBy ? ` ${approval.decidedBy}` : ""}` }
    } else if (approval.status === "pending") {
      approvalResult = { decision: "ask", reason: `approval ${approvalId} is pending`, approvalId }
    } else if (approval.status === "approved") {
      if (hardDeny) {
        approvalResult = { decision: "deny", reason: `${reason} (approval cannot override a hard block)` }
      } else {
        approvalResult = {
          decision: "allow",
          reason: `approved by ${approval.decidedBy || "human approver"}${approval.approvalId ? "" : ""}`,
          approvalId,
          risk: 10,
        }
      }
    }
  } else {
    const matching = approvals.filter(
      (a) =>
        a &&
        a.status &&
        (a.fingerprint || a.actionFingerprint) === fingerprint &&
        (a.status === "approved" || a.status === "denied" || a.status === "pending"),
    )
    if (matching.length) {
      const latest = matching[matching.length - 1]
      if (latest.status === "denied") {
        approvalResult = { decision: "deny", reason: `action was denied by ${latest.decidedBy || "approver"}` }
      } else if (latest.status === "approved") {
        if (hardDeny) {
          // keep the hard deny
        } else {
          approvalResult = {
            decision: "allow",
            reason: `approved by ${latest.decidedBy || "human approver"}`,
            approvalId: latest.id,
            risk: 10,
          }
        }
      } else if (latest.status === "pending" && decision === "ask") {
        approvalResult = { decision: "ask", reason: `approval ${latest.id} is pending`, approvalId: latest.id }
      }
    }
  }

  if (approvalResult) {
    if (approvalResult.decision === "deny") {
      decision = "deny"
      reason = approvalResult.reason
      risk = Math.max(risk, 85)
      if (/cannot override|metadata|dangerous|scope|denied by rule/i.test(approvalResult.reason)) hardDeny = true
    } else if (approvalResult.decision === "ask") {
      if (decision === "ask" || decision === "allow") {
        decision = "ask"
        reason = approvalResult.reason
        risk = Math.max(risk, 50)
      }
    } else if (approvalResult.decision === "allow") {
      decision = "allow"
      reason = approvalResult.reason
      risk = approvalResult.risk ?? 10
    }
  }

  // Zero-target network-capable shell commands must never auto-allow (rules,
  // policy or otherwise): the target cannot be verified against scope.
  if (zeroTargetNetwork && (decision === "allow" || decision === "ask")) {
    decision = "ask"
    hardDeny = false
    reason = parsedShell.hasVariableExpansion
      ? "network-capable shell command has unresolved/dynamic target; approval required"
      : "network-capable shell command has no verifiable target; approval required"
    risk = Math.max(risk, 55)
  }

  const result = {
    decision,
    reason,
    risk: Math.max(0, Math.min(100, Math.round(risk))),
    hardDeny,
    fingerprint,
    targets,
    zeroTargetNetwork,
  }
  if (matchedRuleId) result.ruleId = matchedRuleId
  if (approvalResult?.approvalId) result.approvalId = approvalResult.approvalId
  else if (approvalId) result.approvalId = approvalId
  return result
}

/**
 * Resolve extracted action targets (DNS included) and evaluate the action.
 * Accepts either the evaluateAction params object or `(config, action, options)`.
 * DNS failures fail closed as a denied scope decision.
 */
export async function evaluateActionResolved(params, actionArg, options = {}) {
  let p
  if (actionArg === undefined && params && typeof params === "object" && params.action !== undefined) {
    p = { ...params }
  } else {
    const first = params && typeof params === "object" ? params : {}
    const opts = options && typeof options === "object" ? options : {}
    if (first.audit !== undefined || first.config !== undefined) {
      // evaluateAction-style params object supplied alongside a separate action.
      p = { ...first, ...opts, action: actionArg }
      if (first.config && opts.config) p.config = { ...first.config, ...opts.config }
      if (p.resolver === undefined && first.resolver !== undefined) p.resolver = first.resolver
    } else {
      // (config, action, options) signature: first arg is the engine config.
      p = { ...opts, action: actionArg, config: { ...(opts.config || {}), ...first } }
      if (opts.audit !== undefined) p.audit = opts.audit
      if (opts.resolver !== undefined) p.resolver = opts.resolver
    }
  }
  const audit = p.audit && typeof p.audit === "object" ? p.audit : {}
  const action = p.action
  const resolver = typeof p.resolver === "function" ? p.resolver : undefined
  const parsedShell = action && action.type === "shell" ? parseShell(typeof action.command === "string" ? action.command : "") : null
  const targets = action && typeof action === "object" ? extractActionTargets(action, parsedShell) : []
  const scope = audit.scope
  const decisions = new Map()
  for (const target of targets) {
    let decision
    if (scope === undefined || scope === null) {
      decision = { allowed: false, decision: "deny", normalized: String(target), reason: "no scope configured" }
    } else {
      try {
        decision = await checkScopeResolved(scope, target, { action: action.type, resolver })
      } catch (error) {
        decision = {
          allowed: false,
          decision: "deny",
          normalized: String(target),
          reason: `scope resolution failed: ${error instanceof Error ? error.message : String(error)}`,
        }
      }
    }
    decisions.set(target, decision)
  }
  const result = evaluateAction({
    ...p,
    action,
    checkScope: (target) =>
      decisions.get(target) || {
        allowed: false,
        decision: "deny",
        normalized: String(target),
        reason: "target was not resolved against scope",
      },
  })
  result.resolvedTargets = targets
    .map((target) => ({ target, decision: decisions.get(target) }))
    .filter((entry) => entry.decision)
  return result
}
