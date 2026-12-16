import fs from "node:fs"
import path from "node:path"
import {
  AGENTS_BLOCK,
  DEEP_AGENTS,
  DEFAULT_AGENT,
  MANAGED_BLOCK_END,
  MANAGED_BLOCK_START,
} from "./constants.mjs"
import { parse } from "jsonc-parser"
import { resolveScope, sourceRoot } from "./paths.mjs"
import { resolvePreset } from "./presets.mjs"
import { normalizeHost, installHost, uninstallHost } from "./hosts.mjs"
import {
  applyDelete,
  applySet,
  deepEqual,
  getPath,
  initialConfigText,
  readConfig,
  writeConfig,
} from "./config.mjs"
import { ensureDir, exists, listFilesRecursive, readText, sha256, toPosix, writeText } from "./fs-utils.mjs"
import { addMcpServers } from "./mcp.mjs"
import { removeRuleBlock } from "./rules.mjs"
import { SKILL_PROFILES, desiredSkillHidden, setSkillVisibility } from "./skills.mjs"

export function packageVersion() {
  const pkg = JSON.parse(readText(path.join(sourceRoot(), "package.json")))
  return pkg.version
}

export function loadManifest(file) {
  if (!fs.existsSync(file)) return null
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"))
    if (!data || typeof data !== "object" || !Array.isArray(data.files)) return null
    return data
  } catch {
    return null
  }
}

export function saveManifest(file, manifest) {
  writeText(file, `${JSON.stringify(manifest, null, 2)}\n`)
}

export function applyModelsToAgent(content, agentId, models, inheritModel) {
  const match = content.match(/^---(\r?\n)([\s\S]*?)\r?\n---/)
  if (!match) return content
  const eol = match[1]
  let frontmatter = match[2]
  if (inheritModel) {
    frontmatter = frontmatter
      .split(/\r?\n/)
      .filter((line) => !/^model:\s*/.test(line))
      .join(eol)
  } else {
    const model = DEEP_AGENTS.has(agentId) ? models.deep : models.standard
    frontmatter = frontmatter.replace(/^model:.*$/m, `model: ${model}`)
  }
  const rest = content.slice(match[0].length)
  return `---${eol}${frontmatter}${eol}---${rest}`
}

export function collectAssets(preset, models, inheritModel, skillsProfile) {
  const source = sourceRoot()
  const assets = []

  const agentsDir = path.join(source, ".opencode", "agents")
  for (const name of fs.readdirSync(agentsDir).sort()) {
    if (!name.endsWith(".md")) continue
    const agentId = name.slice(0, -3)
    const raw = readText(path.join(agentsDir, name))
    const content = applyModelsToAgent(raw, agentId, models, inheritModel)
    assets.push({ kind: "agent", rel: `agents/${name}`, content })
  }

  const commandsDir = path.join(source, ".opencode", "commands")
  for (const name of fs.readdirSync(commandsDir).sort()) {
    if (!name.endsWith(".md")) continue
    assets.push({
      kind: "command",
      rel: `commands/${name}`,
      content: readText(path.join(commandsDir, name)),
    })
  }

  const skillsDir = path.join(source, ".opencode", "skills")
  for (const file of listFilesRecursive(skillsDir)) {
    const rel = toPosix(path.relative(source, file)).replace(/^\.opencode\//, "")
    let content = readText(file)
    if (skillsProfile && rel.endsWith("/SKILL.md")) {
      const skillId = rel.split("/")[1]
      content = setSkillVisibility(content, desiredSkillHidden(skillId, skillsProfile)).text
    }
    assets.push({ kind: "skill", rel, content })
  }

  const pluginsRoot = path.join(source, ".opencode", "plugins")
  for (const entry of fs.readdirSync(pluginsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue
    const pluginDir = path.join(pluginsRoot, entry.name)
    for (const file of listFilesRecursive(pluginDir)) {
      const rel = `plugins/${entry.name}/${toPosix(path.relative(pluginDir, file))}`
      assets.push({ kind: "plugin", rel, content: readText(file) })
    }
  }

  const engineDir = path.join(source, "security-engine")
  if (exists(engineDir)) {
    for (const file of listFilesRecursive(engineDir)) {
      const relFromEngine = toPosix(path.relative(engineDir, file))
      if (relFromEngine.split("/").includes("node_modules")) continue
      assets.push({
        kind: "engine",
        rel: `security-engine/${relFromEngine}`,
        content: readText(file),
      })
    }
  }

  return assets
}

export function upsertAgentsBlock(content) {
  const start = content.indexOf(MANAGED_BLOCK_START)
  const end = content.indexOf(MANAGED_BLOCK_END)
  if (start !== -1 && end !== -1 && end > start) {
    const before = content.slice(0, start)
    const after = content.slice(end + MANAGED_BLOCK_END.length)
    return { status: "updated", text: `${before}${AGENTS_BLOCK}${after}` }
  }
  if (!content.trim()) {
    return { status: "created", text: `${AGENTS_BLOCK}\n` }
  }
  const sep = content.endsWith("\n") ? "\n" : "\n\n"
  return { status: "appended", text: `${content}${sep}${AGENTS_BLOCK}\n` }
}

export function removeAgentsBlock(content) {
  const start = content.indexOf(MANAGED_BLOCK_START)
  const end = content.indexOf(MANAGED_BLOCK_END)
  if (start === -1 || end === -1 || end < start) return content
  const before = content.slice(0, start).replace(/\s+$/, "")
  const after = content.slice(end + MANAGED_BLOCK_END.length).replace(/^\s+/, "")
  if (!before && !after) return ""
  return before && after ? `${before}\n\n${after}\n` : `${before || after}\n`
}

function installOpenCode(options = {}) {
  const scopeInfo = resolveScope(options.scope, options.dir)
  const preset = resolvePreset(options)
  const prevManifest = loadManifest(scopeInfo.manifestFile)
  const prevFiles = new Map((prevManifest?.files || []).map((f) => [f.path, f]))
  const prevPreviousConfig = prevManifest?.previousConfig || {}
  const inheritModel = Boolean(options.inheritModel)
  const effectiveSkillsProfile = options.skillsProfile || prevManifest?.skillsProfile || "core"
  if (!SKILL_PROFILES.includes(effectiveSkillsProfile)) {
    throw new Error(`Unknown skills profile "${effectiveSkillsProfile}". Use ${SKILL_PROFILES.join(", ")}.`)
  }
  const models = { standard: preset.standard, deep: preset.deep }
  const assets = collectAssets(preset, models, inheritModel, effectiveSkillsProfile)
  const dryRun = Boolean(options.dryRun)
  const actions = []
  const nextFiles = []

  for (const asset of assets) {
    const target = path.join(scopeInfo.root, asset.rel)
    const hash = sha256(asset.content)
    const managed = prevFiles.has(asset.rel)
    const targetExists = exists(target)

    if (targetExists && !managed && !options.force) {
      actions.push({
        type: "conflict",
        rel: asset.rel,
        target,
        message: `already exists and is not managed by OCM (use --force to overwrite)`,
      })
      const existing = readText(target)
      nextFiles.push({ path: asset.rel, sha256: sha256(existing), kind: asset.kind, preserved: true })
      continue
    }

    if (targetExists && managed && readText(target) === asset.content) {
      actions.push({ type: "unchanged", rel: asset.rel, target })
      nextFiles.push({ path: asset.rel, sha256: hash, kind: asset.kind })
      continue
    }

    const verb = targetExists ? "update" : "create"
    actions.push({ type: verb, rel: asset.rel, target })
    if (!dryRun) writeText(target, asset.content)
    nextFiles.push({ path: asset.rel, sha256: hash, kind: asset.kind })
  }

  const installAgentsBlock = options.withAgentsMd ?? scopeInfo.scope === "project"
  let agentsMd = prevManifest?.agentsMd || null
  if (installAgentsBlock) {
    const current = exists(scopeInfo.agentsMdFile) ? readText(scopeInfo.agentsMdFile) : ""
    const next = upsertAgentsBlock(current)
    if (next.status !== "unchanged" && next.text !== current) {
      actions.push({ type: next.status, rel: "AGENTS.md", target: scopeInfo.agentsMdFile })
      if (!dryRun) writeText(scopeInfo.agentsMdFile, next.text)
    } else {
      actions.push({ type: "unchanged", rel: "AGENTS.md", target: scopeInfo.agentsMdFile })
    }
    agentsMd = { path: scopeInfo.agentsMdFile, managed: true }
  } else if (options.projectOnlyAgentsMd === false) {
    agentsMd = prevManifest?.agentsMd || null
  }

  let configInfo = prevManifest?.config || null
  let previousConfig = { ...prevPreviousConfig }
  if (!options.noConfig) {
    const configState = readConfig(scopeInfo.configFile)
    let originalData = configState.data
    const originalText = configState.exists ? configState.text : null
    let createdNow = false
    if (!configState.exists) {
      configState.text = initialConfigText()
      originalData = parse(configState.text)
      createdNow = true
    }
    const finalPath = scopeInfo.configFile
    const edits = [
      { path: ["model"], value: preset.standard },
      { path: ["default_agent"], value: DEFAULT_AGENT },
    ]
    if (preset.imageModel) {
      edits.push({ path: ["experimental", "image_generate", "model"], value: preset.imageModel })
    }
    if (preset.providerEntry && preset.providerId) {
      // Merge into an existing custom provider entry if one is already present.
      const priorProvider = getPath(originalData, ["providers", preset.providerId])
      let value = preset.providerEntry
      if (priorProvider.exists && priorProvider.value && typeof priorProvider.value === "object") {
        value = {
          ...priorProvider.value,
          ...preset.providerEntry,
          settings: { ...(priorProvider.value.settings || {}), ...(preset.providerEntry.settings || {}) },
          models: { ...(priorProvider.value.models || {}), ...(preset.providerEntry.models || {}) },
          env: preset.providerEntry.env,
        }
      }
      edits.push({ path: ["providers", preset.providerId], value })
    }

    for (const edit of edits) {
      const key = edit.path.join(".")
      if (!(key in previousConfig)) {
        const previous = getPath(originalData, edit.path)
        previousConfig[key] = { path: edit.path, previous, written: edit.value }
      } else {
        // Keep the original backup, update what we last wrote.
        previousConfig[key] = { ...previousConfig[key], written: edit.value }
      }
    }

    for (const edit of edits) applySet(configState, edit.path, edit.value)
    const checkErrors = []
    parse(configState.text, checkErrors, { allowTrailingComma: true })
    if (checkErrors.length > 0) {
      throw new Error("Internal error: generated config is not valid JSONC; aborting without writing")
    }
    const configUnchanged = !createdNow && originalText !== null && originalText === configState.text
    actions.push({
      type: createdNow ? "create" : configUnchanged ? "unchanged" : "update",
      rel: "config",
      target: finalPath,
    })
    if (!dryRun && !configUnchanged) writeConfig(finalPath, configState)
    configInfo = {
      path: finalPath,
      created: Boolean(prevManifest?.config?.created || createdNow),
      keys: edits.map((e) => e.path),
    }
  }

  const manifest = {
    tool: "opencode-master",
    version: packageVersion(),
    scope: scopeInfo.scope,
    root: scopeInfo.root,
    provider: preset.name,
    providerId: preset.providerId || null,
    models,
    imageModel: preset.imageModel || null,
    inheritModel,
    skillsProfile: effectiveSkillsProfile,
    rules: prevManifest?.rules || null,
    env: preset.env,
    createdAt: prevManifest?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    files: nextFiles,
    agentsMd,
    config: configInfo,
    previousConfig,
  }

  if (options.mcp) {
    const ids = String(options.mcp)
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const uniqueIds = [...new Set(ids)]
    if (uniqueIds.length > 0) {
      const mcpResult = addMcpServers(scopeInfo, manifest, uniqueIds, { dryRun, force: Boolean(options.force) })
      actions.push(...mcpResult.actions)
    }
  }

  if (!dryRun) saveManifest(scopeInfo.manifestFile, manifest)

  return { scopeInfo, preset, manifest, actions, dryRun, models, inheritModel }
}

function uninstallOpenCode(options = {}) {
  const scopeInfo = resolveScope(options.scope, options.dir)
  const manifest = loadManifest(scopeInfo.manifestFile)
  if (!manifest) {
    return { scopeInfo, manifest: null, actions: [] }
  }
  const dryRun = Boolean(options.dryRun)
  const actions = []

  for (const file of manifest.files) {
    const target = path.join(scopeInfo.root, file.path)
    if (!exists(target)) {
      actions.push({ type: "missing", rel: file.path, target })
      continue
    }
    const currentHash = sha256(readText(target))
    if (currentHash !== file.sha256 && !options.force) {
      actions.push({
        type: "modified",
        rel: file.path,
        target,
        message: "was modified after install; kept (use --force to remove)",
      })
      continue
    }
    actions.push({ type: "remove", rel: file.path, target })
    if (!dryRun) {
      fs.rmSync(target, { force: true })
      let parent = path.dirname(target)
      while (
        path.resolve(parent) !== path.resolve(scopeInfo.root) &&
        path.resolve(parent).startsWith(path.resolve(scopeInfo.root)) &&
        fs.existsSync(parent) &&
        fs.readdirSync(parent).length === 0
      ) {
        fs.rmdirSync(parent)
        parent = path.dirname(parent)
      }
    }
  }

  // Clean managed blocks from AGENTS.md files (OCM core block and any installed rules packs).
  const agentsTargets = new Map()
  const registerAgentsTarget = (file, update) => {
    if (!file) return
    const key = path.resolve(file)
    const entry = agentsTargets.get(key) || { path: file, packs: [], removeCore: false }
    update(entry)
    agentsTargets.set(key, entry)
  }
  if (manifest.rules?.path && Array.isArray(manifest.rules.packs) && manifest.rules.packs.length > 0) {
    registerAgentsTarget(manifest.rules.path, (entry) => {
      entry.packs.push(...manifest.rules.packs)
    })
  }
  if (manifest.agentsMd?.path) {
    registerAgentsTarget(manifest.agentsMd.path, (entry) => {
      entry.removeCore = true
    })
  }
  for (const target of agentsTargets.values()) {
    if (!exists(target.path)) continue
    const current = readText(target.path)
    let next = current
    for (const pack of target.packs) next = removeRuleBlock(next, pack)
    if (target.removeCore) next = removeAgentsBlock(next)
    if (next !== current) {
      actions.push({
        type: next.trim() ? "update" : "remove",
        rel: path.basename(target.path),
        target: target.path,
      })
      if (!dryRun) {
        if (next.trim()) writeText(target.path, next)
        else fs.rmSync(target.path, { force: true })
      }
    }
  }

  if (manifest.config?.path && exists(manifest.config.path) && !options.noConfig) {
    const configState = readConfig(manifest.config.path)
    let changed = false
    for (const entry of Object.values(manifest.previousConfig || {})) {
      const current = getPath(configState.data, entry.path)
      if (!current.exists || !deepEqual(current.value, entry.written)) {
        actions.push({
          type: "config-kept",
          rel: entry.path.join("."),
          target: manifest.config.path,
          message: "config value changed after install; kept current value",
        })
        continue
      }
      if (entry.previous?.exists) applySet(configState, entry.path, entry.previous.value)
      else applyDelete(configState, entry.path)
      changed = true
      actions.push({ type: "config-restore", rel: entry.path.join("."), target: manifest.config.path })
    }
    // Drop empty containers left behind after restoring providers or MCP entries.
    const prevPaths = Object.values(manifest.previousConfig || {}).map((e) => e.path || [])
    const touchedProviders = prevPaths.some((p) => p[0] === "providers")
    const touchedMcp = prevPaths.some((p) => p[0] === "mcp")
    const touchedImage = prevPaths.some((p) => p[0] === "experimental" && p[1] === "image_generate")
    if (changed && touchedImage) {
      let parsedImage = parse(configState.text, [], { allowTrailingComma: true })
      if (
        parsedImage?.experimental?.image_generate &&
        typeof parsedImage.experimental.image_generate === "object" &&
        Object.keys(parsedImage.experimental.image_generate).length === 0
      ) {
        applyDelete(configState, ["experimental", "image_generate"])
        parsedImage = parse(configState.text, [], { allowTrailingComma: true })
      }
      if (parsedImage?.experimental && typeof parsedImage.experimental === "object" && Object.keys(parsedImage.experimental).length === 0) {
        applyDelete(configState, ["experimental"])
      }
    }
    if (changed && touchedProviders) {
      const parsedProviders = parse(configState.text, [], { allowTrailingComma: true })
      if (
        parsedProviders &&
        typeof parsedProviders === "object" &&
        parsedProviders.providers &&
        typeof parsedProviders.providers === "object" &&
        Object.keys(parsedProviders.providers).length === 0
      ) {
        applyDelete(configState, ["providers"])
      }
    }
    if (changed && touchedMcp) {
      let parsedMcp = parse(configState.text, [], { allowTrailingComma: true })
      if (parsedMcp?.mcp?.servers && typeof parsedMcp.mcp.servers === "object" && Object.keys(parsedMcp.mcp.servers).length === 0) {
        applyDelete(configState, ["mcp", "servers"])
        parsedMcp = parse(configState.text, [], { allowTrailingComma: true })
      }
      if (parsedMcp?.mcp && typeof parsedMcp.mcp === "object" && Object.keys(parsedMcp.mcp).length === 0) {
        applyDelete(configState, ["mcp"])
      }
    }
    if (changed && !dryRun) {
      if (manifest.config.created) {
        const parsed = parse(configState.text, [], { allowTrailingComma: true })
        const keys = parsed && typeof parsed === "object" ? Object.keys(parsed) : []
        const onlySchema = keys.length === 0 || (keys.length === 1 && keys[0] === "$schema")
        if (onlySchema) {
          fs.rmSync(manifest.config.path, { force: true })
          actions.push({ type: "remove", rel: "config", target: manifest.config.path })
        } else {
          writeConfig(manifest.config.path, configState)
        }
      } else {
        writeConfig(manifest.config.path, configState)
      }
    }
  }

  if (!dryRun) fs.rmSync(scopeInfo.manifestFile, { force: true })
  actions.push({ type: "remove-manifest", rel: ".ocm-manifest.json", target: scopeInfo.manifestFile })

  return { scopeInfo, manifest, actions, dryRun }
}

export function install(options = {}) {
  const host = normalizeHost(options.host || options.target || "opencode")
  if (host === "opencode") return installOpenCode(options)
  return installHost(host, options, {
    version: packageVersion(),
    sourceRoot: sourceRoot(),
    deepAgents: DEEP_AGENTS,
  })
}

export function uninstall(options = {}) {
  const host = normalizeHost(options.host || options.target || "opencode")
  if (host === "opencode") return uninstallOpenCode(options)
  return uninstallHost(host, options)
}

export { ensureDir }
