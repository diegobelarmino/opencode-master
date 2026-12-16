/**
 * Planner snapshot builder (bounded recent/tail views for the planner agent).
 */
import { scopeSummary } from "../permissions/scope.mjs"
import { computeCoverage } from "../graph/exploration.mjs"
import { findingsSummary } from "../validation/findings.mjs"

function trimIntent(intent) {
  return {
    id: intent.id,
    goalId: intent.goalId,
    title: intent.title,
    workerRole: intent.workerRole,
    status: intent.status,
    target: intent.target || null,
    assetIds: intent.assetIds || [],
    priority: intent.priority ?? 0,
    workerId: intent.workerId || null,
    attempts: intent.attempts ?? 0,
    createdAt: intent.createdAt,
    updatedAt: intent.updatedAt,
    leaseUntil: intent.leaseUntil || null,
    result: intent.result ? {
      summary: String(intent.result.summary || "").slice(0, 1000),
      hint: String(intent.result.hint || "").slice(0, 1000),
    } : null,
  }
}

function byCreatedAsc(a, b) {
  return String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id))
}

export function buildPlannerSnapshot({
  audit,
  graph,
  intents = [],
  findings = [],
  assets = [],
  evidence = [],
  budgets,
  pendingApprovals = [],
}) {
  const sortedIntents = [...intents].sort(byCreatedAsc)
  const factNodes = graph.nodes.filter((n) => n.type === "fact").sort(byCreatedAsc)
  const hintNodes = graph.nodes.filter((n) => n.type === "hint").sort(byCreatedAsc)
  const goals = Array.isArray(audit.goals) ? audit.goals : []
  const openGoals = goals.filter((g) => g.status !== "met" && !g.waived)
  const queued = sortedIntents.filter((i) => i.status === "queued")
  const running = sortedIntents.filter((i) => i.status === "running")
  const recent = sortedIntents.slice(-15)
  const factTail = factNodes.slice(-20)
  const hintTail = hintNodes.slice(-20)
  const topAssets = [...assets]
    .sort((a, b) => String(b.lastSeenAt || b.createdAt || "").localeCompare(String(a.lastSeenAt || a.createdAt || "")))
    .slice(0, 20)

  return {
    auditId: audit.auditId,
    projectId: audit.projectId,
    status: audit.status,
    goal: audit.goal,
    name: audit.name,
    scopeSummary: scopeSummary(audit.scope),
    goals: goals.map((g) => ({
      id: g.id,
      title: g.title,
      description: g.description || "",
      successCriteria: g.successCriteria || "",
      priority: g.priority ?? 0,
      status: g.status,
      summary: g.summary || "",
      evidenceIds: g.evidenceIds || [],
    })),
    openGoals,
    facts: factTail.slice(-10).map((n) => ({
      id: n.id,
      factId: n.factId,
      statement: String(n.statement || "").slice(0, 1000),
      confidence: n.confidence,
      intentId: n.intentId || null,
      assetId: n.assetId || null,
      createdAt: n.createdAt,
    })),
    factsTail: factTail.map((n) => ({
      id: n.id,
      factId: n.factId,
      statement: String(n.statement || "").slice(0, 1000),
      confidence: n.confidence,
      intentId: n.intentId || null,
      assetId: n.assetId || null,
      createdAt: n.createdAt,
    })),
    hints: hintTail.map((n) => ({
      id: n.id,
      hintId: n.hintId,
      text: String(n.text || "").slice(0, 1000),
      workerId: n.workerId || null,
      intentId: n.intentId || null,
      createdAt: n.createdAt,
    })),
    recentIntents: recent.map(trimIntent),
    queuedIntents: queued.slice(0, 50).map(trimIntent),
    runningIntents: running.slice(0, 50).map(trimIntent),
    findingsSummary: findingsSummary(findings),
    coverage: computeCoverage({ audit, graph, intents, findings, assets }),
    evidenceCount: evidence.length,
    assets: topAssets.map((a) => ({
      id: a.id,
      type: a.type,
      value: a.value,
      parentId: a.parentId || null,
      lastSeenAt: a.lastSeenAt || a.createdAt,
    })),
    budgetsRemaining: {
      limits: budgets?.limits || {},
      usage: budgets?.usage || {},
      remaining: budgets?.remaining || {},
    },
    pendingApprovals: pendingApprovals.map((a) => ({
      id: a.id,
      status: a.status,
      action: a.action,
      reason: a.reason,
      risk: a.risk,
      requestedBy: a.requestedBy || null,
      intentId: a.intentId || null,
      createdAt: a.createdAt,
    })),
    wakeReason: audit.wakeReason || null,
    wakeCounter: audit.wakeCounter || 0,
    updatedAt: audit.updatedAt,
  }
}
