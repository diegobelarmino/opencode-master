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

    const limit = Math.min(100, Math.max(1, Number.parseInt(options.limit, 10) || 10))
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
          `MAX(${pick("time_updated", "0")}) AS lastUpdated ` +
          `FROM "${table}"`,
      )
      .get()

    const topAgents = db
      .prepare(
        `SELECT COALESCE(${pick("agent", "''")}, '(none)') AS agent, COUNT(*) AS count, ` +
          `SUM(${pick("cost", "0")}) AS cost FROM "${table}" GROUP BY agent ORDER BY count DESC LIMIT 5`,
      )
      .all()
      .map((row) => ({ agent: String(row.agent || "(none)"), count: Number(row.count || 0), cost: Number(row.cost || 0) }))

    return {
      available: true,
      db: dbPath,
      table,
      reason: null,
      query: query || null,
      sessions,
      stats: {
        sessionCount: Number(aggregate.count || 0),
        rootCount: Number(aggregate.roots || 0),
        cost: Math.round(Number(aggregate.cost || 0) * 10000) / 10000,
        tokens: {
          input: Number(aggregate.tokensInput || 0),
          output: Number(aggregate.tokensOutput || 0),
          reasoning: Number(aggregate.tokensReasoning || 0),
          cacheRead: Number(aggregate.tokensCacheRead || 0),
        },
        lastUpdatedAt: toIso(aggregate.lastUpdated),
        topAgents,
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

export function formatOpenCodeDbReport(report) {
  if (!report.available) {
    return `OpenCode sessions: unavailable — ${report.reason}`
  }
  const lines = []
  const s = report.stats
  lines.push(`OpenCode sessions database: ${report.db} (table ${report.table})`)
  lines.push(
    `  ${s.sessionCount} session(s), ${s.rootCount} root, cost $${s.cost} | tokens: in ${compactNumber(s.tokens.input)}, out ${compactNumber(s.tokens.output)}, reasoning ${compactNumber(s.tokens.reasoning)}, cache read ${compactNumber(s.tokens.cacheRead)}`,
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
      `    ${session.updatedAt || "(no date)"}${agent}${model}${msgs} | cost $${session.cost} | tokens ${compactNumber(session.tokens.input)} in / ${compactNumber(session.tokens.output)} out${session.directory ? ` | ${session.directory}` : ""}`,
    )
  }
  return lines.join("\n")
}
