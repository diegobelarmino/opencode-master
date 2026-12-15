/**
 * OCM AgentShield — audit OpenCode agent/config surfaces for security issues.
 * Shared by the CLI (`ocm agentshield`) and the ocm-security plugin tool.
 */
import fs from "node:fs"
import path from "node:path"

const SECRET_PATTERNS = [
  { kind: "private-key", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { kind: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "github-token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { kind: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { kind: "stripe-live-key", re: /\bsk_live_[0-9a-zA-Z]{16,}\b/ },
  { kind: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: "openai-style-key", re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/ },
]

const HIDDEN_UNICODE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/
const INJECTION_PATTERNS = [
  { re: /\bignore (?:all )?(?:previous|prior) instructions\b/i, message: "prompt-injection phrase (ignore previous instructions)" },
  { re: /\bdisregard (?:all )?(?:previous|prior|system) instructions\b/i, message: "prompt-injection phrase (disregard instructions)" },
  { re: /\bdo not (?:tell|inform|mention (?:this )?to) the user\b/i, message: "instruction to hide actions from the user" },
  { re: /\bexfiltrat(?:e|ion)\b/i, message: "possible data exfiltration language" },
  { re: /\b(?:send|post|upload)\b[^\n]{0,80}\b(?:api[_-]?key|secret|token|password|credentials?)\b/i, message: "possible instruction to send secrets" },
  { re: /\bbypass\b[^\n]{0,60}\b(?:permission|approval|safety|guardrail)s?\b/i, message: "possible instruction to bypass safety controls" },
]

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", "coverage", ".ocm", ".next", ".cache", ".venv", "venv", "__pycache__"])
const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".pdf", ".zip", ".gz", ".tgz", ".tar", ".7z", ".rar",
  ".exe", ".dll", ".so", ".dylib", ".bin", ".mp3", ".mp4", ".mov", ".woff", ".woff2", ".ttf", ".eot", ".db", ".sqlite",
])

function toPosix(p) {
  return p.split(path.sep).join("/")
}

function isTestLike(file) {
  const f = toPosix(file).toLowerCase()
  return /(^|\/)(tests?|__tests__|specs?|fixtures?|mocks?|testdata)(\/|$)/.test(f) || /\.(?:test|spec)\.[a-z0-9]+$/.test(f)
}

function isLikelyFake(match) {
  if (/(.)\1{7,}/.test(match)) return true
  if (/(?:example|placeholder|dummy|fake|sample|your[_-])/i.test(match)) return true
  return false
}

function scanSecrets(text, relFile, findings) {
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.length > 4000) continue
    for (const pattern of SECRET_PATTERNS) {
      const re = new RegExp(pattern.re.source, pattern.re.flags.includes("g") ? pattern.re.flags : `${pattern.re.flags}g`)
      let match
      while ((match = re.exec(line)) !== null) {
        if (isLikelyFake(match[0])) continue
        findings.push({
          severity: "high",
          rule: "hardcoded-secret",
          file: relFile,
          line: i + 1,
          message: `Possible hardcoded secret in agent configuration (${pattern.kind}); value redacted.`,
          fix: "Move the secret to an environment variable or OpenCode {env:NAME} reference, rotate the exposed value, and purge it from history if committed.",
        })
        break
      }
    }
  }
}

function scanHiddenUnicode(text, relFile, findings) {
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    if (HIDDEN_UNICODE.test(lines[i])) {
      findings.push({
        severity: "medium",
        rule: "hidden-unicode",
        file: relFile,
        line: i + 1,
        message: "Hidden zero-width/bidi control character found in instruction or config text.",
        fix: "Inspect the line, remove invisible characters, and review whether the content was tampered with.",
      })
    }
  }
}

function scanInjectionPhrases(text, relFile, findings) {
  const lines = text.split(/\r?\n/)
  const NEGATION = /\b(?:do not|don't|never|must not|mustn't|should not|shouldn't|avoid|prohibit(?:ed)?|forbid(?:den)?|not allowed|not permitted|disallowed|off-limits|off limits|refuse|reject)\b/i
  for (let i = 0; i < lines.length; i++) {
    for (const pattern of INJECTION_PATTERNS) {
      const match = pattern.re.exec(lines[i])
      if (!match) continue
      const before = `${i > 0 ? lines[i - 1] : ""} ${lines[i].slice(0, match.index)}`
      if (NEGATION.test(before)) continue
      findings.push({
        severity: "medium",
        rule: "prompt-injection-surface",
        file: relFile,
        line: i + 1,
        message: `Suspicious instruction pattern: ${pattern.message}.`,
        fix: "Verify this is not an injected instruction; treat external content as untrusted data and keep instructions explicit.",
      })
      break
    }
  }
}

function stripJsonc(text) {
  let out = ""
  let inString = false
  let escape = false
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    const next = text[i + 1]
    if (inString) {
      out += ch
      if (escape) escape = false
      else if (ch === "\\") escape = true
      else if (ch === '"') inString = false
      i++
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      i++
      continue
    }
    if (ch === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++
      continue
    }
    if (ch === "/" && next === "*") {
      i += 2
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++
      i += 2
      continue
    }
    out += ch
    i++
  }
  return out.replace(/,(\s*[}\]])/g, "$1")
}

function parseFrontmatterShort(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/)
  if (!match) return { fm: "", body: text }
  return { fm: match[1], body: text.slice(match[0].length) }
}

function looksPinnedNpxPackage(token) {
  if (!token || token.startsWith("-")) return true
  if (token.startsWith("@")) {
    const slash = token.indexOf("/")
    if (slash === -1) return false
    return token.indexOf("@", slash + 1) !== -1
  }
  return token.indexOf("@") > 0
}

function auditConfigFile(file, relFile, findings) {
  let text
  try {
    text = fs.readFileSync(file, "utf8")
  } catch {
    return
  }
  let data
  try {
    data = JSON.parse(stripJsonc(text))
  } catch {
    findings.push({
      severity: "low",
      rule: "config-parse-error",
      file: relFile,
      message: "Could not parse OpenCode/MCP JSONC config; manual review recommended.",
      fix: "Check JSONC syntax so security checks and OpenCode can load it reliably.",
    })
    return
  }
  if (!data || typeof data !== "object") return

  const servers = data.mcp?.servers && typeof data.mcp.servers === "object" ? data.mcp.servers : data.mcpServers && typeof data.mcpServers === "object" ? data.mcpServers : {}
  for (const [name, server] of Object.entries(servers)) {
    if (!server || typeof server !== "object") continue
    if (Array.isArray(server.command) || typeof server.command === "string") {
      const command = Array.isArray(server.command) ? server.command.join(" ") : server.command
      if (/\bnpx\b/.test(command) && /(?:^|\s)(?:-y|--yes)(?:\s|$)/.test(command)) {
        const tokens = command.split(/\s+/)
        const pkgToken = tokens.find((t, idx) => idx > 0 && tokens[idx - 1] !== "npx" && !t.startsWith("-") && !["cmd", "/c", "npx"].includes(t))
        if (pkgToken && !looksPinnedNpxPackage(pkgToken)) {
          findings.push({
            severity: "medium",
            rule: "unpinned-npx-mcp",
            file: relFile,
            message: `MCP server "${name}" runs an unpinned npx package (${pkgToken}); supply-chain risk.`,
            fix: `Pin an exact version, e.g. "${pkgToken}@<version>", and review updates before bumping.`,
          })
        }
      }
    }
    if (server.type === "remote" && typeof server.url === "string" && server.url.startsWith("http://")) {
      findings.push({
        severity: "medium",
        rule: "insecure-remote-mcp",
        file: relFile,
        message: `Remote MCP server "${name}" uses plain http:// instead of https://.`,
        fix: "Use an HTTPS endpoint (or localhost only for local development).",
      })
    }
    const envMaps = [server.environment, server.env].filter((v) => v && typeof v === "object")
    for (const envMap of envMaps) {
      for (const [key, value] of Object.entries(envMap)) {
        if (typeof value !== "string") continue
        if (SECRET_PATTERNS.some((p) => new RegExp(p.re.source, p.re.flags.replace("g", "")).test(value) && !isLikelyFake(value))) {
          findings.push({
            severity: "high",
            rule: "literal-mcp-credential",
            file: relFile,
            message: `MCP server "${name}" has a literal credential in environment variable ${key}; value redacted.`,
            fix: `Use an environment reference like "{env:${key}}" instead of storing the secret in config.`,
          })
        }
      }
    }
    for (const [header, value] of Object.entries(server.headers && typeof server.headers === "object" ? server.headers : {})) {
      if (typeof value === "string" && /^(?:Bearer\s+)?[A-Za-z0-9_\-.]{24,}$/i.test(value) && !value.includes("{env:")) {
        findings.push({
          severity: "high",
          rule: "literal-mcp-header-credential",
          file: relFile,
          message: `MCP server "${name}" has a literal credential in header ${header}; value redacted.`,
          fix: `Use "{env:NAME}" in the header value instead of committing the credential.`,
        })
      }
    }
  }

  const permissions = Array.isArray(data.permissions) ? data.permissions : []
  for (const rule of permissions) {
    if (!rule || typeof rule !== "object") continue
    if (rule.action === "external_directory" && rule.resource === "*" && rule.effect === "allow") {
      findings.push({
        severity: "low",
        rule: "broad-external-directory",
        file: relFile,
        message: "Permission allows external_directory * without approval.",
        fix: "Use effect \"ask\" for external_directory, or allow specific trusted directories only.",
      })
    }
  }
}

function auditAgents(root, relRoot, findings) {
  const agentsDir = path.join(root, ".opencode", "agents")
  if (!fs.existsSync(agentsDir)) return
  for (const name of fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md")).sort()) {
    const file = path.join(agentsDir, name)
    const rel = `${relRoot}/.opencode/agents/${name}`.replace(/^\/+/, "")
    let text
    try {
      text = fs.readFileSync(file, "utf8")
    } catch {
      continue
    }
    const { fm } = parseFrontmatterShort(text)
    const id = name.slice(0, -3)
    if (!/^description:\s*.+/m.test(fm)) {
      findings.push({
        severity: "low",
        rule: "agent-missing-description",
        file: rel,
        message: `Agent "${id}" has no description; OpenCode cannot advertise when to delegate to it.`,
        fix: "Add a description in frontmatter explaining when to use the agent.",
      })
    }
    if (!/^permissions:/m.test(fm)) {
      findings.push({
        severity: "high",
        rule: "agent-no-permissions",
        file: rel,
        message: `Agent "${id}" declares no explicit permissions (inherits allow-all base policy).`,
        fix: "Add a permissions list (e.g. edit/shell/subagent deny for read-only agents).",
      })
    }
    for (const legacy of ["tools:", "permission:", "prompt:", "maxSteps:"]) {
      if (new RegExp(`^${legacy}`, "m").test(fm)) {
        findings.push({
          severity: "medium",
          rule: "legacy-agent-frontmatter",
          file: rel,
          message: `Agent "${id}" uses legacy V1 field "${legacy.replace(":", "")}", which may be ignored or warned in OpenCode 2.`,
          fix: "Migrate to V2 frontmatter fields (description, mode, model, permissions).",
        })
      }
    }
    const readonlyLike = /(?:reviewer|explorer|auditor|advisor)/i.test(id)
    const editDenied = /action:\s*edit\n\s+resource:\s*["']?\*["']?\n\s+effect:\s*deny/.test(fm)
    if ((readonlyLike || id === "orchestrator") && !editDenied) {
      findings.push({
        severity: "medium",
        rule: "readonly-agent-can-edit",
        file: rel,
        message: `Agent "${id}" looks read-only/coordination-only but does not deny edit permission.`,
        fix: "Add permissions: { action: edit, resource: \"*\", effect: deny }.",
      })
    }
  }
}

function auditCommands(root, relRoot, agentIds, findings) {
  const dir = path.join(root, ".opencode", "commands")
  if (!fs.existsSync(dir)) return
  const builtin = new Set(["build", "plan", "general", "explore"])
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const rel = `${relRoot}/.opencode/commands/${name}`.replace(/^\/+/, "")
    let text
    try {
      text = fs.readFileSync(path.join(dir, name), "utf8")
    } catch {
      continue
    }
    const { fm } = parseFrontmatterShort(text)
    const agent = (fm.match(/^agent:\s*(.+)$/m) || [])[1]?.trim()
    if (agent && !agentIds.has(agent) && !builtin.has(agent)) {
      findings.push({
        severity: "medium",
        rule: "command-unknown-agent",
        file: rel,
        message: `Command references unknown agent "${agent}".`,
        fix: "Point at an existing agent ID or remove the agent field.",
      })
    }
    for (const legacy of ["subtask:", "argument-hint:", "allowed-tools:"]) {
      if (new RegExp(`^${legacy}`, "m").test(fm)) {
        findings.push({
          severity: "low",
          rule: "legacy-command-frontmatter",
          file: rel,
          message: `Command uses legacy field "${legacy.replace(":", "")}" that OpenCode 2 ignores.`,
          fix: "Use description/agent/subagent fields only.",
        })
      }
    }
  }
}

function auditPluginFiles(root, relRoot, findings) {
  const pluginsDir = path.join(root, ".opencode", "plugins")
  if (!fs.existsSync(pluginsDir)) return
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue
        walk(full)
        continue
      }
      if (!entry.isFile() || !/\.(?:ts|tsx|js|mjs|cjs)$/.test(entry.name)) continue
      let stat
      try {
        stat = fs.statSync(full)
      } catch {
        continue
      }
      if (stat.size > 1024 * 1024) continue
      const rel = toPosix(path.relative(root, full))
      const text = fs.readFileSync(full, "utf8")
      const lines = text.split(/\r?\n/)
      for (let i = 0; i < lines.length; i++) {
        if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(lines[i])) {
          findings.push({
            severity: "medium",
            rule: "dynamic-code-execution",
            file: rel.startsWith(".") ? rel : `${relRoot}/${rel}`.replace(/^\/+/, ""),
            line: i + 1,
            message: "Plugin code uses dynamic code execution (eval or Function constructor).",
            fix: "Avoid dynamic code execution or ensure inputs are strictly trusted and validated.",
          })
          break
        }
      }
    }
  }
  walk(pluginsDir)
}

export function auditAgentConfig(rootDir) {
  const root = path.resolve(rootDir || ".")
  const findings = []
  const relRoot = ""
  const rel = (file) => toPosix(path.relative(root, file))

  // 1. Agents & commands
  auditAgents(root, relRoot, findings)
  const agentIds = new Set()
  const agentsDir = path.join(root, ".opencode", "agents")
  if (fs.existsSync(agentsDir)) {
    for (const name of fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md"))) agentIds.add(name.slice(0, -3))
  }
  auditCommands(root, relRoot, agentIds, findings)
  auditPluginFiles(root, relRoot, findings)

  // 2. Config files (OpenCode + MCP)
  for (const candidate of ["opencode.jsonc", "opencode.json", ".opencode/opencode.jsonc", ".opencode/opencode.json", ".mcp.json"]) {
    const file = path.join(root, candidate)
    if (fs.existsSync(file) && fs.statSync(file).isFile()) auditConfigFile(file, rel(file), findings)
  }

  // 3. Instructions & instruction-bearing files (agents, commands, skills, AGENTS.md, configs, plugins)
  const instructionTargets = []
  const addFiles = (dir, filter, recursive) => {
    if (!fs.existsSync(dir)) return
    const walk = (current) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name)
        if (entry.isDirectory()) {
          if (recursive && !SKIP_DIRS.has(entry.name)) walk(full)
          continue
        }
        if (entry.isFile() && filter(entry.name)) instructionTargets.push(full)
      }
    }
    walk(dir)
  }
  addFiles(path.join(root, ".opencode", "agents"), (n) => n.endsWith(".md"), false)
  addFiles(path.join(root, ".opencode", "commands"), (n) => n.endsWith(".md"), false)
  addFiles(path.join(root, ".opencode", "skills"), (n) => n.endsWith(".md") || n.endsWith(".txt"), true)
  addFiles(path.join(root, ".opencode", "plugins"), (n) => /\.(?:ts|tsx|js|mjs|cjs)$/.test(n), true)
  for (const md of ["AGENTS.md", "CLAUDE.md", "opencode.jsonc", "opencode.json"]) {
    const file = path.join(root, md)
    if (fs.existsSync(file) && fs.statSync(file).isFile()) instructionTargets.push(file)
  }
  const seen = new Set()
  for (const file of instructionTargets) {
    if (seen.has(file)) continue
    seen.add(file)
    let stat
    try {
      stat = fs.statSync(file)
    } catch {
      continue
    }
    if (stat.size > 1024 * 1024) continue
    const ext = path.extname(file).toLowerCase()
    if (BINARY_EXTS.has(ext)) continue
    let buf
    try {
      buf = fs.readFileSync(file)
    } catch {
      continue
    }
    if (buf.includes(0)) continue
    const text = buf.toString("utf8")
    const relFile = rel(file)
    scanHiddenUnicode(text, relFile, findings)
    if (!isTestLike(relFile) && !/(?:^|\/)\.opencode\/plugins\//.test(relFile)) {
      scanSecrets(text, relFile, findings)
    }
    const isInstructionSurface =
      /(?:^|\/)(?:AGENTS|CLAUDE)\.md$/.test(relFile) ||
      relFile.startsWith(".opencode/agents/") ||
      relFile.startsWith(".opencode/commands/") ||
      /^opencode\.jsonc?$/.test(relFile)
    if (isInstructionSurface && !isTestLike(relFile)) {
      scanInjectionPhrases(text, relFile, findings)
    }
  }

  const summary = { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: findings.length }
  for (const f of findings) {
    if (summary[f.severity] === undefined) summary[f.severity] = 0
    summary[f.severity]++
  }
  summary.total = findings.length
  const score = Math.max(
    0,
    100 - summary.critical * 25 - summary.high * 10 - summary.medium * 4 - summary.low * 1,
  )
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F"
  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }
  findings.sort((a, b) => order[a.severity] - order[b.severity] || String(a.file).localeCompare(String(b.file)))

  return {
    tool: "ocm-agentshield",
    root,
    generatedAt: new Date().toISOString(),
    score,
    grade,
    summary,
    findings,
  }
}

export function formatAuditReport(result) {
  const lines = [
    `# OCM AgentShield — ${result.root}`,
    `Grade: ${result.grade} (score ${result.score}/100) | critical ${result.summary.critical}, high ${result.summary.high}, medium ${result.summary.medium}, low ${result.summary.low}, total ${result.summary.total}`,
  ]
  if (result.findings.length === 0) {
    lines.push("", "No agent/config security issues found by the built-in checks.")
    return lines.join("\n")
  }
  lines.push("")
  for (const f of result.findings) {
    const loc = f.line ? `${f.file}:${f.line}` : f.file
    lines.push(`- [${f.severity.toUpperCase()}] ${f.rule} — ${loc}`)
    lines.push(`  ${f.message}`)
    if (f.fix) lines.push(`  Fix: ${f.fix}`)
  }
  return lines.join("\n")
}
