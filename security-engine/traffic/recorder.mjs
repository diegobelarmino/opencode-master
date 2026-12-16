/**
 * Traffic recording with redaction, body caps, hashes and content-addressed
 * blobs.
 */
import {
  appendJsonl,
  latestById,
  readJsonl,
  writeBlob,
  readBlobText,
  sha256,
  nowIso,
  newId,
  truncateBytes,
  readJsonlItems,
  ValidationError,
  ScopeError,
  EngineError,
} from "../store.mjs"
import { checkScopeDecision } from "../permissions/scope.mjs"
import { consumeBudget } from "../execution/budgets.mjs"
import { findIntent } from "../execution/queue.mjs"

const SENSITIVE_HEADER_RE = /(^|-)(auth|authorization|proxy-authorization|cookie|set-cookie|token|secret|api-?key|apikey|session|csrf|xsrf|jwt|credential|password|private-key)/i
const SENSITIVE_KEY_RE = /(^|_)(pass(word|wd)?|pwd|token|access_token|refresh_token|id_token|secret|client_secret|api_key|apikey|key|private_key|authorization|proxy_authorization|cookie|set_cookie|session|sessionid|sid|otp|auth|signature|sig|credential|credentials|jwt|bearer|credit_card|card_number|cvv|ssn|password_hash)($|_)/
const SENSITIVE_KEY_CONTAINS_RE = /(token|secret|password|passwd|credential)/

export const REDACTED = "[REDACTED]"

function normalizeKeyName(name) {
  return String(name ?? "")
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[-\s.]/g, "_")
    .toLowerCase()
}

export function isSensitiveKey(name) {
  const normalized = normalizeKeyName(name)
  if (!normalized) return false
  if (SENSITIVE_KEY_RE.test(normalized)) return true
  if (SENSITIVE_KEY_CONTAINS_RE.test(normalized)) return true
  return false
}

function getHeader(headers, name) {
  if (!headers || typeof headers !== "object") return undefined
  const wanted = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (String(key).toLowerCase() === wanted) return Array.isArray(value) ? value[0] : value
  }
  return undefined
}

export function redactHeaders(headers) {
  const redactedNames = []
  if (headers === undefined || headers === null) return { headers: {}, redactedNames }
  if (typeof headers !== "object") throw new ValidationError("headers must be an object")
  const out = {}
  let count = 0
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue
    if (++count > 200) throw new ValidationError("too many headers")
    const key = String(name).trim()
    if (!key) continue
    if (SENSITIVE_HEADER_RE.test(key) || isSensitiveKey(key)) {
      redactedNames.push(key)
      out[key] = REDACTED
    } else if (Array.isArray(value)) {
      out[key] = value.map((v) => redactSensitiveText(String(v)))
    } else {
      out[key] = redactSensitiveText(String(value))
    }
  }
  return { headers: out, redactedNames }
}

export function redactUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(String(rawUrl))
  } catch {
    return { url: redactSensitiveText(String(rawUrl)), redactedParams: [], userinfoRedacted: false, fragmentRedacted: false }
  }
  const redactedParams = []
  const hadUserinfo = Boolean(parsed.username || parsed.password)
  let base = `${parsed.protocol}//`
  if (hadUserinfo) base += `${REDACTED}@`
  base += parsed.host + (parsed.pathname || "/")
  let query = ""
  if (parsed.search && parsed.search.length > 1) {
    const pairs = parsed.search.slice(1).split("&").map((pair) => {
      if (!pair) return pair
      const eq = pair.indexOf("=")
      const rawKey = eq === -1 ? pair : pair.slice(0, eq)
      const rawValue = eq === -1 ? "" : pair.slice(eq + 1)
      let decodedKey = rawKey
      try {
        decodedKey = decodeURIComponent(rawKey.replace(/\+/g, " "))
      } catch {
        // keep raw key
      }
      if (isSensitiveKey(decodedKey)) {
        redactedParams.push(decodedKey)
        return `${rawKey}=${REDACTED}`
      }
      let decodedValue = rawValue
      try {
        decodedValue = decodeURIComponent(rawValue.replace(/\+/g, " "))
      } catch {
        // keep raw value
      }
      const redactedValue = redactSensitiveText(decodedValue)
      if (redactedValue !== decodedValue || /eyJ|Bearer|Basic/i.test(rawValue)) {
        redactedParams.push(decodedKey)
        return `${rawKey}=${encodeURIComponent(redactedValue)}`
      }
      return pair
    })
    query = `?${pairs.join("&")}`
  }
  const fragmentRedacted = Boolean(parsed.hash)
  const fragment = fragmentRedacted ? `#${REDACTED}` : ""
  return {
    url: `${base}${query}${fragment}`,
    redactedParams,
    userinfoRedacted: hadUserinfo,
    fragmentRedacted,
  }
}

function redactJsonValue(value, keyName = "") {
  if (keyName && isSensitiveKey(keyName)) return REDACTED
  if (Array.isArray(value)) return value.map((item) => redactJsonValue(item))
  if (value && typeof value === "object") {
    const out = {}
    for (const [key, val] of Object.entries(value)) out[key] = redactJsonValue(val, key)
    return out
  }
  if (typeof value === "string") {
    return redactSensitiveText(value)
  }
  return value
}

export function redactSensitiveText(text) {
  if (text === undefined || text === null) return ""
  let str = typeof text === "string" ? text : String(text)
  // PEM private key blocks (complete or truncated).
  str = str.replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g, REDACTED)
  // JWTs.
  str = str.replace(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g, REDACTED)
  // Authorization schemes.
  str = str.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${REDACTED}`)
  // Well-known provider tokens.
  str = str.replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, REDACTED)
  str = str.replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, REDACTED)
  str = str.replace(/\bAIza[0-9A-Za-z_-]{35}\b/g, REDACTED)
  str = str.replace(/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, REDACTED)
  str = str.replace(/\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}\b/g, REDACTED)
  str = str.replace(/\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g, REDACTED)
  str = str.replace(/\bnpm_[A-Za-z0-9]{30,}\b/g, REDACTED)
  // Quoted JSON-like key/value pairs (camelCase and underscore keys).
  str = str.replace(
    /(["'])([A-Za-z0-9_.-]+)\1(\s*:\s*)(["'])([^"']*)\4/g,
    (match, q1, key, sep, q2) => {
      if (!isSensitiveKey(key)) return match
      return `${q1}${key}${q1}${sep}${q2}${REDACTED}${q2}`
    },
  )
  // Unquoted key=value / key: value pairs.
  str = str.replace(/\b([A-Za-z0-9_.-]+)(\s*[:=]\s*)([^\s&;,"']+)/g, (match, key, sep) => {
    if (!isSensitiveKey(key)) return match
    return `${key}${sep}${REDACTED}`
  })
  return str
}

export function redactBodyText(body, contentType = "") {
  if (body === undefined || body === null) return ""
  let text
  if (typeof body === "string") text = body
  else if (Buffer.isBuffer(body)) text = body.toString("utf8")
  else {
    try {
      return JSON.stringify(redactJsonValue(body))
    } catch {
      text = String(body)
    }
  }
  const trimmed = text.trim()
  const ct = String(contentType || "").toLowerCase()
  if (trimmed && (ct.includes("json") || trimmed.startsWith("{") || trimmed.startsWith("["))) {
    try {
      const parsed = JSON.parse(text)
      return JSON.stringify(redactJsonValue(parsed))
    } catch {
      // fall through to text redaction
    }
  }
  if (ct.includes("application/x-www-form-urlencoded") || /^[^=&\s]+=[^&]*&?/.test(trimmed)) {
    // Redact sensitive form fields without destroying the remaining body.
    const isFormLike = trimmed.includes("=") && !trimmed.includes("\n") && trimmed.length < 64 * 1024
    if (isFormLike) {
      return text
        .split("&")
        .map((pair) => {
          const eq = pair.indexOf("=")
          if (eq === -1) return pair
          const key = pair.slice(0, eq)
          let decoded = key
          try {
            decoded = decodeURIComponent(key.replace(/\+/g, " "))
          } catch {
            // keep raw
          }
          return isSensitiveKey(decoded) ? `${key}=${REDACTED}` : pair
        })
        .join("&")
    }
  }
  return redactSensitiveText(text)
}

function bodyToText(body) {
  if (body === undefined || body === null) return ""
  if (typeof body === "string") return body
  if (Buffer.isBuffer(body)) return body.toString("utf8")
  try {
    return JSON.stringify(body)
  } catch {
    return String(body)
  }
}

function prepareBody(body, contentType, { capBytes, blobsDir, previewLimit, needBlob = true } = {}) {
  const rawText = bodyToText(body)
  const redactedText = redactBodyText(rawText, contentType)
  const fullBuf = Buffer.from(redactedText, "utf8")
  const bodyHash = sha256(fullBuf)
  const bodySize = fullBuf.length
  const truncated = bodySize > capBytes
  const storedBuf = truncated ? fullBuf.subarray(0, capBytes) : fullBuf
  let bodyRef = null
  let blobHash = null
  if (needBlob && bodySize > 0) {
    const blob = writeBlob(blobsDir, storedBuf)
    bodyRef = blob.relativeRef
    blobHash = blob.hash
  }
  const previewSource = redactedText.length > previewLimit ? `${redactedText.slice(0, previewLimit)}…` : redactedText
  return {
    bodyHash,
    bodySize,
    truncated,
    preview: previewSource,
    blobHash,
    bodyRef,
    storedBytes: storedBuf.length,
    storedBuf,
  }
}

export function resolveTrafficScope(audit, url) {
  let parsed
  try {
    parsed = new URL(String(url))
  } catch {
    return { allowed: false, decision: "deny", normalized: String(url ?? ""), reason: "invalid URL" }
  }
  if (!["http:", "https:", "ws:", "wss:"].includes(parsed.protocol)) {
    return {
      allowed: false,
      decision: "deny",
      normalized: parsed.href,
      reason: `unsupported traffic URL protocol ${parsed.protocol}`,
    }
  }
  return checkScopeDecision(audit.scope, parsed.href)
}

/**
 * Record a request/response exchange after redaction, scope check and budget
 * accounting. Mutates `audit.budgetUsage` (caller persists audit.json).
 */
export function recordTrafficRecord({ ap, audit, config, input, paths, source = "recordTraffic" }) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("traffic input must be an object")
  }
  const workerId = typeof input.workerId === "string" && input.workerId.trim() ? input.workerId.trim() : ""
  if (!workerId) throw new ValidationError("workerId is required to record traffic")
  const request = input.request
  const response = input.response
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new ValidationError("traffic request object is required")
  }
  if (!response || typeof response !== "object" || Array.isArray(response)) {
    throw new ValidationError("traffic response object is required")
  }
  const rawUrl = typeof request.url === "string" ? request.url.trim() : ""
  if (!rawUrl) throw new ValidationError("request.url is required")
  const scopeDecision = resolveTrafficScope(audit, rawUrl)
  if (!scopeDecision.allowed) {
    throw new ScopeError(`Traffic URL rejected: ${scopeDecision.reason}`, {
      normalized: scopeDecision.normalized,
      reason: scopeDecision.reason,
    })
  }
  let intentId = null
  if (input.intentId !== undefined && input.intentId !== null && input.intentId !== "") {
    const intent = findIntent(ap, String(input.intentId))
    if (!intent) throw new ValidationError(`intent "${input.intentId}" not found in this audit`)
    intentId = intent.id
  }
  const method = typeof request.method === "string" && request.method.trim() ? request.method.trim().toUpperCase() : "GET"
  if (!/^[A-Z]{1,16}$/.test(method)) throw new ValidationError("request.method must be an HTTP method")
  const status = Number(response.status)
  if (!Number.isInteger(status) || status < 0 || status > 999) {
    throw new ValidationError("response.status must be a valid HTTP status code")
  }
  const reqHeaders = redactHeaders(request.headers || {})
  const resHeaders = redactHeaders(response.headers || {})
  const reqCt = getHeader(request.headers, "content-type") || ""
  const resCt = getHeader(response.headers, "content-type") || ""
  const capBytes = config.trafficBodyCapBytes || 256 * 1024
  const previewLimit = Math.min(config.maxPreviewBytes || 2048, capBytes)
  const urlRedaction = redactUrl(rawUrl)

  // Compute body metadata/sizes first so budgets are checked before writing blobs.
  const reqText = bodyToText(request.body)
  const resText = bodyToText(response.body)
  const reqRedacted = redactBodyText(reqText, reqCt)
  const resRedacted = redactBodyText(resText, resCt)
  const reqBuf = Buffer.from(reqRedacted, "utf8")
  const resBuf = Buffer.from(resRedacted, "utf8")
  const totalBytes = reqBuf.length + resBuf.length

  // Enforce request/byte budgets before persisting anything.
  consumeBudget(audit, { requests: 1, ...(totalBytes > 0 ? { bytes: totalBytes } : {}) }, { config, intentId })

  const reqPrepared = prepareBody(request.body, reqCt, { capBytes, blobsDir: ap.trafficBlobsDir, previewLimit })
  const resPrepared = prepareBody(response.body, resCt, { capBytes, blobsDir: ap.trafficBlobsDir, previewLimit })

  const durationMs =
    typeof input.durationMs === "number" && Number.isFinite(input.durationMs) && input.durationMs >= 0
      ? Math.round(input.durationMs)
      : null
  const id = newId("trf")
  const timestamp = nowIso()
  const record = {
    schemaVersion: 1,
    id,
    auditId: audit.auditId,
    timestamp,
    workerId,
    intentId,
    method,
    url: urlRedaction.url,
    status,
    durationMs,
    redacted: true,
    scopeDecision: {
      allowed: true,
      decision: "allow",
      normalized: redactUrl(scopeDecision.normalized).url,
      reason: scopeDecision.reason,
    },
    request: {
      headers: reqHeaders.headers,
      bodyHash: reqPrepared.bodyHash,
      bodySize: reqPrepared.bodySize,
      truncated: reqPrepared.truncated,
      bodyRef: reqPrepared.bodyRef,
      bodyPreview: reqPrepared.preview,
      contentType: typeof reqCt === "string" ? reqCt : "",
      redacted: true,
    },
    response: {
      headers: resHeaders.headers,
      bodyHash: resPrepared.bodyHash,
      bodySize: resPrepared.bodySize,
      truncated: resPrepared.truncated,
      bodyRef: resPrepared.bodyRef,
      bodyPreview: resPrepared.preview,
      contentType: typeof resCt === "string" ? resCt : "",
      redacted: true,
    },
    redaction: {
      headerNames: [...new Set([...reqHeaders.redactedNames, ...resHeaders.redactedNames])],
      queryParams: urlRedaction.redactedParams,
      userinfoRedacted: urlRedaction.userinfoRedacted,
      fragmentRedacted: Boolean(urlRedaction.fragmentRedacted),
      bodyRedacted: true,
    },
    note: typeof input.note === "string" ? redactSensitiveText(input.note.slice(0, 2000)) : "",
    source: typeof input.source === "string" && input.source.trim() ? input.source.trim().slice(0, 100) : source,
  }
  appendJsonl(ap.trafficFile, record)
  return { trafficId: id, record }
}

export function listTrafficRecords(ap, { limit = 50 } = {}) {
  const { items } = readJsonl(ap.trafficFile)
  const records = latestById(items, "id")
  const max = Math.max(1, Math.min(500, Number.isFinite(Number(limit)) ? Number(limit) : 50))
  const sliced = records.slice(-max)
  return sliced.map((record) => ({
    id: record.id,
    timestamp: record.timestamp,
    workerId: record.workerId,
    intentId: record.intentId || null,
    method: record.method,
    url: record.url,
    status: record.status,
    durationMs: record.durationMs ?? null,
    request: {
      headers: record.request?.headers || {},
      bodyHash: record.request?.bodyHash || null,
      bodySize: record.request?.bodySize ?? 0,
      truncated: Boolean(record.request?.truncated),
    },
    response: {
      headers: record.response?.headers || {},
      bodyHash: record.response?.bodyHash || null,
      bodySize: record.response?.bodySize ?? 0,
      truncated: Boolean(record.response?.truncated),
    },
    redaction: record.redaction,
    note: record.note || "",
    source: record.source || "recordTraffic",
  }))
}

export function getTrafficRecord(ap, trafficId) {
  if (typeof trafficId !== "string" || !trafficId.trim()) {
    throw new ValidationError("trafficId is required")
  }
  const { items } = readJsonl(ap.trafficFile)
  let found = null
  for (const item of items) {
    if (item && item.id === trafficId) found = item
  }
  if (!found) throw new EngineError(`Traffic record "${trafficId}" not found in this audit`, "NOT_FOUND")
  return found
}

/** Return stored body text(s) for a traffic record (bounded). */
export function getTrafficBodyText(ap, trafficId) {
  const record = getTrafficRecord(ap, trafficId)
  const parts = []
  for (const side of ["request", "response"]) {
    const part = record[side] || {}
    let text = null
    if (part.bodyRef) {
      text = readBlobText(ap.trafficBlobsDir, part.bodyRef, { maxBytes: 256 * 1024 })
    }
    if (text === null || text === undefined) {
      text = part.bodyPreview || ""
    }
    parts.push({ side, text, truncated: Boolean(part.truncated), bodyHash: part.bodyHash || null })
  }
  return { record, parts, combined: parts.map((p) => p.text).join("\n") }
}

export function verifyQuoteInTraffic(ap, trafficId, quote) {
  const q = String(quote ?? "")
  if (!q) return { ok: false, reason: "empty quote" }
  const { record, parts } = getTrafficBodyText(ap, trafficId)
  for (const part of parts) {
    if (typeof part.text === "string" && part.text.includes(q)) {
      return { ok: true, side: part.side, trafficId: record.id }
    }
  }
  return { ok: false, reason: "quote not found in traffic request/response body" }
}

export { readJsonlItems }
