/**
 * Per-audit exploration graph (append-only JSONL of nodes and edges).
 *
 * Node types: goal, intent, fact, hint, finding, evidence, traffic, asset.
 * Edges: spawns, derived_from, yields, proves, anchors, supports, validates.
 */
import { appendJsonl, readJsonl, nowIso } from "../store.mjs"

export const NODE_TYPES = Object.freeze(["goal", "intent", "fact", "hint", "finding", "evidence", "traffic", "asset"])
export const EDGE_TYPES = Object.freeze(["spawns", "derived_from", "yields", "proves", "anchors", "supports", "validates"])

export const rootGoalNodeId = "goal-root"
export const goalNodeId = (goalId) => String(goalId)
export const intentNodeId = (intentId) => `intent:${intentId}`
export const factNodeId = (factId) => `fact:${factId}`
export const hintNodeId = (hintId) => `hint:${hintId}`
export const findingNodeId = (findingId) => `finding:${findingId}`
export const evidenceNodeId = (evidenceId) => `evidence:${evidenceId}`
export const trafficNodeId = (trafficId) => `traffic:${trafficId}`
export const assetNodeId = (assetId) => `asset:${assetId}`

export function readExploration(graphFile) {
  const { items, corrupt } = readJsonl(graphFile)
  const nodeMap = new Map()
  const edgeMap = new Map()
  let edgeOrder = 0
  for (const item of items) {
    if (!item || typeof item !== "object") continue
    if (item.kind === "edge" || (item.from && item.to && item.type && !item.kind)) {
      const key = `${item.from}|${item.to}|${item.type}`
      if (!edgeMap.has(key)) edgeMap.set(key, { ...item, _order: edgeOrder++ })
    } else if (item.kind === "node" || item.id) {
      nodeMap.set(String(item.id), item)
    }
  }
  const nodes = [...nodeMap.values()]
  const edges = [...edgeMap.values()]
  return {
    nodes,
    edges,
    nodeMap,
    corrupt,
    nodesByType: (type) => nodes.filter((n) => n.type === type),
  }
}

export function appendNode(graphFile, node) {
  const record = { schemaVersion: 1, kind: "node", createdAt: nowIso(), ...node }
  appendJsonl(graphFile, record)
  return record
}

export function appendEdge(graphFile, edge) {
  const record = { schemaVersion: 1, kind: "edge", createdAt: nowIso(), ...edge }
  appendJsonl(graphFile, record)
  return record
}

export function appendRootGoalNode(graphFile, audit) {
  return appendNode(graphFile, {
    id: rootGoalNodeId,
    type: "goal",
    goalId: "goal-root",
    root: true,
    title: audit.name,
    description: audit.goal,
    status: "active",
    waived: true,
  })
}

export function appendGoalNode(graphFile, goal) {
  return appendNode(graphFile, {
    id: goalNodeId(goal.id),
    type: "goal",
    goalId: goal.id,
    title: goal.title,
    description: goal.description,
    successCriteria: goal.successCriteria,
    priority: goal.priority ?? 0,
    status: goal.status || "open",
    waived: Boolean(goal.waived),
  })
}

export function appendIntentNode(graphFile, intent) {
  return appendNode(graphFile, {
    id: intentNodeId(intent.id),
    type: "intent",
    intentId: intent.id,
    goalId: intent.goalId,
    title: intent.title,
    workerRole: intent.workerRole,
    status: intent.status,
    target: intent.target,
    assetIds: intent.assetIds || [],
    priority: intent.priority ?? 0,
  })
}

export function appendFactNode(graphFile, fact) {
  return appendNode(graphFile, {
    id: factNodeId(fact.id),
    type: "fact",
    factId: fact.id,
    intentId: fact.intentId || null,
    assetId: fact.assetId || null,
    statement: fact.statement,
    confidence: fact.confidence,
  })
}

export function appendHintNode(graphFile, hint) {
  return appendNode(graphFile, {
    id: hintNodeId(hint.id),
    type: "hint",
    hintId: hint.id,
    intentId: hint.intentId || null,
    workerId: hint.workerId || null,
    text: hint.text,
  })
}

export function appendFindingNode(graphFile, finding) {
  return appendNode(graphFile, {
    id: findingNodeId(finding.id),
    type: "finding",
    findingId: finding.id,
    title: finding.title,
    severity: finding.severity,
    confidence: finding.confidence,
    status: finding.status,
    verdict: finding.verdict,
    assetIds: finding.assetIds || [],
    intentId: finding.intentId || null,
    evidenceIds: finding.evidenceIds || [],
    trafficRefIds: (finding.trafficRefs || []).map((r) => r.trafficId),
  })
}

export function appendEvidenceNode(graphFile, evidence) {
  return appendNode(graphFile, {
    id: evidenceNodeId(evidence.id),
    type: "evidence",
    evidenceId: evidence.id,
    findingId: evidence.findingId || null,
    kind: evidence.kind,
    trafficId: evidence.trafficId || null,
    sha256: evidence.sha256,
    size: evidence.size,
  })
}

export function appendTrafficNode(graphFile, traffic) {
  return appendNode(graphFile, {
    id: trafficNodeId(traffic.id),
    type: "traffic",
    trafficId: traffic.id,
    method: traffic.method,
    url: traffic.url,
    status: traffic.status,
    durationMs: traffic.durationMs ?? null,
    workerId: traffic.workerId || null,
    intentId: traffic.intentId || null,
  })
}

export function appendAssetNode(graphFile, asset) {
  if (!asset) return null
  return appendNode(graphFile, {
    id: assetNodeId(asset.id),
    type: "asset",
    assetId: asset.id,
    assetType: asset.type,
    value: asset.value,
    projectId: asset.projectId,
    parentId: asset.parentId || null,
  })
}

export function computeCoverage({ audit, graph, intents = [], findings = [], assets = [] }) {
  const goals = Array.isArray(audit.goals) ? audit.goals : []
  const metGoals = goals.filter((g) => g.status === "met").length
  const intentsTotal = intents.length
  const queued = intents.filter((i) => i.status === "queued").length
  const running = intents.filter((i) => i.status === "running").length
  const completed = intents.filter((i) => i.status === "done").length
  const failed = intents.filter((i) => i.status === "failed").length
  const blocked = intents.filter((i) => i.status === "blocked").length
  const factsNodes = graph.nodes.filter((n) => n.type === "fact")
  const hintNodes = graph.nodes.filter((n) => n.type === "hint")
  const anchored = new Set()
  for (const edge of graph.edges) {
    if (edge.type !== "anchors") continue
    const target = String(edge.to || "")
    if (target.startsWith("asset:")) anchored.add(target.slice("asset:".length))
  }
  const totalFindings = findings.length
  const verified = findings.filter((f) => f.status === "verified").length
  const falsePositive = findings.filter((f) => f.status === "false_positive").length
  const fixed = findings.filter((f) => f.status === "fixed").length
  const unverified = findings.filter((f) => f.status === "unverified").length
  const pct = (num, den) => (den > 0 ? Math.round((num / den) * 100) : 0)
  return {
    goals: {
      total: goals.length,
      met: metGoals,
      open: goals.length - metGoals,
      percent: pct(metGoals, goals.length),
    },
    intents: {
      total: intentsTotal,
      queued,
      running,
      completed,
      failed,
      blocked,
    },
    facts: factsNodes.length,
    hints: hintNodes.length,
    findings: {
      total: totalFindings,
      verified,
      falsePositive,
      fixed,
      unverified,
      percent: pct(verified, totalFindings),
    },
    assets: {
      total: assets.length,
      anchored: Math.min(anchored.size, assets.length),
      anchoredReferenced: anchored.size,
    },
    graph: {
      nodes: graph.nodes.length,
      edges: graph.edges.length,
    },
  }
}

export function findAnchoredFacts(graph) {
  return graph.nodes.filter((n) => n.type === "fact")
}
