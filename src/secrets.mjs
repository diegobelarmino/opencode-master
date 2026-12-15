import { spawnSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { dataRoot, normalizeDataScope } from "./vault.mjs"

const SECRET_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const ENV_NAME_RE = /^[A-Z_][A-Z0-9_]*$/
const DPAPI_ENTROPY = "ocm-secrets-v1"

const DPAPI_PROTECT_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$b64 = [Console]::In.ReadToEnd().Trim()
if (-not $b64) { throw 'empty input' }
$plain = [Convert]::FromBase64String($b64)
$entropy = [Text.Encoding]::UTF8.GetBytes('${DPAPI_ENTROPY}')
$cipher = [System.Security.Cryptography.ProtectedData]::Protect($plain, $entropy, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($cipher))
`

const DPAPI_UNPROTECT_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$b64 = [Console]::In.ReadToEnd().Trim()
if (-not $b64) { throw 'empty input' }
$cipher = [Convert]::FromBase64String($b64)
$entropy = [Text.Encoding]::UTF8.GetBytes('${DPAPI_ENTROPY}')
$plain = [System.Security.Cryptography.ProtectedData]::Unprotect($cipher, $entropy, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($plain))
`

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function writePrivate(file, text) {
  ensureDir(path.dirname(file))
  fs.writeFileSync(file, text, { encoding: "utf8", mode: 0o600 })
  try {
    fs.chmodSync(file, 0o600)
  } catch {
    // Windows ACLs are managed by the OS; best effort on POSIX.
  }
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback
  const text = fs.readFileSync(file, "utf8")
  if (!text.trim()) return fallback
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`Corrupt secrets file: ${file}`)
  }
}

export function secretsPaths(scope, dir) {
  const normalized = normalizeDataScope(scope)
  const root = dataRoot(normalized, dir)
  return {
    scope: normalized,
    root,
    metaFile: path.join(root, "secrets.json"),
    dpapiFile: path.join(root, "secrets.dpapi.json"),
  }
}

function scopeKey(scope, dir) {
  if (scope === "global") return "global"
  const abs = path.resolve(dir || process.cwd()).toLowerCase()
  return `project-${crypto.createHash("sha256").update(abs).digest("hex").slice(0, 12)}`
}

function runPowerShell(script, input) {
  const exe = process.env.OCM_POWERSHELL || "powershell.exe"
  const encoded = Buffer.from(script, "utf16le").toString("base64")
  const res = spawnSync(
    exe,
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
    { input, encoding: "utf8", timeout: 30000, windowsHide: true },
  )
  if (res.error) throw new Error(`Windows DPAPI requires PowerShell (${exe}): ${res.error.message}`)
  if (res.status !== 0) {
    const detail = String(res.stderr || res.stdout || "").replace(/\uFEFF/g, "").trim().slice(0, 300)
    throw new Error(`Windows DPAPI operation failed${detail ? `: ${detail}` : ""}`)
  }
  return String(res.stdout || "").replace(/\uFEFF/g, "").trim()
}

function dpapiProtect(value) {
  const input = Buffer.from(value, "utf8").toString("base64")
  return runPowerShell(DPAPI_PROTECT_SCRIPT, input)
}

function dpapiUnprotect(ciphertext) {
  const out = runPowerShell(DPAPI_UNPROTECT_SCRIPT, ciphertext)
  return Buffer.from(out, "base64").toString("utf8")
}

function hasCommand(cmd) {
  try {
    const res = spawnSync(cmd, ["--version"], { encoding: "utf8", timeout: 5000, windowsHide: true })
    return !res.error
  } catch {
    return false
  }
}

function windowsBackend() {
  const paths = (scope, dir) => secretsPaths(scope, dir)
  const loadStore = (scope, dir) => {
    const file = paths(scope, dir).dpapiFile
    const data = readJson(file, { version: 1, entries: {} })
    if (!data || typeof data !== "object") return { version: 1, entries: {} }
    if (!data.entries || typeof data.entries !== "object") data.entries = {}
    return data
  }
  const saveStore = (scope, dir, store) => {
    store.version = 1
    writePrivate(paths(scope, dir).dpapiFile, `${JSON.stringify(store, null, 2)}\n`)
  }
  return {
    id: "windows-dpapi",
    label: "Windows DPAPI (CurrentUser)",
    set(scope, dir, id, value) {
      const store = loadStore(scope, dir)
      store.entries[id] = dpapiProtect(value)
      saveStore(scope, dir, store)
    },
    get(scope, dir, id) {
      const store = loadStore(scope, dir)
      const cipher = store.entries[id]
      if (!cipher) throw new Error(`Secret "${id}" is missing from the OS vault`)
      try {
        return dpapiUnprotect(cipher)
      } catch (error) {
        throw new Error(
          `Could not decrypt secret "${id}" with Windows DPAPI (must be the same Windows user/machine): ${error.message}`,
        )
      }
    },
    delete(scope, dir, id) {
      const store = loadStore(scope, dir)
      if (!(id in store.entries)) return false
      delete store.entries[id]
      saveStore(scope, dir, store)
      return true
    },
    available() {
      return true
    },
  }
}

function macBackend() {
  const target = (scope, dir, id) => `ocm:${scopeKey(scope, dir)}:${id}`
  const run = (args, input) => spawnSync("security", args, { input, encoding: "utf8", timeout: 30000 })
  return {
    id: "macos-keychain",
    label: "macOS Keychain",
    set(scope, dir, id, value) {
      const res = run(["add-generic-password", "-U", "-a", "ocm", "-s", target(scope, dir, id), "-w", value])
      if (res.error) throw new Error(`macOS Keychain unavailable: ${res.error.message}`)
      if (res.status !== 0) throw new Error(`Keychain write failed: ${String(res.stderr || "").trim().slice(0, 200)}`)
    },
    get(scope, dir, id) {
      const res = run(["find-generic-password", "-a", "ocm", "-s", target(scope, dir, id), "-w"])
      if (res.error) throw new Error(`macOS Keychain unavailable: ${res.error.message}`)
      if (res.status !== 0) throw new Error(`Secret "${id}" not found in macOS Keychain`)
      return String(res.stdout || "").replace(/\r?\n$/, "")
    },
    delete(scope, dir, id) {
      const res = run(["delete-generic-password", "-a", "ocm", "-s", target(scope, dir, id)])
      if (res.error) throw new Error(`macOS Keychain unavailable: ${res.error.message}`)
      return res.status === 0
    },
    available() {
      return !spawnSync("security", ["-h"], { encoding: "utf8", windowsHide: true }).error
    },
  }
}

function linuxBackend() {
  const attrs = (scope, dir, id) => ["service", "ocm", "scope", scopeKey(scope, dir), "id", id]
  const run = (args, input) => spawnSync("secret-tool", args, { input, encoding: "utf8", timeout: 30000 })
  return {
    id: "linux-libsecret",
    label: "Linux Secret Service (libsecret / secret-tool)",
    set(scope, dir, id, value) {
      const res = run(["store", "--label", `OCM secret: ${id}`, ...attrs(scope, dir, id)], value)
      if (res.error) throw new Error("Linux libsecret requires `secret-tool` (install libsecret-tools/libsecret)")
      if (res.status !== 0) throw new Error(`libsecret store failed: ${String(res.stderr || "").trim().slice(0, 200)}`)
    },
    get(scope, dir, id) {
      const res = run(["lookup", ...attrs(scope, dir, id)])
      if (res.error) throw new Error("Linux libsecret requires `secret-tool` (install libsecret-tools/libsecret)")
      if (res.status !== 0 || !String(res.stdout || "").trim()) throw new Error(`Secret "${id}" not found in libsecret`)
      return String(res.stdout || "").replace(/\r?\n$/, "")
    },
    delete(scope, dir, id) {
      const res = run(["clear", ...attrs(scope, dir, id)])
      if (res.error) throw new Error("Linux libsecret requires `secret-tool` (install libsecret-tools/libsecret)")
      return res.status === 0
    },
    available() {
      return hasCommand("secret-tool")
    },
  }
}

export function getSecretsBackend() {
  if (process.platform === "win32") return windowsBackend()
  if (process.platform === "darwin") return macBackend()
  return linuxBackend()
}

export function secretsBackendInfo() {
  const backend = getSecretsBackend()
  const available = backend.available()
  let reason = ""
  if (!available) {
    if (process.platform === "darwin") reason = "macOS `security` CLI not available"
    else if (process.platform === "linux") reason = "Install libsecret-tools (`secret-tool`) for the Linux Secret Service"
    else reason = "No OS secret backend available on this platform"
  }
  return { id: backend.id, label: backend.label, platform: process.platform, available, reason }
}

function defaultEnvName(id) {
  let env = id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")
  if (!/^[A-Z_]/.test(env)) env = `OCM_${env}`
  return env
}

function cleanText(value) {
  return String(value ?? "").trim()
}

function validateId(id) {
  const normalized = cleanText(id).toLowerCase()
  if (!SECRET_ID_RE.test(normalized)) {
    throw new Error("Invalid secret id. Use lowercase letters, digits, dots, dashes or underscores (max 64 chars).")
  }
  return normalized
}

function validateEnvName(env) {
  const normalized = cleanText(env).toUpperCase()
  if (!ENV_NAME_RE.test(normalized)) {
    throw new Error("Invalid --env name. Use uppercase letters, digits and underscores, starting with a letter/underscore.")
  }
  return normalized
}

function requireText(value, field) {
  const text = cleanText(value)
  if (!text) throw new Error(`Missing required --${field}. It documents what the credential is for and where it came from.`)
  return text
}

function loadMeta(scope, dir) {
  const paths = secretsPaths(scope, dir)
  const data = readJson(paths.metaFile, { version: 1, scope: paths.scope, entries: [] })
  if (!data || typeof data !== "object") return { version: 1, scope: paths.scope, entries: [] }
  if (!Array.isArray(data.entries)) data.entries = []
  data.version = 1
  data.scope = paths.scope
  return data
}

function saveMeta(scope, dir, meta) {
  const paths = secretsPaths(scope, dir)
  writePrivate(paths.metaFile, `${JSON.stringify(meta, null, 2)}\n`)
}

export function publicSecret(entry) {
  const { value: _value, ciphertext: _ciphertext, ...meta } = entry
  return {
    id: meta.id,
    label: meta.label,
    provider: meta.provider || "",
    env: meta.env,
    purpose: meta.purpose,
    source: meta.source,
    owner: meta.owner || "",
    notes: meta.notes || "",
    backend: meta.backend,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    lastUsedAt: meta.lastUsedAt || null,
  }
}

export function listSecrets(scope, dir) {
  const meta = loadMeta(scope, dir)
  return meta.entries
    .map((entry) => ({ ...publicSecret(entry), maskedValue: "********" }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

export function getSecret(scope, dir, id, options = {}) {
  const normalizedScope = normalizeDataScope(scope)
  const cleanId = validateId(id)
  const meta = loadMeta(normalizedScope, dir)
  const entry = meta.entries.find((item) => item.id === cleanId)
  if (!entry) throw new Error(`Secret "${cleanId}" not found in ${normalizedScope} scope.`)
  const pub = publicSecret(entry)
  if (!options.reveal) return { ...pub, maskedValue: "********" }
  const backend = getSecretsBackend()
  if (entry.backend && entry.backend !== backend.id) {
    throw new Error(`Secret "${cleanId}" is stored with backend "${entry.backend}", but this platform uses "${backend.id}".`)
  }
  const value = backend.get(normalizedScope, dir, cleanId)
  return { ...pub, value }
}

export function addSecret(scope, dir, input) {
  const normalizedScope = normalizeDataScope(scope)
  const id = validateId(input.id)
  const value = String(input.value ?? "")
  if (!value) throw new Error("Missing secret value. Use --value-stdin (recommended), --value-file <path>, or --value <secret>.")
  const backend = getSecretsBackend()
  if (!backend.available()) {
    const info = secretsBackendInfo()
    throw new Error(`No OS secret backend available: ${info.reason || info.id}`)
  }
  const meta = loadMeta(normalizedScope, dir)
  const existingIndex = meta.entries.findIndex((item) => item.id === id)
  if (existingIndex !== -1 && !input.force) {
    throw new Error(`Secret "${id}" already exists. Use "ocm secrets update ${id}" or add with --force to replace it.`)
  }
  const now = new Date().toISOString()
  const existing = existingIndex === -1 ? null : meta.entries[existingIndex]
  const record = {
    id,
    label: requireText(input.label ?? existing?.label ?? id, "label"),
    provider: cleanText(input.provider ?? existing?.provider ?? ""),
    env: validateEnvName(input.env ?? existing?.env ?? defaultEnvName(id)),
    purpose: requireText(input.purpose ?? existing?.purpose, "purpose"),
    source: requireText(input.source ?? existing?.source, "source"),
    owner: cleanText(input.owner ?? existing?.owner ?? ""),
    notes: cleanText(input.notes ?? existing?.notes ?? ""),
    backend: backend.id,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    lastUsedAt: existing?.lastUsedAt || null,
  }
  backend.set(normalizedScope, dir, id, value)
  if (existingIndex === -1) meta.entries.push(record)
  else meta.entries[existingIndex] = record
  saveMeta(normalizedScope, dir, meta)
  return publicSecret(record)
}

export function updateSecret(scope, dir, id, patch = {}) {
  const normalizedScope = normalizeDataScope(scope)
  const cleanId = validateId(id)
  const meta = loadMeta(normalizedScope, dir)
  const index = meta.entries.findIndex((item) => item.id === cleanId)
  if (index === -1) throw new Error(`Secret "${cleanId}" not found in ${normalizedScope} scope.`)
  const existing = meta.entries[index]
  const backend = getSecretsBackend()
  if (existing.backend && existing.backend !== backend.id) {
    throw new Error(`Secret "${cleanId}" is stored with backend "${existing.backend}", but this platform uses "${backend.id}".`)
  }
  const next = { ...existing }
  if (patch.label !== undefined) next.label = requireText(patch.label, "label")
  if (patch.provider !== undefined) next.provider = cleanText(patch.provider)
  if (patch.env !== undefined) next.env = validateEnvName(patch.env)
  if (patch.purpose !== undefined) next.purpose = requireText(patch.purpose, "purpose")
  if (patch.source !== undefined) next.source = requireText(patch.source, "source")
  if (patch.owner !== undefined) next.owner = cleanText(patch.owner)
  if (patch.notes !== undefined) next.notes = cleanText(patch.notes)
  if (patch.value !== undefined) {
    const value = String(patch.value)
    if (!value) throw new Error("Secret value cannot be empty.")
    backend.set(normalizedScope, dir, cleanId, value)
  }
  next.updatedAt = new Date().toISOString()
  meta.entries[index] = next
  saveMeta(normalizedScope, dir, meta)
  return publicSecret(next)
}

export function removeSecret(scope, dir, id) {
  const normalizedScope = normalizeDataScope(scope)
  const cleanId = validateId(id)
  const meta = loadMeta(normalizedScope, dir)
  const index = meta.entries.findIndex((item) => item.id === cleanId)
  if (index === -1) return false
  const entry = meta.entries[index]
  const backend = getSecretsBackend()
  if ((!entry.backend || entry.backend === backend.id) && backend.available()) {
    try {
      backend.delete(normalizedScope, dir, cleanId)
    } catch {
      // Metadata removal still proceeds; report stale OS entry only if delete fails? keep silent for idempotent cleanup.
    }
  }
  meta.entries.splice(index, 1)
  saveMeta(normalizedScope, dir, meta)
  return true
}

function selectedEntries(scope, dir, ids) {
  const meta = loadMeta(scope, dir)
  const all = ids === null || ids === undefined || ids.length === 0
  const selected = all ? meta.entries : ids.map((rawId) => {
    const id = validateId(rawId)
    const entry = meta.entries.find((item) => item.id === id)
    if (!entry) throw new Error(`Secret "${id}" not found in ${normalizeDataScope(scope)} scope.`)
    return entry
  })
  return selected
}

export function resolveSecretsEnv(scope, dir, ids) {
  const normalizedScope = normalizeDataScope(scope)
  const entries = selectedEntries(normalizedScope, dir, ids)
  const backend = getSecretsBackend()
  if (!backend.available()) {
    const info = secretsBackendInfo()
    throw new Error(`No OS secret backend available: ${info.reason || info.id}`)
  }
  const env = {}
  const usedIds = []
  for (const entry of entries) {
    if (entry.backend && entry.backend !== backend.id) {
      throw new Error(`Secret "${entry.id}" is stored with backend "${entry.backend}", but this platform uses "${backend.id}".`)
    }
    if (Object.prototype.hasOwnProperty.call(env, entry.env)) {
      throw new Error(`Conflicting env var "${entry.env}" among selected secrets.`)
    }
    env[entry.env] = backend.get(normalizedScope, dir, entry.id)
    usedIds.push(entry.id)
  }
  return { env, ids: usedIds }
}

export function markSecretsUsed(scope, dir, ids) {
  if (!ids || ids.length === 0) return
  const normalizedScope = normalizeDataScope(scope)
  const meta = loadMeta(normalizedScope, dir)
  const now = new Date().toISOString()
  let changed = false
  for (const id of ids) {
    const entry = meta.entries.find((item) => item.id === id)
    if (entry) {
      entry.lastUsedAt = now
      changed = true
    }
  }
  if (changed) saveMeta(normalizedScope, dir, meta)
}

export function execWithSecrets(scope, dir, ids, command, args, options = {}) {
  const { env, ids: usedIds } = resolveSecretsEnv(scope, dir, ids)
  const res = spawnSync(command, args, {
    stdio: "inherit",
    cwd: options.cwd || process.cwd(),
    env: { ...process.env, ...env },
    windowsHide: options.windowsHide ?? false,
  })
  if (!res.error) markSecretsUsed(scope, dir, usedIds)
  return { status: res.status ?? (res.error ? 1 : 0), error: res.error || null, ids: usedIds }
}
