/**
 * OCM security toolkit — pure helpers used by the ocm-security plugin and tests.
 *
 * Safety model:
 * - Secret findings never include the matched value, only file:line:kind.
 * - Network tools only touch hosts allowed by OCM_SECURITY_ALLOWLIST. When the
 *   allowlist is empty, only loopback hosts (localhost/127.0.0.1/::1) are allowed.
 * - Cloud metadata endpoints are always blocked.
 */
import { execFile } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import dns from "node:dns/promises"
import tls from "node:tls"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

export type Severity = "high" | "medium" | "low" | "info"

export interface SecretFinding {
  file: string
  line: number
  column: number
  kind: string
  severity: "high" | "medium"
}

interface SecretRule {
  kind: string
  severity: "high" | "medium"
  pattern: RegExp
  /** When set, the first capture group is the candidate value and is checked for placeholders. */
  valueGroup?: number
}

const SECRET_RULES: SecretRule[] = [
  { kind: "private-key", severity: "high", pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { kind: "aws-access-key", severity: "high", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "github-token", severity: "high", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { kind: "slack-token", severity: "high", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { kind: "stripe-live-key", severity: "high", pattern: /\bsk_live_[0-9a-zA-Z]{16,}\b/ },
  { kind: "google-api-key", severity: "high", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: "openai-style-key", severity: "high", pattern: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/ },
  { kind: "jwt", severity: "medium", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  {
    kind: "hardcoded-credential",
    severity: "medium",
    pattern:
      /(?:api[_-]?key|secret|password|passwd|pwd|token|client[_-]?secret|access[_-]?token)["']?\s*[:=]\s*["']([^"'\s]{10,})["']/i,
    valueGroup: 1,
  },
]

const PLACEHOLDER_RE =
  /^(?:your[_-]|example|changeme|change[_-]?me|placeholder|xxx+|dummy|sample|test|fake|<[^>]+>|\$\{?[^}]+\}?|\{\{[^}]+\}\})/i

function looksLikePlaceholder(value: string): boolean {
  if (PLACEHOLDER_RE.test(value)) return true
  if (/^(?:process\.env|os\.environ|import\.meta\.env|env:|env\.)/i.test(value)) return true
  if (/^[x*._-]+$/i.test(value)) return true
  return false
}

export function scanTextForSecrets(file: string, text: string): SecretFinding[] {
  const findings: SecretFinding[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.length > 4000) continue
    for (const rule of SECRET_RULES) {
      const re = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`)
      let match: RegExpExecArray | null
      while ((match = re.exec(line)) !== null) {
        if (match[0].length === 0) {
          re.lastIndex++
          continue
        }
        if (rule.valueGroup !== undefined) {
          const candidate = match[rule.valueGroup]
          if (!candidate || looksLikePlaceholder(candidate)) continue
        }
        findings.push({
          file,
          line: i + 1,
          column: match.index + 1,
          kind: rule.kind,
          severity: rule.severity,
        })
        break
      }
    }
  }
  return findings
}

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".cache",
  "vendor",
  "target",
  ".ocm",
])

const BINARY_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".bmp",
  ".pdf",
  ".zip",
  ".gz",
  ".tgz",
  ".tar",
  ".7z",
  ".rar",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bin",
  ".mp3",
  ".mp4",
  ".mov",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".db",
  ".sqlite",
  ".lockb",
])

export interface RepoScanResult {
  root: string
  scannedFiles: number
  findings: SecretFinding[]
  truncated: boolean
  skippedLarge: number
}

export function resolveInside(root: string, target?: string): string {
  const base = path.resolve(root)
  const resolved = path.resolve(base, target || ".")
  const rel = path.relative(base, resolved)
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Path must stay inside the project directory")
  }
  return resolved
}

export function scanRepository(
  root: string,
  opts: { subPath?: string; maxFiles?: number; maxFindings?: number } = {},
): RepoScanResult {
  const start = resolveInside(root, opts.subPath)
  const maxFiles = opts.maxFiles ?? 4000
  const maxFindings = opts.maxFindings ?? 200
  const findings: SecretFinding[] = []
  let scannedFiles = 0
  let truncated = false
  let skippedLarge = 0

  const walk = (dir: string) => {
    if (truncated) return
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (truncated) return
      const full = path.join(dir, entry.name)
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue
        walk(full)
        continue
      }
      if (!entry.isFile()) continue
      const ext = path.extname(entry.name).toLowerCase()
      if (BINARY_EXTS.has(ext)) continue
      let stat: fs.Stats
      try {
        stat = fs.statSync(full)
      } catch {
        continue
      }
      if (stat.size > 1024 * 1024) {
        skippedLarge++
        continue
      }
      if (scannedFiles >= maxFiles) {
        truncated = true
        return
      }
      let buf: Buffer
      try {
        buf = fs.readFileSync(full)
      } catch {
        continue
      }
      if (buf.includes(0)) continue
      scannedFiles++
      const rel = path.relative(path.resolve(root), full).split(path.sep).join("/")
      const found = scanTextForSecrets(rel, buf.toString("utf8"))
      for (const f of found) {
        if (findings.length >= maxFindings) {
          truncated = true
          return
        }
        findings.push(f)
      }
    }
  }

  const stat = fs.statSync(start)
  if (stat.isFile()) {
    const rel = path.relative(path.resolve(root), start).split(path.sep).join("/")
    const buf = fs.readFileSync(start)
    scannedFiles = 1
    findings.push(...scanTextForSecrets(rel, buf.toString("utf8")).slice(0, maxFindings))
  } else {
    walk(start)
  }

  return { root: path.resolve(root), scannedFiles, findings, truncated, skippedLarge }
}

// ---------------------------------------------------------------------------
// Scope allowlist
// ---------------------------------------------------------------------------

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"])
const BLOCKED_HOSTS = new Set(["169.254.169.254", "metadata.google.internal", "metadata", "fd00:ec2::254"])

export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/\.$/, "")
}

export function parseAllowlist(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(/[,\s]+/)
    .map((s) => normalizeHost(s))
    .filter((s) => s.length > 0 && s !== "*")
}

function matchHost(host: string, entry: string): boolean {
  if (entry.startsWith("*.")) {
    const suffix = entry.slice(1) // ".example.com"
    return host.endsWith(suffix) && host.length > suffix.length
  }
  if (entry.startsWith(".")) {
    return host === entry.slice(1) || host.endsWith(entry)
  }
  return host === entry
}

export function isHostAllowed(host: string, allowlistRaw?: string): boolean {
  const normalized = normalizeHost(host)
  if (!normalized) return false
  if (BLOCKED_HOSTS.has(normalized)) return false
  const entries = parseAllowlist(allowlistRaw)
  if (entries.length === 0) return LOCAL_HOSTS.has(normalized) || normalized.endsWith(".localhost")
  return entries.some((entry) => matchHost(normalized, entry))
}

export function checkUrlAllowed(urlString: string, allowlistRaw?: string): { allowed: boolean; reason: string } {
  let url: URL
  try {
    url = new URL(urlString)
  } catch {
    return { allowed: false, reason: "Invalid URL" }
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { allowed: false, reason: `Protocol ${url.protocol} is not allowed (use http/https)` }
  }
  const host = normalizeHost(url.hostname)
  if (!isHostAllowed(host, allowlistRaw)) {
    return {
      allowed: false,
      reason:
        `Host "${host}" is not allowed. Set OCM_SECURITY_ALLOWLIST to a comma-separated list ` +
        `(exact hosts or *.example.com). With no allowlist only localhost/127.0.0.1/::1 are allowed.`,
    }
  }
  return { allowed: true, reason: "allowed" }
}

// ---------------------------------------------------------------------------
// Security headers
// ---------------------------------------------------------------------------

export interface HeaderFinding {
  severity: Severity
  check: string
  detail: string
  remediation: string
}

type HeaderValue = string | string[] | undefined

function headerGet(headers: Record<string, HeaderValue>, name: string): string | undefined {
  const value = headers[name.toLowerCase()]
  if (value === undefined) return undefined
  return Array.isArray(value) ? value.join(", ") : value
}

function headerList(headers: Record<string, HeaderValue>, name: string): string[] {
  const value = headers[name.toLowerCase()]
  if (value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

export function analyzeHeaders(
  headers: Record<string, HeaderValue>,
  opts: { isHttps?: boolean } = {},
): HeaderFinding[] {
  const findings: HeaderFinding[] = []
  const hsts = headerGet(headers, "strict-transport-security")
  const csp = headerGet(headers, "content-security-policy")
  const xcto = headerGet(headers, "x-content-type-options")
  const xfo = headerGet(headers, "x-frame-options")
  const referrer = headerGet(headers, "referrer-policy")
  const permissions = headerGet(headers, "permissions-policy")
  const server = headerGet(headers, "server")
  const poweredBy = headerGet(headers, "x-powered-by")

  if (opts.isHttps) {
    if (!hsts) {
      findings.push({
        severity: "medium",
        check: "strict-transport-security",
        detail: "HSTS header is missing on an HTTPS response.",
        remediation: "Add `Strict-Transport-Security: max-age=31536000; includeSubDomains`.",
      })
    } else {
      const maxAge = /max-age=(\d+)/i.exec(hsts)?.[1]
      if (!maxAge || Number(maxAge) < 15552000) {
        findings.push({
          severity: "low",
          check: "strict-transport-security",
          detail: `HSTS max-age is ${maxAge ?? "missing"} (below 15552000 / 180 days).`,
          remediation: "Increase max-age to at least 15552000, ideally 31536000.",
        })
      }
    }
  }

  if (!csp) {
    findings.push({
      severity: "medium",
      check: "content-security-policy",
      detail: "Content-Security-Policy header is missing.",
      remediation: "Define a CSP restricting default-src, script-src and frame-ancestors.",
    })
  } else if (/unsafe-inline|unsafe-eval/i.test(csp)) {
    findings.push({
      severity: "low",
      check: "content-security-policy",
      detail: "CSP allows 'unsafe-inline' or 'unsafe-eval'.",
      remediation: "Remove unsafe directives and use nonces/hashes for inline scripts.",
    })
  }

  if (!xcto || xcto.toLowerCase() !== "nosniff") {
    findings.push({
      severity: "low",
      check: "x-content-type-options",
      detail: xcto ? `X-Content-Type-Options is "${xcto}" (expected "nosniff").` : "X-Content-Type-Options header is missing.",
      remediation: "Add `X-Content-Type-Options: nosniff`.",
    })
  }

  const hasFrameAncestors = csp ? /frame-ancestors/i.test(csp) : false
  if (!xfo && !hasFrameAncestors) {
    findings.push({
      severity: "low",
      check: "clickjacking",
      detail: "Neither X-Frame-Options nor CSP frame-ancestors is set.",
      remediation: "Add `X-Frame-Options: DENY` (or SAMEORIGIN) and/or CSP `frame-ancestors 'none'`.",
    })
  }

  if (!referrer) {
    findings.push({
      severity: "low",
      check: "referrer-policy",
      detail: "Referrer-Policy header is missing.",
      remediation: "Add `Referrer-Policy: strict-origin-when-cross-origin` or `no-referrer`.",
    })
  }

  if (!permissions) {
    findings.push({
      severity: "info",
      check: "permissions-policy",
      detail: "Permissions-Policy header is missing.",
      remediation: "Disable unneeded browser features, e.g. `Permissions-Policy: camera=(), microphone=(), geolocation=()`.",
    })
  }

  if (server) {
    findings.push({
      severity: "info",
      check: "server-banner",
      detail: `Server header discloses "${server}".`,
      remediation: "Remove or generalize the Server header to reduce fingerprinting.",
    })
  }
  if (poweredBy) {
    findings.push({
      severity: "info",
      check: "x-powered-by",
      detail: `X-Powered-By discloses "${poweredBy}".`,
      remediation: "Disable the X-Powered-By header.",
    })
  }

  for (const cookie of headerList(headers, "set-cookie")) {
    const name = cookie.split("=")[0].trim() || "(cookie)"
    if (opts.isHttps && !/;\s*secure\b/i.test(cookie)) {
      findings.push({
        severity: "medium",
        check: "cookie-secure",
        detail: `Cookie "${name}" is missing the Secure flag.`,
        remediation: "Set the Secure attribute on session and authentication cookies.",
      })
    }
    if (!/;\s*httponly\b/i.test(cookie)) {
      findings.push({
        severity: "medium",
        check: "cookie-httponly",
        detail: `Cookie "${name}" is missing the HttpOnly flag.`,
        remediation: "Set HttpOnly on cookies that JavaScript does not need to read.",
      })
    }
    if (!/;\s*samesite=/i.test(cookie)) {
      findings.push({
        severity: "low",
        check: "cookie-samesite",
        detail: `Cookie "${name}" is missing the SameSite attribute.`,
        remediation: "Set SameSite=Lax or Strict (None requires Secure).",
      })
    }
  }

  return findings
}

export interface FetchResult {
  status: number
  finalUrl: string
  headers: Record<string, string | string[]>
}

async function fetchWithScope(
  startUrl: string,
  allowlistRaw: string | undefined,
  opts: { maxRedirects?: number; timeoutMs?: number } = {},
): Promise<Response> {
  const maxRedirects = opts.maxRedirects ?? 3
  const timeoutMs = opts.timeoutMs ?? 8000
  let current = startUrl
  for (let i = 0; i <= maxRedirects; i++) {
    const allowed = checkUrlAllowed(current, allowlistRaw)
    if (!allowed.allowed) throw new Error(allowed.reason)
    const res = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": "OCM-Security/0.2 (authorized-scan)" },
    })
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get("location")
      try {
        await res.body?.cancel()
      } catch {
        // ignore
      }
      if (!location) return res
      if (i === maxRedirects) throw new Error("Too many redirects")
      current = new URL(location, current).toString()
      continue
    }
    return res
  }
  throw new Error("Too many redirects")
}

export async function safeFetch(startUrl: string, allowlistRaw?: string, maxRedirects = 3): Promise<FetchResult> {
  const res = await fetchWithScope(startUrl, allowlistRaw, { maxRedirects })
  const headers: Record<string, string | string[]> = {}
  for (const [key, value] of res.headers.entries()) {
    if (key.toLowerCase() === "set-cookie") continue
    headers[key.toLowerCase()] = value
  }
  const setCookies =
    typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : []
  if (setCookies.length > 0) headers["set-cookie"] = setCookies
  try {
    await res.body?.cancel()
  } catch {
    // ignore
  }
  return { status: res.status, finalUrl: res.url || startUrl, headers }
}

export interface HeaderCheckReport {
  url: string
  finalUrl: string
  status: number
  isHttps: boolean
  findings: HeaderFinding[]
}

export async function checkUrlHeaders(url: string, allowlistRaw?: string): Promise<HeaderCheckReport> {
  const allowed = checkUrlAllowed(url, allowlistRaw)
  if (!allowed.allowed) throw new Error(allowed.reason)
  const res = await safeFetch(url, allowlistRaw)
  const isHttps = new URL(res.finalUrl.startsWith("http") ? res.finalUrl : url).protocol === "https:"
  const findings = analyzeHeaders(res.headers as Record<string, HeaderValue>, { isHttps })
  return { url, finalUrl: res.finalUrl, status: res.status, isHttps, findings }
}

// ---------------------------------------------------------------------------
// TLS + recon
// ---------------------------------------------------------------------------

export interface TlsInfo {
  host: string
  port: number
  authorized: boolean
  protocol: string | null
  subject: string
  issuer: string
  validFrom: string
  validTo: string
  daysRemaining: number
  fingerprint: string
}

export function inspectTls(host: string, port = 443, timeoutMs = 6000): Promise<TlsInfo> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host, port, servername: host, rejectUnauthorized: false },
      () => {
        try {
          const cert = socket.getPeerCertificate()
          const cn = (value: string | string[] | undefined) =>
            Array.isArray(value) ? value.join(", ") : value || "(unknown)"
          const validToMs = cert?.valid_to ? Date.parse(cert.valid_to) : NaN
          const daysRemaining = Number.isFinite(validToMs)
            ? Math.round((validToMs - Date.now()) / (24 * 60 * 60 * 1000))
            : -1
          const info: TlsInfo = {
            host,
            port,
            authorized: socket.authorized,
            protocol: socket.getProtocol ? socket.getProtocol() : null,
            subject: cn(cert?.subject?.CN),
            issuer: cn(cert?.issuer?.CN),
            validFrom: cert?.valid_from || "",
            validTo: cert?.valid_to || "",
            daysRemaining,
            fingerprint: cert?.fingerprint256 || "",
          }
          socket.end()
          resolve(info)
        } catch (error) {
          socket.destroy()
          reject(error)
        }
      },
    )
    socket.setTimeout(timeoutMs, () => {
      socket.destroy()
      reject(new Error("TLS connection timed out"))
    })
    socket.on("error", (error) => reject(error))
  })
}

export interface ReconReport {
  target: string
  allowlistActive: boolean
  dns: {
    addresses: string[]
    mx: string[]
    ns: string[]
    txt: string[]
  }
  endpoints: Array<{
    url: string
    status: number
    finalUrl: string
    findings: HeaderFinding[]
  }>
  tls?: TlsInfo
  wellKnown: Array<{ path: string; status: number; present: boolean; preview: string }>
  errors: string[]
}

function normalizeTargetHost(raw: string): { host: string; baseUrl: string | null; port: number | null } {
  const trimmed = raw.trim()
  if (/^https?:\/\//i.test(trimmed)) {
    const url = new URL(trimmed)
    const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80
    return { host: normalizeHost(url.hostname), baseUrl: trimmed.replace(/\/+$/, ""), port }
  }
  const withoutSlashes = trimmed.replace(/^\/+|\/+$/g, "")
  const match = /^(\[[0-9a-f:]+\]|[^:/\s]+)(?::(\d{1,5}))?$/i.exec(withoutSlashes)
  if (match) {
    return {
      host: normalizeHost(match[1]),
      baseUrl: null,
      port: match[2] ? Number(match[2]) : null,
    }
  }
  return { host: normalizeHost(withoutSlashes), baseUrl: null, port: null }
}

async function fetchTextLimited(
  url: string,
  allowlistRaw: string | undefined,
  maxBytes = 16 * 1024,
): Promise<{ status: number; text: string; finalUrl: string }> {
  const res = await fetchWithScope(url, allowlistRaw)
  const finalUrl = res.url || url
  if (!res.body) return { status: res.status, text: "", finalUrl }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (total < maxBytes) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    chunks.push(value)
    total += value.byteLength
  }
  try {
    await reader.cancel()
  } catch {
    // ignore
  }
  const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).subarray(0, maxBytes).toString("utf8")
  return { status: res.status, text, finalUrl }
}

export async function reconHost(rawTarget: string, allowlistRaw?: string): Promise<ReconReport> {
  const { host, baseUrl, port } = normalizeTargetHost(rawTarget)
  if (!isHostAllowed(host, allowlistRaw)) {
    const allowed = checkUrlAllowed(baseUrl || `https://${host}/`, allowlistRaw)
    throw new Error(allowed.reason)
  }
  const allowlistActive = parseAllowlist(allowlistRaw).length > 0
  const report: ReconReport = {
    target: host,
    allowlistActive,
    dns: { addresses: [], mx: [], ns: [], txt: [] },
    endpoints: [],
    wellKnown: [],
    errors: [],
  }

  try {
    const looked = await dns.lookup(host, { all: true })
    report.dns.addresses = [...new Set(looked.map((a) => a.address))]
  } catch (error) {
    report.errors.push(`DNS lookup failed: ${(error as Error).message}`)
  }

  const [mx, ns, txt] = await Promise.allSettled([dns.resolveMx(host), dns.resolveNs(host), dns.resolveTxt(host)])
  if (mx.status === "fulfilled") report.dns.mx = mx.value.map((m) => `${m.exchange} (${m.priority})`)
  if (ns.status === "fulfilled") report.dns.ns = ns.value
  if (txt.status === "fulfilled") report.dns.txt = txt.value.map((records) => records.join(""))

  const hostForUrl = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host
  const authority = port ? `${hostForUrl}:${port}` : hostForUrl
  const candidateBases = baseUrl ? [baseUrl] : [`https://${authority}`, `http://${authority}`]
  let workingBase: string | null = null
  for (const base of candidateBases) {
    try {
      const res = await checkUrlHeaders(base, allowlistRaw)
      report.endpoints.push({ url: base, status: res.status, finalUrl: res.finalUrl, findings: res.findings })
      if (!workingBase) workingBase = base
    } catch (error) {
      report.errors.push(`${base}: ${(error as Error).message}`)
    }
  }

  if (candidateBases.some((b) => b.startsWith("https://"))) {
    try {
      report.tls = await inspectTls(host, port || 443)
    } catch (error) {
      report.errors.push(`TLS: ${(error as Error).message}`)
    }
  }

  if (workingBase) {
    for (const wellKnown of ["/robots.txt", "/.well-known/security.txt"]) {
      try {
        const res = await fetchTextLimited(`${workingBase}${wellKnown}`, allowlistRaw, 4096)
        const present = res.status >= 200 && res.status < 300 && res.text.trim().length > 0
        report.wellKnown.push({
          path: wellKnown,
          status: res.status,
          present,
          preview: present ? res.text.trim().split(/\r?\n/).slice(0, 6).join("\n") : "",
        })
      } catch (error) {
        report.errors.push(`${wellKnown}: ${(error as Error).message}`)
      }
    }
  }

  return report
}

// ---------------------------------------------------------------------------
// External tools + dependency audit
// ---------------------------------------------------------------------------

export interface ToolInfo {
  name: string
  available: boolean
  version?: string
  purpose: string
  hint?: string
}

export const SECURITY_TOOL_CATALOG: Array<{ name: string; purpose: string; hint: string }> = [
  { name: "nmap", purpose: "Port and service discovery on authorized hosts", hint: "https://nmap.org/download" },
  { name: "nuclei", purpose: "Template-based DAST checks (non-intrusive templates)", hint: "go install github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest" },
  { name: "ffuf", purpose: "Content and parameter discovery", hint: "go install github.com/ffuf/ffuf/v2@latest" },
  { name: "sqlmap", purpose: "SQL injection validation (safe mode)", hint: "pip install sqlmap" },
  { name: "nikto", purpose: "Web server misconfiguration scanner", hint: "https://github.com/sullo/nikto" },
  { name: "semgrep", purpose: "Static analysis (SAST)", hint: "pip install semgrep" },
  { name: "gitleaks", purpose: "Secret scanning including git history", hint: "https://github.com/gitleaks/gitleaks" },
  { name: "trufflehog", purpose: "Secret scanning with verification", hint: "https://github.com/trufflesecurity/trufflehog" },
  { name: "trivy", purpose: "Dependency, secret and IaC scanning", hint: "https://trivy.dev" },
  { name: "osv-scanner", purpose: "Dependency vulnerabilities via OSV", hint: "https://github.com/google/osv-scanner" },
  { name: "docker", purpose: "Isolated labs and container scanning", hint: "https://docs.docker.com/get-docker/" },
  { name: "gh", purpose: "GitHub CLI (code scanning, advisories, auth)", hint: "https://cli.github.com" },
  { name: "python", purpose: "Python tooling and scripts", hint: "https://www.python.org/downloads/" },
  { name: "uvx", purpose: "Run Python MCP/tool packages", hint: "pip install uv" },
]

export const COMPUTER_TOOL_CATALOG: Array<{ name: string; purpose: string; hint: string }> = [
  { name: "dsh", purpose: "Official DeepSeek Harness Computer Use MCP (cua-mcp profile)", hint: "Install DeepSeek Harness desktop app and add the `dsh` command" },
  { name: "cua-driver", purpose: "Cua Driver generic computer-use MCP server", hint: "npm install -g @trycua/cua-driver" },
  { name: "open-computer-use", purpose: "Cross-platform Open Computer Use MCP launcher", hint: "npx -y open-computer-use mcp (or npm install -g open-computer-use)" },
]

function platformCommandCandidates(name: string): string[] {
  if (process.platform !== "win32") return [name]
  if (name === "npm" || name === "npx") return [`${name}.cmd`, name]
  if (name === "dsh" || name === "open-computer-use" || name === "cua-driver") return [`${name}.cmd`, `${name}.exe`, name]
  return [name]
}

function securityWindowsSystemRoot(): string {
  return process.env.SystemRoot || process.env.windir || "C:\\Windows"
}

function securityWhereExecutable(): string {
  const absolute = path.join(securityWindowsSystemRoot(), "System32", "where.exe")
  try {
    if (fs.statSync(absolute).isFile()) return absolute
  } catch {
    // fall back to PATH lookup
  }
  return "where.exe"
}

function isPathInsideDirectory(root: string, candidate: string): boolean {
  if (!root || !candidate) return false
  const fold = (value: string) => (process.platform === "win32" ? value.toLowerCase() : value)
  const resolvedRoot = fold(path.resolve(root))
  const resolvedCandidate = fold(path.resolve(candidate))
  if (resolvedCandidate === resolvedRoot) return true
  const relative = path.relative(resolvedRoot, resolvedCandidate)
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

function parseTrustedWhereOutput(output: string, cwd: string): string[] {
  const projectRoot = path.resolve(cwd)
  const processRoot = path.resolve(process.cwd())
  const trusted: string[] = []
  const seen = new Set<string>()
  for (const rawLine of String(output || "").split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^"|"$/g, "")
    if (!line || !path.isAbsolute(line)) continue
    let stat: fs.Stats
    try {
      stat = fs.statSync(line)
    } catch {
      continue
    }
    if (!stat.isFile()) continue
    if (isPathInsideDirectory(projectRoot, line)) continue
    if (isPathInsideDirectory(processRoot, line)) continue
    const key = process.platform === "win32" ? line.toLowerCase() : line
    if (seen.has(key)) continue
    seen.add(key)
    trusted.push(line)
  }
  return trusted
}

async function runSecurityShellProbe(command: string, args: string[]) {
  return execFileAsync(`"${command}"`, args, {
    cwd: os.tmpdir(),
    timeout: 5000,
    windowsHide: true,
    maxBuffer: 512 * 1024,
    shell: true,
  })
}

async function probeSecurityExecutable(executable: string): Promise<{ available: boolean; version?: string }> {
  const needsShell = process.platform === "win32" && /\.(cmd|bat)$/i.test(executable)
  for (const args of [["--version"], ["-version"], ["version"]]) {
    try {
      const { stdout, stderr } = needsShell
        ? await runSecurityShellProbe(executable, args)
        : await execFileAsync(executable, args, {
            cwd: os.tmpdir(),
            timeout: 5000,
            windowsHide: true,
            maxBuffer: 512 * 1024,
          })
      const line = `${stdout}\n${stderr}`.trim().split(/\r?\n/)[0]?.trim()
      return { available: true, version: line?.slice(0, 120) || "installed" }
    } catch (error) {
      const err = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string; code?: unknown }
      if (err.code === "ENOENT") break
      const line = `${err.stdout || ""}\n${err.stderr || ""}`.trim().split(/\r?\n/)[0]?.trim()
      if (line && !/is not recognized|n.o . reconhecido|not found/i.test(line)) {
        return { available: true, version: line.slice(0, 120) }
      }
    }
  }
  return { available: false }
}

export async function detectTool(
  name: string,
  options: { cwd?: string } = {},
): Promise<{ available: boolean; version?: string }> {
  const cwd = path.resolve(options.cwd || process.cwd())
  try {
    if (process.platform === "win32") {
      const whereExe = securityWhereExecutable()
      const resolvedPaths: string[] = []
      const seen = new Set<string>()
      for (const candidate of platformCommandCandidates(name)) {
        let stdout = ""
        try {
          const probe = await execFileAsync(whereExe, [candidate], {
            cwd: os.tmpdir(),
            timeout: 5000,
            windowsHide: true,
          })
          stdout = String(probe.stdout || "")
        } catch {
          continue
        }
        for (const trustedPath of parseTrustedWhereOutput(stdout, cwd)) {
          const key = trustedPath.toLowerCase()
          if (seen.has(key)) continue
          seen.add(key)
          resolvedPaths.push(trustedPath)
        }
      }
      for (const executablePath of resolvedPaths) {
        const result = await probeSecurityExecutable(executablePath)
        if (result.available) return result
      }
      return { available: false }
    }
    for (const candidate of platformCommandCandidates(name)) {
      const result = await probeSecurityExecutable(candidate)
      if (result.available) return result
    }
  } catch {
    // never throw on detection failures
  }
  return { available: false }
}

export async function detectCatalogTools(
  catalog: Array<{ name: string; purpose: string; hint: string }>,
): Promise<ToolInfo[]> {
  const results = await Promise.all(
    catalog.map(async (tool) => {
      const detected = await detectTool(tool.name)
      return { ...tool, ...detected }
    }),
  )
  return results
}

export async function detectSecurityTools(): Promise<ToolInfo[]> {
  return detectCatalogTools(SECURITY_TOOL_CATALOG)
}

export interface DependencyAuditResult {
  ecosystems: string[]
  npm?: {
    available: boolean
    total?: number
    bySeverity?: Record<string, number>
    top?: Array<{ name: string; severity: string; via?: string }>
    error?: string
  }
  notes: string[]
}

export async function runDependencyAudit(cwd: string): Promise<DependencyAuditResult> {
  const result: DependencyAuditResult = { ecosystems: [], notes: [] }
  const has = (name: string) => fs.existsSync(path.join(cwd, name))

  if (has("package.json")) {
    result.ecosystems.push("node/npm")
    if (!has("package-lock.json") && !has("npm-shrinkwrap.json")) {
      result.notes.push("npm: no package-lock.json found; run `npm install` before `npm audit`.")
    } else {
      const npm = platformCommandCandidates("npm")[0]
      try {
        const { stdout } = await execFileAsync(npm, ["audit", "--json", "--audit-level=moderate"], {
          cwd,
          timeout: 60_000,
          windowsHide: true,
          maxBuffer: 8 * 1024 * 1024,
          shell: process.platform === "win32",
        })
        result.npm = parseNpmAudit(stdout)
      } catch (error) {
        const err = error as { stdout?: string; stderr?: string; message?: string }
        if (err.stdout && err.stdout.trim().startsWith("{")) {
          try {
            result.npm = parseNpmAudit(err.stdout)
            if (!result.npm.available) result.npm.error = err.stderr?.slice(0, 300) || "npm audit failed"
          } catch {
            result.npm = { available: false, error: (err.message || "npm audit failed").slice(0, 300) }
          }
        } else {
          result.npm = { available: false, error: (err.message || "npm audit failed").slice(0, 300) }
        }
      }
    }
  }
  if (has("pyproject.toml") || has("requirements.txt")) {
    result.ecosystems.push("python")
    result.notes.push("python: run `pip-audit` (if installed) or `pip install pip-audit && pip-audit`.")
  }
  if (has("go.mod")) {
    result.ecosystems.push("go")
    result.notes.push("go: run `govulncheck ./...` (go install golang.org/x/vuln/cmd/govulncheck@latest).")
  }
  if (has("Cargo.toml")) {
    result.ecosystems.push("rust")
    result.notes.push("rust: run `cargo audit` (cargo install cargo-audit).")
  }
  if (result.ecosystems.length === 0) {
    result.notes.push("No supported dependency manifest found in this directory.")
  }
  return result
}

export function parseNpmAudit(raw: string): NonNullable<DependencyAuditResult["npm"]> {
  let data: any
  try {
    data = JSON.parse(raw)
  } catch {
    return { available: false, error: "Could not parse npm audit JSON output" }
  }
  if (data.error) {
    return { available: false, error: String(data.error.summary || data.error.code || "npm audit error").slice(0, 300) }
  }
  const vulnerabilities = data.metadata?.vulnerabilities
  if (!vulnerabilities) {
    return { available: true, total: 0, bySeverity: {}, top: [] }
  }
  const bySeverity: Record<string, number> = {
    critical: vulnerabilities.critical ?? 0,
    high: vulnerabilities.high ?? 0,
    moderate: vulnerabilities.moderate ?? 0,
    low: vulnerabilities.low ?? 0,
    info: vulnerabilities.info ?? 0,
  }
  const top: Array<{ name: string; severity: string; via?: string }> = []
  for (const [name, info] of Object.entries<any>(data.vulnerabilities || {})) {
    if (["critical", "high", "moderate"].includes(info?.severity)) {
      const via = Array.isArray(info.via)
        ? info.via
            .map((v: any) => (typeof v === "string" ? v : v?.title || v?.url))
            .filter(Boolean)
            .slice(0, 2)
            .join("; ")
        : undefined
      top.push({ name, severity: info.severity, via })
    }
  }
  top.sort((a, b) => severityRank(b.severity) - severityRank(a.severity))
  return {
    available: true,
    total: vulnerabilities.total ?? 0,
    bySeverity,
    top: top.slice(0, 12),
  }
}

export function severityRank(severity: string): number {
  return { critical: 4, high: 3, medium: 2, moderate: 2, low: 1, info: 0 }[severity.toLowerCase()] ?? 0
}

export function formatHeaderReport(report: HeaderCheckReport): string {
  const lines = [
    `# Security headers — ${report.finalUrl}`,
    `Status: ${report.status} | HTTPS: ${report.isHttps ? "yes" : "no"} | Findings: ${report.findings.length}`,
  ]
  if (report.findings.length === 0) {
    lines.push("", "No header issues found by the built-in checks.")
  }
  const order: Severity[] = ["high", "medium", "low", "info"]
  const sorted = [...report.findings].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity))
  for (const f of sorted) {
    lines.push("", `- [${f.severity.toUpperCase()}] ${f.check}: ${f.detail}`, `  Fix: ${f.remediation}`)
  }
  return lines.join("\n")
}

export function formatReconReport(report: ReconReport): string {
  const lines = [
    `# Recon — ${report.target}`,
    `Allowlist active: ${report.allowlistActive ? "yes (OCM_SECURITY_ALLOWLIST)" : "no (loopback only)"}`,
    "",
    "## DNS",
    `- Addresses: ${report.dns.addresses.join(", ") || "(none)"}`,
    `- MX: ${report.dns.mx.join(", ") || "(none)"}`,
    `- NS: ${report.dns.ns.join(", ") || "(none)"}`,
    `- TXT records: ${report.dns.txt.length}`,
  ]
  if (report.tls) {
    lines.push(
      "",
      "## TLS",
      `- Protocol: ${report.tls.protocol || "unknown"} | Authorized: ${report.tls.authorized}`,
      `- Subject: ${report.tls.subject} | Issuer: ${report.tls.issuer}`,
      `- Valid until: ${report.tls.validTo} (${report.tls.daysRemaining} days remaining)`,
    )
  }
  lines.push("", "## HTTP endpoints")
  if (report.endpoints.length === 0) lines.push("- (no reachable HTTP endpoint)")
  for (const ep of report.endpoints) {
    lines.push(`### ${ep.url} → ${ep.finalUrl} (${ep.status})`)
    if (ep.findings.length === 0) lines.push("- No header issues found")
    for (const f of ep.findings) lines.push(`- [${f.severity.toUpperCase()}] ${f.check}: ${f.detail} — Fix: ${f.remediation}`)
  }
  if (report.wellKnown.length > 0) {
    lines.push("", "## Well-known files")
    for (const item of report.wellKnown) {
      lines.push(`- ${item.path}: ${item.present ? `present (HTTP ${item.status})` : `not found (HTTP ${item.status})`}`)
      if (item.preview) lines.push(...item.preview.split("\n").slice(0, 4).map((l) => `    ${l.slice(0, 160)}`))
    }
  }
  if (report.errors.length > 0) {
    lines.push("", "## Notes / errors", ...report.errors.slice(0, 8).map((e) => `- ${e}`))
  }
  lines.push("", "Only test systems you own or have explicit written authorization to assess.")
  return lines.join("\n")
}
