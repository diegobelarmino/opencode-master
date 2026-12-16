/**
 * OCM plugin pure helpers for AI-invoked OpenCode slash commands and
 * session-start update checks.
 *
 * Command names follow OpenCode conventions: lowercase, no leading slash in the
 * canonical name, and only letters, digits, hyphens and underscores.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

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

// ---------------------------------------------------------------------------
// OCM self-update check helpers (used by the ocm plugin context hook)
// ---------------------------------------------------------------------------

export const OCM_UPDATE_CHECK_URL = "https://registry.npmjs.org/opencode-master/latest"
export const OCM_UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000
export const OCM_UPDATE_CHECK_TIMEOUT_MS = 1500

export interface OcmUpdateCache {
  latest: string
  checkedAt: number
}

export interface OcmUpdateCheckSettings {
  enabled: boolean
  cacheFile: string
  ttlMs: number
  timeoutMs: number
  registryUrl: string
}

/** Semver-ish numeric comparison: returns 1 when a > b, -1 when a < b, 0 equal. */
export function compareOcmVersions(a: unknown, b: unknown): number {
  const parse = (value: unknown) =>
    String(value ?? "")
      .trim()
      .replace(/^v/i, "")
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0)
  const pa = parse(a)
  const pb = parse(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  return 0
}

export function ocmUpdateCheckSettings(
  env: Record<string, string | undefined> = process.env,
  homeDir: string = os.homedir(),
): OcmUpdateCheckSettings {
  const positiveNumber = (raw: string | undefined, fallback: number): number => {
    const value = Number(raw)
    return Number.isFinite(value) && value > 0 ? value : fallback
  }
  const enabled = env.OCM_UPDATE_CHECK !== "0" && env.OCM_DISABLE_UPDATE_CHECK !== "1"
  const defaultCacheFile = path.join(homeDir, ".config", "opencode", "ocm", "update-check.json")
  return {
    enabled,
    cacheFile: String(env.OCM_UPDATE_CHECK_CACHE || defaultCacheFile),
    ttlMs: positiveNumber(env.OCM_UPDATE_CHECK_TTL_MS, OCM_UPDATE_CHECK_TTL_MS),
    timeoutMs: positiveNumber(env.OCM_UPDATE_CHECK_TIMEOUT_MS, OCM_UPDATE_CHECK_TIMEOUT_MS),
    registryUrl: OCM_UPDATE_CHECK_URL,
  }
}

export function installedOcmVersion(
  projectDir: string,
  homeDir: string = os.homedir(),
): string | null {
  const candidates = [
    projectDir ? path.join(projectDir, ".opencode", ".ocm-manifest.json") : null,
    path.join(homeDir, ".config", "opencode", ".ocm-manifest.json"),
  ].filter((value): value is string => Boolean(value))
  for (const file of [...new Set(candidates)]) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { version?: unknown }
      if (typeof parsed?.version === "string" && /^\d+\.\d+\.\d+/.test(parsed.version.trim())) {
        return parsed.version.trim()
      }
    } catch {
      // ignore missing or invalid manifests and try the next scope
    }
  }
  return null
}

export function readOcmUpdateCache(file: string): OcmUpdateCache | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { latest?: unknown; checkedAt?: unknown }
    if (
      typeof parsed?.latest === "string" &&
      parsed.latest.trim() &&
      typeof parsed.checkedAt === "number" &&
      Number.isFinite(parsed.checkedAt)
    ) {
      return { latest: parsed.latest.trim(), checkedAt: parsed.checkedAt }
    }
  } catch {
    // missing or corrupt cache
  }
  return null
}

export function isOcmUpdateCacheFresh(
  cache: OcmUpdateCache | null,
  now = Date.now(),
  ttlMs = OCM_UPDATE_CHECK_TTL_MS,
): boolean {
  if (!cache) return false
  const age = now - cache.checkedAt
  return Number.isFinite(age) && age >= 0 && age < ttlMs
}

export function writeOcmUpdateCache(file: string, latest: string, now = Date.now()): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `${JSON.stringify({ latest, checkedAt: now }, null, 2)}\n`, "utf8")
  } catch {
    // cache writes are best-effort
  }
}

export function formatOcmUpdateNotice(
  installed: string | null | undefined,
  latest: string | null | undefined,
): string | null {
  const current = String(installed ?? "").trim()
  const next = String(latest ?? "").trim()
  if (!current || !next || compareOcmVersions(next, current) <= 0) return null
  return (
    `OCM update available: installed v${current}, latest v${next}. ` +
    `Tell the user before starting substantial work and offer to update with ` +
    `\`ocm update\` (or \`npx -y opencode-master@${next} update\`); restart OpenCode after updating.`
  )
}

export async function fetchLatestOcmVersion(
  fetchImpl: typeof fetch = globalThis.fetch,
  url = OCM_UPDATE_CHECK_URL,
  timeoutMs = OCM_UPDATE_CHECK_TIMEOUT_MS,
): Promise<string | null> {
  try {
    const res = await fetchImpl(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { version?: unknown }
    if (typeof data?.version === "string" && data.version.trim()) return data.version.trim()
  } catch {
    // network failures are non-fatal; keep the current session uninterrupted
  }
  return null
}
