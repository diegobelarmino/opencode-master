/**
 * Global asset graph (project-scoped, deduplicated, append-only JSONL).
 */
import fs from "node:fs"
import net from "node:net"
import {
  appendJsonl,
  latestById,
  readJsonl,
  sha256,
  nowIso,
  ValidationError,
  ScopeError,
  optionalString,
  sanitizeId,
} from "../store.mjs"
import { checkScopeDecision, normalizeHostname, normalizeIp, parseTarget } from "../permissions/scope.mjs"

export const ASSET_TYPES = Object.freeze(["root_domain", "subdomain", "ip", "service", "app", "endpoint", "file"])

export const ASSET_TYPE_ALIASES = Object.freeze({
  domain: "root_domain",
  host: "subdomain",
  hostname: "subdomain",
  url: "endpoint",
  repo: "file",
  file: "file",
})

export function normalizeAssetType(type) {
  if (typeof type !== "string") return null
  const raw = type.trim().toLowerCase()
  const aliased = ASSET_TYPE_ALIASES[raw] || raw
  return ASSET_TYPES.includes(aliased) ? aliased : null
}

function normalizeValue(type, rawValue) {
  if (typeof rawValue !== "string" || !rawValue.trim()) {
    throw new ValidationError("asset value must be a non-empty string")
  }
  const value = rawValue.trim()
  if (value.length > 2048) throw new ValidationError("asset value exceeds maximum length")

  switch (type) {
    case "root_domain":
    case "subdomain": {
      if (value.includes("*") || value.includes("://")) {
        throw new ValidationError(`${type} value must be a hostname`)
      }
      const host = normalizeHostname(value.split(":")[0])
      if (!host || net.isIP(host)) {
        throw new ValidationError(`${type} value must be a valid domain name`)
      }
      if (type === "subdomain" && !host.includes(".")) {
        throw new ValidationError("subdomain value must contain a dot (e.g. api.example.com)")
      }
      return host
    }
    case "ip": {
      const ip = normalizeIp(value)
      if (!ip) throw new ValidationError("ip value must be a valid IPv4/IPv6 address")
      return ip
    }
    case "service": {
      const parsed = parseTarget(value)
      if (!parsed || parsed.kind === "invalid" || !parsed.port || !parsed.explicitPort) {
        throw new ValidationError("service value must be host:port or [ipv6]:port")
      }
      if (parsed.kind === "url") throw new ValidationError("service value must be host:port, not a URL")
      const host = parsed.host
      return net.isIP(host) && host.includes(":") ? `[${host}]:${parsed.port}` : `${host}:${parsed.port}`
    }
    case "endpoint": {
      const parsed = parseTarget(value)
      if (!parsed || parsed.kind !== "url" || !["http:", "https:"].includes(parsed.protocol)) {
        throw new ValidationError("endpoint value must be an http:// or https:// URL")
      }
      return parsed.normalized
    }
    case "app": {
      const parsed = parseTarget(value)
      if (!parsed || parsed.kind === "invalid") {
        throw new ValidationError("app value must be a URL, host or host:port")
      }
      return parsed.normalized
    }
    case "file": {
      if (/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(value)) {
        throw new ValidationError("file value contains invalid control characters")
      }
      return value.replace(/\\/g, "/")
    }
    default:
      throw new ValidationError(`Unknown asset type "${type}"`)
  }
}

function normalizeMeta(meta) {
  if (meta === undefined || meta === null) return {}
  if (typeof meta !== "object" || Array.isArray(meta)) {
    throw new ValidationError("asset meta must be an object")
  }
  try {
    const text = JSON.stringify(meta)
    if (text.length > 16 * 1024) throw new ValidationError("asset meta is too large")
    return JSON.parse(text)
  } catch (error) {
    if (error instanceof ValidationError) throw error
    throw new ValidationError("asset meta must be JSON-serializable")
  }
}

export function assetDedupeKey(projectId, type, normalizedValue) {
  return `${projectId}|${type}|${normalizedValue}`
}

export function readAllAssets(paths) {
  const { items } = readJsonl(paths.assetsFile)
  return latestById(items, "id")
}

export function listProjectAssets(paths, projectId) {
  const id = sanitizeId(projectId, "projectId")
  return readAllAssets(paths)
    .filter((asset) => asset && asset.projectId === id)
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id)))
}

export function findProjectAsset(paths, projectId, assetId) {
  if (typeof assetId !== "string" || !assetId.trim()) return null
  const assets = listProjectAssets(paths, projectId)
  return assets.find((a) => a.id === assetId) || null
}

function resolveParent(assets, parentInput) {
  if (parentInput === undefined || parentInput === null || parentInput === "") return null
  if (typeof parentInput !== "string") throw new ValidationError("asset parent must be an asset id or normalized value")
  const wanted = parentInput.trim()
  const byId = assets.find((a) => a.id === wanted)
  if (byId) return byId
  const byValue = assets.find((a) => a.value === wanted)
  if (byValue) return byValue
  throw new ValidationError(`parent asset "${wanted}" was not found in this project`)
}

function inferParentAsset(assets, type, parsed) {
  if (!assets.length) return null
  if (type === "subdomain") {
    const host = parsed.host || parsed.normalized || parsed.value
    const candidates = assets
      .filter((a) => a.type === "root_domain" || a.type === "subdomain")
      .filter((a) => a.value !== host && host.endsWith(`.${a.value}`))
      .sort((a, b) => b.value.length - a.value.length)
    return candidates[0] || null
  }
  if (type === "service") {
    const host = parsed.host
    if (net.isIP(host)) {
      return assets.find((a) => a.type === "ip" && a.value === host) || null
    }
    const exact = assets.find((a) => (a.type === "root_domain" || a.type === "subdomain") && a.value === host)
    if (exact) return exact
    return (
      assets
        .filter((a) => (a.type === "root_domain" || a.type === "subdomain") && host.endsWith(`.${a.value}`))
        .sort((a, b) => b.value.length - a.value.length)[0] || null
    )
  }
  if (type === "endpoint" || type === "app") {
    const host = parsed.host
    const port = parsed.port
    if (port) {
      const serviceValue = net.isIP(host) && host.includes(":") ? `[${host}]:${port}` : `${host}:${port}`
      const service = assets.find((a) => a.type === "service" && a.value === serviceValue)
      if (service) return service
    }
    if (host) {
      if (net.isIP(host)) {
        const ip = assets.find((a) => a.type === "ip" && a.value === host)
        if (ip) return ip
      }
      const exact = assets.find((a) => (a.type === "root_domain" || a.type === "subdomain") && a.value === host)
      if (exact) return exact
      const suffix = assets
        .filter((a) => (a.type === "root_domain" || a.type === "subdomain") && host.endsWith(`.${a.value}`))
        .sort((a, b) => b.value.length - a.value.length)[0]
      if (suffix) return suffix
    }
  }
  return null
}

const NETWORK_ASSET_TYPES = new Set(["root_domain", "subdomain", "ip", "service", "app", "endpoint"])

/**
 * Register (or dedupe/merge) an asset in the project-scoped asset graph.
 * Network-like assets must pass audit scope; metadata is always rejected.
 */
export function registerAssetRecord({ paths, projectId, scope, input, config }) {
  const project = sanitizeId(projectId, "projectId")
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("asset input must be an object")
  }
  const type = normalizeAssetType(input.type)
  if (!type) {
    throw new ValidationError(`asset type must be one of: ${ASSET_TYPES.join(", ")}`)
  }
  const normalizedValue = normalizeValue(type, input.value)
  const meta = normalizeMeta(input.meta)

  if (NETWORK_ASSET_TYPES.has(type)) {
    if (!scope) throw new ValidationError("audit scope is required to register a network asset")
    const decision = checkScopeDecision(scope, normalizedValue)
    if (!decision.allowed) {
      throw new ScopeError(`Asset "${normalizedValue}" is rejected: ${decision.reason}`, {
        normalized: decision.normalized,
        reason: decision.reason,
      })
    }
  }

  const parsed = NETWORK_ASSET_TYPES.has(type) ? parseTarget(normalizedValue) : null
  const key = assetDedupeKey(project, type, normalizedValue)
  const id = `asset-${sha256(key).slice(0, 24)}`
  const all = readAllAssets(paths)
  const projectAssets = all.filter((a) => a && a.projectId === project)
  const existing = projectAssets.find((a) => a.id === id) || projectAssets.find((a) => a.dedupeKey === key)
  const now = nowIso()

  let parentId = existing?.parentId || null
  if (input.parent !== undefined && input.parent !== null && input.parent !== "") {
    const parent = resolveParent(projectAssets, input.parent)
    parentId = parent.id
  } else if (!parentId && parsed) {
    const inferred = inferParentAsset(projectAssets.filter((a) => a.id !== existing?.id), type, parsed)
    if (inferred) parentId = inferred.id
  }

  if (existing) {
    const mergedMeta = { ...(existing.meta && typeof existing.meta === "object" ? existing.meta : {}), ...meta }
    const updated = {
      ...existing,
      meta: mergedMeta,
      parentId,
      lastSeenAt: now,
      updatedAt: now,
    }
    if (JSON.stringify(existing.meta || {}) !== JSON.stringify(mergedMeta) || existing.parentId !== parentId) {
      updated.metaUpdatedAt = now
    }
    appendJsonl(paths.assetsFile, updated)
    return { asset: updated, created: false }
  }

  const asset = {
    schemaVersion: 1,
    id,
    projectId: project,
    type,
    value: normalizedValue,
    dedupeKey: key,
    parentId: parentId || null,
    meta,
    firstSeenAt: now,
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
  }
  appendJsonl(paths.assetsFile, asset)
  return { asset, created: true }
}

export function assetSummary(assets) {
  const byType = {}
  for (const asset of assets) byType[asset.type] = (byType[asset.type] || 0) + 1
  return { total: assets.length, byType }
}

export function findAssetByIdOrValue(assets, ref) {
  if (typeof ref !== "string" || !ref.trim()) return null
  const wanted = ref.trim()
  return assets.find((a) => a.id === wanted) || assets.find((a) => a.value === wanted) || null
}

export function assetExistsInProject(paths, projectId, assetId) {
  return Boolean(findProjectAsset(paths, projectId, assetId))
}

export function fileExists(file) {
  try {
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

export { optionalString }
