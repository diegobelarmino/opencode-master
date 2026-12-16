/**
 * Audit budget accounting and enforcement.
 */
import { DEFAULT_CONFIG, BudgetExceededError, ValidationError, nowIso } from "../store.mjs"

export const BUDGET_LIMIT_KEYS = Object.freeze([
  "maxTokens",
  "maxTurns",
  "maxToolCalls",
  "maxRequests",
  "maxRequestsPerIntent",
  "maxBytes",
  "maxRuntimeMs",
])

export const BUDGET_UNIT_FIELDS = Object.freeze(["tokens", "turns", "toolCalls", "requests", "bytes"])

const UNIT_TO_LIMIT = {
  tokens: "maxTokens",
  turns: "maxTurns",
  toolCalls: "maxToolCalls",
  requests: "maxRequests",
  bytes: "maxBytes",
}

export function mergeBudgets(defaultBudgets = {}, input = {}) {
  const base = { ...DEFAULT_CONFIG.defaultBudgets }
  for (const key of BUDGET_LIMIT_KEYS) {
    const fromDefault = defaultBudgets?.[key]
    if (typeof fromDefault === "number" && Number.isFinite(fromDefault) && fromDefault >= 0) {
      base[key] = fromDefault
    }
  }
  if (input === undefined || input === null) return base
  if (typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("budgets must be an object")
  }
  for (const key of Object.keys(input)) {
    if (!BUDGET_LIMIT_KEYS.includes(key)) {
      throw new ValidationError(`Unknown budget key "${key}" (expected one of: ${BUDGET_LIMIT_KEYS.join(", ")})`)
    }
    const value = input[key]
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new ValidationError(`budget ${key} must be a non-negative number`)
    }
    base[key] = Math.floor(value)
  }
  return base
}

export function initialBudgetUsage() {
  return {
    tokens: 0,
    turns: 0,
    toolCalls: 0,
    requests: 0,
    bytes: 0,
    requestsByIntent: {},
  }
}

function ensureUsage(audit) {
  if (!audit.budgetUsage || typeof audit.budgetUsage !== "object") {
    audit.budgetUsage = initialBudgetUsage()
  }
  const usage = audit.budgetUsage
  for (const field of BUDGET_UNIT_FIELDS) {
    if (typeof usage[field] !== "number" || !Number.isFinite(usage[field]) || usage[field] < 0) usage[field] = 0
  }
  if (!usage.requestsByIntent || typeof usage.requestsByIntent !== "object") usage.requestsByIntent = {}
  return usage
}

export function getLimits(audit, config) {
  const limits = {}
  for (const key of BUDGET_LIMIT_KEYS) {
    const fromAudit = audit?.budgets?.[key]
    const fromConfig = config?.defaultBudgets?.[key]
    const fromDefault = DEFAULT_CONFIG.defaultBudgets[key]
    const chosen =
      typeof fromAudit === "number" && Number.isFinite(fromAudit) && fromAudit >= 0
        ? fromAudit
        : typeof fromConfig === "number" && Number.isFinite(fromConfig) && fromConfig >= 0
          ? fromConfig
          : fromDefault
    limits[key] = chosen
  }
  return limits
}

export function getBudgetSummary(audit, config) {
  const limits = getLimits(audit, config)
  const usage = ensureUsage(audit)
  const remaining = {}
  for (const [unit, limitKey] of Object.entries(UNIT_TO_LIMIT)) {
    const limit = limits[limitKey]
    remaining[unit] = Math.max(0, limit - (usage[unit] || 0))
  }
  let remainingRuntimeMs = null
  if (limits.maxRuntimeMs > 0) {
    const startedAt = usage.startedAt || audit.startedAt
    if (startedAt) {
      const elapsed = Date.now() - Date.parse(startedAt)
      remainingRuntimeMs = Math.max(0, limits.maxRuntimeMs - Math.max(0, elapsed))
    } else {
      remainingRuntimeMs = limits.maxRuntimeMs
    }
  }
  return {
    limits,
    usage: {
      tokens: usage.tokens,
      turns: usage.turns,
      toolCalls: usage.toolCalls,
      requests: usage.requests,
      bytes: usage.bytes,
      requestsByIntent: { ...(usage.requestsByIntent || {}) },
    },
    remaining: { ...remaining, runtimeMs: remainingRuntimeMs },
  }
}

function assertRuntimeNotExceeded(audit, limits) {
  if (!(limits.maxRuntimeMs > 0)) return
  const startedAt = audit.budgetUsage?.startedAt || audit.startedAt
  if (!startedAt) return
  const elapsed = Date.now() - Date.parse(startedAt)
  if (Number.isFinite(elapsed) && elapsed > limits.maxRuntimeMs) {
    throw new BudgetExceededError(
      `Budget exceeded: runtime ${elapsed}ms exceeds maxRuntimeMs ${limits.maxRuntimeMs}`,
      { field: "maxRuntimeMs", limit: limits.maxRuntimeMs, used: elapsed },
    )
  }
}

function validateUnits(units) {
  if (!units || typeof units !== "object" || Array.isArray(units)) {
    throw new ValidationError("budget units must be an object")
  }
  const clean = {}
  for (const key of Object.keys(units)) {
    if (!BUDGET_UNIT_FIELDS.includes(key)) {
      throw new ValidationError(`Unknown budget unit "${key}" (expected one of: ${BUDGET_UNIT_FIELDS.join(", ")})`)
    }
    const value = units[key]
    if (value === undefined) continue
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new ValidationError(`budget unit ${key} must be a non-negative number`)
    }
    clean[key] = value
  }
  return clean
}

/**
 * Consume budget units. Mutates `audit.budgetUsage` only when all limits pass;
 * throws BudgetExceededError otherwise.
 */
export function consumeBudget(audit, units, { config, intentId } = {}) {
  const clean = validateUnits(units)
  const usage = ensureUsage(audit)
  const limits = getLimits(audit, config)
  assertRuntimeNotExceeded(audit, limits)

  if (clean.requests !== undefined && intentId) {
    const perIntentUsed = Number(usage.requestsByIntent[intentId] || 0)
    if (perIntentUsed + clean.requests > limits.maxRequestsPerIntent) {
      throw new BudgetExceededError(
        `Budget exceeded: intent ${intentId} requests ${perIntentUsed + clean.requests} exceeds maxRequestsPerIntent ${limits.maxRequestsPerIntent}`,
        {
          field: "maxRequestsPerIntent",
          limit: limits.maxRequestsPerIntent,
          used: perIntentUsed,
          attempted: clean.requests,
          intentId,
        },
      )
    }
  }
  for (const [unit, value] of Object.entries(clean)) {
    const limitKey = UNIT_TO_LIMIT[unit]
    const limit = limits[limitKey]
    const used = usage[unit] || 0
    if (limit !== undefined && used + value > limit) {
      throw new BudgetExceededError(
        `Budget exceeded: ${unit} ${used + value} exceeds ${limitKey} ${limit}`,
        { field: limitKey, unit, limit, used, attempted: value },
      )
    }
  }

  for (const [unit, value] of Object.entries(clean)) {
    usage[unit] = (usage[unit] || 0) + value
  }
  if (clean.requests && intentId) {
    usage.requestsByIntent[intentId] = Number(usage.requestsByIntent[intentId] || 0) + clean.requests
  }
  if (!usage.startedAt && (audit.startedAt || audit.status === "running")) {
    usage.startedAt = audit.startedAt || nowIso()
  }
  return { budget: getBudgetSummary(audit, config), exceeded: false }
}

/** Check whether there is remaining budget before claiming new work. */
export function assertBudgetAvailable(audit, { config } = {}) {
  const usage = ensureUsage(audit)
  const limits = getLimits(audit, config)
  assertRuntimeNotExceeded(audit, limits)
  for (const [unit, limitKey] of Object.entries(UNIT_TO_LIMIT)) {
    const limit = limits[limitKey]
    if (typeof limit === "number" && (usage[unit] || 0) >= limit) {
      throw new BudgetExceededError(`Budget exhausted: ${unit} (${usage[unit]}/${limit})`, {
        field: limitKey,
        unit,
        limit,
        used: usage[unit],
      })
    }
  }
  return true
}
