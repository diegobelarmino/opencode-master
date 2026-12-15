/**
 * OCM hooks — pure guardrail logic adapted from ECC's highest-value hooks for
 * OpenCode 2's tool.execute.before hook. No shell execution here: fast, local,
 * deterministic checks only.
 */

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
