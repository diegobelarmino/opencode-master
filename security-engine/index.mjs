/**
 * MultiDive Security engine — public API.
 *
 * Local, dependency-free Node ESM implementation (no PostgreSQL, no Docker,
 * no external packages). State lives under `multidive-data/security/` (or the
 * configured data directory) as JSON and append-only JSONL.
 */
import { SecurityEngine, createSecurityEngine } from "./orchestrator/engine.mjs"
import {
  dispatchOperation,
  OPERATIONS,
  AGENT_ALLOWED_OPERATIONS,
  HUMAN_ONLY_OPERATIONS,
  AGENT_ROLE_ALLOWLIST,
  authorizeOperation,
  normalizePrincipal,
} from "./orchestrator/operations.mjs"

export {
  SecurityEngine,
  createSecurityEngine,
  dispatchOperation,
  OPERATIONS,
  AGENT_ALLOWED_OPERATIONS,
  HUMAN_ONLY_OPERATIONS,
  AGENT_ROLE_ALLOWLIST,
  authorizeOperation,
  normalizePrincipal,
}

export {
  SCHEMA_VERSION,
  SecurityEngineError,
  EngineError,
  ValidationError,
  ScopeError,
  BudgetExceededError,
  ApprovalRequiredError,
  DEFAULT_CONFIG,
  withFileLock,
  blobExists,
} from "./store.mjs"

export {
  checkScopeDecision,
  checkScopeResolved,
  validateScopeInput,
  normalizeScope,
  hasScopeContent,
  scopeSummary,
  parseTarget,
  normalizePorts,
  normalizeHostname,
  normalizeIp,
  isMetadataTarget,
  isPrivateTarget,
  isPrivateOrReservedIp,
} from "./permissions/scope.mjs"

export {
  evaluateAction,
  evaluateActionResolved,
  extractActionTargets,
  actionFingerprint,
  parseShell,
  tokenizeShell,
  normalizeGuardRules,
} from "./permissions/guard.mjs"

export {
  WORKER_ROLES,
  WORKER_ROLE_NAMES,
  getWorkerRole,
  listWorkers,
  isWorkerRole,
} from "./workers/registry.mjs"

export { createRecordingProxy, parseProxyTarget, selectPinnedAddress } from "./traffic/proxy.mjs"

export {
  redactHeaders,
  redactUrl,
  redactBodyText,
  redactSensitiveText,
  isSensitiveKey,
} from "./traffic/recorder.mjs"

export default {
  SecurityEngine,
  createSecurityEngine,
  dispatchOperation,
  OPERATIONS,
  AGENT_ALLOWED_OPERATIONS,
  HUMAN_ONLY_OPERATIONS,
  AGENT_ROLE_ALLOWLIST,
  authorizeOperation,
}
