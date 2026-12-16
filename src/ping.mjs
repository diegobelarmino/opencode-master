// Provider reachability ping for `ocm doctor --ping`.
// Resolves the models endpoint for the installed provider preset and makes
// one lightweight authenticated GET. Never prints or logs API keys.

const PING_TIMEOUT_MS = 6000

const MANAGED_PRESETS = new Set(["opencode-go", "opencode-free"])

function bearerHeaders(envName) {
  const key = envName ? process.env[envName] : null
  return key ? { authorization: `Bearer ${key}` } : null
}

function modelsUrl(baseURL) {
  const base = String(baseURL || "").replace(/\/+$/, "")
  return base.endsWith("/models") ? base : `${base}/models`
}

/**
 * Decide what to ping for an installation.
 * Returns { kind: "http", label, url, headers } or { kind: "skip", label, reason }.
 */
export function resolvePingTarget(manifest, config) {
  const provider = manifest?.provider || "opencode-go"
  if (MANAGED_PRESETS.has(provider)) {
    return {
      kind: "skip",
      label: provider,
      reason: "models are managed by your OpenCode account — verify with /models inside OpenCode",
    }
  }
  if (provider === "deepseek") {
    const headers = bearerHeaders("DEEPSEEK_API_KEY")
    if (!headers) return { kind: "skip", label: provider, reason: "DEEPSEEK_API_KEY is not set in this shell" }
    return { kind: "http", label: provider, url: "https://api.deepseek.com/models", headers }
  }
  if (provider === "openai") {
    const headers = bearerHeaders("OPENAI_API_KEY")
    if (!headers) return { kind: "skip", label: provider, reason: "OPENAI_API_KEY is not set in this shell" }
    return { kind: "http", label: provider, url: "https://api.openai.com/v1/models", headers }
  }
  if (provider === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY
    if (!key) return { kind: "skip", label: provider, reason: "ANTHROPIC_API_KEY is not set in this shell" }
    return {
      kind: "http",
      label: provider,
      url: "https://api.anthropic.com/v1/models",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    }
  }
  if (provider === "ollama") {
    const configured = config?.providers?.ollama?.settings?.baseURL
    const base = String(configured || "http://localhost:11434").replace(/\/v1\/?$/, "").replace(/\/+$/, "")
    return { kind: "http", label: provider, url: `${base}/api/tags`, headers: {} }
  }
  if (provider === "openrouter") {
    const headers = bearerHeaders("OPENROUTER_API_KEY")
    if (!headers) return { kind: "skip", label: provider, reason: "OPENROUTER_API_KEY is not set in this shell" }
    const configured = config?.providers?.openrouter?.settings?.baseURL
    const base = String(configured || "https://openrouter.ai/api/v1").replace(/\/+$/, "")
    return { kind: "http", label: provider, url: modelsUrl(base), headers }
  }
  // openai-compatible and any custom provider entry written by install.
  const providerId = manifest?.providerId
  const entry = providerId ? config?.providers?.[providerId] : null
  const baseURL = entry?.settings?.baseURL
  if (!baseURL) {
    return { kind: "skip", label: provider, reason: "no baseURL found in config for this provider" }
  }
  const envName = entry?.env?.[0] || "OCM_API_KEY"
  const headers = bearerHeaders(envName)
  if (!headers) return { kind: "skip", label: provider, reason: `${envName} is not set in this shell` }
  return { kind: "http", label: provider, url: modelsUrl(baseURL), headers }
}

/**
 * Ping the resolved target. Returns a doctor-style check:
 * { status: "ok" | "warn" | "fail" | "info", name, detail }.
 */
export async function pingProvider(target, fetchImpl = globalThis.fetch) {
  const name = `Provider ping (${target.label})`
  if (target.kind === "skip") {
    return { status: "info", name, detail: `skipped — ${target.reason}` }
  }
  const started = Date.now()
  try {
    const res = await fetchImpl(target.url, {
      method: "GET",
      headers: target.headers,
      signal: AbortSignal.timeout(PING_TIMEOUT_MS),
    })
    const ms = Date.now() - started
    if (res.ok) return { status: "ok", name, detail: `${target.url} answered HTTP ${res.status} in ${ms}ms` }
    if (res.status === 401 || res.status === 403) {
      return { status: "fail", name, detail: `${target.url} answered HTTP ${res.status} — the API key was rejected` }
    }
    return { status: "warn", name, detail: `${target.url} answered HTTP ${res.status} in ${ms}ms` }
  } catch (error) {
    const ms = Date.now() - started
    const reason = error?.name === "TimeoutError" ? `no answer within ${PING_TIMEOUT_MS}ms` : error?.message || "request failed"
    return { status: "fail", name, detail: `${target.url} unreachable after ${ms}ms — ${reason}` }
  }
}
