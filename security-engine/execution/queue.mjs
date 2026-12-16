/**
 * Intent queue over append-only `intents.jsonl` (latest version per id wins).
 */
import {
  appendJsonl,
  latestById,
  readJsonl,
  nowIso,
  ValidationError,
  sha256,
} from "../store.mjs"

export const TERMINAL_INTENT_STATUSES = new Set(["done", "failed", "blocked"])

export function readIntents(ap) {
  const { items } = readJsonl(ap.intentsFile)
  return latestById(items, "id").sort(
    (a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id)),
  )
}

export function findIntent(ap, intentId) {
  if (typeof intentId !== "string" || !intentId.trim()) return null
  const { items } = readJsonl(ap.intentsFile)
  let found = null
  for (const item of items) {
    if (item && item.id === intentId) found = item
  }
  return found
}

export function writeIntentVersion(ap, intent) {
  appendJsonl(ap.intentsFile, intent)
  return intent
}

export function intentFingerprint({ goalId, title, workerRole, normalizedTarget, assetIds }) {
  const payload = {
    goalId: goalId || "",
    title: String(title || "").trim().toLowerCase(),
    workerRole,
    target: normalizedTarget || "",
    assetIds: [...(assetIds || [])].map(String).sort(),
  }
  return sha256(JSON.stringify(payload))
}

export function findActiveIntentByFingerprint(ap, fingerprint) {
  const intents = readIntents(ap)
  return intents.find((i) => i.fingerprint === fingerprint && !TERMINAL_INTENT_STATUSES.has(i.status)) || null
}

export function claimNextIntent(ap, { audit, workerId, role, intentId, leaseMs = 15 * 60 * 1000 } = {}) {
  const intents = readIntents(ap)
  let candidate = null
  if (intentId) {
    candidate = intents.find((i) => i.id === intentId) || null
    if (!candidate) throw new ValidationError(`intent "${intentId}" not found`)
    if (candidate.status !== "queued") {
      throw new ValidationError(`intent "${intentId}" is not queued (status: ${candidate.status})`)
    }
    if (role && candidate.workerRole !== role) {
      throw new ValidationError(`intent "${intentId}" belongs to role ${candidate.workerRole}, not ${role}`)
    }
  } else {
    const queued = intents.filter((i) => i.status === "queued" && (!role || i.workerRole === role))
    if (!queued.length) return null
    queued.sort((a, b) => {
      const pa = Number(a.priority || 0)
      const pb = Number(b.priority || 0)
      if (pb !== pa) return pb - pa
      const ca = String(a.createdAt || "")
      const cb = String(b.createdAt || "")
      if (ca !== cb) return ca.localeCompare(cb)
      return String(a.id).localeCompare(String(b.id))
    })
    candidate = queued[0]
  }
  const now = nowIso()
  const claimed = {
    ...candidate,
    status: "running",
    workerId,
    claimedBy: workerId,
    claimedAt: now,
    leaseUntil: new Date(Date.now() + leaseMs).toISOString(),
    runId: audit.runId || 1,
    attempts: Number(candidate.attempts || 0) + 1,
    updatedAt: now,
  }
  appendJsonl(ap.intentsFile, claimed)
  return claimed
}

export function requeueStaleIntents(ap, { audit, reason = "stale lease", now = Date.now() } = {}) {
  const intents = readIntents(ap)
  const currentRunId = audit.runId || 1
  const requeued = []
  for (const intent of intents) {
    if (intent.status !== "running") continue
    const leaseExpired = !intent.leaseUntil || Date.parse(intent.leaseUntil) <= now
    const fromOldRun = (intent.runId ?? currentRunId) !== currentRunId
    if (!leaseExpired && !fromOldRun) continue
    const updated = {
      ...intent,
      status: "queued",
      workerId: null,
      claimedBy: null,
      claimedAt: null,
      leaseUntil: null,
      requeuedAt: new Date(now).toISOString(),
      requeueReason: reason,
      updatedAt: new Date(now).toISOString(),
    }
    appendJsonl(ap.intentsFile, updated)
    requeued.push(updated)
  }
  return requeued
}

export function completeIntentRecord(ap, intent, { status, summary, hint, workerId } = {}) {
  const now = nowIso()
  const updated = {
    ...intent,
    status,
    workerId: workerId || intent.workerId,
    completedAt: now,
    leaseUntil: null,
    result: {
      summary: summary ?? "",
      hint: hint ?? "",
    },
    updatedAt: now,
  }
  appendJsonl(ap.intentsFile, updated)
  return updated
}
