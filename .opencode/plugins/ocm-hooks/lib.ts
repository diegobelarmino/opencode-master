/**
 * OCM hooks — pure guardrail logic adapted from ECC's highest-value hooks for
 * OpenCode 2's tool.execute.before hook. No shell execution here: fast, local,
 * deterministic checks only.
 */
import fs from "node:fs"
import path from "node:path"

export type HookProfile = "minimal" | "standard" | "strict"

export interface HookDecision {
  hookId: string
  profile: HookProfile
  reason: string
}

export const HOOK_CATALOG: Array<{ id: string; profile: HookProfile; description: string }> = [
  {
    id: "pre:shell:destructive-guard",
    profile: "minimal",
    description: "Blocks catastrophic shell commands (rm -rf /, mkfs, raw disk writes, fork bombs, drive format).",
  },
  {
    id: "pre:git:force-guard",
    profile: "minimal",
    description: "Blocks git push --force (except --force-with-lease), git reset --hard and git clean -f.",
  },
  {
    id: "pre:edit:protect-env",
    profile: "minimal",
    description: "Blocks writing/editing .env files (except .env.example/.sample/.template) and .git internals.",
  },
  {
    id: "pre:shell:secret-command-guard",
    profile: "standard",
    description: "Blocks shell commands that embed high-confidence secret tokens (keys, tokens, private keys).",
  },
  {
    id: "pre:edit:secret-write-guard",
    profile: "standard",
    description: "Blocks write/edit/patch content containing high-confidence secrets (test/fixture paths are skipped).",
  },
  {
    id: "pre:shell:recursive-delete-guard",
    profile: "strict",
    description: "Strict profile: blocks recursive delete commands (rm -r/-rf, Remove-Item -Recurse, rmdir /s).",
  },
  {
    id: "pre:shell:privilege-guard",
    profile: "strict",
    description: "Strict profile: blocks privilege escalation commands (sudo, doas, pkexec, runas).",
  },
  {
    id: "pre:edit:doc-file-warning",
    profile: "standard",
    description: "Warns when writing non-standard .md/.txt files outside docs/, skills/, or standard doc names.",
  },
  {
    id: "pre:edit:suggest-compact",
    profile: "standard",
    description: "Suggests a context checkpoint/compaction after many edit operations.",
  },
  {
    id: "post:edit:debug-code-warning",
    profile: "standard",
    description: "Warns after edits when written content contains console.log or debugger statements.",
  },
  {
    id: "pre:edit:config-protection",
    profile: "strict",
    description: "Strict profile: blocks edits to linter/formatter config files (eslint/prettier/biome/ruff/flake8/stylelint).",
  },
  {
    id: "pre:edit:read-before-edit",
    profile: "strict",
    description: "Strict gateguard: requires existing files to have been read in this session before editing/writing them.",
  },
  {
    id: "project:hookify",
    profile: "minimal",
    description: "Evaluates project-local Hookify rules (.opencode/hookify/*.md, .ocm/hookify/*.md, .claude/hookify.*.local.md).",
  },
  {
    id: "prompt:hookify",
    profile: "minimal",
    description: "Evaluates project-local Hookify rules with event prompt/all against user prompts.",
  },
  {
    id: "post:edit:format",
    profile: "standard",
    description: "Auto-formats edited JS/TS files with the project's local Prettier/Biome when configured.",
  },
  {
    id: "post:edit:typecheck",
    profile: "strict",
    description: "Strict profile: runs local tsc --noEmit after TS edits and reports diagnostics for the edited file.",
  },
  {
    id: "context:context-monitor",
    profile: "standard",
    description: "Injects a context-size warning/checkpoint suggestion when the session context grows large.",
  },
  {
    id: "session:session-start-checkpoint",
    profile: "standard",
    description: "Reminds the model about the latest saved session checkpoint at session start.",
  },
  {
    id: "pre:session:compaction-checkpoint",
    profile: "standard",
    description: "Injects a checkpoint reminder when OpenCode compacts the session context.",
  },
  {
    id: "post:tool:observation-capture",
    profile: "standard",
    description: "Appends compact, secret-redacted tool observations to .ocm/observations.jsonl for instinct suggestions.",
  },
  {
    id: "session:session-end-checkpoint",
    profile: "standard",
    description: "Writes/updates an automatic session summary checkpoint in .ocm/sessions on session idle and pre-compaction.",
  },
  {
    id: "stop:hookify",
    profile: "minimal",
    description: "Evaluates project-local Hookify rules with event stop/all when the session goes idle (notes delivered on next context).",
  },
  {
    id: "governance:capture",
    profile: "minimal",
    description: "When OCM_GOVERNANCE_CAPTURE=1, logs blocked hook decisions to .ocm/governance.jsonl.",
  },
]

const PROFILE_LEVEL: Record<HookProfile, number> = { minimal: 0, standard: 1, strict: 2 }

export function normalizeProfile(value?: unknown): HookProfile {
  const v = String(value ?? "").trim().toLowerCase()
  return v === "minimal" || v === "standard" || v === "strict" ? v : "standard"
}

export function parseDisabled(value?: unknown): Set<string> {
  return new Set(
    String(value ?? "")
      .split(/[,\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  )
}

export function isHookActive(hookId: string, profile?: unknown, disabled?: unknown): boolean {
  const normalized = normalizeProfile(profile)
  const entry = HOOK_CATALOG.find((h) => h.id === hookId)
  if (!entry) return false
  if (parseDisabled(disabled).has(hookId.toLowerCase())) return false
  return PROFILE_LEVEL[entry.profile] <= PROFILE_LEVEL[normalized]
}

export function formatBlockMessage(decision: HookDecision): string {
  return `[OCM hook ${decision.hookId}] ${decision.reason} (profile: ${decision.profile}; disable with OCM_DISABLED_HOOKS=${decision.hookId})`
}

// ---------------------------------------------------------------------------
// Secret patterns (high-confidence only; values are never echoed)
// ---------------------------------------------------------------------------

const SECRET_PATTERNS: Array<{ kind: string; re: RegExp }> = [
  { kind: "private-key", re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { kind: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "github-token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { kind: "slack-token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { kind: "stripe-live-key", re: /\bsk_live_[0-9a-zA-Z]{16,}\b/ },
  { kind: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: "openai-style-key", re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/ },
]

function isLikelyFake(match: string): boolean {
  // long runs of the same character (e.g. test tokens like ghp_AAAA...) or placeholder words
  if (/(.)\1{7,}/.test(match)) return true
  if (/(?:example|placeholder|dummy|fake|sample)/i.test(match)) return true
  return false
}

export function findSecretKinds(text: string): string[] {
  if (!text) return []
  const kinds: string[] = []
  for (const pattern of SECRET_PATTERNS) {
    const re = new RegExp(pattern.re.source, pattern.re.flags.includes("g") ? pattern.re.flags : `${pattern.re.flags}g`)
    let match: RegExpExecArray | null
    while ((match = re.exec(text)) !== null) {
      if (isLikelyFake(match[0])) continue
      if (!kinds.includes(pattern.kind)) kinds.push(pattern.kind)
      break
    }
  }
  return kinds
}

// ---------------------------------------------------------------------------
// Input extraction (OpenCode built-in tool input shapes)
// ---------------------------------------------------------------------------

function asRecord(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? (input as Record<string, unknown>) : {}
}

export function isShellTool(tool: string): boolean {
  const name = String(tool || "").toLowerCase()
  return /^(?:shell|bash|powershell|pwsh|terminal|exec|command)$/.test(name) || /\.(?:shell|bash|powershell)$/.test(name)
}

export function isEditTool(tool: string): boolean {
  const name = String(tool || "").toLowerCase()
  return /^(?:edit|write|patch|multiedit|apply_patch|str_replace|create_file|write_file)$/.test(name) || /\.(?:edit|write|patch)$/.test(name)
}

export function extractCommand(input: unknown): string {
  if (typeof input === "string") return input
  const obj = asRecord(input)
  for (const key of ["command", "cmd", "script", "commandLine", "command_line"]) {
    const value = obj[key]
    if (typeof value === "string" && value.trim()) return value
    if (Array.isArray(value)) {
      const joined = value.filter((v) => typeof v === "string").join(" ")
      if (joined.trim()) return joined
    }
  }
  return ""
}

export function extractPaths(input: unknown): string[] {
  const obj = asRecord(input)
  const paths: string[] = []
  for (const key of ["path", "filePath", "file_path", "file", "target_file", "targetFile"]) {
    const value = obj[key]
    if (typeof value === "string" && value.trim()) paths.push(value)
  }
  if (Array.isArray(obj.files)) {
    for (const f of obj.files) {
      if (typeof f === "string") paths.push(f)
      else if (f && typeof f === "object" && typeof (f as Record<string, unknown>).path === "string") {
        paths.push(String((f as Record<string, unknown>).path))
      }
    }
  }
  const patchText = typeof obj.patchText === "string" ? obj.patchText : typeof obj.patch === "string" ? obj.patch : ""
  if (patchText) {
    const re = /^\*\*\* (?:Add|Update|Delete|Move to) File:\s*(.+)$/gm
    let match: RegExpExecArray | null
    while ((match = re.exec(patchText)) !== null) paths.push(match[1].trim())
  }
  return [...new Set(paths)]
}

export function extractOldContent(input: unknown): string {
  const obj = asRecord(input)
  const parts: string[] = []
  for (const key of ["oldString", "old_string"]) {
    const value = obj[key]
    if (typeof value === "string" && value) parts.push(value)
  }
  for (const key of ["patchText", "patch"]) {
    const value = obj[key]
    if (typeof value === "string" && value) {
      const removed = value
        .split(/\r?\n/)
        .filter((line) => line.startsWith("-") && !line.startsWith("---"))
        .map((line) => line.slice(1))
        .join("\n")
      if (removed) parts.push(removed)
    }
  }
  return parts.join("\n")
}

export function extractWritableContent(input: unknown): string {
  if (typeof input === "string") return input
  const obj = asRecord(input)
  const parts: string[] = []
  for (const key of ["content", "newString", "new_string", "text", "data", "contents"]) {
    const value = obj[key]
    if (typeof value === "string" && value) parts.push(value)
  }
  for (const key of ["patchText", "patch"]) {
    const value = obj[key]
    if (typeof value === "string" && value) {
      // only inspect added lines in unified patches/apply_patch text
      const added = value
        .split(/\r?\n/)
        .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
        .map((line) => line.slice(1))
        .join("\n")
      if (added) parts.push(added)
    }
  }
  return parts.join("\n")
}

export function isTestLikePath(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase()
  if (/(^|\/)(tests?|__tests__|specs?|fixtures?|mocks?|testdata)(\/|$)/.test(normalized)) return true
  if (/\.(?:test|spec)\.[a-z0-9]+$/.test(normalized)) return true
  if (/_test\.(?:py|go|rs)$/.test(normalized)) return true
  return false
}

// ---------------------------------------------------------------------------
// Guard checks
// ---------------------------------------------------------------------------

const CATASTROPHIC_PATTERNS: Array<[RegExp, string]> = [
  [
    /\brm\s+[^\n]*-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)[a-z]*[^\n]*\s(?:\/(?:\s|$|\*)|~(?:\s|$|\/)|\$HOME|\$\{HOME\}|\/home(?:\s|\/|$)|[a-z]:\\(?:\s|$|\*))/i,
    "recursive delete targeting root or home directory",
  ],
  [
    /\brm\s+[^\n]*-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)[a-z]*[^\n]*\s\/(?:etc|usr|bin|sbin|lib|boot|var|opt|sys|proc|dev|root)(?:\/|\s|$|\*)/i,
    "recursive delete targeting a system directory",
  ],
  [/\brm\s+[^\n]*--no-preserve-root/i, "rm with --no-preserve-root"],
  [/\bmkfs(?:\.[a-z0-9]+)?\b/i, "filesystem format command (mkfs)"],
  [/\bdd\b[^\n]*\bof=\/dev\/(?:sd|nvme|hd|vd|mmcblk|disk)/i, "raw disk write with dd"],
  [/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, "fork bomb"],
  [/\bformat\s+[a-z]:/i, "drive format command"],
  [/\b(?:del|erase)\b[^\n]*\/s[^\n]*[a-z]:\\(?:\s|$|\*)/i, "recursive delete on drive root"],
  [
    /\bRemove-Item\b[^\n]*-Recurse[^\n]*(?:[a-z]:\\|\$HOME|\/)(?:\s|$|\*)/i,
    "PowerShell recursive delete targeting root or home",
  ],
  [/\bchmod\s+-R\s+777\s+\/(?:\s|$)/i, "chmod 777 on filesystem root"],
]

const GIT_GUARD_PATTERNS: Array<[RegExp, string]> = [
  [/\bgit\s+push\b[^\n]*(?:--force(?!-with-lease)\b|(?<!\S)-f\b)/i, "force push rewrites remote history; use --force-with-lease or ask the user"],
  [/\bgit\s+reset\s+--hard\b/i, "git reset --hard discards uncommitted work"],
  [/\bgit\s+clean\b[^\n]*?(?:\s-{1,2}(?:[a-z]*f[a-z]*|force)\b)/i, "git clean -f deletes untracked files"],
]

function block(hookId: string, profile: HookProfile, reason: string): HookDecision {
  return { hookId, profile, reason }
}

export function checkShellCommand(
  command: string,
  profile?: unknown,
  disabled?: unknown,
): HookDecision | null {
  const active = (id: string) => isHookActive(id, profile, disabled)
  const normalized = String(command || "").replace(/\s+/g, " ").trim()
  if (!normalized) return null

  if (active("pre:shell:destructive-guard")) {
    for (const [pattern, message] of CATASTROPHIC_PATTERNS) {
      if (pattern.test(normalized)) return block("pre:shell:destructive-guard", "minimal", message)
    }
  }
  if (active("pre:git:force-guard")) {
    for (const [pattern, message] of GIT_GUARD_PATTERNS) {
      if (pattern.test(normalized)) return block("pre:git:force-guard", "minimal", message)
    }
  }
  if (active("pre:shell:secret-command-guard")) {
    const kinds = findSecretKinds(normalized)
    if (kinds.length > 0) {
      return block(
        "pre:shell:secret-command-guard",
        "standard",
        `command appears to contain a hardcoded secret (${kinds.join(", ")}); use an environment variable or secret manager`,
      )
    }
  }
  if (active("pre:shell:recursive-delete-guard")) {
    const recursive =
      /\brm\s+(?:-[a-z]*r[a-z]*\b|--recursive\b)/i.test(normalized) ||
      /\bRemove-Item\b[^\n]*-Recurse\b/i.test(normalized) ||
      /\b(?:rmdir|rd)\s+\/s\b/i.test(normalized)
    if (recursive) {
      return block("pre:shell:recursive-delete-guard", "strict", "recursive delete commands are blocked in the strict hook profile")
    }
  }
  if (active("pre:shell:privilege-guard")) {
    if (/(?:^|[;&|]\s*)(?:sudo|doas|pkexec)\b/i.test(normalized) || /\brunas\b/i.test(normalized)) {
      return block("pre:shell:privilege-guard", "strict", "privilege escalation commands are blocked in the strict hook profile")
    }
  }
  return null
}

export function checkEditInput(tool: string, input: unknown, profile?: unknown, disabled?: unknown): HookDecision | null {
  const active = (id: string) => isHookActive(id, profile, disabled)
  const paths = extractPaths(input)

  if (active("pre:edit:protect-env")) {
    for (const rawPath of paths) {
      const normalized = rawPath.replace(/\\/g, "/")
      const segments = normalized.split("/").filter(Boolean)
      if (segments.includes(".git")) {
        return block("pre:edit:protect-env", "minimal", `refusing to modify git internals (${rawPath})`)
      }
      const base = segments[segments.length - 1] || ""
      if (/^\.env(?:\..+)?$/i.test(base) && !/^\.env\.(?:example|sample|template)$/i.test(base)) {
        return block("pre:edit:protect-env", "minimal", `refusing to write to ${base}; edit .env files manually or use .env.example`)
      }
      const inOcmVault = segments.includes(".ocm") || normalized.includes("/.config/opencode/ocm/")
      if (inOcmVault && /^secrets(?:\.dpapi)?\.json$/i.test(base)) {
        return block("pre:edit:protect-env", "minimal", `refusing to modify OCM secrets vault file ${base}; use \`ocm secrets add|update|remove\``)
      }
    }
  }

  if (active("pre:edit:config-protection")) {
    for (const rawPath of paths) {
      const base = rawPath.replace(/\\/g, "/").split("/").pop() || ""
      if (
        /^\.eslintrc(?:\.|$)/i.test(base) ||
        /^eslint\.config\./i.test(base) ||
        /^\.prettierrc(?:\.|$)/i.test(base) ||
        /^prettier\.config\./i.test(base) ||
        /^biome\.jsonc?$/i.test(base) ||
        /^ruff\.toml$/i.test(base) ||
        /^\.flake8$/i.test(base) ||
        /^\.stylelintrc(?:\.|$)/i.test(base) ||
        /^stylelint\.config\./i.test(base)
      ) {
        return block(
          "pre:edit:config-protection",
          "strict",
          `refusing to edit linter/formatter config (${base}) in strict mode; fix the code instead or disable pre:edit:config-protection`,
        )
      }
    }
  }

  if (active("pre:edit:secret-write-guard")) {
    if (paths.length > 0 && paths.every((p) => isTestLikePath(p))) return null
    const content = extractWritableContent(input)
    const kinds = findSecretKinds(content)
    if (kinds.length > 0) {
      return block(
        "pre:edit:secret-write-guard",
        "standard",
        `refusing to write a possible hardcoded secret (${kinds.join(", ")}); use environment variables or placeholders`,
      )
    }
  }
  return null
}

export function isNonStandardDocFile(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/")
  if (!/\.(?:md|mdx|txt)$/i.test(normalized)) return false
  const lower = normalized.toLowerCase()
  const base = lower.split("/").pop() || ""
  if (
    /^(?:readme|agents|claude|contributing|changelog|license|licence|security|notice|skill|todo|code_of_conduct)(?:\.(?:md|mdx|txt))?$/i.test(base)
  ) {
    return false
  }
  if (/(^|\/)(?:docs?|skills?|\.opencode)(\/|$)/.test(lower)) return false
  return true
}

export function collectEditWarnings(
  tool: string,
  input: unknown,
  profile?: unknown,
  disabled?: unknown,
): string[] {
  if (!isEditTool(tool)) return []
  if (!isHookActive("pre:edit:doc-file-warning", profile, disabled)) return []
  const warnings: string[] = []
  for (const rawPath of extractPaths(input)) {
    if (isNonStandardDocFile(rawPath)) {
      warnings.push(
        `doc-file-warning: "${rawPath}" is a non-standard documentation file; prefer docs/, skills/, or an existing README/AGENTS file.`,
      )
    }
  }
  return warnings
}

export function collectPostEditWarnings(
  tool: string,
  input: unknown,
  profile?: unknown,
  disabled?: unknown,
): string[] {
  if (!isEditTool(tool)) return []
  if (!isHookActive("post:edit:debug-code-warning", profile, disabled)) return []
  if (extractPaths(input).some((p) => isTestLikePath(p))) return []
  const content = extractWritableContent(input)
  const warnings: string[] = []
  if (/(^|\n)\s*(?:console\.log|debugger)\b/.test(content)) {
    warnings.push("debug-code-warning: written content contains console.log/debugger; remove debug statements before finishing.")
  }
  return warnings
}

export function checkReadBeforeEdit(
  tool: string,
  input: unknown,
  readPaths: Set<string>,
  cwd: string,
  profile?: unknown,
  disabled?: unknown,
): HookDecision | null {
  if (!isEditTool(tool)) return null
  if (!isHookActive("pre:edit:read-before-edit", profile, disabled)) return null
  for (const rawPath of extractPaths(input)) {
    const resolved = path.resolve(cwd, rawPath)
    let exists = false
    try {
      exists = fs.existsSync(resolved) && fs.statSync(resolved).isFile()
    } catch {
      exists = false
    }
    if (exists && !readPaths.has(path.resolve(resolved))) {
      return block(
        "pre:edit:read-before-edit",
        "strict",
        `read "${rawPath}" with the read tool before editing it (strict gateguard; disable with OCM_DISABLED_HOOKS=pre:edit:read-before-edit)`,
      )
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Hookify project-local rules
// ---------------------------------------------------------------------------

export interface HookifyCondition {
  field: string
  operator: string
  pattern: string
}

export interface HookifyRule {
  name: string
  enabled: boolean
  event: string
  action: "warn" | "block"
  pattern?: string
  conditions: HookifyCondition[]
  message: string
  file: string
  regex?: RegExp
}

function stripQuotes(value: string): string {
  const v = value.trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1)
  }
  return v
}

export function parseHookifyRule(text: string, file: string): HookifyRule | null {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/)
  if (!match) return null
  const lines = match[1].split(/\r?\n/)
  const data: Record<string, string> = {}
  const conditions: HookifyCondition[] = []
  let inConditions = false
  let currentCondition: Partial<HookifyCondition> | null = null
  for (const line of lines) {
    if (/^conditions:\s*$/.test(line)) {
      inConditions = true
      continue
    }
    if (inConditions) {
      if (/^\s+-\s*field:\s*(.+)$/.test(line)) {
        if (currentCondition) conditions.push(currentCondition as HookifyCondition)
        currentCondition = { field: stripQuotes(line.replace(/^\s+-\s*field:\s*/, "")) }
        continue
      }
      if (/^\s+operator:\s*(.+)$/.test(line) && currentCondition) {
        currentCondition.operator = stripQuotes(line.replace(/^\s+operator:\s*/, ""))
        continue
      }
      if (/^\s+pattern:\s*(.+)$/.test(line) && currentCondition) {
        currentCondition.pattern = stripQuotes(line.replace(/^\s+pattern:\s*/, ""))
        continue
      }
      if (/^\S/.test(line) && line.trim() !== "") inConditions = false
    }
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (m && !inConditions) data[m[1]] = stripQuotes(m[2])
  }
  if (currentCondition) conditions.push(currentCondition as HookifyCondition)
  const body = text.slice(match[0].length).trim()
  const name = data.name || path.basename(file).replace(/\.md$/i, "")
  const enabled = data.enabled === undefined ? true : !/^false$/i.test(data.enabled)
  const event = (data.event || "all").toLowerCase()
  const action = /^block$/i.test(data.action || "") ? "block" : "warn"
  const pattern = data.pattern
  if (!pattern && conditions.length === 0) return null
  if (conditions.some((c) => !c.field || !c.operator || c.pattern === undefined)) return null
  if (pattern && /(\([^)]*[+*][^)]*\)[+*]|\(\.\*\)\+)/.test(pattern)) return null
  let regex: RegExp | undefined
  if (pattern) {
    try {
      regex = new RegExp(pattern, "i")
    } catch {
      return null
    }
  }
  for (const condition of conditions) {
    if (!(condition.operator === "regex_match" || condition.operator === "contains" || condition.operator === "equals" || condition.operator === "not_contains" || condition.operator === "starts_with" || condition.operator === "ends_with")) {
      return null
    }
    if (condition.operator === "regex_match") {
      try {
        new RegExp(condition.pattern, "i")
      } catch {
        return null
      }
    }
  }
  if (!body) return null
  return { name, enabled, event, action, pattern, conditions, message: body, file, regex }
}

export function loadHookifyRules(root: string): HookifyRule[] {
  const rules: HookifyRule[] = []
  const addDir = (dir: string, filter: (name: string) => boolean) => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (!entry.isFile() || !filter(entry.name)) continue
      const full = path.join(dir, entry.name)
      try {
        if (fs.lstatSync(full).isSymbolicLink()) continue
        if (fs.statSync(full).size > 64 * 1024) continue
        const rule = parseHookifyRule(fs.readFileSync(full, "utf8"), full)
        if (rule && rule.enabled) rules.push(rule)
      } catch {
        // fail open for malformed/unreadable rule files
      }
    }
  }
  addDir(path.join(root, ".opencode", "hookify"), (name) => name.endsWith(".md"))
  addDir(path.join(root, ".ocm", "hookify"), (name) => name.endsWith(".md"))
  addDir(path.join(root, ".claude"), (name) => /^hookify\..*\.local\.md$/i.test(name))
  return rules
}

function conditionMatches(value: string, condition: HookifyCondition): boolean {
  const actual = value || ""
  switch (condition.operator) {
    case "regex_match":
      try {
        return new RegExp(condition.pattern, "i").test(actual)
      } catch {
        return false
      }
    case "contains":
      return actual.toLowerCase().includes(condition.pattern.toLowerCase())
    case "equals":
      return actual === condition.pattern
    case "not_contains":
      return !actual.toLowerCase().includes(condition.pattern.toLowerCase())
    case "starts_with":
      return actual.toLowerCase().startsWith(condition.pattern.toLowerCase())
    case "ends_with":
      return actual.toLowerCase().endsWith(condition.pattern.toLowerCase())
    default:
      return false
  }
}

export function checkHookifyCall(
  tool: string,
  input: unknown,
  rules: HookifyRule[],
  profile?: unknown,
  disabled?: unknown,
): { decision: HookDecision | null; warnings: string[] } {
  const warnings: string[] = []
  if (rules.length === 0 || !isHookActive("project:hookify", profile, disabled)) {
    return { decision: null, warnings }
  }
  let kind: "bash" | "file" | null = null
  let context: Record<string, string> = {}
  if (isShellTool(tool)) {
    kind = "bash"
    context = { command: extractCommand(input) }
  } else if (isEditTool(tool)) {
    kind = "file"
    const paths = extractPaths(input)
    context = {
      file_path: paths.join("\n"),
      path: paths.join("\n"),
      new_text: extractWritableContent(input),
      content: extractWritableContent(input),
      old_text: extractOldContent(input),
    }
  }
  if (!kind) return { decision: null, warnings }
  for (const rule of rules) {
    if (!(rule.event === kind || rule.event === "all")) continue
    let matched = false
    if (rule.conditions.length > 0) {
      matched = rule.conditions.every((condition) => {
        const value = context[condition.field] ?? ""
        return conditionMatches(value, condition)
      })
    } else if (rule.regex) {
      const fields = kind === "bash" ? ["command"] : ["file_path", "new_text", "content"]
      matched = fields.some((field) => rule.regex!.test(context[field] || ""))
    }
    if (!matched) continue
    if (rule.action === "block") {
      return {
        decision: block("project:hookify", normalizeProfile(profile), `blocked by project hookify rule "${rule.name}": ${collapseMessage(rule.message)}`),
        warnings,
      }
    }
    warnings.push(`hookify[${rule.name}]: ${collapseMessage(rule.message)}`)
  }
  return { decision: null, warnings }
}

function collapseMessage(message: string): string {
  return message.replace(/\s+/g, " ").trim().slice(0, 500)
}

export function extractPromptText(prompt: unknown, depth = 0): string {
  if (depth > 6 || prompt === null || prompt === undefined) return ""
  if (typeof prompt === "string") return prompt
  if (Array.isArray(prompt)) return prompt.map((item) => extractPromptText(item, depth + 1)).filter(Boolean).join("\n")
  if (typeof prompt === "object") {
    const obj = prompt as Record<string, unknown>
    const parts: string[] = []
    for (const key of ["text", "content", "command", "prompt"]) {
      if (typeof obj[key] === "string") parts.push(obj[key] as string)
    }
    if (Array.isArray(obj.parts)) parts.push(...obj.parts.map((item) => extractPromptText(item, depth + 1)))
    if (Array.isArray(obj.content)) parts.push(...obj.content.map((item) => extractPromptText(item, depth + 1)))
    return parts.filter(Boolean).join("\n")
  }
  return ""
}

export function checkHookifyPrompt(
  promptText: string,
  rules: HookifyRule[],
  profile?: unknown,
  disabled?: unknown,
): { decision: HookDecision | null; warnings: string[] } {
  const warnings: string[] = []
  if (!rules.length || !promptText) return { decision: null, warnings }
  if (!isHookActive("prompt:hookify", profile, disabled)) return { decision: null, warnings }
  const context: Record<string, string> = { user_prompt: promptText }
  for (const rule of rules) {
    if (!(rule.event === "prompt" || rule.event === "all")) continue
    let matched = false
    if (rule.conditions.length > 0) {
      matched = rule.conditions.every((condition) => conditionMatches(context[condition.field] ?? "", condition))
    } else if (rule.regex) {
      matched = rule.regex.test(promptText)
    }
    if (!matched) continue
    if (rule.action === "block") {
      return {
        decision: block("prompt:hookify", normalizeProfile(profile), `blocked by project hookify rule "${rule.name}": ${collapseMessage(rule.message)}`),
        warnings,
      }
    }
    warnings.push(`hookify[${rule.name}]: ${collapseMessage(rule.message)}`)
  }
  return { decision: null, warnings }
}

export interface FormatterInvocation {
  formatter: "prettier" | "biome"
  command: string
  args: string[]
}

export function resolveFormatterInvocation(
  root: string,
  filePath: string,
  platform: string = process.platform,
): FormatterInvocation | null {
  if (!/\.(?:js|jsx|ts|tsx|mjs|cjs)$/i.test(filePath)) return null
  const target = path.resolve(root, filePath)
  const binExt = platform === "win32" ? ".cmd" : ""
  const has = (name: string) => fs.existsSync(path.join(root, name))
  const localBin = (name: string) => path.join(root, "node_modules", ".bin", `${name}${binExt}`)
  const biomeConfig = ["biome.json", "biome.jsonc"].some((name) => has(name))
  if (biomeConfig && fs.existsSync(localBin("biome"))) {
    return { formatter: "biome", command: localBin("biome"), args: ["format", "--write", target] }
  }
  const prettierConfig =
    has(".prettierrc") ||
    has(".prettierrc.json") ||
    has(".prettierrc.yml") ||
    has(".prettierrc.yaml") ||
    has(".prettierrc.js") ||
    has(".prettierrc.cjs") ||
    has("prettier.config.js") ||
    has("prettier.config.cjs") ||
    has("prettier.config.mjs")
  if (prettierConfig && fs.existsSync(localBin("prettier"))) {
    return { formatter: "prettier", command: localBin("prettier"), args: ["--write", target] }
  }
  return null
}

export interface TypecheckInvocation {
  command: string
  args: string[]
  tsconfig: string
}

export function resolveTypecheckInvocation(
  root: string,
  filePath: string,
  platform: string = process.platform,
): TypecheckInvocation | null {
  if (!/\.(?:ts|tsx|mts|cts)$/i.test(filePath)) return null
  if (filePath.endsWith(".d.ts")) return null
  const binExt = platform === "win32" ? ".cmd" : ""
  const bin = path.join(root, "node_modules", ".bin", `tsc${binExt}`)
  if (!fs.existsSync(bin)) return null
  let dir = path.dirname(path.resolve(root, filePath))
  const stop = path.resolve(root)
  let tsconfig: string | null = null
  while (true) {
    const candidate = path.join(dir, "tsconfig.json")
    if (fs.existsSync(candidate)) {
      tsconfig = candidate
      break
    }
    if (path.resolve(dir) === stop) break
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  if (!tsconfig) return null
  return { command: bin, args: ["--noEmit", "--pretty", "false", "-p", tsconfig], tsconfig }
}

export function filterTypecheckErrors(output: string, filePath: string, maxLines = 6): string[] {
  const normalized = path.resolve(filePath).replace(/\\/g, "/").toLowerCase()
  const base = path.basename(filePath).toLowerCase()
  const matches = []
  for (const line of String(output || "").split(/\r?\n/)) {
    const m = /^(.+?)\(\d+,\d+\): error TS\d+:/.exec(line)
    if (!m) continue
    const file = m[1].replace(/\\/g, "/").toLowerCase()
    if (file === normalized || file.endsWith(`/${normalized}`) || file.endsWith(`/${base}`)) matches.push(line.trim())
    if (matches.length >= maxLines) break
  }
  return matches
}

export interface ContextMonitorInput {
  messageChars: number
  messageCount: number
  threshold?: number
  interval?: number
  lastWarned?: number | null
  mode?: "advisory" | "enforce"
}

export function evaluateContextMonitor(input: ContextMonitorInput): { note: string | null; nextWarned: number | null } {
  const threshold = input.threshold ?? 250_000
  const interval = input.interval ?? 100_000
  const chars = Math.max(0, Number(input.messageChars) || 0)
  const last = input.lastWarned ?? null
  if (chars < threshold) return { note: null, nextWarned: last }
  if (last !== null && chars < last + interval) return { note: null, nextWarned: last }
  const pct = Math.round((chars / threshold) * 100)
  const prefix = input.mode === "enforce" ? "context-gate (enforce)" : "context-monitor"
  const actions =
    input.mode === "enforce"
      ? "Bring the current unit of work to a clean stopping point, save a checkpoint with /save-session (or `ocm sessions save`), and resume in a fresh session."
      : "Consider saving a checkpoint (/save-session or `ocm sessions save`) and compacting context when convenient."
  const note = `${prefix}: session context is large (~${chars} chars / ${input.messageCount} messages, ${pct}% of advisory threshold). ${actions}`
  return { note, nextWarned: chars }
}

export function findLatestSessionCheckpoint(root: string): { id: string; title: string } | null {
  const dir = path.join(root, ".ocm", "sessions")
  let entries: string[]
  try {
    entries = fs
      .readdirSync(dir)
      .filter((name) => name.endsWith(".md"))
      .map((name) => ({ name, mtime: fs.statSync(path.join(dir, name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)
      .map((entry) => entry.name)
  } catch {
    return null
  }
  if (entries.length === 0) return null
  const name = entries[0]
  try {
    const text = fs.readFileSync(path.join(dir, name), "utf8")
    const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    const data: Record<string, string> = {}
    for (const line of (fm?.[1] || "").split(/\r?\n/)) {
      const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
      if (!m) continue
      let value = m[2].trim()
      if (value.startsWith('"') && value.endsWith('"')) {
        try {
          value = JSON.parse(value)
        } catch {
          value = value.slice(1, -1)
        }
      }
      data[m[1]] = value
    }
    return { id: data.id || name.replace(/\.md$/, ""), title: data.title || name.replace(/\.md$/, "") }
  } catch {
    return null
  }
}

export function checkHookifyStop(
  rules: HookifyRule[],
  profile?: unknown,
  disabled?: unknown,
): { warnings: string[]; blocked: boolean } {
  const warnings: string[] = []
  if (!rules.length || !isHookActive("stop:hookify", profile, disabled)) return { warnings, blocked: false }
  let blocked = false
  for (const rule of rules) {
    if (!(rule.event === "stop" || rule.event === "all")) continue
    const stopContext: Record<string, string> = {
      event: "stop",
      stop: "stop",
      session_status: "idle",
      user_prompt: "",
    }
    const matched =
      rule.conditions.length > 0
        ? rule.conditions.every((c) => conditionMatches(stopContext[c.field] ?? "", c))
        : rule.regex
          ? rule.regex.test("stop")
          : false
    if (!matched) continue
    if (rule.action === "block") blocked = true
    warnings.push(`stop-hookify[${rule.name}]: ${collapseMessage(rule.message)}`)
  }
  return { warnings, blocked }
}

export function summarizeObservation(tool: string, input: unknown): string {
  if (isShellTool(tool)) {
    const command = extractCommand(input)
    if (!command) return "(no command)"
    const compact = command.replace(/\s+/g, " ").trim()
    if (findSecretKinds(compact).length > 0) return "[redacted secret command]"
    return compact.slice(0, 220)
  }
  if (isEditTool(tool) || String(tool).toLowerCase() === "read") {
    const paths = extractPaths(input)
    if (paths.length > 0) return paths.slice(0, 6).join(", ").slice(0, 220)
  }
  return String(tool || "tool").slice(0, 80)
}

export function formatObservationLine(input: {
  sessionID: string
  tool: string
  summary: string
  ts?: string
}): string {
  return JSON.stringify({
    ts: input.ts || new Date().toISOString(),
    session: String(input.sessionID || "").slice(0, 80),
    tool: String(input.tool || "").slice(0, 60),
    summary: String(input.summary || "").slice(0, 240),
  })
}

export interface AutoCheckpointStats {
  toolCount: number
  filesEdited: string[]
  reads: string[]
  commands: string[]
}

export function renderAutoSessionCheckpoint(input: {
  sessionID: string
  stats: AutoCheckpointStats
  reason: "idle" | "pre-compact" | string
  now?: string
}): { id: string; title: string; fileName: string; content: string } {
  const nowIso = input.now || new Date().toISOString()
  const safeSession = String(input.sessionID || "unknown").replace(/[^a-zA-Z0-9_-]/g, "").slice(-12) || "unknown"
  const stamp = nowIso.replace(/[-:T]/g, "").slice(0, 14)
  const id = `ses-auto-${safeSession}-${stamp}`
  const title = `Auto session checkpoint (${input.reason === "pre-compact" ? "pre-compact" : "idle"}) ${nowIso.slice(0, 16).replace("T", " ")}`
  const fileName = `auto-${safeSession}.md`
  const edited = input.stats.filesEdited.slice(0, 20)
  const commands = input.stats.commands.slice(-8)
  const lines = [
    "---",
    `id: ${JSON.stringify(id)}`,
    `title: ${JSON.stringify(title)}`,
    `createdAt: ${JSON.stringify(nowIso)}`,
    `tags: "auto,session"`,
    `scope: "project"`,
    `source: "ocm-hooks"`,
    "---",
    "",
    `# ${title}`,
    "",
    `- Reason: ${input.reason}`,
    `- Session: ${input.sessionID || "(unknown)"}`,
    `- Tool calls observed: ${input.stats.toolCount}`,
    `- Files edited: ${edited.length > 0 ? "" : "(none)"}`,
    ...edited.map((f) => `  - \`${f}\``),
    `- Files read: ${input.stats.reads.length}`,
    `- Recent commands: ${commands.length > 0 ? "" : "(none)"}`,
    ...commands.map((c) => `  - \`${String(c).replace(/`/g, "'").slice(0, 180)}\``),
    "",
    "> Auto-generated by ocm-hooks from tool activity only (no conversation text). Use `/save-session` for a richer curated checkpoint.",
    "",
  ]
  return { id, title, fileName, content: lines.join("\n") }
}

export function checkToolCall(tool: string, input: unknown, profile?: unknown, disabled?: unknown): HookDecision | null {
  if (isShellTool(tool)) {
    const command = extractCommand(input)
    if (!command) return null
    return checkShellCommand(command, profile, disabled)
  }
  if (isEditTool(tool)) {
    return checkEditInput(tool, input, profile, disabled)
  }
  return null
}
