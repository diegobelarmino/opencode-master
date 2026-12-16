/**
 * Scope parsing and authorization checks.
 *
 * Policy:
 * - A scope must have at least one explicit allow entry (domains/hosts, ips,
 *   cidrs or urls). Empty scope means no authorization.
 * - `example.com` matches `example.com` and any subdomain.
 * - `*.example.com` matches subdomains only (not the apex).
 * - Cloud metadata and link-local endpoints are ALWAYS denied, even if listed.
 * - Loopback/private targets are allowed only when explicitly matched by a
 *   scope entry (domain/ip/cidr/url).
 * - `denyHosts` (and `deny`) always win.
 * - Optional `ports` restricts the target port when the target has one.
 * - Discovered assets never widen scope.
 */
import net from "node:net"
import dns from "node:dns"
import { domainToASCII } from "node:url"
import { ValidationError, cloneJson } from "../store.mjs"

const METADATA_HOSTS = new Set([
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
  "instance-data",
  "169.254.169.254",
  "169.254.170.2",
  "169.254.169.253",
  "100.100.100.200",
  "fd00:ec2::254",
  "metadata.azure.com",
  "metadata.tencentyun.com",
])

const METADATA_IPS = new Set(["169.254.169.254", "169.254.170.2", "169.254.169.253", "100.100.100.200", "fd00:ec2::254"])

const LINK_LOCAL_V4 = { base: 0xa9fe0000n, prefix: 16 }
const LINK_LOCAL_V6 = { base: 0xfe800000000000000000000000000000n, prefix: 10 }

function stripBrackets(host) {
  let h = String(host ?? "").trim()
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1)
  return h
}

function isIPv4(host) {
  return net.isIP(host) === 4
}

function isIPv6(host) {
  return net.isIP(stripBrackets(host)) === 6
}

function parseIPv4Int(ip) {
  const parts = String(ip).split(".")
  if (parts.length !== 4) throw new Error("invalid ipv4")
  let value = 0n
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) throw new Error("invalid ipv4")
    const n = Number(part)
    if (n < 0 || n > 255) throw new Error("invalid ipv4")
    value = (value << 8n) | BigInt(n)
  }
  return value
}

function parseIPv6Int(rawInput) {
  let s = stripBrackets(rawInput).toLowerCase()
  const zone = s.indexOf("%")
  if (zone !== -1) s = s.slice(0, zone)
  if (!s) throw new Error("invalid ipv6")
  if (s.includes(".")) {
    // Embedded IPv4 at the end (e.g. ::ffff:192.168.1.1).
    const idx = s.lastIndexOf(":")
    if (idx === -1) throw new Error("invalid ipv6")
    const v4 = s.slice(idx + 1)
    const int = parseIPv4Int(v4)
    const hi = Number((int >> 16n) & 0xffffn).toString(16)
    const lo = Number(int & 0xffffn).toString(16)
    s = `${s.slice(0, idx)}:${hi}:${lo}`
  }
  if ((s.match(/::/g) || []).length > 1) throw new Error("invalid ipv6")
  const hasDouble = s.includes("::")
  const [leftRaw, rightRaw] = hasDouble ? s.split("::") : [s, ""]
  const left = leftRaw ? leftRaw.split(":") : []
  const right = rightRaw ? rightRaw.split(":") : []
  let groups
  if (hasDouble) {
    if (left.length + right.length > 7) throw new Error("invalid ipv6")
    const zeros = 8 - left.length - right.length
    groups = [...left, ...Array(zeros).fill("0"), ...right]
  } else {
    groups = left
  }
  if (groups.length !== 8) throw new Error("invalid ipv6")
  let value = 0n
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) throw new Error("invalid ipv6")
    value = (value << 16n) | BigInt(parseInt(group, 16))
  }
  return value
}

function formatIPv6(value) {
  const groups = []
  for (let i = 7; i >= 0; i--) {
    groups.push(Number((value >> BigInt(i * 16)) & 0xffffn).toString(16))
  }
  // Compress the longest run of zero groups (>= 2).
  let bestStart = -1
  let bestLen = 0
  let curStart = -1
  let curLen = 0
  for (let i = 0; i < 8; i++) {
    if (groups[i] === "0") {
      if (curStart === -1) {
        curStart = i
        curLen = 1
      } else curLen++
      if (curLen > bestLen) {
        bestStart = curStart
        bestLen = curLen
      }
    } else {
      curStart = -1
      curLen = 0
    }
  }
  if (bestLen < 2) return groups.join(":")
  const left = groups.slice(0, bestStart).join(":")
  const right = groups.slice(bestStart + bestLen).join(":")
  return `${left}::${right}`
}

export function normalizeIp(value) {
  const host = stripBrackets(value)
  const kind = net.isIP(host)
  if (kind === 4) return host.split(".").map((p) => String(Number(p))).join(".")
  if (kind === 6) return formatIPv6(parseIPv6Int(host))
  return null
}

function ipToBigInt(host) {
  const normalized = normalizeIp(host)
  if (!normalized) return null
  if (isIPv4(normalized)) return { family: 4, value: parseIPv4Int(normalized) }
  return { family: 6, value: parseIPv6Int(normalized) }
}

function parseCidrEntry(entry) {
  const raw = String(entry ?? "").trim()
  const slash = raw.lastIndexOf("/")
  if (slash === -1) throw new Error("invalid cidr")
  const ipPart = stripBrackets(raw.slice(0, slash))
  const prefixPart = raw.slice(slash + 1)
  if (!/^\d{1,3}$/.test(prefixPart)) throw new Error("invalid cidr prefix")
  const normalized = normalizeIp(ipPart)
  if (!normalized) throw new Error("invalid cidr ip")
  const family = isIPv4(normalized) ? 4 : 6
  const prefix = Number(prefixPart)
  const bits = family === 4 ? 32 : 128
  if (prefix < 0 || prefix > bits) throw new Error("invalid cidr prefix")
  const info = ipToBigInt(normalized)
  return { raw, ip: normalized, family, prefix, bits, value: info.value }
}

function cidrContains(cidr, ipHost) {
  const info = ipToBigInt(ipHost)
  if (!info || info.family !== cidr.family) return false
  const shift = BigInt(cidr.bits - cidr.prefix)
  return (info.value >> shift) === (cidr.value >> shift)
}

function cidrWithin(inner, outer) {
  if (inner.family !== outer.family) return false
  if (inner.prefix < outer.prefix) return false
  const shift = BigInt(inner.bits - outer.prefix)
  return (inner.value >> shift) === (outer.value >> shift)
}

function inRange(value, base, prefix, bits) {
  const shift = BigInt(bits - prefix)
  return (value >> shift) === (base >> shift)
}

function isMetadataIpv4Int(value) {
  const parts = [24n, 16n, 8n, 0n].map((shift) => Number((value >> shift) & 0xffn))
  const ip = parts.join(".")
  return METADATA_IPS.has(ip) || inRange(value, LINK_LOCAL_V4.base, 16, 32)
}

function isPrivateOrReservedIpv4Int(value) {
  return (
    inRange(value, 0x00000000n, 8, 32) || // 0.0.0.0/8
    inRange(value, 0x0a000000n, 8, 32) || // 10.0.0.0/8
    inRange(value, 0x64400000n, 10, 32) || // 100.64.0.0/10 CGNAT
    inRange(value, 0x7f000000n, 8, 32) || // 127.0.0.0/8 loopback
    inRange(value, 0xa9fe0000n, 16, 32) || // 169.254.0.0/16 link-local
    inRange(value, 0xac100000n, 12, 32) || // 172.16.0.0/12
    inRange(value, 0xc0000000n, 24, 32) || // 192.0.0.0/24
    inRange(value, 0xc0000200n, 24, 32) || // 192.0.2.0/24 documentation
    inRange(value, 0xc0a80000n, 16, 32) || // 192.168.0.0/16
    inRange(value, 0xc6120000n, 15, 32) || // 198.18.0.0/15 benchmarking
    inRange(value, 0xc6336400n, 24, 32) || // 198.51.100.0/24 documentation
    inRange(value, 0xcb007100n, 24, 32) || // 203.0.113.0/24 documentation
    inRange(value, 0xe0000000n, 4, 32) || // 224.0.0.0/4 multicast
    inRange(value, 0xf0000000n, 4, 32) // 240.0.0.0/4 reserved/broadcast
  )
}

// Backwards-compatible internal names.
function isPrivateIpv4Int(value) {
  return isPrivateOrReservedIpv4Int(value)
}

function embeddedIpv4Values(value) {
  const out = []
  // ::ffff:0:0/96 (IPv4-mapped)
  if (value >> 32n === 0x00000000000000000000ffffn) out.push(value & 0xffffffffn)
  // 64:ff9b::/96 (NAT64 well-known prefix)
  if (value >> 32n === 0x0064ff9b0000000000000000n) out.push(value & 0xffffffffn)
  // 2002::/16 (6to4)
  if (value >> 112n === 0x2002n) out.push((value >> 80n) & 0xffffffffn)
  // IPv4-compatible ::/96 (exclude :: and ::1 which are handled separately)
  if (value > 1n && value <= 0xffffffffn) out.push(value)
  return out
}

function isPrivateOrReservedIpv6Int(value) {
  if (value === 1n) return true // ::1
  if (value === 0n) return true // ::
  if (inRange(value, 0xfc000000000000000000000000000000n, 7, 128)) return true // fc00::/7
  if (inRange(value, 0xfe800000000000000000000000000000n, 10, 128)) return true // fe80::/10
  if (inRange(value, 0xff000000000000000000000000000000n, 8, 128)) return true // ff00::/8 multicast
  if (inRange(value, 0x20010db8000000000000000000000000n, 32, 128)) return true // 2001:db8::/32 documentation
  for (const v4 of embeddedIpv4Values(value)) {
    if (isPrivateOrReservedIpv4Int(v4)) return true
  }
  return false
}

function isPrivateIpv6Int(value) {
  return isPrivateOrReservedIpv6Int(value)
}

function isMetadataIpv6Int(value) {
  if (value === parseIPv6Int("fd00:ec2::254") || value === parseIPv6Int("fe80::1")) {
    // fd00:ec2::254 is AWS IMDSv2 IPv6; fe80::1 is a common link-local alias.
    return true
  }
  if (inRange(value, LINK_LOCAL_V6.base, LINK_LOCAL_V6.prefix, 128)) return true
  for (const v4 of embeddedIpv4Values(value)) {
    if (isMetadataIpv4Int(v4)) return true
  }
  return false
}

export function normalizeHostname(value) {
  let raw = String(value ?? "").trim().toLowerCase()
  if (!raw) return null
  if (raw.startsWith("[") && raw.endsWith("]")) raw = raw.slice(1, -1)
  if (raw.endsWith(".")) raw = raw.slice(0, -1)
  if (!raw) return null
  if (net.isIP(raw)) return normalizeIp(raw)
  if (raw === "localhost") return raw
  // Simple punycode-ish conversion for internationalized names.
  const ascii = domainToASCII(raw)
  if (!ascii) return null
  const host = ascii.toLowerCase().replace(/\.$/, "")
  if (!host || host.length > 253) return null
  if (host.includes("..") || host.startsWith(".") || host.endsWith(".")) return null
  if (host.includes("*") || /\s/.test(host)) return null
  const labels = host.split(".")
  for (const label of labels) {
    if (!label || label.length > 63) return null
    if (!/^[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?$/.test(label)) return null
  }
  return host
}

function parsePort(value) {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 1 || value > 65535) return null
    return value
  }
  if (typeof value === "string" && /^\d{1,5}$/.test(value.trim())) {
    const n = Number(value.trim())
    return n >= 1 && n <= 65535 ? n : null
  }
  return null
}

export function normalizePorts(ports) {
  if (ports === undefined || ports === null) return []
  const list = Array.isArray(ports) ? ports : [ports]
  const ranges = []
  for (const item of list) {
    if (typeof item === "number") {
      const p = parsePort(item)
      if (p === null) throw new Error(`Invalid port: ${item}`)
      ranges.push([p, p])
      continue
    }
    if (typeof item !== "string") throw new Error("Invalid port entry")
    const s = item.trim()
    const rangeMatch = /^(\d{1,5})\s*-\s*(\d{1,5})$/.exec(s)
    if (rangeMatch) {
      const start = Number(rangeMatch[1])
      const end = Number(rangeMatch[2])
      if (start < 1 || end > 65535 || start > end) throw new Error(`Invalid port range: ${s}`)
      ranges.push([start, end])
    } else {
      const p = parsePort(s)
      if (p === null) throw new Error(`Invalid port: ${s}`)
      ranges.push([p, p])
    }
  }
  return ranges
}

function portAllowed(ranges, port) {
  if (!ranges.length) return true
  return ranges.some(([a, b]) => port >= a && port <= b)
}

function normalizeDomainPattern(entry) {
  let raw = String(entry ?? "").trim().toLowerCase()
  if (!raw) return null
  let wildcard = false
  if (raw.startsWith("*.")) {
    wildcard = true
    raw = raw.slice(2)
  }
  if (raw.endsWith(".")) raw = raw.slice(0, -1)
  if (!raw || raw.includes("*")) return null
  const host = net.isIP(raw) ? normalizeIp(raw) : normalizeHostname(raw)
  if (!host) return null
  return wildcard ? `*.${host}` : host
}

function normalizeUrlEntry(entry) {
  try {
    const parsed = new URL(String(entry))
    if (!["http:", "https:", "ws:", "wss:"].includes(parsed.protocol)) return null
    const host = normalizeHostname(parsed.hostname)
    if (!host) return null
    const secure = parsed.protocol === "https:" || parsed.protocol === "wss:"
    const port = parsed.port ? Number(parsed.port) : secure ? 443 : 80
    const pathname = parsed.pathname || "/"
    return {
      raw: String(entry),
      protocol: parsed.protocol,
      host,
      port,
      path: pathname,
      prefix: pathname === "/" ? "/" : pathname,
      wildcardPath: pathname === "/",
    }
  } catch {
    return null
  }
}

export function normalizeScope(scope) {
  const out = {
    __normalized: true,
    domains: [],
    ips: [],
    cidrs: [],
    urls: [],
    ports: [],
    denyHosts: [],
    denyIps: [],
    denyCidrs: [],
    denyDomains: [],
  }
  if (scope === undefined || scope === null) return out
  if (scope.__normalized === true) {
    return {
      ...scope,
      domains: [...scope.domains],
      ips: [...scope.ips],
      cidrs: [...scope.cidrs],
      urls: [...scope.urls],
      ports: [...scope.ports],
      denyIps: [...scope.denyIps],
      denyDomains: [...scope.denyDomains],
      denyCidrs: [...scope.denyCidrs],
    }
  }

  const classifyEntry = (entry) => {
    if (typeof entry !== "string") return
    const raw = entry.trim()
    if (!raw) return
    if (raw.includes("://")) {
      const u = normalizeUrlEntry(raw)
      if (u) out.urls.push(u)
      return
    }
    if (raw.includes("/")) {
      try {
        out.cidrs.push(parseCidrEntry(raw))
        return
      } catch {
        // not a CIDR; try hostname
      }
    }
    const hostWithoutBrackets = stripBrackets(raw)
    if (net.isIP(hostWithoutBrackets)) {
      out.ips.push(normalizeIp(hostWithoutBrackets))
      return
    }
    const host = normalizeHostname(raw)
    if (host) out.domains.push(host)
  }

  if (typeof scope === "string") {
    classifyEntry(scope)
  } else if (Array.isArray(scope)) {
    for (const entry of scope) classifyEntry(entry)
  } else if (typeof scope === "object") {
    const domains = scope.domains ?? scope.hosts ?? []
    for (const entry of Array.isArray(domains) ? domains : [domains]) {
      if (typeof entry !== "string") continue
      const pattern = normalizeDomainPattern(entry)
      if (pattern) out.domains.push(pattern)
    }
    const ips = scope.ips ?? []
    for (const entry of Array.isArray(ips) ? ips : [ips]) {
      if (typeof entry !== "string") continue
      const ip = normalizeIp(entry)
      if (ip) out.ips.push(ip)
    }
    const cidrs = scope.cidrs ?? []
    for (const entry of Array.isArray(cidrs) ? cidrs : [cidrs]) {
      if (typeof entry !== "string") continue
      try {
        out.cidrs.push(parseCidrEntry(entry))
      } catch {
        // ignore invalid CIDR entries
      }
    }
    const urls = scope.urls ?? []
    for (const entry of Array.isArray(urls) ? urls : [urls]) {
      if (typeof entry !== "string") continue
      const u = normalizeUrlEntry(entry)
      if (u) out.urls.push(u)
    }
    try {
      out.ports = normalizePorts(scope.ports)
    } catch {
      out.ports = []
    }
    const denies = scope.denyHosts ?? scope.deniedHosts ?? scope.deny ?? []
    for (const entry of Array.isArray(denies) ? denies : [denies]) {
      if (typeof entry !== "string") continue
      const raw = entry.trim()
      if (!raw) continue
      if (raw.includes("/")) {
        try {
          out.denyCidrs.push(parseCidrEntry(raw))
          continue
        } catch {
          // fallthrough
        }
      }
      const bare = stripBrackets(raw)
      if (net.isIP(bare)) {
        out.denyIps.push(normalizeIp(bare))
        continue
      }
      const pattern = normalizeDomainPattern(raw)
      if (pattern) out.denyDomains.push(pattern)
    }
  }

  out.domains = [...new Set(out.domains)]
  out.ips = [...new Set(out.ips)]
  out.denyIps = [...new Set(out.denyIps)]
  out.denyDomains = [...new Set(out.denyDomains)]
  return out
}

const SCOPE_OBJECT_KEYS = new Set(["domains", "ips", "cidrs", "urls", "ports", "denyHosts"])

function toScopeList(value, label) {
  if (value === undefined) return []
  if (typeof value === "string") {
    if (!value.trim()) throw new ValidationError(`${label} must not contain empty entries`)
    return [value]
  }
  if (!Array.isArray(value)) {
    throw new ValidationError(`${label} must be a string or an array of strings`)
  }
  if (value.length > 1000) throw new ValidationError(`${label} has too many entries (max 1000)`)
  for (let i = 0; i < value.length; i++) {
    if (typeof value[i] !== "string" || !value[i].trim()) {
      throw new ValidationError(`${label}[${i}] must be a non-empty string`)
    }
  }
  return value
}

function validateScopeEntryString(raw, label) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new ValidationError(`${label} entries must be non-empty strings`)
  }
  const entry = raw.trim()
  if (entry.length > 2048) throw new ValidationError(`${label} entry is too long`)
  if (/\s/.test(entry)) throw new ValidationError(`Invalid scope ${label} entry "${entry}"`)
  if (entry.includes("://")) {
    if (!normalizeUrlEntry(entry)) throw new ValidationError(`Invalid scope ${label} URL "${entry}"`)
    return
  }
  if (entry.includes("/")) {
    try {
      parseCidrEntry(entry)
    } catch {
      throw new ValidationError(`Invalid scope ${label} CIDR "${entry}"`)
    }
    return
  }
  const bare = stripBrackets(entry)
  if (net.isIP(bare)) {
    if (!normalizeIp(bare)) throw new ValidationError(`Invalid scope ${label} IP "${entry}"`)
    return
  }
  if (!normalizeHostname(entry)) throw new ValidationError(`Invalid scope ${label} hostname "${entry}"`)
}

/**
 * Strictly validate raw scope input (string, array or object) and return a
 * cloned representation suitable for storage. Never trusts a `__normalized`
 * flag supplied by callers and rejects malformed entries instead of dropping
 * them.
 */
export function validateScopeInput(scope) {
  if (scope === undefined || scope === null) {
    throw new ValidationError("scope is required (domains/ips/cidrs/urls/ports/denyHosts)")
  }
  if (typeof scope === "string") {
    if (!scope.trim()) throw new ValidationError("scope must not be empty")
    validateScopeEntryString(scope, "scope")
  } else if (Array.isArray(scope)) {
    if (!scope.length) throw new ValidationError("scope must not be empty")
    if (scope.length > 1000) throw new ValidationError("scope has too many entries (max 1000)")
    for (let i = 0; i < scope.length; i++) validateScopeEntryString(scope[i], `scope[${i}]`)
  } else if (typeof scope === "object") {
    for (const key of Object.keys(scope)) {
      if (!SCOPE_OBJECT_KEYS.has(key)) {
        throw new ValidationError(`Unknown scope field "${key}" (allowed: domains, ips, cidrs, urls, ports, denyHosts)`)
      }
    }
    if (scope.domains !== undefined) {
      for (let i = 0; i < toScopeList(scope.domains, "scope.domains").length; i++) {
        const raw = toScopeList(scope.domains, "scope.domains")[i]
        if (raw.includes("://") || raw.includes("/") || raw.includes(":")) {
          throw new ValidationError(`Invalid scope.domain entry "${raw}" (domains must be hostnames)`)
        }
        const pattern = normalizeDomainPattern(raw)
        if (!pattern) throw new ValidationError(`Invalid scope.domain entry "${raw}"`)
      }
    }
    if (scope.ips !== undefined) {
      const list = toScopeList(scope.ips, "scope.ips")
      for (let i = 0; i < list.length; i++) {
        const raw = list[i].trim()
        if (raw.includes("/") || raw.includes("://") || !normalizeIp(raw)) {
          throw new ValidationError(`Invalid scope.ip entry "${list[i]}"`)
        }
      }
    }
    if (scope.cidrs !== undefined) {
      const list = toScopeList(scope.cidrs, "scope.cidrs")
      for (let i = 0; i < list.length; i++) {
        const raw = list[i].trim()
        if (raw.includes("://")) throw new ValidationError(`Invalid scope.cidr entry "${list[i]}"`)
        try {
          parseCidrEntry(raw)
        } catch {
          throw new ValidationError(`Invalid scope.cidr entry "${list[i]}"`)
        }
      }
    }
    if (scope.urls !== undefined) {
      const list = toScopeList(scope.urls, "scope.urls")
      for (let i = 0; i < list.length; i++) {
        const raw = list[i].trim()
        if (!normalizeUrlEntry(raw)) throw new ValidationError(`Invalid scope.url entry "${list[i]}"`)
      }
    }
    if (scope.ports !== undefined) {
      let portsInput = scope.ports
      if (portsInput === null) throw new ValidationError("scope.ports must be a port number, string or array")
      if (!Array.isArray(portsInput)) {
        if (typeof portsInput !== "number" && typeof portsInput !== "string") {
          throw new ValidationError("scope.ports must be a port number, string or array")
        }
        portsInput = [portsInput]
      }
      try {
        const normalizedPorts = normalizePorts(portsInput)
        if (portsInput.length && normalizedPorts.length !== portsInput.length) {
          throw new Error("port normalization did not preserve entries")
        }
      } catch (error) {
        throw new ValidationError(
          `Invalid scope.ports: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    if (scope.denyHosts !== undefined) {
      const list = toScopeList(scope.denyHosts, "scope.denyHosts")
      for (let i = 0; i < list.length; i++) {
        const raw = list[i].trim()
        if (raw.includes("://") || raw.includes("/") || /\s/.test(raw)) {
          throw new ValidationError(`Invalid scope.denyHosts entry "${list[i]}"`)
        }
        const bare = stripBrackets(raw)
        if (net.isIP(bare)) {
          if (!normalizeIp(bare)) throw new ValidationError(`Invalid scope.denyHosts entry "${list[i]}"`)
          continue
        }
        if (raw.includes(":")) {
          throw new ValidationError(`Invalid scope.denyHosts entry "${list[i]}" (ports are not allowed)`)
        }
        if (!normalizeDomainPattern(raw)) {
          throw new ValidationError(`Invalid scope.denyHosts entry "${list[i]}"`)
        }
      }
    }
  } else {
    throw new ValidationError("scope must be an object, string or array")
  }
  const normalized = normalizeScope(scope)
  if (!hasScopeContent(normalized)) {
    throw new ValidationError("scope must include at least one allowed entry in domains, ips, cidrs or urls")
  }
  return cloneJson(scope)
}

export function hasScopeContent(normalizedScope) {
  const s = normalizedScope && normalizedScope.__normalized === true ? normalizedScope : normalizeScope(normalizedScope)
  return s.domains.length + s.ips.length + s.cidrs.length + s.urls.length > 0
}

export function scopeSummary(scope) {
  const isNormalized = Boolean(scope && scope.__normalized === true)
  const s = isNormalized ? scope : normalizeScope(scope)
  return {
    domains: s.domains,
    ips: s.ips,
    cidrs: s.cidrs.map((c) => `${c.ip}/${c.prefix}`),
    urls: s.urls.map((u) => u.raw),
    ports: s.ports.map(([a, b]) => (a === b ? String(a) : `${a}-${b}`)),
    denyHosts: [...s.denyDomains, ...s.denyIps, ...s.denyCidrs.map((c) => `${c.ip}/${c.prefix}`)],
  }
}

function domainPatternMatches(pattern, host) {
  if (!pattern || !host) return false
  if (net.isIP(host)) {
    const ip = normalizeIp(host)
    if (pattern.startsWith("*.")) return false
    return pattern === ip
  }
  if (pattern.startsWith("*.")) {
    const base = pattern.slice(2)
    return host !== base && host.endsWith(`.${base}`)
  }
  return host === pattern || host.endsWith(`.${pattern}`)
}

function isMetadataHostname(host) {
  const clean = String(host ?? "").toLowerCase().replace(/\.$/, "")
  if (METADATA_HOSTS.has(clean)) return true
  if (clean.startsWith("metadata.") && (clean.endsWith(".internal") || clean.endsWith(".google.internal"))) return true
  return false
}

export function isMetadataTarget(targetInput) {
  const t = typeof targetInput === "string" || targetInput === null || targetInput === undefined
    ? parseTarget(targetInput)
    : targetInput
  if (!t || t.kind === "invalid") return false
  if (t.host && isMetadataHostname(t.host)) return true
  if (t.ip) {
    if (METADATA_IPS.has(t.ip)) return true
    const info = ipToBigInt(t.ip)
    if (info) {
      if (info.family === 4) {
        if (isMetadataIpv4Int(info.value)) return true
      } else {
        if (isMetadataIpv6Int(info.value)) return true
      }
    }
  }
  if (t.kind === "cidr" && t.cidr) {
    if (t.cidr.family === 4 && cidrContains({ ...t.cidr, prefix: 16 }, t.cidr.ip) && t.cidr.prefix >= 16) {
      const info = ipToBigInt(t.cidr.ip)
      if (info && inRange(info.value, LINK_LOCAL_V4.base, 16, 32)) return true
    }
  }
  return false
}

export function isPrivateOrReservedIp(ipInput) {
  const info = ipToBigInt(stripBrackets(ipInput))
  if (!info) return false
  return info.family === 4 ? isPrivateOrReservedIpv4Int(info.value) : isPrivateOrReservedIpv6Int(info.value)
}

export function isPrivateTarget(targetInput) {
  const t = typeof targetInput === "string" || targetInput === null || targetInput === undefined
    ? parseTarget(targetInput)
    : targetInput
  if (!t || t.kind === "invalid") return false
  if (t.ip) {
    const info = ipToBigInt(t.ip)
    if (!info) return false
    return info.family === 4 ? isPrivateIpv4Int(info.value) : isPrivateIpv6Int(info.value)
  }
  if (t.host) {
    const host = t.host.toLowerCase()
    if (host === "localhost" || host.endsWith(".localhost")) return true
    if (host.endsWith(".local") || host.endsWith(".internal")) return true
  }
  return false
}

/**
 * Parse a target string into a normalized representation.
 * Supports URLs, hosts, host:port, IPs, bracketed IPv6 and CIDRs.
 */
export function parseTarget(input) {
  if (input && typeof input === "object" && input.kind) {
    return input
  }
  const raw = typeof input === "string" ? input.trim() : ""
  if (!raw || raw.length > 4096) {
    return { kind: "invalid", raw, normalized: raw, reason: "target must be a non-empty string" }
  }
  if (/\s/.test(raw)) {
    return { kind: "invalid", raw, normalized: raw, reason: "target must not contain whitespace" }
  }

  if (raw.includes("://")) {
    let parsed
    try {
      parsed = new URL(raw)
    } catch {
      return { kind: "invalid", raw, normalized: raw, reason: "invalid URL" }
    }
    if (!["http:", "https:", "ws:", "wss:"].includes(parsed.protocol)) {
      return { kind: "invalid", raw, normalized: raw, reason: `unsupported URL protocol ${parsed.protocol}` }
    }
    const host = normalizeHostname(parsed.hostname)
    if (!host) return { kind: "invalid", raw, normalized: raw, reason: "invalid URL host" }
    const secure = parsed.protocol === "https:" || parsed.protocol === "wss:"
    const port = parsed.port ? Number(parsed.port) : secure ? 443 : 80
    if (!port || port < 1 || port > 65535) {
      return { kind: "invalid", raw, normalized: raw, reason: "invalid URL port" }
    }
    return {
      kind: "url",
      raw,
      normalized: parsed.href,
      url: parsed.href,
      protocol: parsed.protocol,
      host,
      ip: net.isIP(host) ? host : undefined,
      port,
      explicitPort: Boolean(parsed.port),
      pathname: parsed.pathname || "/",
      hostname: parsed.hostname,
    }
  }

  if (raw.includes("/")) {
    try {
      const cidr = parseCidrEntry(raw)
      const normalized = `${cidr.ip}/${cidr.prefix}`
      return {
        kind: "cidr",
        raw,
        normalized,
        cidr,
        host: cidr.ip,
        ip: cidr.ip,
      }
    } catch {
      return { kind: "invalid", raw, normalized: raw, reason: "invalid target (CIDR or hostname)" }
    }
  }

  // Bracketed IPv6 with optional port.
  const bracketMatch = /^\[([^\]]+)\](?::(\d{1,5}))?$/.exec(raw)
  if (bracketMatch) {
    const ip = normalizeIp(bracketMatch[1])
    if (!ip || !isIPv6(ip)) {
      return { kind: "invalid", raw, normalized: raw, reason: "invalid IPv6 target" }
    }
    const port = bracketMatch[2] ? Number(bracketMatch[2]) : undefined
    if (port !== undefined && (port < 1 || port > 65535)) {
      return { kind: "invalid", raw, normalized: raw, reason: "invalid port" }
    }
    return {
      kind: "ip",
      raw,
      normalized: port !== undefined ? `${bracketMatch[1].toLowerCase()}:${port}` : ip,
      host: ip,
      ip,
      port,
      explicitPort: port !== undefined,
    }
  }

  const bare = stripBrackets(raw)
  if (net.isIP(bare)) {
    const ip = normalizeIp(bare)
    return { kind: "ip", raw, normalized: ip, host: ip, ip, explicitPort: false }
  }

  // host:port (only one colon, numeric port).
  const colonCount = (raw.match(/:/g) || []).length
  if (colonCount === 1) {
    const [hostPart, portPart] = raw.split(":")
    if (/^\d{1,5}$/.test(portPart)) {
      const port = Number(portPart)
      if (port < 1 || port > 65535) {
        return { kind: "invalid", raw, normalized: raw, reason: "invalid port" }
      }
      const host = normalizeHostname(hostPart)
      if (!host) return { kind: "invalid", raw, normalized: raw, reason: "invalid host" }
      if (net.isIP(host)) {
        return {
          kind: "ip",
          raw,
          normalized: `${host}:${port}`,
          host,
          ip: host,
          port,
          explicitPort: true,
        }
      }
      return { kind: "host", raw, normalized: `${host}:${port}`, host, port, explicitPort: true }
    }
  }

  const host = normalizeHostname(raw)
  if (!host) {
    return { kind: "invalid", raw, normalized: raw, reason: "invalid hostname" }
  }
  if (net.isIP(host)) {
    return { kind: "ip", raw, normalized: host, host, ip: host, explicitPort: false }
  }
  return { kind: "host", raw, normalized: host, host, explicitPort: false }
}

function urlMatchesEntry(entry, target) {
  if (target.kind !== "url") return false
  if (entry.host !== target.host) return false
  if (entry.port !== target.port) return false
  if (entry.wildcardPath) return true
  if (entry.path.endsWith("/")) return target.pathname.startsWith(entry.path)
  return target.pathname === entry.path || target.pathname.startsWith(`${entry.path}/`)
}

function scopeAllowsTarget(normalizedScope, target) {
  const s = normalizedScope
  if (target.kind === "url") {
    if (s.domains.some((p) => domainPatternMatches(p, target.host))) return true
    if (target.ip && (s.ips.includes(target.ip) || s.cidrs.some((c) => cidrContains(c, target.ip)))) return true
    if (s.urls.some((u) => urlMatchesEntry(u, target))) return true
    return false
  }
  if (target.kind === "host") {
    return s.domains.some((p) => domainPatternMatches(p, target.host))
  }
  if (target.kind === "ip") {
    if (s.ips.includes(target.ip)) return true
    if (s.cidrs.some((c) => cidrContains(c, target.ip))) return true
    return false
  }
  if (target.kind === "cidr") {
    return s.cidrs.some((c) => cidrWithin(target.cidr, c))
  }
  return false
}

/**
 * Evaluate a target against an audit scope.
 * Returns `{ allowed, decision, normalized, reason }`.
 */
export function checkScopeDecision(scope, targetInput, { action } = {}) {
  if (!hasScopeContent(scope)) {
    return {
      allowed: false,
      decision: "deny",
      normalized: typeof targetInput === "string" ? targetInput : String(targetInput ?? ""),
      reason: "audit scope has no allowed entries",
    }
  }
  const normalizedScope = normalizeScope(scope)
  const target = parseTarget(targetInput)
  if (!target || target.kind === "invalid") {
    return {
      allowed: false,
      decision: "deny",
      normalized: target?.normalized ?? String(targetInput ?? ""),
      reason: target?.reason || "invalid target",
    }
  }
  if (isMetadataTarget(target)) {
    return {
      allowed: false,
      decision: "deny",
      normalized: target.normalized,
      reason: "cloud metadata / link-local endpoints are always blocked",
    }
  }
  const host = target.host
  const denied =
    (host && normalizedScope.denyDomains.some((p) => domainPatternMatches(p, host))) ||
    (target.ip && normalizedScope.denyIps.includes(target.ip)) ||
    (target.ip && normalizedScope.denyCidrs.some((c) => cidrContains(c, target.ip)))
  if (denied) {
    return {
      allowed: false,
      decision: "deny",
      normalized: target.normalized,
      reason: "target is in scope denyHosts",
    }
  }
  const allowedByScope = scopeAllowsTarget(normalizedScope, target)
  if (!allowedByScope) {
    return {
      allowed: false,
      decision: "deny",
      normalized: target.normalized,
      reason: "target is outside the authorized scope",
    }
  }
  if (isPrivateTarget(target)) {
    // Reaching here means an explicit scope entry matched; loopback/private
    // targets require that explicit match.
  }
  if (normalizedScope.ports.length) {
    if (target.port === undefined || target.port === null) {
      return {
        allowed: false,
        decision: "deny",
        normalized: target.normalized,
        reason: "cannot verify target port because the scope restricts ports; specify an explicit port or URL scheme",
      }
    }
    if (!portAllowed(normalizedScope.ports, target.port)) {
      return {
        allowed: false,
        decision: "deny",
        normalized: target.normalized,
        reason: `port ${target.port} is not allowed by scope ports`,
      }
    }
  }
  return {
    allowed: true,
    decision: "allow",
    normalized: target.normalized,
    reason: `target authorized${action ? ` for ${action}` : ""}`,
  }
}

function normalizeResolvedAddresses(result) {
  const list = Array.isArray(result) ? result : result === undefined || result === null ? [] : [result]
  const out = []
  for (const item of list) {
    const raw = typeof item === "string"
      ? item
      : item && typeof item === "object" && typeof item.address === "string"
        ? item.address
        : null
    if (!raw) continue
    const ip = normalizeIp(raw)
    if (ip && !out.includes(ip)) out.push(ip)
  }
  return out
}

function explicitlyInScopeIp(normalizedScope, ip) {
  if (normalizedScope.ips.includes(ip)) return true
  return normalizedScope.cidrs.some((cidr) => cidrContains(cidr, ip))
}

const defaultDnsResolver = (hostname) =>
  dns.promises.lookup(hostname, { all: true, verbatim: true })

/**
 * Resolve hostnames and validate every resolved address against the scope.
 *
 * - Base scope decision (host/URL/port/denyHosts) runs first.
 * - Cloud metadata / link-local addresses are always denied.
 * - Private/loopback/CGNAT/reserved resolved addresses are denied unless the
 *   resolved IP itself is explicitly listed in scope `ips` or matches `cidrs`.
 *   (A domain entry alone never authorizes resolving to a private address.)
 * - Public resolved addresses are allowed for an in-scope domain/URL.
 * - DNS failures fail closed (deny).
 */
export async function checkScopeResolved(scope, targetInput, options = {}) {
  const opts = options && typeof options === "object" ? options : {}
  const action = opts.action
  const base = checkScopeDecision(scope, targetInput, { action })
  if (!base.allowed) {
    return { ...base, resolvedAddresses: [] }
  }
  const normalizedScope = normalizeScope(scope)
  const target = parseTarget(targetInput)
  if (!target || target.kind === "invalid") {
    return {
      allowed: false,
      decision: "deny",
      normalized: base.normalized,
      reason: "invalid target",
      resolvedAddresses: [],
    }
  }
  if (target.kind === "cidr") {
    return { ...base, resolvedAddresses: [] }
  }
  let resolvedAddresses = []
  if (target.ip) {
    resolvedAddresses = [target.ip]
  } else if (target.host) {
    const resolver = typeof opts.resolver === "function" ? opts.resolver : defaultDnsResolver
    let rawResult
    try {
      rawResult = await Promise.resolve(resolver(target.host))
    } catch (error) {
      return {
        allowed: false,
        decision: "deny",
        normalized: base.normalized,
        reason: `DNS resolution failed for ${target.host}: ${error instanceof Error ? error.message : String(error)}`,
        resolvedAddresses: [],
      }
    }
    resolvedAddresses = normalizeResolvedAddresses(rawResult)
    if (!resolvedAddresses.length) {
      return {
        allowed: false,
        decision: "deny",
        normalized: base.normalized,
        reason: `DNS resolution returned no addresses for ${target.host}`,
        resolvedAddresses: [],
      }
    }
  }
  for (const ip of resolvedAddresses) {
    if (isMetadataTarget(ip)) {
      return {
        allowed: false,
        decision: "deny",
        normalized: base.normalized,
        reason: `resolved address ${ip} is a cloud metadata / link-local endpoint and is always blocked`,
        resolvedAddresses,
      }
    }
  }
  for (const ip of resolvedAddresses) {
    if (isPrivateOrReservedIp(ip)) {
      if (!explicitlyInScopeIp(normalizedScope, ip)) {
        return {
          allowed: false,
          decision: "deny",
          normalized: base.normalized,
          reason: `resolved address ${ip} is private/loopback/reserved and not explicitly authorized by scope ips/cidrs`,
          resolvedAddresses,
        }
      }
    }
  }
  return {
    allowed: true,
    decision: "allow",
    normalized: base.normalized,
    reason: base.reason,
    resolvedAddresses,
  }
}

export function isIPv4Address(value) {
  return isIPv4(stripBrackets(value))
}

export function isIPv6Address(value) {
  return isIPv6(value)
}

export function ipInCidr(ip, cidr) {
  try {
    const parsed = typeof cidr === "string" ? parseCidrEntry(cidr) : cidr
    return cidrContains(parsed, ip)
  } catch {
    return false
  }
}
