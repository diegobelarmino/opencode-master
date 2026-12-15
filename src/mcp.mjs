import { parse } from "jsonc-parser"
import { applyDelete, applySet, deepEqual, getPath, initialConfigText, readConfig, writeConfig } from "./config.mjs"
import { resolveMcpCatalogEntry } from "./mcp-catalog.mjs"

function configStateFor(scopeInfo) {
  const state = readConfig(scopeInfo.configFile)
  let created = false
  if (!state.exists) {
    state.text = initialConfigText()
    state.data = parse(state.text)
    created = true
  }
  const originalData = state.data
  return { state, created, originalData }
}

function mcpKey(id) {
  return `mcp.servers.${id}`
}

export function addMcpServers(scopeInfo, manifest, ids, options = {}) {
  const dryRun = Boolean(options.dryRun)
  const actions = []
  let changed = false
  const { state, created, originalData } = configStateFor(scopeInfo)
  const previousConfig = manifest.previousConfig || {}
  manifest.previousConfig = previousConfig

  for (const rawId of [...new Set(ids.map((v) => String(v).trim()).filter(Boolean))]) {
    const id = rawId
    const entry = resolveMcpCatalogEntry(id)
    const pathParts = ["mcp", "servers", id]
    const key = mcpKey(id)
    const current = getPath(originalData, pathParts)
    const tracked = key in previousConfig
    const serverConfig = options.disabled ? { ...entry.server, disabled: true } : entry.server

    if (current.exists && !tracked && !options.force) {
      actions.push({
        type: "conflict",
        rel: key,
        target: scopeInfo.configFile,
        id,
        message: "MCP server already exists and is not managed by OCM (use --force to overwrite)",
      })
      continue
    }
    if (
      current.exists &&
      tracked &&
      !deepEqual(current.value, previousConfig[key].written) &&
      !options.force
    ) {
      actions.push({
        type: "conflict",
        rel: key,
        target: scopeInfo.configFile,
        id,
        message: "MCP server was modified after OCM added it (use --force to overwrite)",
      })
      continue
    }
    if (tracked && current.exists && deepEqual(current.value, serverConfig)) {
      actions.push({ type: "unchanged", rel: key, target: scopeInfo.configFile, id })
    } else {
      actions.push({ type: current.exists ? "update" : "add", rel: key, target: scopeInfo.configFile, id })
      changed = true
    }

    if (!tracked) {
      previousConfig[key] = { path: pathParts, previous: current, written: serverConfig }
    } else {
      previousConfig[key] = { ...previousConfig[key], written: serverConfig }
    }
    applySet(state, pathParts, serverConfig)
  }

  const errors = []
  parse(state.text, errors, { allowTrailingComma: true })
  if (errors.length > 0) throw new Error("Internal error: generated config is not valid JSONC")

  if (changed && !dryRun) writeConfig(scopeInfo.configFile, state)
  if (manifest.config) {
    manifest.config.created = Boolean(manifest.config.created || created)
  } else {
    manifest.config = { path: scopeInfo.configFile, created, keys: [] }
  }
  return { manifest, actions, changed, configText: state.text }
}

export function removeMcpServers(scopeInfo, manifest, ids, options = {}) {
  const dryRun = Boolean(options.dryRun)
  const actions = []
  let changed = false
  const { state, originalData } = configStateFor(scopeInfo)
  const previousConfig = manifest.previousConfig || {}
  let touchedMcp = false

  for (const rawId of [...new Set(ids.map((v) => String(v).trim()).filter(Boolean))]) {
    const id = rawId
    const pathParts = ["mcp", "servers", id]
    const key = mcpKey(id)
    const entry = previousConfig[key]
    const current = getPath(originalData, pathParts)
    if (!current.exists) {
      actions.push({ type: "missing", rel: key, target: scopeInfo.configFile, id })
      continue
    }
    if (!entry) {
      if (!options.force) {
        actions.push({
          type: "not-managed",
          rel: key,
          target: scopeInfo.configFile,
          id,
          message: "was not added by OCM (use --force to remove anyway)",
        })
        continue
      }
      applyDelete(state, pathParts)
      touchedMcp = true
      changed = true
      actions.push({ type: "remove", rel: key, target: scopeInfo.configFile, id })
      continue
    }
    if (!deepEqual(current.value, entry.written) && !options.force) {
      actions.push({
        type: "modified",
        rel: key,
        target: scopeInfo.configFile,
        id,
        message: "was modified after install; kept (use --force to remove)",
      })
      continue
    }
    if (entry.previous?.exists) applySet(state, pathParts, entry.previous.value)
    else applyDelete(state, pathParts)
    delete previousConfig[key]
    touchedMcp = true
    changed = true
    actions.push({
      type: entry.previous?.exists ? "restore" : "remove",
      rel: key,
      target: scopeInfo.configFile,
      id,
    })
  }

  if (touchedMcp) {
    let parsed = parse(state.text, [], { allowTrailingComma: true })
    if (parsed && typeof parsed === "object") {
      if (parsed.mcp?.servers && typeof parsed.mcp.servers === "object" && Object.keys(parsed.mcp.servers).length === 0) {
        applyDelete(state, ["mcp", "servers"])
        parsed = parse(state.text, [], { allowTrailingComma: true })
      }
      if (parsed && typeof parsed === "object" && parsed.mcp && typeof parsed.mcp === "object" && Object.keys(parsed.mcp).length === 0) {
        applyDelete(state, ["mcp"])
      }
    }
  }

  if (changed && !dryRun) writeConfig(scopeInfo.configFile, state)
  return { manifest, actions, changed }
}

export function inspectMcpConfig(scopeInfo, manifest) {
  const state = readConfig(scopeInfo.configFile)
  const servers = state.data?.mcp?.servers && typeof state.data.mcp.servers === "object" ? state.data.mcp.servers : {}
  const managedKeys = Object.keys(manifest?.previousConfig || {})
    .filter((k) => k.startsWith("mcp.servers."))
    .map((k) => k.slice("mcp.servers.".length))
  return {
    servers,
    managed: managedKeys,
    installed: managedKeys.filter((id) => id in servers),
  }
}
