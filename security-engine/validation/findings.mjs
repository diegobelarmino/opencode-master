/**
 * Evidence, findings, validation and retest records.
 */
import {
  appendJsonl,
  latestById,
  readJsonl,
  writeBlob,
  blobExists,
  sha256,
  nowIso,
  newId,
  ValidationError,
  EngineError,
  normalizeConfidence,
  requireNonEmptyString,
  optionalString,
} from "../store.mjs"
import {
  getTrafficRecord,
  verifyQuoteInTraffic,
  redactSensitiveText,
  redactBodyText,
} from "../traffic/recorder.mjs"
import { findProjectAsset } from "../graph/assets.mjs"
import {
  appendNode,
  appendEdge,
  evidenceNodeId,
  findingNodeId,
  trafficNodeId,
  assetNodeId,
  intentNodeId,
  appendEvidenceNode,
  appendFindingNode,
} from "../graph/exploration.mjs"
import { findIntent } from "../execution/queue.mjs"

export const EVIDENCE_KINDS = Object.freeze(["traffic", "text", "file", "command", "quote", "screenshot"])
export const SEVERITIES = Object.freeze(["critical", "high", "medium", "low", "info"])
export const TRAFFIC_REF_ROLES = Object.freeze(["baseline", "proof", "verification", "supporting"])
export const VERDICTS = Object.freeze(["verified", "false_positive", "inconclusive"])
export const RETEST_OUTCOMES = Object.freeze(["still_reproducible", "fixed", "cannot_confirm"])

export function readEvidence(ap) {
  const { items } = readJsonl(ap.evidenceFile)
  return latestById(items, "id").sort(
    (a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id)),
  )
}

export function findEvidence(ap, evidenceId) {
  if (typeof evidenceId !== "string" || !evidenceId.trim()) return null
  const { items } = readJsonl(ap.evidenceFile)
  let found = null
  for (const item of items) {
    if (item && item.id === evidenceId) found = item
  }
  return found
}

export function readFindings(ap) {
  const { items } = readJsonl(ap.findingsFile)
  return latestById(items, "id").sort(
    (a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id)),
  )
}

export function findFinding(ap, findingId) {
  if (typeof findingId !== "string" || !findingId.trim()) return null
  const { items } = readJsonl(ap.findingsFile)
  let found = null
  for (const item of items) {
    if (item && item.id === findingId) found = item
  }
  return found
}

export function findingsSummary(findings) {
  const bySeverity = {}
  const byStatus = {}
  const byVerdict = {}
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1
    byStatus[f.status] = (byStatus[f.status] || 0) + 1
    byVerdict[f.verdict || "pending"] = (byVerdict[f.verdict || "pending"] || 0) + 1
  }
  return { total: findings.length, bySeverity, byStatus, byVerdict }
}

export function normalizeTrafficRefs(ap, refs) {
  if (refs === undefined || refs === null) return []
  if (!Array.isArray(refs)) throw new ValidationError("trafficRefs must be an array")
  if (refs.length > 100) throw new ValidationError("too many trafficRefs")
  const out = []
  let order = 0
  for (const ref of refs) {
    if (!ref || typeof ref !== "object" || Array.isArray(ref)) {
      throw new ValidationError("each trafficRef must be an object")
    }
    const trafficId = requireNonEmptyString(ref.trafficId, "trafficRef.trafficId", { maxLength: 120 })
    const record = getTrafficRecord(ap, trafficId)
    const role = ref.role === undefined || ref.role === null ? "supporting" : ref.role
    if (!TRAFFIC_REF_ROLES.includes(role)) {
      throw new ValidationError(`trafficRef role must be one of: ${TRAFFIC_REF_ROLES.join(", ")}`)
    }
    out.push({
      trafficId,
      role,
      note: optionalString(ref.note, "trafficRef.note", { maxLength: 1000 }) || "",
      order: order++,
      snapshot: {
        id: record.id,
        timestamp: record.timestamp,
        method: record.method,
        url: record.url,
        status: record.status,
        requestBodyHash: record.request?.bodyHash || null,
        responseBodyHash: record.response?.bodyHash || null,
        requestBodySize: record.request?.bodySize ?? 0,
        responseBodySize: record.response?.bodySize ?? 0,
        workerId: record.workerId || null,
        intentId: record.intentId || null,
      },
    })
  }
  return out
}

function normalizeEvidenceIds(ap, evidenceIds) {
  if (evidenceIds === undefined || evidenceIds === null) return []
  if (!Array.isArray(evidenceIds)) throw new ValidationError("evidenceIds must be an array of strings")
  const out = []
  for (const id of evidenceIds) {
    if (typeof id !== "string" || !id.trim()) throw new ValidationError("evidenceIds entries must be non-empty strings")
    const evidence = findEvidence(ap, id.trim())
    if (!evidence) throw new ValidationError(`Evidence "${id}" was not found in this audit`)
    out.push(evidence.id)
  }
  return [...new Set(out)]
}

/**
 * Create an evidence record (metadata in evidence.jsonl, bytes in a
 * content-addressed blob). Content bytes are kept for integrity; callers
 * receive only a bounded redacted preview.
 */
function redactEvidenceBuffer(buffer) {
  if (!buffer || !buffer.length) return buffer
  let text
  try {
    text = buffer.toString("utf8")
  } catch {
    return buffer
  }
  if (text.includes("\u0000")) return buffer
  if (!Buffer.from(text, "utf8").equals(buffer)) return buffer
  const redacted = redactBodyText(text)
  return Buffer.from(redacted, "utf8")
}

export function addEvidenceRecord({ ap, audit, config, input, findingIdOverride, skipFindingCheck = false, actor }) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("evidence input must be an object")
  }
  const kind = input.kind
  if (!EVIDENCE_KINDS.includes(kind)) {
    throw new ValidationError(`evidence kind must be one of: ${EVIDENCE_KINDS.join(", ")}`)
  }
  let findingId = findingIdOverride !== undefined ? findingIdOverride : input.findingId
  findingId = findingId === undefined || findingId === null || findingId === "" ? null : String(findingId)
  if (findingId && !skipFindingCheck) {
    if (!findFinding(ap, findingId)) {
      throw new ValidationError(`Finding "${findingId}" was not found in this audit`)
    }
  }

  const trafficIdInput = input.trafficId === undefined || input.trafficId === null || input.trafficId === "" ? null : String(input.trafficId)
  let trafficRecord = null
  if (trafficIdInput) {
    trafficRecord = getTrafficRecord(ap, trafficIdInput)
  }
  if (kind === "traffic" && !trafficIdInput) {
    throw new ValidationError('evidence kind "traffic" requires a trafficId')
  }

  const rawQuote = typeof input.quote === "string" ? input.quote : ""
  if (kind === "quote" && !rawQuote && typeof input.content !== "string") {
    throw new ValidationError('evidence kind "quote" requires a quote')
  }
  if (rawQuote && trafficIdInput) {
    const check = verifyQuoteInTraffic(ap, trafficIdInput, rawQuote)
    if (!check.ok) {
      throw new ValidationError(`Evidence quote could not be verified against traffic ${trafficIdInput}: ${check.reason}`)
    }
  }
  const quote = rawQuote ? redactSensitiveText(rawQuote) : ""

  let contentBuf = null
  if (typeof input.contentBase64 === "string" && input.contentBase64.trim()) {
    const cleaned = input.contentBase64.replace(/\s+/g, "")
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
      throw new ValidationError("contentBase64 is not valid base64")
    }
    contentBuf = redactEvidenceBuffer(Buffer.from(cleaned, "base64"))
  } else if (input.content !== undefined && input.content !== null) {
    const text = typeof input.content === "string" ? input.content : JSON.stringify(input.content)
    contentBuf = Buffer.from(redactBodyText(text), "utf8")
  }
  if (["text", "file", "command", "screenshot"].includes(kind) && (!contentBuf || contentBuf.length === 0)) {
    throw new ValidationError(`evidence kind "${kind}" requires content or contentBase64`)
  }
  if ((!contentBuf || contentBuf.length === 0) && quote) {
    contentBuf = Buffer.from(quote, "utf8")
  }
  if (!contentBuf || contentBuf.length === 0) {
    // Traffic-only evidence: hash a descriptor so the record still has integrity data.
    contentBuf = Buffer.from(`traffic:${trafficIdInput || ""}`, "utf8")
  }
  const cap = config.evidenceBodyCapBytes || 256 * 1024
  if (contentBuf.length > cap) {
    throw new ValidationError(`evidence content is too large (${contentBuf.length} bytes > ${cap} bytes cap)`)
  }
  const blob = writeBlob(ap.evidenceBlobsDir, contentBuf)
  const previewLimit = Math.min(512, config.maxPreviewBytes || 512)
  let previewSource
  if (quote) previewSource = quote
  else if (trafficRecord && !input.content && !input.contentBase64) previewSource = trafficRecord.response?.bodyPreview || trafficRecord.request?.bodyPreview || ""
  else previewSource = redactSensitiveText(contentBuf.toString("utf8"))
  const preview = previewSource.length > previewLimit ? `${previewSource.slice(0, previewLimit)}…` : previewSource
  const note = redactSensitiveText(optionalString(input.note, "note", { maxLength: 2000 }) || "")
  const workerId = actor !== undefined
    ? actor
    : (optionalString(input.workerId, "workerId", { maxLength: 120 }) || null)

  const id = newId("ev")
  const record = {
    schemaVersion: 1,
    id,
    auditId: audit.auditId,
    findingId,
    kind,
    trafficId: trafficIdInput,
    quote: quote || null,
    note,
    workerId,
    redacted: true,
    sha256: blob.hash,
    size: blob.size,
    blobRef: blob.relativeRef,
    preview,
    createdAt: nowIso(),
  }
  appendJsonl(ap.evidenceFile, record)
  appendEvidenceNode(ap.graphFile, record)
  if (findingId) {
    appendEdge(ap.graphFile, { from: evidenceNodeId(id), to: findingNodeId(findingId), type: "supports" })
  }
  if (trafficIdInput) {
    appendEdge(ap.graphFile, { from: evidenceNodeId(id), to: trafficNodeId(trafficIdInput), type: "derived_from" })
  }
  return record
}

export function findingFingerprint({ title, class: cls, cwe, owasp, assetIds = [], location = "" }) {
  const primary = String(cls || cwe || owasp || title || "").trim().toLowerCase().replace(/\s+/g, " ")
  const assetsKey = [...assetIds].map(String).sort().join(",")
  const locKey = String(location || "").trim().toLowerCase().replace(/\s+/g, " ")
  return sha256(`${primary}|${assetsKey}|${locKey}`)
}

function mergeTrafficRefs(existing = [], incoming = []) {
  const out = [...existing]
  const keys = new Set(existing.map((r) => `${r.trafficId}|${r.role}`))
  for (const ref of incoming) {
    const key = `${ref.trafficId}|${ref.role}`
    if (keys.has(key)) continue
    keys.add(key)
    out.push({ ...ref, order: out.length })
  }
  return out
}

function bindFindingGraph(ap, finding, { intentId, assetIds, evidenceIds }) {
  appendFindingNode(ap.graphFile, finding)
  if (intentId) {
    appendEdge(ap.graphFile, { from: intentNodeId(intentId), to: findingNodeId(finding.id), type: "yields" })
  }
  for (const assetId of assetIds || []) {
    appendEdge(ap.graphFile, { from: findingNodeId(finding.id), to: assetNodeId(assetId), type: "anchors" })
  }
  for (const evidenceId of evidenceIds || []) {
    appendEdge(ap.graphFile, { from: evidenceNodeId(evidenceId), to: findingNodeId(finding.id), type: "supports" })
  }
}

export function addFindingRecord({ ap, paths, audit, config, input, actor }) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("finding input must be an object")
  }
  const title = requireNonEmptyString(input.title, "finding.title", { maxLength: 300 })
  const description = input.description === undefined || input.description === null
    ? ""
    : String(input.description).trim().slice(0, 20000)
  const severity = input.severity
  if (!SEVERITIES.includes(severity)) {
    throw new ValidationError(`finding.severity must be one of: ${SEVERITIES.join(", ")}`)
  }
  const confidence = normalizeConfidence(input.confidence, 0.5)
  const assetIds = []
  if (input.assetIds !== undefined && input.assetIds !== null) {
    if (!Array.isArray(input.assetIds)) throw new ValidationError("finding.assetIds must be an array")
    for (const assetId of input.assetIds) {
      if (typeof assetId !== "string" || !assetId.trim()) throw new ValidationError("finding.assetIds entries must be strings")
      const asset = findProjectAsset(paths, audit.projectId, assetId.trim())
      if (!asset) {
        throw new ValidationError(`Asset "${assetId}" does not exist in project "${audit.projectId}"`)
      }
      if (!assetIds.includes(asset.id)) assetIds.push(asset.id)
    }
  }
  let intentId = null
  let goalId = null
  if (input.intentId !== undefined && input.intentId !== null && input.intentId !== "") {
    const intent = findIntent(ap, String(input.intentId))
    if (!intent) throw new ValidationError(`intent "${input.intentId}" not found in this audit`)
    intentId = intent.id
    if (intent.goalId) goalId = intent.goalId
  }
  if (input.goalId !== undefined && input.goalId !== null && input.goalId !== "") {
    const wanted = String(input.goalId)
    const goal = (audit.goals || []).find((g) => g && g.id === wanted)
    if (!goal) throw new ValidationError(`Goal "${wanted}" was not found in this audit`)
    goalId = goal.id
  }
  const workerId = actor !== undefined
    ? actor
    : (optionalString(input.workerId, "workerId", { maxLength: 120 }) || null)
  const location = optionalString(input.location, "location", { maxLength: 2000 }) || ""
  const cls = optionalString(input.class, "class", { maxLength: 200 }) || optionalString(input.cwe ? `CWE-${input.cwe}` : undefined, "class", { maxLength: 200 })
  const cwe = optionalString(input.cwe, "cwe", { maxLength: 100 }) || ""
  const owasp = optionalString(input.owasp, "owasp", { maxLength: 200 }) || ""
  const remediation = optionalString(input.remediation, "remediation", { maxLength: 5000 }) || ""
  const proof = redactSensitiveText(
    typeof input.proof === "string" ? input.proof.slice(0, 10000) : input.proof ? JSON.stringify(input.proof).slice(0, 10000) : "",
  )
  const trafficRefs = normalizeTrafficRefs(ap, input.trafficRefs)
  const inputEvidenceIds = normalizeEvidenceIds(ap, input.evidenceIds)

  const fingerprint = findingFingerprint({ title, class: cls, cwe, owasp, assetIds, location })
  const findings = readFindings(ap)
  const existing = findings.find(
    (f) => f.fingerprint === fingerprint && f.status !== "false_positive" && f.status !== "fixed",
  )

  const findingId = existing ? existing.id : newId("finding")
  const createdEvidence = []
  if (input.evidence !== undefined && input.evidence !== null) {
    if (!Array.isArray(input.evidence)) throw new ValidationError("finding.evidence must be an array")
    for (const evInput of input.evidence) {
      if (!evInput || typeof evInput !== "object") throw new ValidationError("finding.evidence entries must be objects")
      const ev = addEvidenceRecord({
        ap,
        audit,
        config,
        input: { ...evInput, findingId },
        findingIdOverride: findingId,
        skipFindingCheck: true,
        actor: workerId,
      })
      createdEvidence.push(ev)
    }
  }
  const newEvidenceIds = [...new Set([...inputEvidenceIds, ...createdEvidence.map((e) => e.id)])]

  const now = nowIso()
  if (existing) {
    const mergedEvidence = [...new Set([...(existing.evidenceIds || []), ...newEvidenceIds])]
    const mergedTraffic = mergeTrafficRefs(existing.trafficRefs || [], trafficRefs)
    const updated = {
      ...existing,
      description: existing.description || description,
      severity: existing.severity || severity,
      confidence: Math.max(Number(existing.confidence ?? 0), confidence),
      remediation: existing.remediation || remediation,
      proof: existing.proof || proof,
      assetIds: [...new Set([...(existing.assetIds || []), ...assetIds])],
      intentId: existing.intentId || intentId,
      goalId: existing.goalId || goalId,
      trafficRefs: mergedTraffic,
      evidenceIds: mergedEvidence,
      updatedAt: now,
    }
    appendJsonl(ap.findingsFile, updated)
    bindFindingGraph(ap, updated, {
      intentId: intentId || existing.intentId,
      assetIds,
      evidenceIds: newEvidenceIds,
    })
    return {
      finding: updated,
      findingNodeId: findingNodeId(updated.id),
      merged: true,
      evidenceCreated: createdEvidence,
    }
  }

  const finding = {
    schemaVersion: 1,
    id: findingId,
    auditId: audit.auditId,
    title,
    description,
    severity,
    confidence,
    class: cls || "",
    cwe: cwe || "",
    owasp: owasp || "",
    assetIds,
    intentId,
    goalId,
    workerId,
    reportedBy: workerId,
    location,
    trafficRefs,
    evidenceIds: newEvidenceIds,
    remediation,
    proof,
    status: "unverified",
    verdict: "pending",
    fingerprint,
    validations: [],
    retests: [],
    createdAt: now,
    updatedAt: now,
  }
  appendJsonl(ap.findingsFile, finding)
  bindFindingGraph(ap, finding, { intentId, assetIds, evidenceIds: newEvidenceIds })
  return {
    finding,
    findingNodeId: findingNodeId(finding.id),
    merged: false,
    evidenceCreated: createdEvidence,
  }
}

export const PROOF_TRAFFIC_REF_ROLES = Object.freeze(["proof", "verification", "baseline"])

function verifyBoundEvidence(ap, finding, extraEvidenceIds = []) {
  const allIds = [...new Set([...(finding.evidenceIds || []), ...extraEvidenceIds])]
  for (const evidenceId of allIds) {
    const evidence = findEvidence(ap, evidenceId)
    if (!evidence) {
      throw new ValidationError(`Bound evidence "${evidenceId}" was not found in this audit`)
    }
    if (evidence.trafficId) {
      let traffic = null
      try {
        traffic = getTrafficRecord(ap, evidence.trafficId)
      } catch {
        traffic = null
      }
      if (!traffic) throw new ValidationError(`Bound traffic "${evidence.trafficId}" was not found in this audit`)
    }
    if (evidence.trafficId && evidence.quote) {
      const check = verifyQuoteInTraffic(ap, evidence.trafficId, evidence.quote)
      if (!check.ok) {
        throw new ValidationError(
          `Evidence "${evidence.id}" quote does not match traffic ${evidence.trafficId}: ${check.reason}`,
        )
      }
    }
  }
  for (const ref of finding.trafficRefs || []) {
    if (!ref || typeof ref !== "object" || typeof ref.trafficId !== "string" || !ref.trafficId.trim()) {
      throw new ValidationError("Bound traffic reference is malformed")
    }
    let traffic = null
    try {
      traffic = getTrafficRecord(ap, ref.trafficId)
    } catch {
      traffic = null
    }
    if (!traffic) {
      throw new ValidationError(`Bound traffic reference "${ref.trafficId}" was not found in this audit`)
    }
  }
  return allIds
}

function evidenceHasStoredBlob(ap, evidence) {
  if (!evidence || typeof evidence !== "object") return false
  if (typeof evidence.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(evidence.sha256)) return false
  if (evidence.blobRef !== `blobs/${evidence.sha256}.bin`) return false
  return blobExists(ap.evidenceBlobsDir, evidence.blobRef)
}

function collectBoundEvidence(ap, finding, extraEvidenceIds = []) {
  const ids = new Set([...(finding.evidenceIds || []), ...extraEvidenceIds])
  return readEvidence(ap).filter(
    (ev) => ev && (ids.has(ev.id) || ev.findingId === finding.id || ev.findingId === finding.findingId),
  )
}

function trafficRefExists(ap, ref) {
  if (!ref || typeof ref !== "object" || typeof ref.trafficId !== "string" || !ref.trafficId.trim()) return null
  try {
    return getTrafficRecord(ap, ref.trafficId)
  } catch {
    return null
  }
}

/**
 * Compute whether a finding has a valid proof basis:
 * - bound evidence record with a stored sha256 blob (quote re-verified), OR
 * - bound traffic reference whose role is proof/verification/baseline and
 *   whose traffic record exists in this audit.
 */
export function findingProofBasis(ap, finding, extraEvidenceIds = []) {
  verifyBoundEvidence(ap, finding, extraEvidenceIds)
  const evidenceItems = collectBoundEvidence(ap, finding, extraEvidenceIds)
  const proofEvidenceIds = []
  for (const ev of evidenceItems) {
    if (!evidenceHasStoredBlob(ap, ev)) continue
    if (ev.trafficId && ev.quote) {
      const check = verifyQuoteInTraffic(ap, ev.trafficId, ev.quote)
      if (!check.ok) {
        throw new ValidationError(
          `Evidence "${ev.id}" quote does not match traffic ${ev.trafficId}: ${check.reason}`,
        )
      }
    }
    proofEvidenceIds.push(ev.id)
  }
  const proofTrafficRefs = []
  for (const ref of finding.trafficRefs || []) {
    if (!ref || !PROOF_TRAFFIC_REF_ROLES.includes(ref.role)) continue
    const record = trafficRefExists(ap, ref)
    if (record) proofTrafficRefs.push(ref)
  }
  return {
    backed: proofEvidenceIds.length > 0 || proofTrafficRefs.length > 0,
    evidenceIds: [...new Set(proofEvidenceIds)],
    trafficRefs: proofTrafficRefs,
    boundEvidenceIds: evidenceItems.map((ev) => ev.id),
  }
}

export function findingIsProofBacked(ap, finding, extraEvidenceIds = []) {
  return findingProofBasis(ap, finding, extraEvidenceIds).backed
}

export function validateFindingRecord({ ap, audit, input, verifier }) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("validateFinding input must be an object")
  }
  const findingId = requireNonEmptyString(input.findingId, "findingId", { maxLength: 120 })
  const finding = findFinding(ap, findingId)
  if (!finding) throw new EngineError(`Finding "${findingId}" not found in this audit`, "NOT_FOUND")
  const verdict = input.verdict ?? input.status
  if (!VERDICTS.includes(verdict)) {
    throw new ValidationError(`verdict must be one of: ${VERDICTS.join(", ")}`)
  }
  const verifierId = requireNonEmptyString(
    verifier !== undefined ? verifier : input.verifier,
    "verifier",
    { maxLength: 200 },
  )
  const verifierLower = verifierId.trim().toLowerCase()
  const reporterIds = [finding.reportedBy, finding.workerId]
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim().toLowerCase())
  if (reporterIds.includes(verifierLower)) {
    throw new ValidationError("Self-verification rejected: the finding reporter cannot validate their own finding")
  }
  const reason = optionalString(input.reason, "reason", { maxLength: 4000 }) || ""
  const suppliedIds = normalizeEvidenceIds(ap, input.evidenceIds)
  verifyBoundEvidence(ap, finding, suppliedIds)
  if (verdict === "verified") {
    const basis = findingProofBasis(ap, finding, suppliedIds)
    if (!basis.backed) {
      throw new ValidationError(
        "verified verdict requires at least one bound evidence item with stored content or a proof/verification/baseline traffic reference",
      )
    }
  }
  const now = nowIso()
  const evidenceIds = [...new Set([...(finding.evidenceIds || []), ...suppliedIds])]
  const validation = {
    id: newId("val"),
    timestamp: now,
    verifier: verifierId,
    verdict,
    reason,
    evidenceIds: suppliedIds,
  }
  let status = finding.status
  let nextVerdict = verdict
  if (verdict === "verified") {
    status = "verified"
    nextVerdict = "verified"
  } else if (verdict === "false_positive") {
    status = "false_positive"
    nextVerdict = "false_positive"
  } else {
    status = finding.status === "verified" ? "unverified" : finding.status
    nextVerdict = "inconclusive"
  }
  const updated = {
    ...finding,
    status,
    verdict: nextVerdict,
    evidenceIds,
    validations: [...(finding.validations || []), validation],
    verifiedAt: verdict === "verified" || verdict === "false_positive" ? now : finding.verifiedAt || null,
    verifiedBy: verdict === "verified" || verdict === "false_positive" ? verifierId : finding.verifiedBy || null,
    lastValidation: validation,
    updatedAt: now,
  }
  appendJsonl(ap.findingsFile, updated)
  appendFindingNode(ap.graphFile, updated)
  for (const evidenceId of suppliedIds) {
    appendEdge(ap.graphFile, {
      from: evidenceNodeId(evidenceId),
      to: findingNodeId(updated.id),
      type: "validates",
    })
  }
  return updated
}

export function retestFindingRecord({ ap, audit, config, input, actor }) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("retestFinding input must be an object")
  }
  const findingId = requireNonEmptyString(input.findingId, "findingId", { maxLength: 120 })
  const finding = findFinding(ap, findingId)
  if (!finding) throw new EngineError(`Finding "${findingId}" not found in this audit`, "NOT_FOUND")
  const retester = requireNonEmptyString(
    actor !== undefined ? actor : (input.retester ?? input.workerId),
    "workerId",
    { maxLength: 200 },
  )
  const outcome = input.outcome
  if (!RETEST_OUTCOMES.includes(outcome)) {
    throw new ValidationError(`outcome must be one of: ${RETEST_OUTCOMES.join(", ")}`)
  }
  const retesterLower = retester.trim().toLowerCase()
  const reporterIds = [finding.reportedBy, finding.workerId]
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => value.trim().toLowerCase())
  if (reporterIds.includes(retesterLower)) {
    throw new ValidationError("Self-retest rejected: the finding reporter cannot retest their own finding")
  }
  const method = optionalString(input.method, "method", { maxLength: 2000 }) || ""
  const summary = optionalString(input.summary, "summary", { maxLength: 4000 }) || ""
  const trafficRefs = normalizeTrafficRefs(ap, input.trafficRefs)
  const evidenceIds = []
  if (input.evidenceIds !== undefined && input.evidenceIds !== null) {
    evidenceIds.push(...normalizeEvidenceIds(ap, input.evidenceIds))
  }
  if (input.evidence !== undefined && input.evidence !== null) {
    if (!Array.isArray(input.evidence)) throw new ValidationError("retest.evidence must be an array")
    for (const evInput of input.evidence) {
      if (!evInput || typeof evInput !== "object") throw new ValidationError("retest.evidence entries must be objects")
      const ev = addEvidenceRecord({
        ap,
        audit,
        config,
        input: { ...evInput, findingId: finding.id },
        findingIdOverride: finding.id,
        skipFindingCheck: true,
        actor: retester,
      })
      evidenceIds.push(ev.id)
    }
  }
  const mergedTrafficRefs = mergeTrafficRefs(finding.trafficRefs || [], trafficRefs)
  const combinedEvidenceIds = [...new Set([...(finding.evidenceIds || []), ...evidenceIds])]
  const draft = {
    ...finding,
    evidenceIds: combinedEvidenceIds,
    trafficRefs: mergedTrafficRefs,
  }
  verifyBoundEvidence(ap, draft, [])
  const boundEvidence = collectBoundEvidence(ap, draft, [])
  if (boundEvidence.length === 0 && mergedTrafficRefs.length === 0) {
    throw new ValidationError("retest requires at least one bound evidence item or traffic reference")
  }
  if (outcome === "still_reproducible") {
    const basis = findingProofBasis(ap, draft, [])
    if (!basis.backed) {
      throw new ValidationError(
        "still_reproducible retest requires bound proof evidence or a proof/verification/baseline traffic reference",
      )
    }
  }
  const now = nowIso()
  const retest = {
    id: newId("retest"),
    timestamp: now,
    actor: retester,
    workerId: retester,
    retester,
    method,
    summary,
    outcome,
    evidenceIds: [...new Set(evidenceIds)],
    trafficRefs,
  }
  let status = finding.status
  let nextVerdict = finding.verdict
  if (outcome === "fixed") {
    status = "fixed"
  } else if (outcome === "still_reproducible") {
    status = "verified"
    nextVerdict = "verified"
  }
  const updated = {
    ...finding,
    status,
    verdict: nextVerdict,
    trafficRefs: mergedTrafficRefs,
    evidenceIds: combinedEvidenceIds,
    retests: [...(finding.retests || []), retest],
    lastRetest: retest,
    fixedAt: outcome === "fixed" ? now : finding.fixedAt || null,
    reopenedAt: outcome === "still_reproducible" && finding.status === "fixed" ? now : finding.reopenedAt || null,
    updatedAt: now,
  }
  appendJsonl(ap.findingsFile, updated)
  appendFindingNode(ap.graphFile, updated)
  for (const evidenceId of retest.evidenceIds) {
    appendEdge(ap.graphFile, {
      from: evidenceNodeId(evidenceId),
      to: findingNodeId(updated.id),
      type: "supports",
    })
  }
  return { finding: updated, retest }
}

export { appendNode }
