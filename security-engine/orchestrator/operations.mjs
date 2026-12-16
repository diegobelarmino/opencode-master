/**
 * Operation table for the MultiDive Security engine.
 * All operators return plain JSON-serializable objects and validate input.
 */
import fs from "node:fs"
import path from "node:path"
import {
  SCHEMA_VERSION,
  SecurityEngineError,
  EngineError,
  ValidationError,
  ScopeError,
  BudgetExceededError,
  sanitizeId,
  newId,
  nowIso,
  requireNonEmptyString,
  optionalString,
  optionalStringArray,
  cloneJson,
  normalizeConfigPatch,
  writeJsonAtomic,
  ensureAuditDirs,
  auditPaths as storeAuditPaths,
  projectDir as storeProjectDir,
  projectFile as storeProjectFile,
  readJsonl,
  latestById,
  withFileLock,
} from "../store.mjs"
import {
  checkScopeDecision,
  checkScopeResolved,
  validateScopeInput,
  hasScopeContent,
  normalizeScope,
  scopeSummary,
  parseTarget,
} from "../permissions/scope.mjs"
import {
  evaluateAction,
  evaluateActionResolved,
  actionFingerprint,
} from "../permissions/guard.mjs"
import {
  registerAssetRecord,
  listProjectAssets,
  findProjectAsset,
  ASSET_TYPES,
  normalizeAssetType,
} from "../graph/assets.mjs"
import {
  readExploration,
  computeCoverage,
  appendRootGoalNode,
  appendGoalNode,
  appendIntentNode,
  appendFactNode,
  appendHintNode,
  appendFindingNode,
  appendEvidenceNode,
  appendTrafficNode,
  appendAssetNode,
  appendEdge,
  intentNodeId,
  goalNodeId,
  factNodeId,
  hintNodeId,
  findingNodeId,
  evidenceNodeId,
  assetNodeId,
  rootGoalNodeId,
} from "../graph/exploration.mjs"
import {
  mergeBudgets,
  initialBudgetUsage,
  consumeBudget,
  getBudgetSummary,
  assertBudgetAvailable,
} from "../execution/budgets.mjs"
import {
  readIntents,
  findIntent,
  writeIntentVersion,
  intentFingerprint,
  findActiveIntentByFingerprint,
  claimNextIntent,
  requeueStaleIntents,
  completeIntentRecord,
} from "../execution/queue.mjs"
import { isWorkerRole, WORKER_ROLE_NAMES } from "../workers/registry.mjs"
import {
  listTrafficRecords,
  getTrafficRecord,
} from "../traffic/recorder.mjs"
import {
  EVIDENCE_KINDS,
  SEVERITIES,
  addEvidenceRecord,
  addFindingRecord,
  validateFindingRecord,
  retestFindingRecord,
  readEvidence,
  findEvidence,
  readFindings,
  findFinding,
  findingsSummary,
  findingProofBasis,
} from "../validation/findings.mjs"
import {
  buildReportData,
  renderReportMarkdown,
  writeReportFiles,
} from "../reporting/report.mjs"
import { buildPlannerSnapshot } from "../planner/planner.mjs"

const DEFAULT_APPROVAL_POLICY = "ask"

function getAudit(engine, input) {
  const auditId = requireNonEmptyString(input?.auditId, "auditId", { maxLength: 120 })
  return engine.loadAudit(auditId)
}

function assertNotFinalized(audit) {
  if (audit && audit.finalizedAt) {
    throw new ValidationError(
      `Audit "${audit.auditId}" is finalized; mutating operations are not allowed (status: ${audit.status})`,
    )
  }
}

function getMutableAudit(engine, input) {
  const loaded = getAudit(engine, input)
  assertNotFinalized(loaded.audit)
  return loaded
}

export function normalizePrincipal(principal) {
  if (!principal || typeof principal !== "object" || Array.isArray(principal)) return null
  if (principal.type === "human") {
    if (typeof principal.id !== "string" || !principal.id.trim()) return null
    const out = { type: "human", id: principal.id.trim().slice(0, 200) }
    if (typeof principal.source === "string" && principal.source.trim()) {
      out.source = principal.source.trim().slice(0, 100)
    }
    return out
  }
  if (principal.type === "agent") {
    if (typeof principal.agent !== "string" || !principal.agent.trim()) return null
    const out = { type: "agent", agent: principal.agent.trim().slice(0, 200) }
    if (principal.sessionID !== undefined && principal.sessionID !== null) {
      out.sessionID = String(principal.sessionID).slice(0, 200)
    }
    return out
  }
  return null
}

function requirePrincipal(context) {
  const normalized = normalizePrincipal(context && context.principal)
  if (!normalized) {
    throw new SecurityEngineError(
      "A valid principal is required ({type:'human', id} or {type:'agent', agent})",
      "FORBIDDEN",
    )
  }
  return normalized
}

function actorId(context) {
  const p = context?.principal
  const normalized = normalizePrincipal(p)
  if (!normalized) return "unknown"
  return normalized.type === "human" ? normalized.id : normalized.agent
}

/**
 * Canonical actor identity. Agents always get their principal agent id
 * (caller-supplied workerId/reporter/verifier fields are ignored). Humans may
 * provide an explicit worker label, falling back to their principal id.
 */
function canonicalActor(context, inputWorker) {
  const principal = requirePrincipal(context)
  if (principal.type === "agent") return principal.agent
  if (inputWorker !== undefined && inputWorker !== null && inputWorker !== "") {
    if (typeof inputWorker !== "string") {
      throw new ValidationError("workerId must be a string")
    }
    const trimmed = inputWorker.trim()
    if (trimmed) return trimmed.slice(0, 200)
  }
  return principal.id || "operator"
}

function principalActor(context) {
  const principal = requirePrincipal(context)
  return principal.type === "human" ? principal.id : principal.agent
}

function isHumanContext(context) {
  return Boolean(context && context.principal && context.principal.type === "human")
}

function isJudgeContext(context) {
  const p = normalizePrincipal(context && context.principal)
  return Boolean(p && p.type === "agent" && p.agent === "security-judge")
}

function unauthorizedIfNotHumanOrJudge(context, label) {
  if (isHumanContext(context) || isJudgeContext(context)) return
  throw new SecurityEngineError(
    `${label} requires a human principal or the security-judge agent`,
    "FORBIDDEN",
  )
}

function summarizeApproval(a) {
  return {
    id: a.id,
    status: a.status,
    decision: a.decision ?? null,
    action: a.action,
    actionFingerprint: a.actionFingerprint,
    reason: a.reason,
    risk: a.risk,
    workerId: a.workerId || null,
    intentId: a.intentId || null,
    requestedBy: a.requestedBy || null,
    createdAt: a.createdAt,
    decidedBy: a.decidedBy || null,
    decidedByType: a.decidedByType || null,
    decisionSource: a.decisionSource || null,
    decidedAt: a.decidedAt || null,
    decisionReason: a.decisionReason || "",
    autoApproved: Boolean(a.autoApproved),
  }
}

function validateAuthorization(authorization) {
  if (!authorization || typeof authorization !== "object" || Array.isArray(authorization)) {
    throw new ValidationError("authorization must be an object with authorized: true and authorizedBy")
  }
  if (authorization.authorized !== true) {
    throw new ValidationError("authorization.authorized must be true (explicit human authorization is required)")
  }
  const authorizedBy = requireNonEmptyString(authorization.authorizedBy, "authorization.authorizedBy", { maxLength: 200 })
  const out = { authorized: true, authorizedBy }
  for (const key of ["reference", "window", "notes", "ticket", "contact"]) {
    if (authorization[key] !== undefined && authorization[key] !== null) {
      if (typeof authorization[key] === "string") out[key] = authorization[key].slice(0, 1000)
      else if (typeof authorization[key] === "number" || typeof authorization[key] === "boolean") out[key] = authorization[key]
    }
  }
  if (authorization.authorizedAt !== undefined && typeof authorization.authorizedAt === "string") {
    out.authorizedAt = authorization.authorizedAt.slice(0, 100)
  }
  return out
}

function validateRules(rules) {
  if (rules === undefined || rules === null) return []
  if (!Array.isArray(rules)) throw new ValidationError("rules must be an array")
  if (rules.length > 500) throw new ValidationError("too many rules (max 500)")
  const out = []
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i]
    if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
      throw new ValidationError(`rules[${i}] must be an object`)
    }
    const kind = rule.kind
    if (!["string", "regex", "argv"].includes(kind)) {
      throw new ValidationError(`rules[${i}].kind must be string, regex or argv`)
    }
    const effect = rule.effect
    if (!["allow", "deny", "ask"].includes(effect)) {
      throw new ValidationError(`rules[${i}].effect must be allow, deny or ask`)
    }
    let pattern
    if (kind === "argv") {
      if (Array.isArray(rule.pattern)) {
        if (!rule.pattern.length || rule.pattern.some((t) => typeof t !== "string" || !t.length)) {
          throw new ValidationError(`rules[${i}].pattern must be a non-empty array of strings`)
        }
        pattern = [...rule.pattern]
      } else if (typeof rule.pattern === "string" && rule.pattern.trim()) {
        pattern = rule.pattern
      } else {
        throw new ValidationError(`rules[${i}].pattern must be an argv array or command string`)
      }
    } else if (typeof rule.pattern === "string" && rule.pattern.length) {
      pattern = rule.pattern
    } else {
      throw new ValidationError(`rules[${i}].pattern must be a non-empty string`)
    }
    if (kind === "regex") {
      let source = pattern
      let flags = "i"
      const slashMatch = /^\/(.*)\/([a-z]*)$/s.exec(pattern)
      if (slashMatch) {
        source = slashMatch[1]
        flags = slashMatch[2] || "i"
      }
      try {
        new RegExp(source, flags)
      } catch (error) {
        throw new ValidationError(`rules[${i}].pattern is not a valid regex: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    const outRule = {
      id: typeof rule.id === "string" && rule.id.trim() ? rule.id.trim().slice(0, 80) : `rule-${i + 1}`,
      kind,
      pattern,
      effect,
    }
    if (rule.scope !== undefined && rule.scope !== null && rule.scope !== "") {
      if (typeof rule.scope !== "string") throw new ValidationError(`rules[${i}].scope must be a string`)
      outRule.scope = rule.scope.trim().slice(0, 200)
    }
    out.push(outRule)
  }
  return out
}

function touchEmptyFile(file) {
  try {
    const fd = fs.openSync(file, "a")
    fs.closeSync(fd)
  } catch {
    // Best-effort; files are created on first append.
  }
}

function listAuditDirectories(engine) {
  let entries = []
  try {
    entries = fs.readdirSync(engine.paths.auditsDir, { withFileTypes: true })
  } catch {
    return []
  }
  return entries.filter((e) => e.isDirectory()).map((e) => e.name)
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

async function createProject(engine, input) {
  const project = engine.createProjectRecord({
    projectId: input.projectId,
    name: input.name,
    description: input.description,
  })
  return { project, projectId: project.projectId }
}

async function listProjects(engine) {
  return { projects: engine.listProjects() }
}

// ---------------------------------------------------------------------------
// Audits
// ---------------------------------------------------------------------------

function normalizeActionInput(action, input = {}) {
  if (action && typeof action === "object" && !Array.isArray(action)) return action
  if (typeof action === "string" && action.trim()) {
    const raw = action.trim()
    const lower = raw.toLowerCase()
    let type = "sensitive"
    if (lower.startsWith("http")) type = "http"
    else if (lower.startsWith("web") || lower.startsWith("browser")) type = "web"
    else if (lower.startsWith("shell") || lower.startsWith("exec") || lower.startsWith("command")) type = "shell"
    else if (lower.startsWith("tool")) type = "tool"
    const out = { type, tool: raw }
    if (typeof input.target === "string" && input.target.trim()) out.target = input.target.trim()
    if (typeof input.command === "string" && input.command.trim()) out.command = input.command
    return out
  }
  return action
}

async function createAudit(engine, input, context) {
  if (!isHumanContext(context)) {
    throw new SecurityEngineError("security.createAudit is human-only and cannot be called by agents", "FORBIDDEN")
  }
  const name = requireNonEmptyString(input.name, "audit name", { maxLength: 200 })
  const goal = optionalString(input.goal, "audit goal", { maxLength: 4000 }) || name
  const description = optionalString(input.description, "description", { maxLength: 4000 }) || ""
  const scope = validateScopeInput(input.scope)
  const authorization = validateAuthorization(input.authorization)
  const rules = validateRules(input.rules)
  const budgets = mergeBudgets(engine.config.defaultBudgets, input.budgets)
  let approvalPolicy = DEFAULT_APPROVAL_POLICY
  if (input.approvalPolicy !== undefined) {
    if (!["allow", "ask", "deny"].includes(input.approvalPolicy)) {
      throw new ValidationError('approvalPolicy must be "allow", "ask" or "deny"')
    }
    approvalPolicy = input.approvalPolicy
  }
  const tags = optionalStringArray(input.tags, "tags", { maxItems: 50 })
  const project = engine.ensureProjectForAudit({
    projectId: input.projectId,
    projectName: input.projectName,
    fallbackName: name,
  })

  const auditId = newId("aud")
  const ap = ensureAuditDirs(engine.paths, auditId)
  const now = nowIso()
  const audit = {
    schemaVersion: SCHEMA_VERSION,
    auditId,
    projectId: project.projectId,
    name,
    goal,
    description,
    status: "created",
    scope,
    scopeSummary: scopeSummary(normalizeScope(scope)),
    authorization,
    rules,
    budgets,
    approvalPolicy,
    tags,
    goals: [],
    approvals: [],
    budgetUsage: initialBudgetUsage(),
    runId: 1,
    wakeCounter: 0,
    wakeReason: null,
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    completedAt: null,
    finalizedAt: null,
    finalizedBy: null,
    finalVerdict: null,
    finalSummary: "",
  }
  writeJsonAtomic(ap.auditFile, audit, { backup: true })
  appendRootGoalNode(ap.graphFile, audit)
  for (const file of [ap.intentsFile, ap.eventsFile, ap.trafficFile, ap.evidenceFile, ap.findingsFile]) {
    touchEmptyFile(file)
  }
  engine.appendEvent(ap, auditId, "audit_created", context, {
    projectId: project.projectId,
    name,
    status: "created",
    authorizedBy: authorization.authorizedBy,
  })
  return { auditId, audit }
}

async function listAudits(engine, input) {
  const filterProject = input.projectId !== undefined && input.projectId !== null && input.projectId !== ""
    ? sanitizeId(input.projectId, "projectId")
    : null
  const audits = []
  for (const dirName of listAuditDirectories(engine)) {
    let id
    try {
      id = sanitizeId(dirName, "auditId")
    } catch {
      continue
    }
    const ap = storeAuditPaths(engine.paths, id)
    if (!fs.existsSync(ap.auditFile) && !fs.existsSync(`${ap.auditFile}.bak`)) continue
    let audit
    try {
      const { audit: loaded } = engine.loadAudit(id)
      audit = loaded
    } catch {
      continue
    }
    if (filterProject && audit.projectId !== filterProject) continue
    audits.push({
      auditId: audit.auditId,
      projectId: audit.projectId,
      name: audit.name,
      goal: audit.goal,
      status: audit.status,
      tags: audit.tags || [],
      createdAt: audit.createdAt,
      updatedAt: audit.updatedAt,
      startedAt: audit.startedAt || null,
      completedAt: audit.completedAt || null,
    })
  }
  audits.sort(
    (a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.auditId).localeCompare(String(b.auditId)),
  )
  return { audits }
}

async function getAuditOperation(engine, input) {
  const { audit } = getAudit(engine, input)
  return { audit }
}

async function startAudit(engine, input, context) {
  if (!isHumanContext(context)) {
    throw new SecurityEngineError("security.startAudit is human-only and cannot be called by agents", "FORBIDDEN")
  }
  const { audit, ap } = getMutableAudit(engine, input)
  validateAuthorization(audit.authorization)
  validateScopeInput(audit.scope)
  if (audit.status === "completed" || audit.status === "failed" || audit.finalizedAt) {
    throw new ValidationError(`Audit cannot be started (status: ${audit.status})`)
  }
  const now = nowIso()
  audit.status = "running"
  if (!audit.startedAt) audit.startedAt = now
  audit.runId = (audit.runId || 1) + 1
  if (!audit.budgetUsage) audit.budgetUsage = initialBudgetUsage()
  if (!audit.budgetUsage.startedAt) audit.budgetUsage.startedAt = now
  audit.wakeReason = "audit_started"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "audit_started", context, { status: "running", runId: audit.runId })
  return { auditId: audit.auditId, status: audit.status, audit }
}

async function pauseAudit(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  if (audit.status === "completed" || audit.status === "failed" || audit.finalizedAt) {
    throw new ValidationError(`Audit cannot be paused (status: ${audit.status})`)
  }
  const reason = optionalString(input.reason, "reason", { maxLength: 2000 }) || ""
  audit.status = "paused"
  audit.pausedAt = nowIso()
  audit.pauseReason = reason
  audit.wakeReason = "audit_paused"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "audit_paused", context, { reason, actor: actorId(context) })
  return { auditId: audit.auditId, status: audit.status, audit }
}

async function resumeAudit(engine, input, context) {
  if (!isHumanContext(context)) {
    throw new SecurityEngineError("security.resumeAudit is human-only and cannot be called by agents", "FORBIDDEN")
  }
  const { audit, ap } = getMutableAudit(engine, input)
  if (audit.status === "completed" || audit.status === "failed" || audit.finalizedAt) {
    throw new ValidationError(`Audit cannot be resumed (status: ${audit.status})`)
  }
  const now = nowIso()
  audit.status = "running"
  audit.resumedAt = now
  if (!audit.startedAt) audit.startedAt = now
  audit.runId = (audit.runId || 1) + 1
  if (!audit.budgetUsage) audit.budgetUsage = initialBudgetUsage()
  if (!audit.budgetUsage.startedAt) audit.budgetUsage.startedAt = now
  audit.wakeReason = "audit_resumed"
  const requeued = requeueStaleIntents(ap, {
    audit,
    reason: "requeued on resume (lease expired or from paused run)",
    now: Date.now(),
  })
  for (const intent of requeued) {
    appendIntentNode(ap.graphFile, intent)
    engine.appendEvent(ap, audit.auditId, "intent_requeued", context, {
      intentId: intent.id,
      reason: intent.requeueReason,
    })
  }
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "audit_resumed", context, {
    status: "running",
    runId: audit.runId,
    requeued: requeued.map((i) => i.id),
  })
  return { auditId: audit.auditId, status: audit.status, requeued: requeued.map((i) => i.id), audit }
}

async function getStatus(engine, input) {
  const { audit, ap } = getAudit(engine, input)
  const intents = readIntents(ap)
  const findings = readFindings(ap)
  const evidence = readEvidence(ap)
  const assets = listProjectAssets(engine.paths, audit.projectId)
  const graph = readExploration(ap.graphFile)
  const trafficItems = latestById(readJsonl(ap.trafficFile).items, "id")
  const budgets = getBudgetSummary(audit, engine.config)
  const coverage = computeCoverage({ audit, graph, intents, findings, assets })
  const pendingApprovals = (audit.approvals || []).filter((a) => a.status === "pending").map(summarizeApproval)
  const factsCount = graph.nodes.filter((n) => n.type === "fact").length
  const queued = intents.filter((i) => i.status === "queued").length
  const running = intents.filter((i) => i.status === "running").length
  const recentEvents = engine.readEvents(ap, 25)
  return {
    auditId: audit.auditId,
    projectId: audit.projectId,
    name: audit.name,
    goal: audit.goal,
    status: audit.status,
    scope: audit.scope,
    authorization: audit.authorization,
    counts: {
      assets: assets.length,
      intents: intents.length,
      queued,
      running,
      facts: factsCount,
      findings: findings.length,
      evidence: evidence.length,
      traffic: trafficItems.length,
      pendingApprovals: pendingApprovals.length,
    },
    goals: (audit.goals || []).map((g) => ({
      id: g.id,
      title: g.title,
      description: g.description || "",
      successCriteria: g.successCriteria || "",
      priority: g.priority ?? 0,
      status: g.status,
      summary: g.summary || "",
      evidenceIds: g.evidenceIds || [],
    })),
    intents: intents.map((i) => ({
      id: i.id,
      goalId: i.goalId,
      title: i.title,
      workerRole: i.workerRole,
      status: i.status,
      target: i.target || null,
      priority: i.priority ?? 0,
      workerId: i.workerId || null,
      createdAt: i.createdAt,
      updatedAt: i.updatedAt,
    })),
    findingsSummary: findingsSummary(findings),
    coverage,
    budgets,
    pendingApprovals,
    recentEvents,
  }
}

// ---------------------------------------------------------------------------
// Scope / guard / approvals
// ---------------------------------------------------------------------------

async function checkScope(engine, input) {
  const { audit } = getAudit(engine, input)
  const target = requireNonEmptyString(input.target, "target", { maxLength: 4096 })
  const action = optionalString(input.action, "action", { maxLength: 100 })
  const decision = await checkScopeResolved(audit.scope, target, {
    action,
    resolver: engine.dnsResolver,
  })
  return {
    allowed: decision.allowed,
    normalized: decision.normalized,
    reason: decision.reason,
    decision: decision.decision,
    resolvedAddresses: decision.resolvedAddresses || [],
  }
}

async function checkAction(engine, input) {
  const { audit } = getAudit(engine, input)
  const action = normalizeActionInput(input.action, input)
  if (!action || typeof action !== "object" || Array.isArray(action)) {
    throw new ValidationError("action object is required")
  }
  const approvalId = optionalString(input.approvalId, "approvalId", { maxLength: 120 })
  const result = await evaluateActionResolved({
    audit,
    config: engine.config,
    action,
    approvalId: approvalId || undefined,
    approvals: Array.isArray(audit.approvals) ? audit.approvals : [],
    resolver: engine.dnsResolver,
  })
  const out = {
    decision: result.decision,
    reason: result.reason,
    risk: result.risk,
  }
  if (result.approvalId) out.approvalId = result.approvalId
  else if (approvalId) out.approvalId = approvalId
  return out
}

async function requestApproval(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const action = normalizeActionInput(input.action, input)
  if (!action || typeof action !== "object" || Array.isArray(action)) {
    throw new ValidationError("action object is required")
  }
  const reason = requireNonEmptyString(input.reason, "reason", { maxLength: 2000 })
  let riskInput
  if (input.risk !== undefined && input.risk !== null) {
    if (typeof input.risk !== "number" || !Number.isFinite(input.risk) || input.risk < 0 || input.risk > 100) {
      throw new ValidationError("risk must be a number between 0 and 100")
    }
    riskInput = input.risk
  }
  const workerId = canonicalActor(context, input.workerId)
  let intentId = null
  if (input.intentId !== undefined && input.intentId !== null && input.intentId !== "") {
    const intent = findIntent(ap, String(input.intentId))
    if (!intent) throw new ValidationError(`intent "${input.intentId}" not found in this audit`)
    intentId = intent.id
  }
  const guard = await evaluateActionResolved({
    audit,
    config: engine.config,
    action,
    approvals: [],
    resolver: engine.dnsResolver,
  })
  if (guard.decision === "deny") {
    throw new SecurityEngineError(`Action blocked by guard: ${guard.reason}`, "ACTION_DENIED", {
      reason: guard.reason,
      risk: guard.risk,
    })
  }
  const now = nowIso()
  const fingerprint = actionFingerprint(action)
  const autoApproved = guard.decision === "allow"
  const approval = {
    schemaVersion: SCHEMA_VERSION,
    id: newId("apr"),
    auditId: audit.auditId,
    action: cloneJson(action),
    actionFingerprint: fingerprint,
    reason,
    risk: riskInput !== undefined ? Math.max(guard.risk, riskInput) : guard.risk,
    status: autoApproved ? "approved" : "pending",
    decision: autoApproved ? "approve" : null,
    workerId,
    intentId,
    requestedBy: workerId,
    createdAt: now,
    decidedBy: autoApproved ? "engine-policy" : null,
    decidedByType: autoApproved ? "policy" : null,
    decisionSource: autoApproved ? "guard-allow" : null,
    decidedAt: autoApproved ? now : null,
    decisionReason: autoApproved ? guard.reason : "",
    autoApproved,
  }
  if (!Array.isArray(audit.approvals)) audit.approvals = []
  audit.approvals.push(approval)
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "approval_requested", context, {
    approvalId: approval.id,
    status: approval.status,
    risk: approval.risk,
    actionType: action.type,
    target: typeof action.target === "string" ? action.target.slice(0, 300) : null,
    autoApproved,
  })
  return { approval, approvalId: approval.id }
}

async function listApprovals(engine, input) {
  const { audit } = getAudit(engine, input)
  const status = optionalString(input.status, "status", { maxLength: 20 })
  if (status && !["pending", "approved", "denied"].includes(status)) {
    throw new ValidationError('status must be "pending", "approved" or "denied"')
  }
  const approvals = (audit.approvals || [])
    .filter((a) => !status || a.status === status)
    .map(summarizeApproval)
  return { approvals }
}

async function approveAction(engine, input, context) {
  if (!context || !context.principal || context.principal.type !== "human") {
    throw new SecurityEngineError(
      "security.approveAction is human-only and cannot be called by agents",
      "FORBIDDEN",
    )
  }
  const { audit, ap } = getMutableAudit(engine, input)
  const approvalId = requireNonEmptyString(input.approvalId, "approvalId", { maxLength: 120 })
  const decision = input.decision === undefined || input.decision === null || input.decision === ""
    ? "approve"
    : input.decision
  if (decision !== "approve" && decision !== "deny") {
    throw new ValidationError('decision must be "approve" or "deny"')
  }
  const reason = optionalString(input.reason, "reason", { maxLength: 2000 }) || ""
  const approvals = Array.isArray(audit.approvals) ? audit.approvals : []
  const approval = approvals.find((a) => a && a.id === approvalId)
  if (!approval) {
    throw new EngineError(`Approval "${approvalId}" was not found in this audit`, "NOT_FOUND")
  }
  if (approval.status !== "pending") {
    throw new ValidationError(`Approval "${approvalId}" has already been decided (${approval.status})`)
  }
  const now = nowIso()
  const approverId = context.principal.id ? String(context.principal.id) : "human"
  approval.status = decision === "approve" ? "approved" : "denied"
  approval.decision = decision
  approval.decidedBy = approverId
  approval.decidedByType = "human"
  approval.decisionSource = optionalString(context.principal.source, "principal.source", { maxLength: 100 }) || "human"
  approval.decidedAt = now
  approval.decisionReason = reason
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "approval_decided", context, {
    approvalId: approval.id,
    decision,
    status: approval.status,
    approver: approverId,
    source: approval.decisionSource,
    reason,
    actionFingerprint: approval.actionFingerprint,
  })
  return { approval: summarizeApproval(approval), auditStatus: audit.status }
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

async function registerAsset(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const result = registerAssetRecord({
    paths: engine.paths,
    projectId: audit.projectId,
    scope: audit.scope,
    input,
    config: engine.config,
  })
  appendAssetNode(ap.graphFile, result.asset)
  engine.appendEvent(ap, audit.auditId, "asset_registered", context, {
    assetId: result.asset.id,
    type: result.asset.type,
    value: result.asset.value,
    created: result.created,
  })
  return { asset: result.asset }
}

async function listAssets(engine, input, context) {
  let projectId = null
  if (input.auditId !== undefined && input.auditId !== null && input.auditId !== "") {
    const { audit } = getAudit(engine, input)
    projectId = audit.projectId
    if (input.projectId !== undefined && input.projectId !== null && input.projectId !== "") {
      const requested = sanitizeId(input.projectId, "projectId")
      if (requested !== projectId) {
        throw new ValidationError("projectId does not match the audit's project")
      }
    }
  } else if (input.projectId !== undefined && input.projectId !== null && input.projectId !== "") {
    projectId = sanitizeId(input.projectId, "projectId")
    engine.loadProject(projectId)
  } else {
    throw new ValidationError("auditId or projectId is required")
  }
  let type = optionalString(input.type, "type", { maxLength: 40 })
  if (type) {
    const canonical = normalizeAssetType(type)
    if (!canonical) throw new ValidationError(`type must be one of: ${ASSET_TYPES.join(", ")}`)
    type = canonical
  }
  const assets = listProjectAssets(engine.paths, projectId)
  const filtered = type ? assets.filter((a) => a.type === type) : assets
  return { assets: filtered }
}

// ---------------------------------------------------------------------------
// Planner: goals / intents / facts / hints
// ---------------------------------------------------------------------------

async function setGoals(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  if (audit.status === "completed" || audit.status === "failed" || audit.finalizedAt) {
    throw new ValidationError(`Cannot set goals on an audit in status "${audit.status}"`)
  }
  if (!Array.isArray(input.goals) || input.goals.length === 0) {
    throw new ValidationError("goals must be a non-empty array")
  }
  if (input.goals.length > 100) throw new ValidationError("too many goals (max 100)")
  const seen = new Set()
  const goals = []
  for (let i = 0; i < input.goals.length; i++) {
    const g = input.goals[i]
    if (!g || typeof g !== "object" || Array.isArray(g)) {
      throw new ValidationError(`goals[${i}] must be an object`)
    }
    const title = requireNonEmptyString(g.title, `goals[${i}].title`, { maxLength: 300 })
    let id
    if (g.id !== undefined && g.id !== null && g.id !== "") {
      id = sanitizeId(g.id, `goals[${i}].id`)
      if (id === "goal-root") throw new ValidationError('goal id "goal-root" is reserved')
    } else {
      id = newId("goal")
    }
    if (seen.has(id)) throw new ValidationError(`Duplicate goal id "${id}"`)
    seen.add(id)
    let priority = 0
    if (g.priority !== undefined && g.priority !== null) {
      if (typeof g.priority !== "number" || !Number.isFinite(g.priority)) {
        throw new ValidationError(`goals[${i}].priority must be a number`)
      }
      priority = g.priority
    }
    goals.push({
      id,
      title,
      description: optionalString(g.description, `goals[${i}].description`, { maxLength: 4000 }) || "",
      successCriteria: optionalString(g.successCriteria, `goals[${i}].successCriteria`, { maxLength: 4000 }) || "",
      priority,
      status: "open",
      waived: false,
      evidenceIds: [],
      createdAt: nowIso(),
    })
  }
  audit.goals = goals
  for (const goal of goals) {
    appendGoalNode(ap.graphFile, goal)
  }
  audit.wakeReason = "goals_set"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "goals_set", context, {
    goals: goals.map((g) => ({ id: g.id, title: g.title, priority: g.priority })),
  })
  return { goals }
}

async function addIntent(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  if (audit.status === "completed" || audit.status === "failed" || audit.finalizedAt) {
    throw new ValidationError(`Cannot add intents to an audit in status "${audit.status}"`)
  }
  const title = requireNonEmptyString(input.title, "intent title", { maxLength: 300 })
  const description = optionalString(input.description, "description", { maxLength: 4000 }) || ""
  const workerRole = input.workerRole
  if (!isWorkerRole(workerRole)) {
    throw new ValidationError(`workerRole must be one of: ${WORKER_ROLE_NAMES.join(", ")}`)
  }
  const goals = Array.isArray(audit.goals) ? audit.goals : []
  let goal = null
  if (input.goalId !== undefined && input.goalId !== null && input.goalId !== "") {
    const goalId = sanitizeId(input.goalId, "goalId")
    goal = goals.find((g) => g.id === goalId) || null
    if (!goal) throw new ValidationError(`Goal "${goalId}" was not found in this audit`)
  } else {
    goal = goals.find((g) => g.status !== "met" && !g.waived) || null
    if (!goal) throw new ValidationError("No open goal available; call security.setGoals first")
  }
  if (goal.status === "met") {
    throw new ValidationError(`Goal "${goal.id}" is already met`)
  }
  const assetIds = []
  if (input.assetIds !== undefined && input.assetIds !== null) {
    if (!Array.isArray(input.assetIds)) throw new ValidationError("assetIds must be an array")
    for (const assetId of input.assetIds) {
      if (typeof assetId !== "string" || !assetId.trim()) throw new ValidationError("assetIds entries must be strings")
      const asset = findProjectAsset(engine.paths, audit.projectId, assetId.trim())
      if (!asset) throw new ValidationError(`Asset "${assetId}" does not exist in project "${audit.projectId}"`)
      if (!assetIds.includes(asset.id)) assetIds.push(asset.id)
    }
  }
  let target = null
  let normalizedTarget = ""
  if (input.target !== undefined && input.target !== null && input.target !== "") {
    target = requireNonEmptyString(input.target, "target", { maxLength: 4096 })
    const decision = checkScopeDecision(audit.scope, target, { action: "intent" })
    if (!decision.allowed) {
      throw new ScopeError(`Intent target rejected: ${decision.reason}`, {
        normalized: decision.normalized,
        reason: decision.reason,
      })
    }
    normalizedTarget = decision.normalized
  }
  let payload = null
  if (input.payload !== undefined && input.payload !== null) {
    try {
      const text = JSON.stringify(input.payload)
      if (text.length > 16384) throw new ValidationError("intent payload is too large (max 16 KiB)")
      payload = JSON.parse(text)
    } catch (error) {
      if (error instanceof ValidationError) throw error
      throw new ValidationError("intent payload must be JSON-serializable")
    }
  }
  let priority = 0
  if (input.priority !== undefined && input.priority !== null) {
    if (typeof input.priority !== "number" || !Number.isFinite(input.priority)) {
      throw new ValidationError("priority must be a number")
    }
    priority = input.priority
  }
  const fingerprint = intentFingerprint({ goalId: goal.id, title, workerRole, normalizedTarget, assetIds })
  const existing = findActiveIntentByFingerprint(ap, fingerprint)
  if (existing) {
    return { intent: existing, duplicate: true }
  }
  const existingIntents = readIntents(ap)
  const maxIntents = engine.config.maxIntents || 500
  if (existingIntents.length >= maxIntents) {
    throw new BudgetExceededError(`Intent budget exceeded: maxIntents ${maxIntents} reached`, {
      field: "maxIntents",
      limit: maxIntents,
      used: existingIntents.length,
    })
  }
  const now = nowIso()
  const intent = {
    schemaVersion: SCHEMA_VERSION,
    id: newId("intent"),
    auditId: audit.auditId,
    goalId: goal.id,
    title,
    description,
    workerRole,
    assetIds,
    target,
    normalizedTarget: normalizedTarget || null,
    payload,
    priority,
    status: "queued",
    fingerprint,
    workerId: null,
    claimedBy: null,
    claimedAt: null,
    leaseUntil: null,
    runId: null,
    attempts: 0,
    result: null,
    createdAt: now,
    updatedAt: now,
  }
  writeIntentVersion(ap, intent)
  appendIntentNode(ap.graphFile, intent)
  appendEdge(ap.graphFile, { from: goalNodeId(goal.id), to: intentNodeId(intent.id), type: "spawns" })
  for (const assetId of assetIds) {
    appendEdge(ap.graphFile, { from: intentNodeId(intent.id), to: assetNodeId(assetId), type: "anchors" })
  }
  audit.wakeCounter = (audit.wakeCounter || 0) + 1
  audit.wakeReason = "intent_queued"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "intent_queued", context, {
    intentId: intent.id,
    goalId: goal.id,
    workerRole,
    title,
    target: target || null,
  })
  return { intent }
}

async function claimIntent(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  if (audit.status !== "running") {
    throw new ValidationError(`Audit must be running to claim intents (status: ${audit.status})`)
  }
  const workerId = canonicalActor(context, input.workerId)
  let role = optionalString(input.role, "role", { maxLength: 40 })
  if (role && !isWorkerRole(role)) {
    throw new ValidationError(`role must be one of: ${WORKER_ROLE_NAMES.join(", ")}`)
  }
  assertBudgetAvailable(audit, { config: engine.config })
  const intentId = optionalString(input.intentId, "intentId", { maxLength: 120 })
  const leaseMs = engine.config.intentLeaseMs || 15 * 60 * 1000
  const claimed = claimNextIntent(ap, {
    audit,
    workerId,
    role: role || null,
    intentId,
    leaseMs,
  })
  if (!claimed) return { intent: null }
  appendIntentNode(ap.graphFile, claimed)
  audit.wakeReason = "intent_claimed"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "intent_claimed", context, {
    intentId: claimed.id,
    workerId,
    role: claimed.workerRole,
    goalId: claimed.goalId,
  })
  return { intent: claimed }
}

async function completeIntent(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const intentId = requireNonEmptyString(input.intentId, "intentId", { maxLength: 120 })
  const status = input.status
  if (!["done", "failed", "blocked"].includes(status)) {
    throw new ValidationError('status must be "done", "failed" or "blocked"')
  }
  const human = isHumanContext(context)
  const workerId = canonicalActor(context, input.workerId)
  const intent = findIntent(ap, intentId)
  if (!intent) throw new EngineError(`Intent "${intentId}" was not found in this audit`, "NOT_FOUND")
  if (intent.status !== "running") {
    throw new ValidationError(`Intent "${intentId}" is not running (status: ${intent.status})`)
  }
  const owner = intent.workerId || intent.claimedBy
  if (!human && owner !== workerId) {
    throw new SecurityEngineError(
      `Intent "${intentId}" can only be completed by its owning worker or a human`,
      "FORBIDDEN",
    )
  }
  const summary = optionalString(input.summary, "summary", { maxLength: 8000 }) || ""
  const hint = optionalString(input.hint, "hint", { maxLength: 4000 }) || ""
  const updated = completeIntentRecord(ap, intent, { status, summary, hint, workerId: owner || workerId })
  appendIntentNode(ap.graphFile, updated)
  let hintRecord = null
  if (hint) {
    const now = nowIso()
    hintRecord = {
      schemaVersion: SCHEMA_VERSION,
      id: newId("hint"),
      auditId: audit.auditId,
      text: hint,
      workerId,
      intentId: updated.id,
      createdAt: now,
    }
    appendHintNode(ap.graphFile, hintRecord)
    appendEdge(ap.graphFile, { from: intentNodeId(updated.id), to: hintNodeId(hintRecord.id), type: "derived_from" })
  }
  audit.wakeCounter = (audit.wakeCounter || 0) + 1
  audit.wakeReason = `intent_${status}`
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, `intent_${status}`, context, {
    intentId: updated.id,
    workerId,
    status,
    summary: summary.slice(0, 1000),
    hasHint: Boolean(hint),
  })
  return { intent: updated, audit, ...(hintRecord ? { hint: hintRecord } : {}) }
}

async function proveGoal(engine, input, context) {
  unauthorizedIfNotHumanOrJudge(context, "proveGoal")
  const { audit, ap } = getMutableAudit(engine, input)
  const goalId = requireNonEmptyString(input.goalId, "goalId", { maxLength: 120 })
  const goal = (audit.goals || []).find((g) => g.id === goalId)
  if (!goal) throw new EngineError(`Goal "${goalId}" was not found in this audit`, "NOT_FOUND")
  if (goal.status === "met") {
    throw new ValidationError(`Goal "${goalId}" is already met`)
  }
  const summary = optionalString(input.summary, "summary", { maxLength: 4000 }) || ""
  const actor = principalActor(context)

  let suppliedEvidenceIds = null
  if (input.evidenceIds !== undefined && input.evidenceIds !== null) {
    if (!Array.isArray(input.evidenceIds)) throw new ValidationError("evidenceIds must be an array")
    suppliedEvidenceIds = []
    for (const id of input.evidenceIds) {
      if (typeof id !== "string" || !id.trim()) throw new ValidationError("evidenceIds entries must be strings")
      const ev = findEvidence(ap, id.trim())
      if (!ev) throw new ValidationError(`Evidence "${id}" was not found in this audit`)
      if (!suppliedEvidenceIds.includes(ev.id)) suppliedEvidenceIds.push(ev.id)
    }
  }

  const findings = readFindings(ap)
  const linkedVerified = []
  const bases = new Map()
  for (const finding of findings) {
    if (finding.status !== "verified") continue
    let linked = finding.goalId === goalId
    if (!linked && finding.intentId) {
      const intent = findIntent(ap, finding.intentId)
      linked = Boolean(intent && intent.goalId === goalId)
    }
    if (!linked) continue
    const basis = findingProofBasis(ap, finding)
    if (!basis.backed) continue
    bases.set(finding.id, basis)
    linkedVerified.push(finding)
  }
  if (linkedVerified.length === 0) {
    throw new ValidationError(
      "proveGoal is evidence-backed: requires at least one verified finding linked to this goal with bound evidence or proof/verification/baseline traffic",
    )
  }

  const linkedFindingIds = new Set(linkedVerified.map((f) => f.id))
  const linkedTrafficIds = new Set()
  const allowedEvidenceIds = new Set()
  for (const finding of linkedVerified) {
    const basis = bases.get(finding.id)
    for (const id of basis.boundEvidenceIds || []) allowedEvidenceIds.add(id)
    for (const id of finding.evidenceIds || []) allowedEvidenceIds.add(id)
    for (const ref of finding.trafficRefs || []) {
      if (ref && typeof ref.trafficId === "string") linkedTrafficIds.add(ref.trafficId)
    }
  }
  for (const ev of readEvidence(ap)) {
    if (ev && (linkedTrafficIds.has(ev.trafficId) || linkedFindingIds.has(ev.findingId))) {
      allowedEvidenceIds.add(ev.id)
    }
  }

  let evidenceIds = []
  if (suppliedEvidenceIds !== null) {
    for (const id of suppliedEvidenceIds) {
      if (!allowedEvidenceIds.has(id)) {
        throw new ValidationError(
          `Evidence "${id}" is not bound to a verified finding linked to goal "${goalId}"`,
        )
      }
      evidenceIds.push(id)
    }
  } else {
    const derived = []
    for (const finding of linkedVerified) {
      for (const id of bases.get(finding.id).evidenceIds || []) {
        if (!derived.includes(id)) derived.push(id)
      }
    }
    evidenceIds = derived
  }

  const now = nowIso()
  goal.status = "met"
  goal.summary = summary
  goal.evidenceIds = evidenceIds
  goal.linkedFindingIds = [...linkedFindingIds]
  goal.provenAt = now
  goal.provenBy = actor
  goal.updatedAt = now
  appendGoalNode(ap.graphFile, goal)
  for (const evId of evidenceIds) {
    appendEdge(ap.graphFile, { from: evidenceNodeId(evId), to: goalNodeId(goal.id), type: "proves" })
  }
  for (const finding of linkedVerified) {
    appendEdge(ap.graphFile, { from: findingNodeId(finding.id), to: goalNodeId(goal.id), type: "proves" })
  }
  audit.wakeCounter = (audit.wakeCounter || 0) + 1
  audit.wakeReason = "goal_proven"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "goal_proven", context, {
    goalId: goal.id,
    evidenceIds,
    linkedFindingIds: goal.linkedFindingIds,
    summary: summary.slice(0, 1000),
    actor,
  })
  return { goal, audit }
}

async function recordFact(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const rawStatement = requireNonEmptyString(input.statement, "statement", { maxLength: 100000 })
  const cap = engine.config.maxStatementLength || 4000
  const statement = rawStatement.length > cap ? rawStatement.slice(0, cap) : rawStatement
  const statementTruncated = rawStatement.length > cap
  const confidence = input.confidence === undefined || input.confidence === null
    ? 0.5
    : input.confidence
  if (typeof confidence !== "number" || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    throw new ValidationError("confidence must be a number between 0 and 1")
  }
  let intentId = null
  if (input.intentId !== undefined && input.intentId !== null && input.intentId !== "") {
    const intent = findIntent(ap, String(input.intentId))
    if (!intent) throw new ValidationError(`intent "${input.intentId}" not found in this audit`)
    intentId = intent.id
  }
  let assetId = null
  if (input.assetId !== undefined && input.assetId !== null && input.assetId !== "") {
    const asset = findProjectAsset(engine.paths, audit.projectId, String(input.assetId))
    if (asset) assetId = asset.id
  }
  const evidenceIds = []
  if (input.evidenceIds !== undefined && input.evidenceIds !== null) {
    if (!Array.isArray(input.evidenceIds)) throw new ValidationError("evidenceIds must be an array")
    for (const id of input.evidenceIds) {
      if (typeof id !== "string" || !id.trim()) throw new ValidationError("evidenceIds entries must be strings")
      const ev = findEvidence(ap, id.trim())
      if (!ev) throw new ValidationError(`Evidence "${id}" was not found in this audit`)
      if (!evidenceIds.includes(ev.id)) evidenceIds.push(ev.id)
    }
  }
  const workerId = canonicalActor(context, input.workerId)
  const fact = {
    schemaVersion: SCHEMA_VERSION,
    id: newId("fact"),
    auditId: audit.auditId,
    intentId,
    workerId,
    assetId,
    statement,
    statementTruncated,
    confidence,
    evidenceIds,
    createdAt: nowIso(),
  }
  appendFactNode(ap.graphFile, fact)
  if (intentId) {
    appendEdge(ap.graphFile, { from: intentNodeId(intentId), to: factNodeId(fact.id), type: "derived_from" })
  }
  if (assetId) {
    appendEdge(ap.graphFile, { from: factNodeId(fact.id), to: assetNodeId(assetId), type: "anchors" })
  }
  for (const evId of evidenceIds) {
    appendEdge(ap.graphFile, { from: evidenceNodeId(evId), to: factNodeId(fact.id), type: "supports" })
  }
  audit.wakeCounter = (audit.wakeCounter || 0) + 1
  audit.wakeReason = "fact_recorded"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "fact_recorded", context, {
    factId: fact.id,
    intentId,
    assetId,
    confidence,
    statementPreview: statement.slice(0, 300),
    statementTruncated,
  })
  return { fact }
}

async function recordHint(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const text = requireNonEmptyString(input.text, "text", { maxLength: 4000 })
  let intentId = null
  if (input.intentId !== undefined && input.intentId !== null && input.intentId !== "") {
    const intent = findIntent(ap, String(input.intentId))
    if (!intent) throw new ValidationError(`intent "${input.intentId}" not found in this audit`)
    intentId = intent.id
  }
  const workerId = canonicalActor(context, input.workerId)
  const hint = {
    schemaVersion: SCHEMA_VERSION,
    id: newId("hint"),
    auditId: audit.auditId,
    text,
    workerId,
    intentId,
    createdAt: nowIso(),
  }
  appendHintNode(ap.graphFile, hint)
  if (intentId) {
    appendEdge(ap.graphFile, { from: intentNodeId(intentId), to: hintNodeId(hint.id), type: "derived_from" })
  }
  audit.wakeCounter = (audit.wakeCounter || 0) + 1
  audit.wakeReason = "hint_recorded"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, "hint_recorded", context, {
    hintId: hint.id,
    intentId,
    workerId,
    text: text.slice(0, 1000),
  })
  return { hint }
}

// ---------------------------------------------------------------------------
// Traffic
// ---------------------------------------------------------------------------

async function recordTraffic(engine, input, context) {
  const auditId = requireNonEmptyString(input?.auditId, "auditId", { maxLength: 120 })
  const { audit } = getMutableAudit(engine, input)
  const workerId = canonicalActor(context, input.workerId)
  const rawUrl = input?.request && typeof input.request.url === "string" ? input.request.url.trim() : ""
  if (rawUrl) {
    const decision = await checkScopeResolved(audit.scope, rawUrl, { resolver: engine.dnsResolver })
    if (!decision.allowed) {
      throw new ScopeError(`Traffic URL rejected: ${decision.reason}`, {
        normalized: decision.normalized,
        reason: decision.reason,
      })
    }
  }
  return engine.recordTrafficInternal(auditId, { ...input, workerId })
}

async function listTraffic(engine, input) {
  const { ap } = getAudit(engine, input)
  const limit = input.limit === undefined ? 50 : Number(input.limit)
  if (!Number.isFinite(limit) || limit <= 0) throw new ValidationError("limit must be a positive number")
  return { traffic: listTrafficRecords(ap, { limit }) }
}

async function getTraffic(engine, input) {
  const { ap } = getAudit(engine, input)
  const trafficId = requireNonEmptyString(input.trafficId, "trafficId", { maxLength: 120 })
  return { traffic: getTrafficRecord(ap, trafficId) }
}

// ---------------------------------------------------------------------------
// Evidence / findings / validation / reports
// ---------------------------------------------------------------------------

async function addEvidence(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const workerId = canonicalActor(context, input.workerId)
  const evidence = addEvidenceRecord({ ap, audit, config: engine.config, input, actor: workerId })
  engine.appendEvent(ap, audit.auditId, "evidence_added", context, {
    evidenceId: evidence.id,
    kind: evidence.kind,
    findingId: evidence.findingId,
    trafficId: evidence.trafficId,
    sha256: evidence.sha256,
    size: evidence.size,
  })
  return { evidence }
}

async function getEvidence(engine, input) {
  const { audit, ap } = getAudit(engine, input)
  const all = readEvidence(ap)
  if (input.evidenceId !== undefined && input.evidenceId !== null && input.evidenceId !== "") {
    const evidenceId = requireNonEmptyString(input.evidenceId, "evidenceId", { maxLength: 120 })
    const item = findEvidence(ap, evidenceId)
    if (!item) throw new EngineError(`Evidence "${evidenceId}" was not found in this audit`, "NOT_FOUND")
    return { evidence: [item], item }
  }
  let filtered = all
  if (input.findingId !== undefined && input.findingId !== null && input.findingId !== "") {
    const findingId = requireNonEmptyString(input.findingId, "findingId", { maxLength: 120 })
    const finding = findFinding(ap, findingId)
    if (!finding) throw new EngineError(`Finding "${findingId}" was not found in this audit`, "NOT_FOUND")
    const ids = new Set(finding.evidenceIds || [])
    filtered = filtered.filter((ev) => ev.findingId === findingId || ids.has(ev.id))
  }
  if (input.trafficId !== undefined && input.trafficId !== null && input.trafficId !== "") {
    const trafficId = requireNonEmptyString(input.trafficId, "trafficId", { maxLength: 120 })
    filtered = filtered.filter((ev) => ev.trafficId === trafficId)
  }
  return { evidence: filtered }
}

async function addFinding(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const workerId = canonicalActor(context, input.workerId)
  const result = addFindingRecord({
    ap,
    paths: engine.paths,
    audit,
    config: engine.config,
    input,
    actor: workerId,
  })
  audit.wakeCounter = (audit.wakeCounter || 0) + 1
  audit.wakeReason = result.merged ? "finding_merged" : "finding_reported"
  engine.saveAudit(audit, ap)
  engine.appendEvent(ap, audit.auditId, result.merged ? "finding_merged" : "finding_reported", context, {
    findingId: result.finding.id,
    merged: Boolean(result.merged),
    severity: result.finding.severity,
    evidenceIds: result.finding.evidenceIds,
    trafficRefIds: (result.finding.trafficRefs || []).map((r) => r.trafficId),
    intentId: result.finding.intentId,
  })
  return { finding: result.finding, findingNodeId: result.findingNodeId, ...(result.merged ? { merged: true } : {}) }
}

async function getFindings(engine, input) {
  const { ap } = getAudit(engine, input)
  if (input.severity !== undefined && input.severity !== null && input.severity !== "") {
    if (!SEVERITIES.includes(input.severity)) {
      throw new ValidationError(`severity must be one of: ${SEVERITIES.join(", ")}`)
    }
  }
  let findings = readFindings(ap)
  if (input.status !== undefined && input.status !== null && input.status !== "") {
    findings = findings.filter((f) => f.status === input.status)
  }
  if (input.severity !== undefined && input.severity !== null && input.severity !== "") {
    findings = findings.filter((f) => f.severity === input.severity)
  }
  return { findings }
}

async function validateFinding(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const verifier = principalActor(context)
  const finding = validateFindingRecord({ ap, audit, config: engine.config, input, verifier })
  engine.appendEvent(ap, audit.auditId, "finding_validated", context, {
    findingId: finding.id,
    verdict: finding.verdict,
    status: finding.status,
    verifier: finding.lastValidation?.verifier,
    reason: (finding.lastValidation?.reason || "").slice(0, 500),
  })
  return { finding }
}

async function retestFinding(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const actor = principalActor(context)
  const result = retestFindingRecord({ ap, audit, config: engine.config, input, actor })
  engine.appendEvent(ap, audit.auditId, "finding_retested", context, {
    findingId: result.finding.id,
    outcome: result.retest.outcome,
    actor: result.retest.actor,
    status: result.finding.status,
    summary: result.retest.summary.slice(0, 500),
  })
  return { finding: result.finding, retest: result.retest }
}

async function getReport(engine, input, context) {
  const { audit, ap } = getAudit(engine, input)
  const format = input.format === undefined || input.format === null ? "markdown" : input.format
  if (format !== "markdown" && format !== "json") {
    throw new ValidationError('format must be "markdown" or "json"')
  }
  const findings = readFindings(ap)
  const evidence = readEvidence(ap)
  const intents = readIntents(ap)
  const assets = listProjectAssets(engine.paths, audit.projectId)
  const graph = readExploration(ap.graphFile)
  const coverage = computeCoverage({ audit, graph, intents, findings, assets })
  const budgets = getBudgetSummary(audit, engine.config)
  const data = buildReportData({ audit, findings, evidence, intents, assets, coverage, budgets })
  const markdown = renderReportMarkdown(data)
  if (format === "json") {
    return { reportPath: ap.reportJsonFile, json: data }
  }
  return { reportPath: ap.reportFile, markdown }
}

// ---------------------------------------------------------------------------
// Budget / finalize / planner snapshot
// ---------------------------------------------------------------------------

async function consumeBudgetOperation(engine, input, context) {
  const { audit, ap } = getMutableAudit(engine, input)
  const workerId = canonicalActor(context, input.workerId)
  let units = {}
  for (const field of ["tokens", "turns", "toolCalls", "requests", "bytes"]) {
    if (input[field] !== undefined) units[field] = input[field]
  }
  if (Object.keys(units).length === 0 && typeof input.kind === "string") {
    if (!["tokens", "turns", "toolCalls", "requests", "bytes"].includes(input.kind)) {
      throw new ValidationError("kind must be one of: tokens, turns, toolCalls, requests, bytes")
    }
    units = { [input.kind]: input.units === undefined ? 1 : input.units }
  }
  if (Object.keys(units).length === 0) {
    throw new ValidationError("at least one budget unit (tokens/turns/toolCalls/requests/bytes) is required")
  }
  let intentId = null
  if (input.intentId !== undefined && input.intentId !== null && input.intentId !== "") {
    const intent = findIntent(ap, String(input.intentId))
    if (!intent) throw new ValidationError(`intent "${input.intentId}" not found in this audit`)
    intentId = intent.id
  }
  try {
    const result = consumeBudget(audit, units, { config: engine.config, intentId })
    engine.saveAudit(audit, ap)
    engine.appendEvent(ap, audit.auditId, "budget_consumed", context, {
      units,
      intentId,
      workerId,
    })
    return { budget: result.budget, exceeded: false }
  } catch (error) {
    if (error instanceof BudgetExceededError) {
      engine.appendEvent(ap, audit.auditId, "budget_exceeded", context, {
        units,
        intentId,
        details: error.details || null,
      })
    }
    throw error
  }
}

async function finalizeAudit(engine, input, context) {
  const isHuman = isHumanContext(context)
  const isJudge = isJudgeContext(context)
  if (!isHuman && !isJudge) {
    throw new SecurityEngineError(
      "finalizeAudit requires a human principal or the security-judge agent",
      "FORBIDDEN",
    )
  }
  const { audit, ap } = getAudit(engine, input)
  if (audit.finalizedAt) {
    throw new ValidationError(`Audit "${audit.auditId}" is already finalized`)
  }
  const verdict = input.verdict
  if (verdict !== "completed" && verdict !== "failed") {
    throw new ValidationError('verdict must be "completed" or "failed"')
  }
  const summary = optionalString(input.summary, "summary", { maxLength: 10000 }) || ""
  const actor = principalActor(context)
  const goals = Array.isArray(audit.goals) ? audit.goals : []
  const findings = readFindings(ap)
  if (verdict === "completed") {
    if (goals.length === 0) {
      throw new ValidationError("Cannot finalize as completed: no goals were defined")
    }
    const unmet = goals.filter((g) => !g.waived && g.status !== "met")
    if (unmet.length > 0) {
      throw new ValidationError(
        `Cannot finalize as completed: goals not met: ${unmet.map((g) => g.id).join(", ")}`,
      )
    }
    const unbacked = []
    for (const finding of findings) {
      if (finding.status !== "verified") continue
      try {
        const basis = findingProofBasis(ap, finding)
        if (!basis.backed) unbacked.push(finding.id)
      } catch {
        unbacked.push(finding.id)
      }
    }
    if (unbacked.length > 0) {
      throw new ValidationError(
        `Cannot finalize as completed: verified findings lack bound evidence/traffic: ${unbacked.join(", ")}`,
      )
    }
  }
  const now = nowIso()
  audit.status = verdict
  audit.finalizedAt = now
  audit.finalizedBy = actor
  audit.finalVerdict = verdict
  audit.finalSummary = summary
  if (verdict === "completed" && !audit.completedAt) audit.completedAt = now
  audit.wakeReason = "audit_finalized"
  engine.saveAudit(audit, ap)
  const evidence = readEvidence(ap)
  const intents = readIntents(ap)
  const assets = listProjectAssets(engine.paths, audit.projectId)
  const graph = readExploration(ap.graphFile)
  const coverage = computeCoverage({ audit, graph, intents, findings, assets })
  const budgets = getBudgetSummary(audit, engine.config)
  const data = buildReportData({ audit, findings, evidence, intents, assets, coverage, budgets })
  const rendered = writeReportFiles({ ap, data })
  engine.appendEvent(ap, audit.auditId, "audit_finalized", context, {
    verdict,
    actor,
    summary: summary.slice(0, 1000),
  })
  return { audit, reportPath: rendered.reportPath }
}

async function getPlannerSnapshot(engine, input) {
  const { audit, ap } = getAudit(engine, input)
  const intents = readIntents(ap)
  const findings = readFindings(ap)
  const evidence = readEvidence(ap)
  const assets = listProjectAssets(engine.paths, audit.projectId)
  const graph = readExploration(ap.graphFile)
  const budgets = getBudgetSummary(audit, engine.config)
  const pendingApprovals = (audit.approvals || []).filter((a) => a.status === "pending")
  return buildPlannerSnapshot({
    audit,
    graph,
    intents,
    findings,
    assets,
    evidence,
    budgets,
    pendingApprovals,
  })
}

async function listOperations() {
  return { operations: [...OPERATIONS] }
}

async function updateConfig(engine, input) {
  if (!input || typeof input !== "object" || !input.config || typeof input.config !== "object" || Array.isArray(input.config)) {
    throw new ValidationError("config object is required")
  }
  const next = normalizeConfigPatch(engine.config, input.config)
  writeJsonAtomic(engine.paths.configFile, next, { backup: true })
  engine.config = next
  return { config: next }
}

// ---------------------------------------------------------------------------
// Registry / dispatch
// ---------------------------------------------------------------------------

const HANDLERS = {
  "security.createProject": createProject,
  "security.listProjects": listProjects,
  "security.createAudit": createAudit,
  "security.startAudit": startAudit,
  "security.pauseAudit": pauseAudit,
  "security.resumeAudit": resumeAudit,
  "security.getStatus": getStatus,
  "security.getFindings": getFindings,
  "security.getEvidence": getEvidence,
  "security.approveAction": approveAction,
  "security.getReport": getReport,
  "security.listAudits": listAudits,
  "security.getAudit": getAuditOperation,
  "security.listOperations": listOperations,
  "security.updateConfig": updateConfig,
  "security.checkScope": checkScope,
  "security.checkAction": checkAction,
  "security.registerAsset": registerAsset,
  "security.listAssets": listAssets,
  "security.setGoals": setGoals,
  "security.addIntent": addIntent,
  "security.claimIntent": claimIntent,
  "security.completeIntent": completeIntent,
  "security.proveGoal": proveGoal,
  "security.recordFact": recordFact,
  "security.recordHint": recordHint,
  "security.recordTraffic": recordTraffic,
  "security.requestApproval": requestApproval,
  "security.listApprovals": listApprovals,
  "security.addEvidence": addEvidence,
  "security.addFinding": addFinding,
  "security.validateFinding": validateFinding,
  "security.retestFinding": retestFinding,
  "security.consumeBudget": consumeBudgetOperation,
  "security.finalizeAudit": finalizeAudit,
  "security.getPlannerSnapshot": getPlannerSnapshot,
  "security.listTraffic": listTraffic,
  "security.getTraffic": getTraffic,
}

export const OPERATIONS = Object.freeze([
  "security.createProject",
  "security.listProjects",
  "security.createAudit",
  "security.startAudit",
  "security.pauseAudit",
  "security.resumeAudit",
  "security.getStatus",
  "security.getFindings",
  "security.getEvidence",
  "security.approveAction",
  "security.getReport",
  "security.listAudits",
  "security.getAudit",
  "security.listOperations",
  "security.updateConfig",
  "security.checkScope",
  "security.checkAction",
  "security.registerAsset",
  "security.listAssets",
  "security.setGoals",
  "security.addIntent",
  "security.claimIntent",
  "security.completeIntent",
  "security.proveGoal",
  "security.recordFact",
  "security.recordHint",
  "security.recordTraffic",
  "security.requestApproval",
  "security.listApprovals",
  "security.addEvidence",
  "security.addFinding",
  "security.validateFinding",
  "security.retestFinding",
  "security.consumeBudget",
  "security.finalizeAudit",
  "security.getPlannerSnapshot",
  "security.listTraffic",
  "security.getTraffic",
])

export const HUMAN_ONLY_OPERATIONS = Object.freeze([
  "security.createProject",
  "security.createAudit",
  "security.startAudit",
  "security.resumeAudit",
  "security.approveAction",
  "security.updateConfig",
])

export const AGENT_ALLOWED_OPERATIONS = Object.freeze(
  OPERATIONS.filter((op) => !HUMAN_ONLY_OPERATIONS.includes(op)),
)

const READ_ONLY_OPERATIONS = Object.freeze([
  "security.listOperations",
  "security.getStatus",
  "security.getAudit",
  "security.listAudits",
  "security.getFindings",
  "security.getEvidence",
  "security.getTraffic",
  "security.listTraffic",
  "security.getReport",
  "security.listAssets",
  "security.listApprovals",
  "security.getPlannerSnapshot",
  "security.checkScope",
  "security.checkAction",
])

const WORKER_OPERATIONS = Object.freeze([
  ...READ_ONLY_OPERATIONS,
  "security.claimIntent",
  "security.completeIntent",
  "security.recordFact",
  "security.recordHint",
  "security.registerAsset",
  "security.recordTraffic",
  "security.addEvidence",
  "security.addFinding",
  "security.requestApproval",
  "security.consumeBudget",
])

export const AGENT_ROLE_ALLOWLIST = Object.freeze({
  orchestrator: READ_ONLY_OPERATIONS,
  "security-planner": Object.freeze([
    ...READ_ONLY_OPERATIONS,
    "security.setGoals",
    "security.addIntent",
    "security.recordHint",
    "security.recordFact",
  ]),
  "security-recon-worker": WORKER_OPERATIONS,
  "security-code-worker": WORKER_OPERATIONS,
  "security-web-worker": WORKER_OPERATIONS,
  "security-validator": Object.freeze([
    ...READ_ONLY_OPERATIONS,
    "security.claimIntent",
    "security.completeIntent",
    "security.recordFact",
    "security.recordHint",
    "security.recordTraffic",
    "security.addEvidence",
    "security.validateFinding",
    "security.retestFinding",
    "security.requestApproval",
    "security.consumeBudget",
  ]),
  "security-judge": Object.freeze([
    ...READ_ONLY_OPERATIONS,
    "security.addEvidence",
    "security.validateFinding",
    "security.retestFinding",
    "security.proveGoal",
    "security.finalizeAudit",
    "security.requestApproval",
  ]),
})

const MUTATING_OPERATIONS = new Set([
  "security.createProject",
  "security.createAudit",
  "security.startAudit",
  "security.pauseAudit",
  "security.resumeAudit",
  "security.approveAction",
  "security.updateConfig",
  "security.registerAsset",
  "security.setGoals",
  "security.addIntent",
  "security.claimIntent",
  "security.completeIntent",
  "security.proveGoal",
  "security.recordFact",
  "security.recordHint",
  "security.recordTraffic",
  "security.requestApproval",
  "security.addEvidence",
  "security.addFinding",
  "security.validateFinding",
  "security.retestFinding",
  "security.consumeBudget",
  "security.finalizeAudit",
])

const ALLOWED_HUMAN_ONLY = new Set(HUMAN_ONLY_OPERATIONS)

// Serialize same-process concurrent async mutations per lock path before
// attempting the cross-process file lock (the file lock acquisition is
// synchronous, so blocking the event loop while an async handler owns it in
// the same process would deadlock).
const localLockChains = new Map()
function enqueueLocalLock(lockPath, task) {
  const previous = localLockChains.get(lockPath) || Promise.resolve()
  const result = previous.then(task, task)
  const settled = result.then(
    () => undefined,
    () => undefined,
  )
  localLockChains.set(lockPath, settled)
  settled.then(() => {
    if (localLockChains.get(lockPath) === settled) localLockChains.delete(lockPath)
  })
  return result
}

/**
 * Pure authorization helper. Returns `{ allowed, reason, code?, principal? }`.
 *
 * - A valid principal object is required for every operation.
 * - Humans are allowed all operations (human-only gate is satisfied).
 * - Agents are denied human-only operations and anything outside their exact
 *   role allowlist; unknown agents can only call `security.listOperations`.
 */
export function authorizeOperation(principal, operation) {
  if (typeof operation !== "string" || !OPERATIONS.includes(operation)) {
    return { allowed: false, reason: `Unknown security operation "${operation}"`, code: "VALIDATION_ERROR" }
  }
  const normalized = normalizePrincipal(principal)
  if (!normalized) {
    return {
      allowed: false,
      reason: "A valid principal is required ({type:'human', id} or {type:'agent', agent})",
      code: "FORBIDDEN",
    }
  }
  if (normalized.type === "human") {
    return { allowed: true, reason: "human principal", principal: normalized }
  }
  if (ALLOWED_HUMAN_ONLY.has(operation)) {
    return {
      allowed: false,
      reason: `Operation "${operation}" is human-only and cannot be called by agents`,
      code: "FORBIDDEN",
      principal: normalized,
    }
  }
  const roleList = AGENT_ROLE_ALLOWLIST[normalized.agent]
  if (!roleList) {
    if (operation === "security.listOperations") {
      return { allowed: true, reason: "unknown agents may list operations", principal: normalized }
    }
    return {
      allowed: false,
      reason: `Agent "${normalized.agent}" is not in the security role allowlist; only security.listOperations is allowed`,
      code: "FORBIDDEN",
      principal: normalized,
    }
  }
  if (!roleList.includes(operation)) {
    return {
      allowed: false,
      reason: `Agent "${normalized.agent}" is not permitted to call "${operation}"`,
      code: "FORBIDDEN",
      principal: normalized,
    }
  }
  return { allowed: true, reason: `allowed for agent role ${normalized.agent}`, principal: normalized }
}

export async function dispatchOperation(engine, operation, input = {}, context = {}) {
  if (!engine || typeof engine.loadAudit !== "function" || typeof engine.paths !== "object") {
    throw new TypeError("dispatchOperation requires a SecurityEngine instance")
  }
  const ctx = context && typeof context === "object" ? context : {}
  const normalizedPrincipal = normalizePrincipal(ctx.principal)
  if (!normalizedPrincipal) {
    throw new SecurityEngineError(
      "A valid principal is required ({type:'human', id} or {type:'agent', agent})",
      "FORBIDDEN",
    )
  }
  if (typeof operation !== "string" || !Object.prototype.hasOwnProperty.call(HANDLERS, operation)) {
    throw new ValidationError(`Unknown security operation "${operation}"`)
  }
  if (input === undefined || input === null) input = {}
  if (typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("operation input must be an object")
  }
  const auth = authorizeOperation(normalizedPrincipal, operation)
  if (!auth.allowed) {
    throw new SecurityEngineError(auth.reason, auth.code || "FORBIDDEN")
  }
  const normalizedCtx = { ...ctx, principal: auth.principal || normalizedPrincipal }
  const handler = HANDLERS[operation]
  const run = async () => {
    if (
      MUTATING_OPERATIONS.has(operation) &&
      operation !== "security.finalizeAudit" &&
      input.auditId !== undefined &&
      input.auditId !== null &&
      input.auditId !== ""
    ) {
      const loaded = engine.loadAudit(input.auditId)
      assertNotFinalized(loaded.audit)
    }
    return handler(engine, input, normalizedCtx)
  }
  if (!MUTATING_OPERATIONS.has(operation)) {
    return run()
  }
  let lockPath = path.join(engine.paths.root, ".lock")
  if (
    input.auditId !== undefined &&
    input.auditId !== null &&
    input.auditId !== "" &&
    !["security.createProject", "security.createAudit", "security.updateConfig"].includes(operation)
  ) {
    const auditId = sanitizeId(input.auditId, "auditId")
    const auditLockDir = path.join(engine.paths.auditsDir, auditId)
    if (fs.existsSync(auditLockDir)) {
      lockPath = path.join(auditLockDir, ".lock")
    }
  }
  const options = engine.options && typeof engine.options === "object" ? engine.options : {}
  return enqueueLocalLock(lockPath, () =>
    withFileLock(lockPath, () => run(), {
      timeoutMs: Number(options.lockTimeoutMs) > 0 ? Number(options.lockTimeoutMs) : 5000,
      staleMs: Number(options.lockStaleMs) > 0 ? Number(options.lockStaleMs) : 30000,
    }),
  )
}
