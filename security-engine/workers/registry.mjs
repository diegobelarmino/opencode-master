/**
 * Worker role registry for the MultiDive Security engine.
 */
export const WORKER_ROLES = Object.freeze({
  recon: Object.freeze({
    role: "recon",
    agent: "security-recon-worker",
    description: "Reconnaissance: enumerate in-scope assets, endpoints and services; record facts and traffic.",
    mode: "recon",
    allowedOperations: ["security.registerAsset", "security.recordFact", "security.recordHint", "security.recordTraffic", "security.addEvidence"],
  }),
  code: Object.freeze({
    role: "code",
    agent: "security-code-worker",
    description: "Source/code analysis: inspect local code and configuration read-only; report evidence-backed findings.",
    mode: "code",
    allowedOperations: ["security.registerAsset", "security.recordFact", "security.recordHint", "security.addEvidence", "security.addFinding"],
  }),
  web: Object.freeze({
    role: "web",
    agent: "security-web-worker",
    description: "Web testing: issue authorized in-scope HTTP requests, record traffic, evidence and findings.",
    mode: "web",
    allowedOperations: ["security.recordTraffic", "security.recordFact", "security.recordHint", "security.addEvidence", "security.addFinding", "security.requestApproval"],
  }),
  validation: Object.freeze({
    role: "validation",
    agent: "security-validator",
    description: "Independent validation and retesting of findings; never validates its own reports.",
    mode: "validation",
    allowedOperations: ["security.getFindings", "security.getEvidence", "security.getTraffic", "security.validateFinding", "security.retestFinding", "security.addEvidence", "security.recordTraffic", "security.recordFact"],
  }),
})

export const WORKER_ROLE_NAMES = Object.freeze(Object.keys(WORKER_ROLES))

export function isWorkerRole(role) {
  return typeof role === "string" && Object.prototype.hasOwnProperty.call(WORKER_ROLES, role)
}

export function getWorkerRole(role) {
  if (!isWorkerRole(role)) return null
  return { ...WORKER_ROLES[role], allowedOperations: [...WORKER_ROLES[role].allowedOperations] }
}

export function listWorkers() {
  return WORKER_ROLE_NAMES.map((role) => getWorkerRole(role))
}

export function requireWorkerRole(role) {
  if (!isWorkerRole(role)) {
    throw new Error(`Unknown worker role "${role}" (expected one of: ${WORKER_ROLE_NAMES.join(", ")})`)
  }
  return getWorkerRole(role)
}
