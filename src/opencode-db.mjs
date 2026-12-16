import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export function candidateDbPaths(home = os.homedir(), env = process.env) {
  const list = []
  if (env.OPENCODE_DB) list.push(env.OPENCODE_DB)
  list.push(
    path.join(home, ".local", "share", "opencode", "opencode.db"),
    path.join(home, ".config", "opencode", "opencode.db"),
  )
  if (env.XDG_DATA_HOME) list.push(path.join(env.XDG_DATA_HOME, "opencode", "opencode.db"))
  if (env.LOCALAPPDATA) list.push(path.join(env.LOCALAPPDATA, "opencode", "opencode.db"))
  if (env.APPDATA) list.push(path.join(env.APPDATA, "opencode", "opencode.db"))
  return [...new Set(list)]
}

export function resolveOpenCodeDb(dbPath, env = process.env, home = os.homedir()) {
  const exists = (candidate) => {
    try {
      return fs.existsSync(candidate) && fs.statSync(candidate).isFile()
    } catch {
      return false
    }
  }
  if (dbPath) {
    const resolved = path.resolve(String(dbPath))
    return exists(resolved) ? resolved : null
  }
  return candidateDbPaths(home, env).find(exists) || null
}

function parseModel(raw) {
  if (!raw) return null
  if (typeof raw === "object") return raw
  try {
    const parsed = JSON.parse(String(raw))
    if (parsed && typeof parsed === "object") {
      const provider = parsed.providerID || parsed.provider || ""
      const id = parsed.id || parsed.modelID || parsed.model || ""
      if (id) return { provider, id, label: provider ? `${provider}/${id}` : String(id) }
    }
  } catch {
    // plain string model id
  }
  return { provider: "", id: String(raw), label: String(raw) }
}

function toIso(ms) {
  const value = Number(ms)
  if (!Number.isFinite(value) || value <= 0) return null
  return new Date(value).toISOString()
}

function round4(value) {
  return Math.round(Number(value || 0) * 10000) / 10000
}

function summarizeTokens({ input, output, reasoning, cacheRead, cacheWrite }) {
  const tokens = {
    input: Number(input || 0),
    output: Number(output || 0),
    reasoning: Number(reasoning || 0),
    cacheRead: Number(cacheRead || 0),
    cacheWrite: Number(cacheWrite || 0),
  }
  const totalTokens = tokens.input + tokens.output + tokens.reasoning + tokens.cacheRead + tokens.cacheWrite
  const cacheDenominator = tokens.input + tokens.cacheRead + tokens.cacheWrite
  return {
    tokens,
    totalTokens,
    cacheHitRate: cacheDenominator > 0 ? round4(tokens.cacheRead / cacheDenominator) : 0,
  }
}

function accumulateGroup(map, name, row) {
  const current =
    map.get(name) || { name, count: 0, cost: 0, input: 0, output: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0 }
  current.count += Number(row.count || 0)
  current.cost += Number(row.cost || 0)
  current.input += Number(row.tokensInput || 0)
  current.output += Number(row.tokensOutput || 0)
  current.reasoning += Number(row.tokensReasoning || 0)
  current.cacheRead += Number(row.tokensCacheRead || 0)
  current.cacheWrite += Number(row.tokensCacheWrite || 0)
  map.set(name, current)
}

function finalizeGroupMap(map, keyName) {
  return [...map.values()]
    .map((group) => {
      const summary = summarizeTokens({
        input: group.input,
        output: group.output,
        reasoning: group.reasoning,
        cacheRead: group.cacheRead,
        cacheWrite: group.cacheWrite,
      })
      return {
        [keyName]: group.name,
        count: group.count,
        cost: round4(group.cost),
        tokens: summary.tokens,
        totalTokens: summary.totalTokens,
        cacheHitRate: summary.cacheHitRate,
      }
    })
    .sort((a, b) => b.totalTokens - a.totalTokens || b.count - a.count || String(a[keyName]).localeCompare(String(b[keyName])))
}

function tableExists(db, name) {
  try {
    return Boolean(
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
    )
  } catch {
    return false
  }
}

export async function inspectOpenCodeSessions(options = {}) {
  const dbPath = resolveOpenCodeDb(options.dbPath, options.env, options.home)
  if (!dbPath) {
    return {
      available: false,
      db: options.dbPath ? path.resolve(String(options.dbPath)) : null,
      candidates: candidateDbPaths(options.home, options.env),
      reason: options.dbPath
        ? `OpenCode database not found at ${path.resolve(String(options.dbPath))}`
        : "OpenCode database not found (looked for ~/.local/share/opencode/opencode.db; set OPENCODE_DB or --db)",
      sessions: [],
      stats: null,
    }
  }

  let DatabaseSync
  try {
    ;({ DatabaseSync } = await import("node:sqlite"))
  } catch (error) {
    return {
      available: false,
      db: dbPath,
      candidates: [dbPath],
      reason: `node:sqlite is not available in this Node.js runtime (${error.message}); Node 22.5+ is required`,
      sessions: [],
      stats: null,
    }
  }

  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    const table = tableExists(db, "session_v2")
      ? "session_v2"
      : tableExists(db, "session")
        ? "session"
        : null
    if (!table) {
      return {
        available: false,
        db: dbPath,
        candidates: [dbPath],
        reason: "The OpenCode database has no session table",
        sessions: [],
        stats: null,
      }
    }

    const columns = new Set(
      db
        .prepare(`PRAGMA table_info("${table}")`)
        .all()
        .map((column) => column.name),
    )
    const pick = (name, fallback = "NULL") => (columns.has(name) ? `"${name}"` : fallback)

    const includeSessions = options.includeSessions !== false
    const limit = includeSessions ? Math.min(100, Math.max(1, Number.parseInt(options.limit, 10) || 10)) : 0
    const query = String(options.query || "").trim()
    const columnsSql = [
      "id",
      "title",
      pick("parent_id"),
      pick("directory"),
      pick("agent"),
      pick("model"),
      pick("cost", "0"),
      pick("tokens_input", "0"),
      pick("tokens_output", "0"),
      pick("tokens_reasoning", "0"),
      pick("tokens_cache_read", "0"),
      pick("tokens_cache_write", "0"),
      pick("time_created", "0"),
      pick("time_updated", "0"),
    ].join(", ")

    let where = ""
    const params = []
    if (query) {
      const like = `%${query.replace(/[%_]/g, "\\$&")}%`
      where = `WHERE CAST(id AS TEXT) LIKE ? ESCAPE '\\' OR CAST(${pick("title", "''")} AS TEXT) LIKE ? ESCAPE '\\' OR CAST(${pick("directory", "''")} AS TEXT) LIKE ? ESCAPE '\\'`
      params.push(like, like, like)
    }
    const orderColumn = columns.has("time_updated") ? "time_updated" : "rowid"
    const rawRows = db
      .prepare(
        `SELECT ${columnsSql} FROM "${table}" ${where} ORDER BY ${orderColumn} DESC LIMIT ${limit}`,
      )
      .all(...params)

    const hasMessages = tableExists(db, "session_message")
    const messageCountStmt = hasMessages
      ? db.prepare("SELECT COUNT(*) AS count FROM session_message WHERE session_id = ?")
      : null

    const sessions = rawRows.map((row) => {
      const model = parseModel(row.model)
      let messageCount = null
      if (messageCountStmt) {
        try {
          messageCount = Number(messageCountStmt.get(row.id)?.count || 0)
        } catch {
          messageCount = null
        }
      }
      return {
        id: String(row.id),
        title: row.title ? String(row.title) : "(untitled)",
        parentID: row.parent_id || null,
        directory: row.directory || null,
        agent: row.agent || null,
        model,
        cost: Number(row.cost || 0),
        tokens: {
          input: Number(row.tokens_input || 0),
          output: Number(row.tokens_output || 0),
          reasoning: Number(row.tokens_reasoning || 0),
          cacheRead: Number(row.tokens_cache_read || 0),
          cacheWrite: Number(row.tokens_cache_write || 0),
        },
        messageCount,
        createdAt: toIso(row.time_created),
        updatedAt: toIso(row.time_updated),
      }
    })

    const aggregate = db
      .prepare(
        `SELECT COUNT(*) AS count, ` +
          `SUM(CASE WHEN ${pick("parent_id")} IS NULL THEN 1 ELSE 0 END) AS roots, ` +
          `SUM(${pick("cost", "0")}) AS cost, ` +
          `SUM(${pick("tokens_input", "0")}) AS tokensInput, ` +
          `SUM(${pick("tokens_output", "0")}) AS tokensOutput, ` +
          `SUM(${pick("tokens_reasoning", "0")}) AS tokensReasoning, ` +
          `SUM(${pick("tokens_cache_read", "0")}) AS tokensCacheRead, ` +
          `SUM(${pick("tokens_cache_write", "0")}) AS tokensCacheWrite, ` +
          `MAX(${pick("time_updated", "0")}) AS lastUpdated ` +
          `FROM "${table}"`,
      )
      .get()

    const groupColumns =
      `COUNT(*) AS count, ` +
      `SUM(${pick("cost", "0")}) AS cost, ` +
      `SUM(${pick("tokens_input", "0")}) AS tokensInput, ` +
      `SUM(${pick("tokens_output", "0")}) AS tokensOutput, ` +
      `SUM(${pick("tokens_reasoning", "0")}) AS tokensReasoning, ` +
      `SUM(${pick("tokens_cache_read", "0")}) AS tokensCacheRead, ` +
      `SUM(${pick("tokens_cache_write", "0")}) AS tokensCacheWrite`

    const agentMap = new Map()
    for (const row of db
      .prepare(
        `SELECT COALESCE(${pick("agent", "''")}, '') AS groupKey, ${groupColumns} FROM "${table}" GROUP BY ${pick("agent", "''")}`,
      )
      .all()) {
      accumulateGroup(agentMap, String(row.groupKey || "(none)"), row)
    }
    const modelMap = new Map()
    for (const row of db
      .prepare(
        `SELECT ${pick("model", "''")} AS groupKey, ${groupColumns} FROM "${table}" GROUP BY ${pick("model", "''")}`,
      )
      .all()) {
      const label = parseModel(row.groupKey)?.label || "(none)"
      accumulateGroup(modelMap, label, row)
    }

    const byAgent = finalizeGroupMap(agentMap, "agent")
    const byModel = finalizeGroupMap(modelMap, "model")
    const topAgents = [...byAgent]
      .sort((a, b) => b.count - a.count || a.agent.localeCompare(b.agent))
      .slice(0, 5)
      .map((row) => ({ agent: row.agent, count: row.count, cost: row.cost }))
    const aggregateSummary = summarizeTokens({
      input: aggregate.tokensInput,
      output: aggregate.tokensOutput,
      reasoning: aggregate.tokensReasoning,
      cacheRead: aggregate.tokensCacheRead,
      cacheWrite: aggregate.tokensCacheWrite,
    })
    const sessionCount = Number(aggregate.count || 0)
    const rootCount = Number(aggregate.roots || 0)

    return {
      available: true,
      db: dbPath,
      table,
      reason: null,
      query: query || null,
      sessions,
      stats: {
        sessionCount,
        rootCount,
        childCount: Math.max(0, sessionCount - rootCount),
        cost: round4(aggregate.cost),
        tokens: aggregateSummary.tokens,
        totalTokens: aggregateSummary.totalTokens,
        cacheHitRate: aggregateSummary.cacheHitRate,
        lastUpdatedAt: toIso(aggregate.lastUpdated),
        topAgents,
        byAgent,
        byModel,
      },
    }
  } finally {
    try {
      db.close()
    } catch {
      // ignore close errors
    }
  }
}

function compactNumber(value) {
  const n = Number(value || 0)
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

function formatPercent(rate) {
  return `${(Number(rate || 0) * 100).toFixed(1)}%`
}

export function formatOpenCodeDbReport(report) {
  if (!report.available) {
    return `OpenCode sessions: unavailable — ${report.reason}`
  }
  const lines = []
  const s = report.stats
  lines.push(`OpenCode sessions database: ${report.db} (table ${report.table})`)
  lines.push(
    `  ${s.sessionCount} session(s), ${s.rootCount} root, cost $${s.cost} | tokens: in ${compactNumber(s.tokens.input)}, out ${compactNumber(s.tokens.output)}, reasoning ${compactNumber(s.tokens.reasoning)}, cache read ${compactNumber(s.tokens.cacheRead)}, cache write ${compactNumber(s.tokens.cacheWrite)} | total ${compactNumber(s.totalTokens)} | cache hit ${formatPercent(s.cacheHitRate)}`,
  )
  if (s.topAgents.length > 0) {
    lines.push(`  top agents: ${s.topAgents.map((a) => `${a.agent} (${a.count})`).join(", ")}`)
  }
  if (report.sessions.length === 0) {
    lines.push("  (no sessions matched)")
    return lines.join("\n")
  }
  lines.push("")
  for (const session of report.sessions) {
    const model = session.model?.label ? ` | ${session.model.label}` : ""
    const agent = session.agent ? ` | agent ${session.agent}` : ""
    const msgs = session.messageCount !== null ? ` | ${session.messageCount} messages` : ""
    lines.push(`  ${session.id}`)
    lines.push(`    ${session.title}`)
    lines.push(
      `    ${session.updatedAt || "(no date)"}${agent}${model}${msgs} | cost $${session.cost} | tokens ${compactNumber(session.tokens.input)} in / ${compactNumber(session.tokens.output)} out | cache read ${compactNumber(session.tokens.cacheRead)} / write ${compactNumber(session.tokens.cacheWrite)}${session.directory ? ` | ${session.directory}` : ""}`,
    )
  }
  return lines.join("\n")
}

function formatGroupSection(title, rows, keyName) {
  const lines = []
  if (!rows || rows.length === 0) {
    lines.push(`  ${title}: (none)`)
    return lines
  }
  lines.push(`  ${title} (${rows.length}):`)
  for (const row of rows.slice(0, 10)) {
    lines.push(
      `    - ${row[keyName]}: ${row.count} session(s) | total ${compactNumber(row.totalTokens)} | in ${compactNumber(row.tokens.input)}, out ${compactNumber(row.tokens.output)}, reasoning ${compactNumber(row.tokens.reasoning)}, cache read ${compactNumber(row.tokens.cacheRead)}, cache write ${compactNumber(row.tokens.cacheWrite)} | cache hit ${formatPercent(row.cacheHitRate)} | cost $${row.cost}`,
    )
  }
  if (rows.length > 10) lines.push(`    ... and ${rows.length - 10} more`)
  return lines
}

export function formatOpenCodeStatsReport(report) {
  if (!report.available) {
    return `OpenCode sessions stats: unavailable — ${report.reason}`
  }
  const s = report.stats
  const lines = []
  lines.push(`OpenCode sessions stats: ${report.db} (table ${report.table})`)
  lines.push(
    `  sessions: ${s.sessionCount} total (${s.rootCount} root, ${s.childCount} child) | last update: ${s.lastUpdatedAt || "(none)"}`,
  )
  lines.push(`  cost: $${s.cost}`)
  lines.push(
    `  tokens: total ${compactNumber(s.totalTokens)} | input ${compactNumber(s.tokens.input)}, output ${compactNumber(s.tokens.output)}, reasoning ${compactNumber(s.tokens.reasoning)}, cache read ${compactNumber(s.tokens.cacheRead)}, cache write ${compactNumber(s.tokens.cacheWrite)}`,
  )
  lines.push(
    `  cache hit rate: ${formatPercent(s.cacheHitRate)} (cacheRead / (input + cacheRead + cacheWrite))`,
  )
  lines.push("")
  lines.push(...formatGroupSection("by agent", s.byAgent, "agent"))
  lines.push(...formatGroupSection("by model", s.byModel, "model"))
  return lines.join("\n")
}
