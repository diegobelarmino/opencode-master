/**
 * OCM plugin pure helpers for AI-invoked OpenCode slash commands.
 *
 * Command names follow OpenCode conventions: lowercase, no leading slash in the
 * canonical name, and only letters, digits, hyphens and underscores.
 */

export interface CommandRow {
  name: string
  description?: string
}

export interface CommandAgentRequest {
  callerAgent: string
  callerReadOnly: boolean
  commandAgent?: string
}

export interface CommandRequestInput {
  requested?: string
  arguments?: string
  commands: CommandRow[]
  callerAgent: string
  callerReadOnly: boolean
  commandAgentFor?: (name: string) => string | undefined
}

export type CommandRequestResult =
  | { kind: "list"; content: string }
  | { kind: "invoke"; name: string; text: string; content: string }
  | { kind: "error"; content: string }

export const MAX_COMMAND_ARGUMENTS = 8000
export const MAX_ECHOED_ARGUMENTS = 200
const MAX_AVAILABLE_COMMANDS = 40

function unquoteScalar(value: unknown): string {
  if (typeof value !== "string") return ""
  let text = value.trim()
  if (
    text.length >= 2 &&
    ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))
  ) {
    text = text.slice(1, -1).trim()
  }
  return text.toLowerCase()
}

function firstFrontmatter(content: string): string | undefined {
  if (typeof content !== "string") return undefined
  const normalized = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content
  const match = normalized.match(/^---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?---(?:[ \t]*(?:\r?\n|$))/)
  return match ? match[1] : undefined
}

function normalizeAgentId(value: unknown): string {
  if (typeof value !== "string") return ""
  let text = value.trim()
  if (
    text.length >= 2 &&
    ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))
  ) {
    text = text.slice(1, -1).trim()
  }
  return text.toLowerCase()
}

export function normalizeCommandName(input: unknown): string | null {
  if (typeof input !== "string") return null
  let value = input.trim()
  if (!value) return null
  // Accept `/name`, `//name` and whitespace around the slash form.
  value = value.replace(/^\/+/, "").trim()
  if (!value) return null
  value = value.toLowerCase()
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(value)) return null
  return value
}

export function formatCommandCatalog(commands: Array<{ name: string; description?: string }>): string {
  const rows = (commands || [])
    .filter((command) => command && typeof command.name === "string" && command.name.trim().length > 0)
    .map((command) => ({
      name: command.name.trim().replace(/^\/+/, ""),
      description: typeof command.description === "string" ? command.description.trim() : "",
    }))
    .filter((command) => command.name.length > 0)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

  const lines = [`# OpenCode commands (${rows.length})`, ""]
  if (rows.length === 0) {
    lines.push("(no commands available)")
  } else {
    for (const row of rows) {
      lines.push(row.description ? `- /${row.name} — ${row.description}` : `- /${row.name}`)
    }
  }
  return lines.join("\n")
}

export function resolveCommandName(
  requested: unknown,
  commands: Array<{ name: string; description?: string }>,
): string | null {
  const normalized = normalizeCommandName(requested)
  if (!normalized) return null
  for (const command of commands || []) {
    if (!command || typeof command.name !== "string") continue
    const candidate = command.name.trim().replace(/^\/+/, "").toLowerCase()
    if (candidate === normalized) return command.name.trim().replace(/^\/+/, "")
  }
  return null
}

export function parseCommandAgent(content: string): string | undefined {
  const frontmatter = firstFrontmatter(content)
  if (frontmatter === undefined) return undefined
  for (const line of frontmatter.split(/\r?\n/)) {
    if (!line || /^\s/.test(line)) continue
    const match = line.match(/^agent[ \t]*:[ \t]*(.*)$/i)
    if (!match) continue
    let value = match[1].trim()
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1).trim()
    }
    return value ? value.toLowerCase() : undefined
  }
  return undefined
}

function parsePermissionFragment(fragment: string, item: Record<string, string>): void {
  const colon = fragment.indexOf(":")
  if (colon === -1) return
  const key = fragment.slice(0, colon).trim().replace(/^-+/, "").trim().toLowerCase()
  if (!key) return
  item[key] = unquoteScalar(fragment.slice(colon + 1))
}

function parsePermissionText(text: string, item: Record<string, string>): void {
  const cleaned = text.trim().replace(/^\{/, "").replace(/\}$/, "")
  const parts = cleaned.includes(",") ? cleaned.split(",") : [cleaned]
  for (const part of parts) parsePermissionFragment(part, item)
}

export function deniesEditFromFrontmatter(content: string): boolean {
  const frontmatter = firstFrontmatter(content)
  if (frontmatter === undefined) return false
  const items: Array<Record<string, string>> = []
  let inPermissions = false
  let current: Record<string, string> | null = null

  const flush = () => {
    if (current && Object.keys(current).length > 0) items.push(current)
    current = null
  }

  for (const rawLine of frontmatter.split(/\r?\n/)) {
    const line = rawLine.replace(/\t/g, "  ")
    if (!line.trim()) continue
    const indented = /^\s/.test(line)
    const listItem = /^\s*-\s/.test(line)
    if (!indented && !listItem) {
      flush()
      inPermissions = /^permissions[ \t]*:[ \t]*$/i.test(line.trim())
      continue
    }
    if (!inPermissions) continue
    const trimmed = line.trim()
    if (trimmed.startsWith("-")) {
      flush()
      current = {}
      const rest = trimmed.replace(/^-\s*/, "")
      if (rest) parsePermissionText(rest, current)
    } else if (current) {
      parsePermissionText(trimmed, current)
    }
  }
  flush()

  return items.some(
    (item) =>
      unquoteScalar(item.action) === "edit" &&
      unquoteScalar(item.resource) === "*" &&
      unquoteScalar(item.effect) === "deny",
  )
}

export function canInvokeSlashCommand(input: CommandAgentRequest): boolean {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false
  if (!input.callerReadOnly) return true
  const caller = normalizeAgentId(input.callerAgent)
  const target = normalizeAgentId(input.commandAgent)
  return Boolean(caller) && Boolean(target) && caller === target
}

export function formatCommandQueued(name: string, args?: string): string {
  const cleanName = name.replace(/^\/+/, "")
  const text = typeof args === "string" ? args.trim() : ""
  let echoed = text.slice(0, MAX_ECHOED_ARGUMENTS)
  if (text.length > MAX_ECHOED_ARGUMENTS) {
    echoed += `... (truncated, ${text.length} chars total)`
  }
  const suffix = echoed ? ` with arguments: ${echoed}` : ""
  return (
    `Queued OpenCode slash command /${cleanName}${suffix}. ` +
    "It will be processed as queued session input on this session (not a shell command)."
  )
}

function formatAvailableCommands(commands: Array<{ name: string; description?: string }>): string {
  const names = (Array.isArray(commands) ? commands : [])
    .filter((command) => command && typeof command.name === "string" && command.name.trim().length > 0)
    .map((command) => `/${command.name.trim().replace(/^\/+/, "")}`)
  const unique = Array.from(new Set(names)).sort()
  if (unique.length === 0) return "(none)"
  const shown = unique.slice(0, MAX_AVAILABLE_COMMANDS)
  const extra = unique.length - shown.length
  return shown.join(", ") + (extra > 0 ? `, ... (+${extra} more)` : "")
}

export function evaluateCommandRequest(input: CommandRequestInput): CommandRequestResult {
  const commands = Array.isArray(input?.commands) ? input.commands : []
  const requested = input?.requested

  if (requested === undefined || requested === null || (typeof requested === "string" && requested.trim() === "")) {
    return { kind: "list", content: formatCommandCatalog(commands) }
  }

  const rawRequested = typeof requested === "string" ? requested : String(requested)
  const normalized = normalizeCommandName(requested)
  if (!normalized) {
    return {
      kind: "error",
      content:
        `Invalid command name "${rawRequested.slice(0, 80)}". ` +
        "Use lowercase letters, digits, hyphens or underscores, e.g. `/plan`.",
    }
  }

  const match = resolveCommandName(normalized, commands)
  if (!match) {
    return {
      kind: "error",
      content: `Command /${normalized} was not found. Available commands: ${formatAvailableCommands(commands)}`,
    }
  }

  let text = ""
  if (input.arguments !== undefined) {
    if (typeof input.arguments !== "string") {
      return { kind: "error", content: "Command `arguments` must be a string." }
    }
    text = input.arguments
  }
  if (text.length > MAX_COMMAND_ARGUMENTS) {
    return {
      kind: "error",
      content:
        `Command arguments exceed the maximum length of ${MAX_COMMAND_ARGUMENTS} characters ` +
        `(got ${text.length}).`,
    }
  }

  const callerAgent = typeof input.callerAgent === "string" ? input.callerAgent.trim() : ""
  const commandAgent =
    typeof input.commandAgentFor === "function" ? input.commandAgentFor(match) : undefined
  const allowed = canInvokeSlashCommand({
    callerAgent,
    callerReadOnly: input.callerReadOnly,
    commandAgent,
  })
  if (!allowed) {
    const caller = callerAgent || "unknown"
    const target = typeof commandAgent === "string" && commandAgent.trim() ? commandAgent.trim() : "unknown"
    return {
      kind: "error",
      content:
        `Read-only agent "${caller}" cannot invoke /${normalized} targeting "${target}"; ` +
        `use the shell tool with approval or a command targeting ${caller}.`,
    }
  }

  return {
    kind: "invoke",
    name: match,
    text,
    content: formatCommandQueued(match, text),
  }
}
