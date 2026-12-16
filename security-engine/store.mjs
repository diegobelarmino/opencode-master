/**
 * Local storage primitives for the MultiDive Security engine.
 *
 * Everything is plain JSON / JSONL on disk (no database, no Docker).
 * - JSON writes are atomic (temp file + fsync + rename) with a `.bak` copy.
 * - JSONL appends are single-line writes; reads tolerate corrupt trailing lines.
 * - IDs used in paths are strictly validated (no traversal).
 */
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"

export const SCHEMA_VERSION = 1

export class SecurityEngineError extends Error {
  constructor(message, code = "SECURITY_ENGINE_ERROR", details = undefined) {
    super(message)
    this.name = this.constructor.name
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export class EngineError extends SecurityEngineError {}
export class ValidationError extends SecurityEngineError {
  constructor(message, details = undefined) {
    super(message, "VALIDATION_ERROR", details)
  }
}
export class ScopeError extends SecurityEngineError {
  constructor(message, details = undefined) {
    super(message, "SCOPE_DENIED", details)
  }
}
export class BudgetExceededError extends SecurityEngineError {
  constructor(message, details = undefined) {
    super(message, "BUDGET_EXCEEDED", details)
  }
}
export class ApprovalRequiredError extends SecurityEngineError {
  constructor(message, details = undefined) {
    super(message, "APPROVAL_REQUIRED", details)
  }
}

export const DEFAULT_CONFIG = Object.freeze({
  schemaVersion: SCHEMA_VERSION,
  defaultBudgets: {
    maxTokens: 200000,
    maxTurns: 200,
    maxToolCalls: 200,
    maxRequests: 500,
    maxRequestsPerIntent: 50,
    maxBytes: 16 * 1024 * 1024,
    maxRuntimeMs: 2 * 60 * 60 * 1000,
  },
  approvalPolicy: "ask",
  trafficBodyCapBytes: 256 * 1024,
  evidenceBodyCapBytes: 256 * 1024,
  maxIntents: 500,
  intentLeaseMs: 15 * 60 * 1000,
  maxStatementLength: 4000,
  maxPreviewBytes: 2048,
  workerRoles: ["recon", "code", "web", "validation"],
})

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/

/**
 * Validate an identifier that may be used as a path segment.
 * Rejects empty values, traversal, separators and unusual characters.
 */
export function sanitizeId(value, label = "id") {
  if (typeof value !== "string") {
    throw new ValidationError(`${label} must be a non-empty string`)
  }
  const trimmed = value.trim()
  if (!trimmed) throw new ValidationError(`${label} must be a non-empty string`)
  if (
    trimmed.includes("..") ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0") ||
    !ID_RE.test(trimmed)
  ) {
    throw new ValidationError(
      `Invalid ${label}: only letters, digits, dot, underscore and hyphen are allowed (no path traversal)`,
    )
  }
  return trimmed
}

export function newId(prefix, randomBytes = 4) {
  const stamp = Date.now().toString(36)
  const rand = crypto.randomBytes(randomBytes).toString("hex")
  return `${prefix}-${stamp}-${rand}`
}

export function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex")
}

export function nowIso() {
  return new Date().toISOString()
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  try {
    fs.chmodSync(dir, 0o700)
  } catch {
    // Best-effort: Windows and some filesystems ignore POSIX modes.
  }
  return dir
}

function restrictFileMode(file) {
  try {
    fs.chmodSync(file, 0o600)
  } catch {
    // Best-effort: Windows and some filesystems ignore POSIX modes.
  }
}

/**
 * Cross-process advisory lock using exclusive lock-file creation (`wx`).
 *
 * - Creates `<lockPath>` with PID/timestamp metadata.
 * - Retries using a synchronous sleep (`Atomics.wait`) so it also works from
 *   sync code paths.
 * - Removes stale lock files older than `staleMs`.
 * - Releases the lock in every path (including rejected promises).
 * - Returns the callback result (or a Promise that resolves/rejects after the
 *   lock has been released).
 */
const activeAsyncLocks = new Map()

function acquireAndRunFileLock(lockPath, fn, { timeoutMs = 5000, staleMs = 30000 } = {}) {
  const dir = path.dirname(lockPath)
  ensureDir(dir)
  const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0)
  let fd
  const sleepBuffer = new Int32Array(new SharedArrayBuffer(4))
  const sleep = (ms) => {
    const wait = Math.max(1, Math.floor(ms))
    try {
      Atomics.wait(sleepBuffer, 0, 0, wait)
    } catch {
      // Fall back to a bounded busy wait if Atomics.wait is unavailable.
      const end = Date.now() + wait
      while (Date.now() < end) {
        // busy wait
      }
    }
  }
  let acquired = false
  let lastError = null
  while (!acquired) {
    try {
      fd = fs.openSync(lockPath, "wx", 0o600)
      try {
        fs.writeSync(fd, JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }))
        try {
          fs.fsyncSync(fd)
        } catch {
          // best-effort
        }
      } finally {
        try {
          fs.closeSync(fd)
        } catch {
          // ignore
        }
        fd = undefined
      }
      restrictFileMode(lockPath)
      acquired = true
      break
    } catch (error) {
      lastError = error
      if (error && error.code === "EEXIST") {
        try {
          const stat = fs.statSync(lockPath)
          if (Date.now() - stat.mtimeMs > staleMs) {
            try {
              fs.unlinkSync(lockPath)
            } catch {
              // Another process may have removed/replaced it.
            }
            continue
          }
        } catch (statError) {
          if (statError && statError.code === "ENOENT") continue
        }
        if (Date.now() >= deadline) {
          throw new EngineError(
            `Timed out after ${timeoutMs}ms waiting for lock ${lockPath}`,
            "LOCK_TIMEOUT",
            { lockPath, timeoutMs },
          )
        }
        const remaining = Math.max(1, deadline - Date.now())
        sleep(Math.min(25, remaining))
        continue
      }
      throw new EngineError(
        `Failed to acquire lock ${lockPath}: ${error instanceof Error ? error.message : String(error)}`,
        "LOCK_FAILED",
      )
    }
  }
  let released = false
  const release = () => {
    if (released) return
    released = true
    try {
      fs.unlinkSync(lockPath)
    } catch {
      // Lock already gone; nothing else to do.
    }
  }
  let result
  try {
    result = fn()
  } catch (error) {
    release()
    throw error
  }
  if (result && typeof result.then === "function") {
    return Promise.resolve(result).finally(release)
  }
  release()
  return result
}

export function withFileLock(lockPath, fn, options = {}) {
  if (typeof lockPath !== "string" || !lockPath.trim()) {
    throw new ValidationError("lockPath must be a non-empty string")
  }
  if (typeof fn !== "function") {
    throw new ValidationError("withFileLock requires a callback function")
  }
  const opts = options && typeof options === "object" ? options : {}
  const timeoutMs = opts.timeoutMs === undefined ? 5000 : opts.timeoutMs
  const staleMs = opts.staleMs === undefined ? 30000 : opts.staleMs
  const active = activeAsyncLocks.get(lockPath)
  if (active) {
    const run = () => acquireAndRunFileLock(lockPath, fn, { timeoutMs, staleMs })
    const queued = active.then(run, run)
    const settled = queued.then(
      () => undefined,
      () => undefined,
    )
    activeAsyncLocks.set(lockPath, settled)
    settled.then(() => {
      if (activeAsyncLocks.get(lockPath) === settled) activeAsyncLocks.delete(lockPath)
    })
    return queued
  }
  const result = acquireAndRunFileLock(lockPath, fn, { timeoutMs, staleMs })
  if (result && typeof result.then === "function") {
    const settled = result.then(
      () => undefined,
      () => undefined,
    )
    activeAsyncLocks.set(lockPath, settled)
    settled.then(() => {
      if (activeAsyncLocks.get(lockPath) === settled) activeAsyncLocks.delete(lockPath)
    })
  }
  return result
}

function atomicWriteBuffer(file, buffer, { backup = false } = {}) {
  ensureDir(path.dirname(file))
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`
  let fd
  try {
    fd = fs.openSync(tmp, "w", 0o600)
    fs.writeSync(fd, buffer)
    try {
      fs.fsyncSync(fd)
    } catch {
      // fsync is best-effort on platforms/filesystems that do not support it.
    }
    fs.closeSync(fd)
    fd = undefined
    if (backup) {
      try {
        if (fs.existsSync(file) && fs.statSync(file).isFile()) {
          fs.copyFileSync(file, `${file}.bak`)
        }
      } catch {
        // Backup is best-effort; the atomic rename still protects the target.
      }
    }
    fs.renameSync(tmp, file)
    restrictFileMode(file)
  } catch (error) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd)
      } catch {
        // ignore close failure
      }
    }
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
    } catch {
      // ignore cleanup failure
    }
    throw new EngineError(
      `Failed to write ${file}: ${error instanceof Error ? error.message : String(error)}`,
      "STORAGE_WRITE_FAILED",
    )
  }
}

export function writeJsonAtomic(file, value, { backup = true } = {}) {
  const text = `${JSON.stringify(value, null, 2)}\n`
  atomicWriteBuffer(file, Buffer.from(text, "utf8"), { backup })
}

function tryParseJsonFile(file) {
  try {
    const raw = fs.readFileSync(file, "utf8")
    return { ok: true, value: JSON.parse(raw) }
  } catch (error) {
    return { ok: false, error }
  }
}

/**
 * Read JSON with `.bak` recovery. Missing files return `fallback` when provided.
 */
export function writeTextAtomic(file, text, { backup = true } = {}) {
  atomicWriteBuffer(file, Buffer.from(String(text ?? ""), "utf8"), { backup })
}

export function readJsonFile(file, { fallback, tryBackup = true, label = path.basename(file) } = {}) {
  const hasFallback = fallback !== undefined
  if (fs.existsSync(file)) {
    const parsed = tryParseJsonFile(file)
    if (parsed.ok) return parsed.value
    if (tryBackup) {
      const bak = `${file}.bak`
      if (fs.existsSync(bak)) {
        const recovered = tryParseJsonFile(bak)
        if (recovered.ok) return recovered.value
      }
    }
    if (hasFallback) return fallback
    throw new EngineError(
      `Corrupt ${label}: ${parsed.error instanceof Error ? parsed.error.message : String(parsed.error)}`,
      "STORAGE_CORRUPT",
    )
  }
  if (tryBackup) {
    const bak = `${file}.bak`
    if (fs.existsSync(bak)) {
      const recovered = tryParseJsonFile(bak)
      if (recovered.ok) return recovered.value
    }
  }
  if (hasFallback) return fallback
  throw new EngineError(`Missing ${label}: ${file}`, "STORAGE_MISSING")
}

/**
 * Tolerant JSONL reader. Skips corrupt lines (e.g. truncated trailing write)
 * and reports how many were skipped.
 */
export function readJsonl(file, { tolerant = true } = {}) {
  if (!fs.existsSync(file)) return { items: [], corrupt: 0, corruptLines: [] }
  let text
  try {
    text = fs.readFileSync(file, "utf8")
  } catch (error) {
    throw new EngineError(
      `Failed to read ${file}: ${error instanceof Error ? error.message : String(error)}`,
      "STORAGE_READ_FAILED",
    )
  }
  const items = []
  const corruptLines = []
  let corrupt = 0
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    try {
      const parsed = JSON.parse(line)
      if (parsed && typeof parsed === "object") items.push(parsed)
      else {
        corrupt++
        if (corruptLines.length < 5) corruptLines.push(i + 1)
      }
    } catch {
      corrupt++
      if (corruptLines.length < 5) corruptLines.push(i + 1)
      if (!tolerant) {
        throw new EngineError(`Corrupt JSONL at ${file}:${i + 1}`, "STORAGE_CORRUPT")
      }
    }
  }
  return { items, corrupt, corruptLines }
}

export function readJsonlItems(file) {
  return readJsonl(file).items
}

export function withSchema(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return record
  if (record.schemaVersion !== undefined) return record
  return { schemaVersion: SCHEMA_VERSION, ...record }
}

export function appendJsonl(file, record) {
  ensureDir(path.dirname(file))
  const line = `${JSON.stringify(withSchema(record))}\n`
  let fd
  try {
    fd = fs.openSync(file, "a")
    fs.writeSync(fd, line, null, "utf8")
    try {
      fs.fsyncSync(fd)
    } catch {
      // best-effort fsync
    }
  } catch (error) {
    throw new EngineError(
      `Failed to append ${file}: ${error instanceof Error ? error.message : String(error)}`,
      "STORAGE_WRITE_FAILED",
    )
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd)
      } catch {
        // ignore
      }
    }
  }
  restrictFileMode(file)
}

export function writeJsonlAtomic(file, records, { backup = true } = {}) {
  const lines = records.map((record) => JSON.stringify(withSchema(record)))
  const text = lines.length ? `${lines.join("\n")}\n` : ""
  atomicWriteBuffer(file, Buffer.from(text, "utf8"), { backup })
}

/** Reduce append-only records to the latest version per `key` field. */
export function latestById(items, key = "id") {
  const map = new Map()
  for (const item of items) {
    if (!item || typeof item !== "object") continue
    const id = item[key]
    if (id === undefined || id === null) continue
    map.set(String(id), item)
  }
  return [...map.values()]
}

/**
 * Write a content-addressed blob under `<dir>/<sha256>.bin`.
 * Existing blobs with the same hash are reused.
 */
export function writeBlob(dir, content) {
  ensureDir(dir)
  const buffer = Buffer.isBuffer(content)
    ? content
    : content instanceof Uint8Array
      ? Buffer.from(content)
      : Buffer.from(String(content ?? ""), "utf8")
  const hash = sha256(buffer)
  const file = path.join(dir, `${hash}.bin`)
  if (!fs.existsSync(file)) {
    atomicWriteBuffer(file, buffer, { backup: false })
  }
  restrictFileMode(file)
  return { hash, size: buffer.length, file, relativeRef: `blobs/${hash}.bin` }
}

export function readBlobText(dir, relativeRef, { maxBytes = 256 * 1024 } = {}) {
  if (typeof relativeRef !== "string" || !/^blobs\/[a-f0-9]{64}\.bin$/.test(relativeRef)) {
    throw new ValidationError("Invalid blob reference")
  }
  const file = path.join(dir, relativeRef)
  try {
    const stat = fs.statSync(file)
    if (stat.size <= maxBytes) return fs.readFileSync(file, "utf8")
    const fd = fs.openSync(file, "r")
    try {
      const buf = Buffer.alloc(maxBytes)
      const read = fs.readSync(fd, buf, 0, maxBytes, 0)
      return buf.subarray(0, read).toString("utf8")
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return null
  }
}

export function blobExists(dir, relativeRef) {
  if (typeof relativeRef !== "string" || !/^blobs\/[a-f0-9]{64}\.bin$/.test(relativeRef)) return false
  try {
    return fs.statSync(path.join(dir, relativeRef)).isFile()
  } catch {
    return false
  }
}

export function resolveDataDir(options = {}) {
  const env = options.env || process.env
  const configured = options.dataDir || env.MULTIDIVE_DATA_DIR || env.OCM_SECURITY_DATA_DIR
  if (configured !== undefined && configured !== null && String(configured).trim()) {
    return path.resolve(String(configured).trim())
  }
  return path.resolve(process.cwd(), "multidive-data", "security")
}

export function storePaths(dataDir) {
  const root = path.resolve(dataDir)
  return {
    root,
    configDir: path.join(root, "config"),
    configFile: path.join(root, "config", "engine.json"),
    assetsDir: path.join(root, "assets"),
    assetsFile: path.join(root, "assets", "assets.jsonl"),
    projectsDir: path.join(root, "projects"),
    auditsDir: path.join(root, "audits"),
  }
}

export function projectDir(paths, projectId) {
  const id = sanitizeId(projectId, "projectId")
  return path.join(paths.projectsDir, id)
}

export function projectFile(paths, projectId) {
  return path.join(projectDir(paths, projectId), "project.json")
}

export function auditDir(paths, auditId) {
  const id = sanitizeId(auditId, "auditId")
  return path.join(paths.auditsDir, id)
}

export function auditPaths(paths, auditId) {
  const dir = auditDir(paths, auditId)
  return {
    dir,
    auditFile: path.join(dir, "audit.json"),
    graphFile: path.join(dir, "exploration-graph.jsonl"),
    intentsFile: path.join(dir, "intents.jsonl"),
    eventsFile: path.join(dir, "events.jsonl"),
    workersDir: path.join(dir, "workers"),
    trafficDir: path.join(dir, "traffic"),
    trafficFile: path.join(dir, "traffic", "traffic.jsonl"),
    trafficBlobsDir: path.join(dir, "traffic", "blobs"),
    evidenceDir: path.join(dir, "evidence"),
    evidenceFile: path.join(dir, "evidence", "evidence.jsonl"),
    evidenceBlobsDir: path.join(dir, "evidence", "blobs"),
    findingsDir: path.join(dir, "findings"),
    findingsFile: path.join(dir, "findings", "findings.jsonl"),
    reportFile: path.join(dir, "report.md"),
    reportJsonFile: path.join(dir, "report.json"),
  }
}

export function ensureAuditDirs(paths, auditId) {
  const ap = auditPaths(paths, auditId)
  ensureDir(ap.dir)
  ensureDir(ap.workersDir)
  ensureDir(ap.trafficDir)
  ensureDir(ap.trafficBlobsDir)
  ensureDir(ap.evidenceDir)
  ensureDir(ap.evidenceBlobsDir)
  ensureDir(ap.findingsDir)
  return ap
}

function asPositiveNumber(value, label, { allowZero = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) {
    throw new ValidationError(`${label} must be a ${allowZero ? "non-negative" : "positive"} number`)
  }
  return value
}

export function normalizeConfigPatch(current, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    throw new ValidationError("config must be an object")
  }
  const next = {
    ...current,
    defaultBudgets: { ...current.defaultBudgets },
    workerRoles: Array.isArray(current.workerRoles) ? [...current.workerRoles] : [...DEFAULT_CONFIG.workerRoles],
  }
  if (patch.defaultBudgets !== undefined) {
    if (!patch.defaultBudgets || typeof patch.defaultBudgets !== "object" || Array.isArray(patch.defaultBudgets)) {
      throw new ValidationError("config.defaultBudgets must be an object")
    }
    for (const key of Object.keys(DEFAULT_CONFIG.defaultBudgets)) {
      if (patch.defaultBudgets[key] === undefined) continue
      const allowZero = !["maxRuntimeMs"].includes(key)
      next.defaultBudgets[key] = asPositiveNumber(
        patch.defaultBudgets[key],
        `defaultBudgets.${key}`,
        { allowZero },
      )
    }
  }
  if (patch.approvalPolicy !== undefined) {
    if (!["allow", "ask", "deny"].includes(patch.approvalPolicy)) {
      throw new ValidationError('config.approvalPolicy must be "allow", "ask" or "deny"')
    }
    next.approvalPolicy = patch.approvalPolicy
  }
  for (const key of ["trafficBodyCapBytes", "evidenceBodyCapBytes", "maxIntents", "intentLeaseMs", "maxStatementLength", "maxPreviewBytes"]) {
    if (patch[key] === undefined) continue
    next[key] = Math.floor(asPositiveNumber(patch[key], `config.${key}`))
  }
  if (patch.workerRoles !== undefined) {
    if (!Array.isArray(patch.workerRoles) || patch.workerRoles.some((r) => typeof r !== "string" || !r.trim())) {
      throw new ValidationError("config.workerRoles must be an array of non-empty strings")
    }
    next.workerRoles = [...new Set(patch.workerRoles.map((r) => r.trim()))]
  }
  next.schemaVersion = SCHEMA_VERSION
  return next
}

export function mergeConfig(base, incoming) {
  const safeBase = mergeWithDefaults(base)
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return safeBase
  try {
    return normalizeConfigPatch(safeBase, incoming)
  } catch {
    return safeBase
  }
}

export function mergeWithDefaults(config) {
  const input = config && typeof config === "object" && !Array.isArray(config) ? config : {}
  const budgets = { ...DEFAULT_CONFIG.defaultBudgets }
  if (input.defaultBudgets && typeof input.defaultBudgets === "object") {
    for (const key of Object.keys(budgets)) {
      const v = input.defaultBudgets[key]
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) budgets[key] = v
    }
  }
  const out = {
    schemaVersion: SCHEMA_VERSION,
    defaultBudgets: budgets,
    approvalPolicy: ["allow", "ask", "deny"].includes(input.approvalPolicy)
      ? input.approvalPolicy
      : DEFAULT_CONFIG.approvalPolicy,
    trafficBodyCapBytes: positiveOr(input.trafficBodyCapBytes, DEFAULT_CONFIG.trafficBodyCapBytes),
    evidenceBodyCapBytes: positiveOr(input.evidenceBodyCapBytes, DEFAULT_CONFIG.evidenceBodyCapBytes),
    maxIntents: positiveOr(input.maxIntents, DEFAULT_CONFIG.maxIntents),
    intentLeaseMs: positiveOr(input.intentLeaseMs, DEFAULT_CONFIG.intentLeaseMs),
    maxStatementLength: positiveOr(input.maxStatementLength, DEFAULT_CONFIG.maxStatementLength),
    maxPreviewBytes: positiveOr(input.maxPreviewBytes, DEFAULT_CONFIG.maxPreviewBytes),
    workerRoles: Array.isArray(input.workerRoles) && input.workerRoles.length
      ? [...new Set(input.workerRoles.filter((r) => typeof r === "string" && r.trim()).map((r) => r.trim()))]
      : [...DEFAULT_CONFIG.workerRoles],
  }
  return out
}

function positiveOr(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback
}

export function loadConfigFile(paths) {
  ensureDir(paths.configDir)
  if (!fs.existsSync(paths.configFile) && !fs.existsSync(`${paths.configFile}.bak`)) {
    try {
      writeJsonAtomic(paths.configFile, mergeWithDefaults(DEFAULT_CONFIG), { backup: false })
    } catch {
      // If the config directory is read-only we still run with defaults in memory.
    }
  }
  const raw = readJsonFile(paths.configFile, { fallback: DEFAULT_CONFIG, label: "engine config" })
  return mergeWithDefaults(raw)
}

export function requireNonEmptyString(value, label, { maxLength = 10000 } = {}) {
  if (typeof value !== "string" || !value.trim()) {
    throw new ValidationError(`${label} must be a non-empty string`)
  }
  const trimmed = value.trim()
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${label} exceeds maximum length of ${maxLength}`)
  }
  return trimmed
}

export function optionalString(value, label, { maxLength = 10000 } = {}) {
  if (value === undefined || value === null) return undefined
  if (typeof value !== "string") throw new ValidationError(`${label} must be a string`)
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${label} exceeds maximum length of ${maxLength}`)
  }
  return trimmed
}

export function optionalStringArray(value, label, { maxItems = 100 } = {}) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new ValidationError(`${label} must be an array of strings`)
  if (value.length > maxItems) throw new ValidationError(`${label} has too many entries (max ${maxItems})`)
  const out = []
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) {
      throw new ValidationError(`${label} entries must be non-empty strings`)
    }
    out.push(item.trim())
  }
  return out
}

export function normalizeConfidence(value, fallback = 0.5) {
  if (value === undefined || value === null) return fallback
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new ValidationError("confidence must be a number between 0 and 1")
  }
  return value
}

export function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

export function truncateBytes(text, maxBytes) {
  const buf = Buffer.from(String(text ?? ""), "utf8")
  if (buf.length <= maxBytes) {
    return { text: buf.toString("utf8"), truncated: false, size: buf.length }
  }
  const cut = buf.subarray(0, maxBytes).toString("utf8")
  return { text: cut, truncated: true, size: buf.length }
}

export function limitForDisplay(text, limit = 500) {
  const str = String(text ?? "")
  if (str.length <= limit) return str
  return `${str.slice(0, limit)}…`
}
