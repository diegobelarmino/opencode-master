import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export const MEMORY_SCOPES = ["project", "global"]

export function normalizeDataScope(scope) {
  const value = (scope || "project").toLowerCase()
  if (!MEMORY_SCOPES.includes(value)) {
    throw new Error(`Invalid scope "${scope}". Use "project" or "global".`)
  }
  return value
}

export function dataRoot(scope, dir) {
  const normalized = normalizeDataScope(scope)
  if (normalized === "global") {
    return path.join(os.homedir(), ".config", "opencode", "ocm")
  }
  return path.join(path.resolve(dir || process.cwd()), ".ocm")
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

export function slugify(text) {
  const slug = String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return slug || "item"
}

function newId(prefix, title) {
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
  const suffix = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, "0")
  return `${prefix}-${stamp}-${slugify(title)}-${suffix}`
}

export function parseDoc(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/)
  if (!match) return { data: {}, body: text }
  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || /^\s/.test(line)) continue
    const idx = line.indexOf(":")
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    let value = line.slice(idx + 1).trim()
    if (value.startsWith('"') && value.endsWith('"')) {
      try {
        value = JSON.parse(value)
      } catch {
        value = value.slice(1, -1)
      }
    }
    data[key] = value
  }
  return { data, body: text.slice(match[0].length).replace(/^\r?\n/, "") }
}

export function serializeDoc(data, body) {
  const lines = ["---"]
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue
    lines.push(`${key}: ${typeof value === "string" ? JSON.stringify(value) : JSON.stringify(String(value))}`)
  }
  lines.push("---", "")
  return `${lines.join("\n")}\n${String(body || "").replace(/\r\n/g, "\n").trimEnd()}\n`
}

function readEntries(dir) {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => {
      const file = path.join(dir, entry.name)
      const text = fs.readFileSync(file, "utf8")
      const { data, body } = parseDoc(text)
      return { ...data, id: data.id || entry.name.replace(/\.md$/, ""), body, file, text }
    })
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
}

function matchId(entry, id) {
  if (entry.id === id) return true
  if (entry.file && path.basename(entry.file, ".md") === id) return true
  return false
}

// ---------------------------------------------------------------------------
// Memory entries
// ---------------------------------------------------------------------------

export function saveMemory(scope, dir, { title, content, kind = "note", tags = [] }) {
  if (!title || !String(title).trim()) throw new Error("Missing --title for memory entry")
  const body = String(content || "").trim()
  if (!body) throw new Error("Missing memory content (use --content, --file or --stdin)")
  const memoryDir = path.join(dataRoot(scope, dir), "memory")
  ensureDir(memoryDir)
  const now = new Date().toISOString()
  const id = newId("mem", title)
  const data = {
    id,
    title: String(title).trim(),
    kind: String(kind || "note"),
    tags: Array.isArray(tags) ? tags.join(",") : String(tags || ""),
    createdAt: now,
    scope: normalizeDataScope(scope),
    source: "ocm",
  }
  const file = path.join(memoryDir, `${id}.md`)
  fs.writeFileSync(file, serializeDoc(data, body), "utf8")
  return { ...data, body, file }
}

export function listMemories(scope, dir) {
  return readEntries(path.join(dataRoot(scope, dir), "memory"))
}

export function getMemory(scope, dir, id) {
  const entries = listMemories(scope, dir)
  const found = entries.find((entry) => matchId(entry, id))
  return found || null
}

export function removeMemory(scope, dir, id) {
  const entry = getMemory(scope, dir, id)
  if (!entry) return false
  fs.rmSync(entry.file, { force: true })
  return true
}

export function searchMemories(scope, dir, query) {
  const q = String(query || "").trim().toLowerCase()
  const entries = listMemories(scope, dir)
  if (!q) return entries
  const results = []
  for (const entry of entries) {
    const haystack = `${entry.title} ${entry.tags || ""} ${entry.kind || ""} ${entry.body}`.toLowerCase()
    if (!haystack.includes(q)) continue
    const idx = entry.body.toLowerCase().indexOf(q)
    let snippet = entry.body.slice(0, 140).replace(/\s+/g, " ").trim()
    if (idx !== -1) {
      const start = Math.max(0, idx - 60)
      snippet = entry.body.slice(start, start + 160).replace(/\s+/g, " ").trim()
    }
    results.push({ ...entry, snippet })
  }
  return results
}

// ---------------------------------------------------------------------------
// Session checkpoints
// ---------------------------------------------------------------------------

export function saveSession(scope, dir, { title, content, tags = [] }) {
  if (!title || !String(title).trim()) throw new Error("Missing --title for session checkpoint")
  const body = String(content || "").trim()
  if (!body) throw new Error("Missing session content (use --content, --file or --stdin)")
  const sessionsDir = path.join(dataRoot(scope, dir), "sessions")
  ensureDir(sessionsDir)
  const now = new Date().toISOString()
  const id = newId("ses", title)
  const data = {
    id,
    title: String(title).trim(),
    tags: Array.isArray(tags) ? tags.join(",") : String(tags || ""),
    createdAt: now,
    scope: normalizeDataScope(scope),
    source: "ocm",
  }
  const file = path.join(sessionsDir, `${id}.md`)
  fs.writeFileSync(file, serializeDoc(data, body), "utf8")
  return { ...data, body, file }
}

export function listSessions(scope, dir) {
  return readEntries(path.join(dataRoot(scope, dir), "sessions"))
}

export function getSession(scope, dir, idOrLatest) {
  const sessions = listSessions(scope, dir)
  if (sessions.length === 0) return null
  if (!idOrLatest || idOrLatest === "latest") return sessions[0]
  return sessions.find((entry) => matchId(entry, idOrLatest)) || null
}

export function removeSession(scope, dir, id) {
  const entry = getSession(scope, dir, id)
  if (!entry) return false
  fs.rmSync(entry.file, { force: true })
  return true
}

// ---------------------------------------------------------------------------
// Instincts (continuous learning v2 style)
// ---------------------------------------------------------------------------

export function instinctsFile(scope, dir) {
  return path.join(dataRoot(scope, dir), "instincts.json")
}

export function loadInstincts(scope, dir) {
  const file = instinctsFile(scope, dir)
  if (!fs.existsSync(file)) return { version: 1, scope: normalizeDataScope(scope), instincts: [] }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"))
    return {
      version: 1,
      scope: normalizeDataScope(scope),
      instincts: Array.isArray(parsed.instincts) ? parsed.instincts : [],
    }
  } catch (error) {
    throw new Error(`Could not parse ${file}: ${error.message}`)
  }
}

export function saveInstincts(scope, dir, store) {
  const file = instinctsFile(scope, dir)
  ensureDir(path.dirname(file))
  fs.writeFileSync(
    file,
    `${JSON.stringify({ version: 1, scope: normalizeDataScope(scope), instincts: store.instincts || [] }, null, 2)}\n`,
    "utf8",
  )
  return file
}

export function addInstinct(scope, dir, input) {
  const title = String(input.title || "").trim()
  if (!title) throw new Error("Missing instinct title")
  const trigger = String(input.trigger || "").trim()
  const action = String(input.action || "").trim()
  if (!trigger) throw new Error("Missing --trigger (when should this instinct apply?)")
  if (!action) throw new Error("Missing --action (what should the agent do?)")
  let confidence = input.confidence === undefined ? 0.5 : Number(input.confidence)
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    throw new Error("--confidence must be a number between 0 and 1")
  }
  confidence = Math.round(confidence * 100) / 100
  const store = loadInstincts(scope, dir)
  let id = input.id ? slugify(input.id) : slugify(title)
  if (store.instincts.some((i) => i.id === id)) {
    let n = 2
    while (store.instincts.some((i) => i.id === `${id}-${n}`)) n++
    id = `${id}-${n}`
  }
  const now = new Date().toISOString()
  const instinct = {
    id,
    title,
    trigger,
    action,
    confidence,
    domain: String(input.domain || "general").trim() || "general",
    evidence: String(input.evidence || "").trim(),
    scope: normalizeDataScope(scope),
    source: String(input.source || "ocm"),
    uses: 0,
    promoted: false,
    createdAt: now,
    updatedAt: now,
  }
  store.instincts.push(instinct)
  const file = saveInstincts(scope, dir, store)
  return { instinct, file }
}

export function listInstincts(scope, dir) {
  return loadInstincts(scope, dir).instincts
}

export function findInstinct(scope, dir, id) {
  const store = loadInstincts(scope, dir)
  return { store, instinct: store.instincts.find((i) => i.id === id) || null }
}

export function reinforceInstinct(scope, dir, id, delta = 0.05) {
  const { store, instinct } = findInstinct(scope, dir, id)
  if (!instinct) throw new Error(`Instinct "${id}" not found in ${normalizeDataScope(scope)} scope`)
  instinct.confidence = Math.min(0.95, Math.round((Number(instinct.confidence || 0.5) + delta) * 100) / 100)
  instinct.uses = Number(instinct.uses || 0) + 1
  instinct.updatedAt = new Date().toISOString()
  const file = saveInstincts(scope, dir, store)
  return { instinct, file }
}

export function removeInstinct(scope, dir, id) {
  const { store, instinct } = findInstinct(scope, dir, id)
  if (!instinct) return false
  store.instincts = store.instincts.filter((i) => i.id !== id)
  saveInstincts(scope, dir, store)
  return true
}

export function promoteInstinct(dir, id) {
  const projectStore = loadInstincts("project", dir)
  const instinct = projectStore.instincts.find((i) => i.id === id)
  if (!instinct) throw new Error(`Instinct "${id}" not found in project scope`)
  const globalStore = loadInstincts("global", dir)
  if (globalStore.instincts.some((i) => i.id === id)) {
    throw new Error(`Instinct "${id}" already exists in global scope`)
  }
  const now = new Date().toISOString()
  globalStore.instincts.push({
    ...instinct,
    scope: "global",
    promoted: true,
    promotedFrom: "project",
    updatedAt: now,
  })
  const file = saveInstincts("global", dir, globalStore)
  return { instinct: { ...instinct, scope: "global", promoted: true }, file }
}

export function exportInstincts(scope, dir) {
  const store = loadInstincts(scope, dir)
  return { version: 1, exportedAt: new Date().toISOString(), scope: normalizeDataScope(scope), instincts: store.instincts }
}

export function importInstincts(scope, dir, data) {
  const incoming = Array.isArray(data) ? data : Array.isArray(data?.instincts) ? data.instincts : null
  if (!incoming) throw new Error("Import file must be a JSON array or an object with an instincts array")
  const store = loadInstincts(scope, dir)
  let added = 0
  let updated = 0
  const now = new Date().toISOString()
  for (const raw of incoming) {
    if (!raw || typeof raw !== "object" || !raw.title || !raw.trigger || !raw.action) continue
    const id = String(raw.id || slugify(raw.title))
    const record = {
      id,
      title: String(raw.title),
      trigger: String(raw.trigger),
      action: String(raw.action),
      confidence: Number.isFinite(Number(raw.confidence)) ? Math.min(1, Math.max(0, Number(raw.confidence))) : 0.5,
      domain: String(raw.domain || "general"),
      evidence: String(raw.evidence || ""),
      scope: normalizeDataScope(scope),
      source: "ocm-import",
      uses: Number(raw.uses || 0),
      promoted: Boolean(raw.promoted),
      createdAt: raw.createdAt || now,
      updatedAt: now,
    }
    const existing = store.instincts.findIndex((i) => i.id === id)
    if (existing !== -1) {
      store.instincts[existing] = record
      updated++
    } else {
      store.instincts.push(record)
      added++
    }
  }
  const file = saveInstincts(scope, dir, store)
  return { added, updated, total: store.instincts.length, file }
}

export function evolveInstincts(dir) {
  const project = loadInstincts("project", dir)
  const global = loadInstincts("global", dir)
  const merged = [...project.instincts, ...global.instincts.map((i) => ({ ...i, scope: "global" }))]
  const clusters = new Map()
  for (const instinct of merged) {
    const domain = instinct.domain || "general"
    if (!clusters.has(domain)) clusters.set(domain, [])
    clusters.get(domain).push(instinct)
  }
  return [...clusters.entries()]
    .map(([domain, items]) => {
      const sorted = [...items].sort((a, b) => Number(b.confidence || 0) - Number(a.confidence || 0))
      const avg = items.reduce((sum, i) => sum + Number(i.confidence || 0), 0) / items.length
      return {
        domain,
        count: items.length,
        averageConfidence: Math.round(avg * 100) / 100,
        top: sorted.slice(0, 5).map((i) => ({ id: i.id, title: i.title, confidence: i.confidence, scope: i.scope })),
        suggestedSkill: `learned-${slugify(domain)}`,
      }
    })
    .sort((a, b) => b.count - a.count)
}

// ---------------------------------------------------------------------------
// Tool observations + instinct suggestions (continuous learning v2 bridge)
// ---------------------------------------------------------------------------

export function observationsFile(dir) {
  return path.join(dataRoot("project", dir), "observations.jsonl")
}

export function readObservations(dir, maxLines = 5000) {
  const file = observationsFile(dir)
  if (!fs.existsSync(file)) return []
  try {
    const lines = fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .slice(-Math.max(1, maxLines))
    const rows = []
    for (const line of lines) {
      try {
        const row = JSON.parse(line)
        if (row && typeof row === "object") rows.push(row)
      } catch {
        // ignore malformed observation lines
      }
    }
    return rows
  } catch {
    return []
  }
}

function classifyObservedCommand(command) {
  const text = String(command || "").trim()
  const compact = text.replace(/\s+/g, " ")
  const lower = compact.toLowerCase()
  if (/^(?:npm (?:run )?test|pnpm (?:run )?test|yarn (?:run )?test|npx (?:vitest|jest)|vitest|jest|pytest|go test|cargo test|dotnet test)\b/.test(lower)) {
    return {
      id: "run-tests-after-changes",
      title: "Run tests after changes",
      trigger: "after editing code in this project",
      action: `run \`${compact.slice(0, 140)}\` and fix failures before reporting completion`,
      domain: "testing",
    }
  }
  if (/^(?:npm run typecheck|pnpm typecheck|tsc\b|npx tsc\b|mypy\b|cargo check|go vet)\b/.test(lower)) {
    return {
      id: "typecheck-after-edits",
      title: "Typecheck edited code",
      trigger: "after editing TypeScript or typed source files",
      action: `run \`${compact.slice(0, 140)}\` and resolve new diagnostics in touched files`,
      domain: "testing",
    }
  }
  if (/^(?:npm run lint|pnpm lint|eslint\b|ruff\b|biome (?:check|lint)|golangci-lint)\b/.test(lower)) {
    return {
      id: "lint-after-edits",
      title: "Lint edited code",
      trigger: "after editing source files",
      action: `run \`${compact.slice(0, 140)}\` and fix lint errors introduced by the change`,
      domain: "code-quality",
    }
  }
  if (/^(?:npm run build|pnpm build|yarn build|tsc -b|cargo build|go build|dotnet build|mvn (?:package|verify)|gradle build)\b/.test(lower)) {
    return {
      id: "build-after-changes",
      title: "Verify the build after changes",
      trigger: "after changing build-relevant source or config",
      action: `run \`${compact.slice(0, 140)}\` and fix build failures before reporting completion`,
      domain: "workflow",
    }
  }
  if (/^git (?:status|diff|log)\b/.test(lower)) {
    return {
      id: "inspect-git-state",
      title: "Inspect git state before reporting",
      trigger: "before reporting changes or committing",
      action: `check \`${compact.slice(0, 140)}\` so the report reflects the real working tree`,
      domain: "workflow",
    }
  }
  return null
}

export function suggestInstincts(dir, options = {}) {
  const minCount = Math.max(1, Number.parseInt(options.minCount, 10) || 2)
  const limit = Math.max(1, Math.min(50, Number.parseInt(options.limit, 10) || 10))
  const observations = readObservations(dir)
  const commandCounts = new Map()
  const editCounts = new Map()
  for (const row of observations) {
    const tool = String(row.tool || "").toLowerCase()
    const summary = String(row.summary || "").trim()
    if (!summary) continue
    if (tool === "bash" || tool === "shell" || tool === "powershell" || tool === "cmd" || tool === "terminal") {
      const key = summary.slice(0, 180)
      commandCounts.set(key, (commandCounts.get(key) || 0) + 1)
    } else if (tool === "edit" || tool === "write" || tool === "multiedit" || tool === "apply_patch" || tool === "patch") {
      const first = summary.split(",")[0].trim()
      if (first) editCounts.set(first, (editCounts.get(first) || 0) + 1)
    }
  }

  const existing = [
    ...listInstincts("project", dir),
    ...listInstincts("global", dir),
  ]
  const existingIds = new Set(existing.map((instinct) => instinct.id))
  const existingTitles = new Set(existing.map((instinct) => String(instinct.title || "").toLowerCase()))

  const candidates = new Map()
  const addCandidate = (candidate, count, command) => {
    const previous = candidates.get(candidate.id)
    if (previous) {
      previous.count += count
      previous.evidence = `observed ${previous.count}x in tool observations (e.g. \`${command}\`)`
      previous.confidence = Math.min(0.85, Math.round((0.5 + previous.count * 0.05) * 100) / 100)
      return
    }
    candidates.set(candidate.id, {
      ...candidate,
      count,
      confidence: Math.min(0.85, Math.round((0.5 + count * 0.05) * 100) / 100),
      evidence: `observed ${count}x in tool observations (e.g. \`${command}\`)`,
    })
  }

  for (const [command, count] of [...commandCounts.entries()].sort((a, b) => b[1] - a[1])) {
    if (count < minCount) continue
    const classified = classifyObservedCommand(command)
    if (classified) {
      addCandidate(classified, count, command)
      continue
    }
    const prefix = command.split(/\s+/).slice(0, 3).join(" ")
    const id = `frequent-${slugify(prefix)}`
    addCandidate(
      {
        id,
        title: `Frequent command: ${prefix}`.slice(0, 80),
        trigger: `when working on tasks that repeatedly need \`${prefix}\``,
        action: `consider running \`${command.slice(0, 140)}\` and check its result before concluding`,
        domain: "workflow",
      },
      count,
      command,
    )
  }

  for (const [filePath, count] of [...editCounts.entries()].sort((a, b) => b[1] - a[1])) {
    if (count < Math.max(3, minCount + 1)) continue
    const directory = path.posix.dirname(String(filePath).replace(/\\/g, "/"))
    if (!directory || directory === "." || directory === "/") continue
    const isTest = /(^|\/)(tests?|__tests__|spec)\//i.test(`${directory}/`) || /\.(?:test|spec)\.[a-z]+$/i.test(filePath)
    if (isTest) continue
    const id = `frequent-edits-${slugify(directory)}`
    addCandidate(
      {
        id,
        title: `Frequently edited area: ${directory}`.slice(0, 80),
        trigger: `when changing files under \`${directory}\``,
        action: `run relevant tests and review recent decisions in \`${directory}\` before finalizing changes`,
        domain: "workflow",
      },
      count,
      filePath,
    )
  }

  const suggestions = [...candidates.values()]
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .map((candidate) => ({
      ...candidate,
      existing: existingIds.has(candidate.id) || existingTitles.has(candidate.title.toLowerCase()),
    }))
    .slice(0, limit)
  return {
    observations: observations.length,
    minCount,
    suggestions,
  }
}

export function applyInstinctSuggestions(scope, dir, suggestions) {
  const existing = [
    ...listInstincts("project", dir),
    ...listInstincts("global", dir),
  ]
  const existingIds = new Set(existing.map((instinct) => instinct.id))
  const existingPairs = new Set(
    existing.map((instinct) => `${String(instinct.title || "").toLowerCase()}::${String(instinct.action || "").toLowerCase()}`),
  )
  const applied = []
  let skipped = 0
  for (const suggestion of suggestions || []) {
    const pair = `${String(suggestion.title || "").toLowerCase()}::${String(suggestion.action || "").toLowerCase()}`
    if (existingIds.has(suggestion.id) || existingPairs.has(pair)) {
      skipped++
      continue
    }
    const result = addInstinct(scope, dir, {
      id: suggestion.id,
      title: suggestion.title,
      trigger: suggestion.trigger,
      action: suggestion.action,
      confidence: suggestion.confidence,
      domain: suggestion.domain,
      evidence: suggestion.evidence,
      source: "observations",
    })
    existingIds.add(result.instinct.id)
    existingPairs.add(pair)
    applied.push(result.instinct)
  }
  return { applied, skipped }
}
