import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { parse as parseJsonc } from "jsonc-parser"
import { AGENTS_BLOCK, CORE_SKILLS, MINIMAL_SKILLS } from "./constants.mjs"
import { applyDelete, applySet, getPath, readConfig, writeConfig, deepEqual } from "./config.mjs"
import { exists, listFilesRecursive, readText, sha256, toPosix, writeText } from "./fs-utils.mjs"
import { resolveMcpCatalogEntry } from "./mcp-catalog.mjs"
import { resolvePreset } from "./presets.mjs"

export const HOSTS = ["opencode", "claude", "cursor", "codex", "antigravity"]
const SKILL_PROFILES = ["minimal", "core", "full"]
const READ_ONLY_RE = /action: edit\s+resource: "\*"\s+effect: deny/

export function normalizeHost(value) {
  const raw = String(value || "opencode").trim().toLowerCase()
  const aliases = {
    opencode: "opencode",
    "open-code": "opencode",
    "opencode2": "opencode",
    claude: "claude",
    "claude-code": "claude",
    claudecode: "claude",
    cursor: "cursor",
    codex: "codex",
    antigravity: "antigravity",
    "google-antigravity": "antigravity",
  }
  const host = aliases[raw]
  if (!host) {
    throw new Error(`Unknown host "${value}". Use one of: ${HOSTS.join(", ")}.`)
  }
  return host
}

function homeDir() {
  return os.homedir()
}

export function resolveHostScope(host, scope, projectDir = process.cwd()) {
  const normalized = normalizeHost(host)
  const resolvedScope = scope || "global"
  if (resolvedScope !== "global" && resolvedScope !== "project") {
    throw new Error(`Invalid scope "${resolvedScope}". Use "global" or "project".`)
  }
  const project = path.resolve(projectDir)
  const home = homeDir()
  if (normalized === "claude") {
    const root = resolvedScope === "global" ? path.join(home, ".claude") : path.join(project, ".claude")
    const agentsMdFile = resolvedScope === "global" ? path.join(home, ".claude", "CLAUDE.md") : path.join(project, "CLAUDE.md")
    return buildScope(normalized, resolvedScope, root, { projectDir: resolvedScope === "project" ? project : null, agentsMdFile })
  }
  if (normalized === "cursor") {
    const root = resolvedScope === "global" ? path.join(home, ".cursor") : path.join(project, ".cursor")
    return buildScope(normalized, resolvedScope, root, { projectDir: resolvedScope === "project" ? project : null, agentsMdFile: null })
  }
  if (normalized === "codex") {
    const codexHome = process.env.CODEX_HOME ? path.resolve(process.env.CODEX_HOME) : path.join(home, ".codex")
    const root = resolvedScope === "global" ? codexHome : path.join(project, ".codex")
    const skillsRoot = resolvedScope === "global" ? path.join(home, ".agents", "skills") : path.join(project, ".agents", "skills")
    const agentsMdFile = resolvedScope === "global" ? path.join(codexHome, "AGENTS.md") : path.join(project, "AGENTS.md")
    return buildScope(normalized, resolvedScope, root, {
      projectDir: resolvedScope === "project" ? project : null,
      skillsRoot,
      agentsMdFile,
    })
  }
  if (normalized === "antigravity") {
    const root = resolvedScope === "global" ? path.join(home, ".gemini", "config") : path.join(project, ".agents")
    return buildScope(normalized, resolvedScope, root, { projectDir: resolvedScope === "project" ? project : null, agentsMdFile: null })
  }
  return buildScope(normalized, resolvedScope, root, {})
}

function buildScope(host, scope, root, extra) {
  const home = homeDir()
  return {
    host,
    scope,
    root,
    manifestFile: path.join(root, ".ocm-manifest.json"),
    displayBase: extra.projectDir || home,
    projectDir: extra.projectDir || null,
    skillsRoot: extra.skillsRoot || null,
    agentsMdFile: extra.agentsMdFile || null,
  }
}

function splitFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/)
  if (!match) return { frontmatter: "", body: content.replace(/^\r?\n/, "") }
  return { frontmatter: match[1], body: content.slice(match[0].length).replace(/^\r?\n/, "") }
}

function frontmatterValue(frontmatter, key) {
  const match = frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, "m"))
  if (!match) return ""
  let value = match[1].trim()
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      value = JSON.parse(value)
    } catch {
      value = value.slice(1, -1)
    }
  } else if (value.startsWith("'") && value.endsWith("'")) {
    value = value.slice(1, -1)
  }
  return String(value)
}

function yamlString(value) {
  return JSON.stringify(String(value ?? ""))
}

function skillForHost(raw, id) {
  const { frontmatter, body } = splitFrontmatter(raw)
  const description = frontmatterValue(frontmatter, "description") || `OCM skill ${id}`
  return `---\nname: ${id}\ndescription: ${yamlString(description)}\n---\n\n${body.trimStart()}`
}

function permissionEffect(frontmatter, action) {
  const ruleRe = /-\s*action:\s*([a-zA-Z-]+)\s*\r?\n\s*resource:\s*["']?([^"'\r\n]+?)["']?\s*\r?\n\s*effect:\s*([a-zA-Z-]+)/g
  let effect = null
  let match
  while ((match = ruleRe.exec(frontmatter)) !== null) {
    if (match[1].toLowerCase() === action.toLowerCase() && match[2].trim() === "*") {
      effect = match[3].toLowerCase()
    }
  }
  return effect
}

function claudeTools(frontmatter) {
  const tools = ["Read", "Grep", "Glob", "LS"]
  const shell = permissionEffect(frontmatter, "shell")
  if (shell === "allow" || shell === "ask") tools.push("Bash")
  if (permissionEffect(frontmatter, "webfetch") !== "deny") tools.push("WebFetch")
  if (permissionEffect(frontmatter, "websearch") !== "deny") tools.push("WebSearch")
  return tools
}

function agentForHost(raw, id, host, isDeep) {
  const { frontmatter, body } = splitFrontmatter(raw)
  const description = frontmatterValue(frontmatter, "description") || `OCM ${id} agent`
  const readonly = READ_ONLY_RE.test(frontmatter)
  const prompt = body.trimStart()
  if (host === "claude") {
    const lines = ["---", `name: ${id}`, `description: ${yamlString(description)}`]
    if (readonly) lines.push(`tools: ${claudeTools(frontmatter).join(", ")}`)
    lines.push("model: inherit", "---", "", prompt)
    return lines.join("\n")
  }
  if (host === "cursor") {
    return [
      "---",
      `name: ${id}`,
      `description: ${yamlString(description)}`,
      "model: inherit",
      `readonly: ${readonly ? "true" : "false"}`,
      "---",
      "",
      prompt,
    ].join("\n")
  }
  if (host === "antigravity") {
    return [
      "---",
      `name: ${id}`,
      `description: ${yamlString(description)}`,
      `model: ${isDeep ? "pro" : "flash"}`,
      `mainAgent: ${id === "orchestrator" ? "true" : "false"}`,
      `subagent: ${id === "orchestrator" ? "false" : "true"}`,
      "---",
      "",
      prompt,
    ].join("\n")
  }
  if (host === "codex") {
    const safePrompt = prompt.includes("'''") ? JSON.stringify(prompt) : `'''\n${prompt}\n'''`
    return [
      `name = ${yamlString(id)}`,
      `description = ${yamlString(description)}`,
      `developer_instructions = ${safePrompt}`,
      "",
    ].join("\n")
  }
  return raw
}

function commandParts(raw) {
  const { frontmatter, body } = splitFrontmatter(raw)
  const description = frontmatterValue(frontmatter, "description") || "OCM command"
  const prompt = body.replace(/\$ARGUMENTS/g, "the user's request/arguments").trimStart()
  return { description, prompt }
}

function commandForHost(raw, id, host) {
  if (host === "claude") {
    const { frontmatter, body } = splitFrontmatter(raw)
    const description = frontmatterValue(frontmatter, "description") || "OCM command"
    const hint = frontmatterValue(frontmatter, "argument-hint")
    const lines = ["---", `description: ${yamlString(description)}`]
    if (hint) lines.push(`argument-hint: ${yamlString(hint)}`)
    lines.push("---", "", body.trimStart())
    return lines.join("\n")
  }
  const { description, prompt } = commandParts(raw)
  if (host === "cursor") {
    return `---\nname: ${id}\ndescription: ${yamlString(description)}\n---\n\n${prompt}`
  }
  if (host === "codex") {
    return `---\nname: ocm-cmd-${id}\ndescription: ${yamlString(`OCM command /${id}: ${description}`)}\n---\n\n# /${id}\n\n${description}\n\n${prompt}`
  }
  if (host === "antigravity") {
    const body = `# ${id}\n\n${description}\n\n${prompt}`
    const limit = 11500
    const bounded = body.length > limit ? `${body.slice(0, limit)}\n\n[... truncated by OCM for Antigravity's 12k workflow limit; use the full command in OpenCode ...]` : body
    return `${bounded}\n`
  }
  return raw
}

function rulesContent(host) {
  const body = AGENTS_BLOCK.replace(/^<!-- OCM:START -->\r?\n?/, "").replace(/\r?\n?<!-- OCM:END -->\s*$/, "")
  if (host === "cursor") {
    return [
      "---",
      'description: "OCM multi-agent workflow, roles, safety and verification rules"',
      "alwaysApply: true",
      "---",
      "",
      body,
      "",
    ].join("\n")
  }
  if (host === "antigravity") {
    return [
      "---",
      'description: "OCM multi-agent workflow, roles, safety and verification rules"',
      "trigger: always_on",
      "---",
      "",
      body,
      "",
    ].join("\n")
  }
  return body
}

function visibilityForProfile(profile) {
  if (profile === "full") return () => true
  if (profile === "minimal") return (id) => MINIMAL_SKILLS.includes(id)
  return (id) => CORE_SKILLS.includes(id)
}

function isDeepAgent(id, models) {
  return models?.deepAgents?.has?.(id) || false
}

function hostMcpEntry(host, entry) {
  const server = entry.server
  if (server.type === "remote") {
    if (host === "antigravity") return { serverUrl: server.url }
    if (host === "claude") return { type: "http", url: server.url }
    return { url: server.url }
  }
  const commandArray = Array.isArray(server.command) ? server.command : [String(server.command)]
  const env = {}
  const envVars = []
  for (const [key, value] of Object.entries(server.environment || {})) {
    const match = /^\{env:([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(String(value))
    if (match) envVars.push(match[1])
    else env[key] = String(value)
  }
  if (host === "claude") {
    const claudeEnv = { ...env }
    for (const [key, value] of Object.entries(server.environment || {})) {
      const match = /^\{env:([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(String(value))
      if (match) claudeEnv[key] = `\${${match[1]}}`
    }
    const result = { command: commandArray[0], args: commandArray.slice(1) }
    if (Object.keys(claudeEnv).length) result.env = claudeEnv
    return result
  }
  if (host === "codex") {
    return { command: commandArray[0], args: commandArray.slice(1), env, envVars, timeout: server.timeout || {} }
  }
  const result = { command: commandArray[0], args: commandArray.slice(1) }
  if (Object.keys(env).length) result.env = env
  return result
}

function tomlString(value) {
  return JSON.stringify(String(value))
}

function tomlArray(values) {
  return `[${values.map(tomlString).join(", ")}]`
}

function renderCodexMcpBlock(ids) {
  if (!ids.length) return ""
  const lines = ["# OCM:MCP:START (managed by OCM; do not edit inside)"]
  for (const id of ids) {
    const entry = resolveMcpCatalogEntry(id)
    const server = hostMcpEntry("codex", entry)
    lines.push("", `[mcp_servers.${id}]`)
    if (server.url) {
      lines.push(`url = ${tomlString(server.url)}`)
    } else {
      lines.push(`command = ${tomlString(server.command)}`)
      if (server.args?.length) lines.push(`args = ${tomlArray(server.args)}`)
      if (server.envVars?.length) lines.push(`env_vars = ${tomlArray(server.envVars)}`)
      const startup = Number(server.timeout?.startup)
      const execution = Number(server.timeout?.execution)
      if (Number.isFinite(startup) && startup > 0) lines.push(`startup_timeout_sec = ${Math.ceil(startup / 1000)}`)
      if (Number.isFinite(execution) && execution > 0) lines.push(`tool_timeout_sec = ${Math.ceil(execution / 1000)}`)
      if (server.env && Object.keys(server.env).length) {
        lines.push("", `[mcp_servers.${id}.env]`)
        for (const [key, value] of Object.entries(server.env)) lines.push(`${key} = ${tomlString(value)}`)
      }
    }
  }
  lines.push("# OCM:MCP:END")
  return lines.join("\n") + "\n"
}

export function collectHostAssets(host, options) {
  const scopeInfo = options.scopeInfo
  const source = options.sourceRoot
  const skillsProfile = options.skillsProfile
  const models = options.models || {}
  const assets = []
  const push = (kind, target, content) => {
    assets.push({
      kind,
      target,
      rel: toPosix(path.relative(scopeInfo.displayBase, target)),
      content,
    })
  }

  if (host === "claude" || host === "cursor" || host === "codex" || host === "antigravity") {
    const agentsDir = path.join(source, ".opencode", "agents")
    for (const name of fs.readdirSync(agentsDir).sort()) {
      if (!name.endsWith(".md")) continue
      const id = name.slice(0, -3)
      const raw = readText(path.join(agentsDir, name))
      const ext = host === "codex" ? "toml" : "md"
      push("agent", path.join(scopeInfo.root, "agents", `${id}.${ext}`), agentForHost(raw, id, host, isDeepAgent(id, models)))
    }

    const visible = visibilityForProfile(skillsProfile)
    const skillsDir = path.join(source, ".opencode", "skills")
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory()) continue
      if (!visible(entry.name)) continue
      const srcDir = path.join(skillsDir, entry.name)
      const destBase = host === "codex" ? path.join(scopeInfo.skillsRoot, entry.name) : path.join(scopeInfo.root, "skills", entry.name)
      for (const file of listFilesRecursive(srcDir)) {
        const relInside = path.relative(srcDir, file)
        const relPosix = toPosix(relInside)
        let content = readText(file)
        if (relPosix === "SKILL.md") content = skillForHost(content, entry.name)
        push("skill", path.join(destBase, relInside), content)
      }
    }

    const commandsDir = path.join(source, ".opencode", "commands")
    for (const name of fs.readdirSync(commandsDir).sort()) {
      if (!name.endsWith(".md")) continue
      const id = name.slice(0, -3)
      const raw = readText(path.join(commandsDir, name))
      let target
      if (host === "claude" || host === "cursor") target = path.join(scopeInfo.root, "commands", `${id}.md`)
      else if (host === "antigravity") target = path.join(scopeInfo.root, "workflows", `${id}.md`)
      else target = path.join(scopeInfo.skillsRoot, `ocm-cmd-${id}`, "SKILL.md")
      push("command", target, commandForHost(raw, id, host))
    }

    if (host === "cursor") {
      push("rules", path.join(scopeInfo.root, "rules", "ocm.mdc"), rulesContent("cursor"))
    } else if (host === "antigravity") {
      push("rules", path.join(scopeInfo.root, "rules", "ocm.md"), rulesContent("antigravity"))
    } else if (host === "claude") {
      push("rules", path.join(scopeInfo.root, "rules", "ocm.md"), rulesContent("claude"))
    }
  }
  return assets
}

function loadHostManifest(file) {
  if (!fs.existsSync(file)) return null
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"))
    if (!data || typeof data !== "object" || !Array.isArray(data.files)) return null
    return data
  } catch {
    return null
  }
}

function cleanupEmptyDirs(startDir, stopDir) {
  const stop = path.resolve(stopDir)
  let dir = path.resolve(startDir)
  while (dir !== stop && dir.startsWith(stop + path.sep) && fs.existsSync(dir)) {
    if (fs.readdirSync(dir).length > 0) break
    fs.rmdirSync(dir)
    dir = path.dirname(dir)
  }
}

function upsertAgentsBlock(content) {
  const start = "<!-- OCM:START -->"
  const end = "<!-- OCM:END -->"
  const s = content.indexOf(start)
  const e = content.indexOf(end)
  if (s !== -1 && e !== -1 && e > s) return { status: "updated", text: `${content.slice(0, s)}${AGENTS_BLOCK}${content.slice(e + end.length)}` }
  if (!content.trim()) return { status: "created", text: `${AGENTS_BLOCK}\n` }
  const sep = content.endsWith("\n") ? "\n" : "\n\n"
  return { status: "appended", text: `${content}${sep}${AGENTS_BLOCK}\n` }
}

function removeAgentsBlock(content) {
  const start = "<!-- OCM:START -->"
  const end = "<!-- OCM:END -->"
  const s = content.indexOf(start)
  const e = content.indexOf(end)
  if (s === -1 || e === -1 || e < s) return content
  const before = content.slice(0, s).replace(/\s+$/, "")
  const after = content.slice(e + end.length).replace(/^\s+/, "")
  if (!before && !after) return ""
  return before && after ? `${before}\n\n${after}\n` : `${before || after}\n`
}

function applyJsonHostMcp(scopeInfo, manifest, ids, { dryRun, force, actions }) {
  if (!ids.length) return null
  const mcpFileName = scopeInfo.host === "antigravity" ? "mcp_config.json" : "mcp.json"
  const file =
    scopeInfo.host === "claude"
      ? scopeInfo.scope === "global"
        ? path.join(homeDir(), ".claude.json")
        : path.join(scopeInfo.projectDir || process.cwd(), ".mcp.json")
      : path.join(scopeInfo.root, mcpFileName)
  const label = path.basename(file)
  const state = readConfig(file)
  const created = !state.exists || Boolean(manifest.mcpConfig?.created)
  if (!state.exists) state.text = "{\n  \"mcpServers\": {}\n}\n"
  const originalText = created ? null : state.text
  const previous = { ...(manifest.previousMcpConfig || manifest.mcpConfig?.previousMcpConfig || {}) }
  const written = {}
  for (const rawId of [...new Set(ids)]) {
    const id = String(rawId).trim()
    if (!id) continue
    const entry = resolveMcpCatalogEntry(id)
    const value = hostMcpEntry(scopeInfo.host, entry)
    const pathParts = ["mcpServers", id]
    const current = getPath(state.data || {}, pathParts)
    const tracked = previous[`mcpServers.${id}`]
    if (current.exists && !tracked && !force) {
      actions.push({ type: "conflict", rel: `mcpServers.${id}`, target: file, message: "already exists and is not managed by OCM (use --force to overwrite)" })
      continue
    }
    if (tracked && current.exists && !deepEqual(current.value, tracked.written) && !force) {
      actions.push({ type: "conflict", rel: `mcpServers.${id}`, target: file, message: "modified after install; kept (use --force)" })
      continue
    }
    if (tracked && current.exists && deepEqual(current.value, value)) {
      actions.push({ type: "unchanged", rel: `mcpServers.${id}`, target: file })
      written[id] = true
      continue
    }
    if (!tracked) previous[`mcpServers.${id}`] = { path: pathParts, previous: current.exists ? { exists: true, value: current.value } : { exists: false }, written: value }
    else previous[`mcpServers.${id}`] = { ...tracked, written: value }
    applySet(state, pathParts, value)
    written[id] = true
    actions.push({ type: current.exists ? "update" : "add", rel: `mcpServers.${id}`, target: file })
  }
  if (Object.keys(written).length === 0) return null
  const changed = created || originalText !== state.text
  if (changed && !dryRun) writeConfig(file, state)
  if (dryRun && created) actions.push({ type: "create", rel: label, target: file })
  return { path: file, format: "json", created, previousMcpConfig: previous, ids: Object.keys(written) }
}

function applyTomlHostMcp(scopeInfo, manifest, ids, { dryRun, force, actions }) {
  if (!ids.length) return null
  const file = path.join(scopeInfo.root, "config.toml")
  const existsFile = fs.existsSync(file)
  const original = existsFile ? fs.readFileSync(file, "utf8") : ""
  const markerStart = "# OCM:MCP:START"
  const markerEnd = "# OCM:MCP:END"
  const start = original.indexOf(markerStart)
  const end = original.indexOf(markerEnd)
  const outside = start !== -1 && end !== -1 && end > start ? original.slice(0, start) + original.slice(end + markerEnd.length) : original
  const accepted = []
  for (const rawId of [...new Set(ids)]) {
    const id = String(rawId).trim()
    if (!id) continue
    if (new RegExp(`^\\s*\\[mcp_servers\\.(?:"${id}"|${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?:\\.|\\])`, "m").test(outside) && !force) {
      actions.push({ type: "conflict", rel: `mcp_servers.${id}`, target: file, message: "already exists in config.toml and is not managed by OCM (use --force)" })
      continue
    }
    accepted.push(id)
  }
  if (accepted.length === 0) return null
  const block = renderCodexMcpBlock(accepted)
  let next
  if (start !== -1 && end !== -1 && end > start) {
    next = `${original.slice(0, start)}${block}${original.slice(end + markerEnd.length).replace(/^\r?\n/, "")}`
  } else {
    const sep = original.trim() ? (original.endsWith("\n") ? "\n" : "\n\n") : ""
    next = `${original}${sep}${block}`
  }
  if (next !== original) {
    actions.push({ type: existsFile ? "update" : "create", rel: "config.toml", target: file })
    if (!dryRun) writeText(file, next)
  } else {
    actions.push({ type: "unchanged", rel: "config.toml", target: file })
  }
  return { path: file, format: "toml", created: !existsFile || Boolean(manifest.mcpConfig?.created), ids: accepted }
}

function installHost(host, options, ctx) {
  const scopeInfo = resolveHostScope(host, options.scope, options.dir)
  const preset = resolvePreset(options)
  const prevManifest = loadHostManifest(scopeInfo.manifestFile)
  const prevFiles = new Map((prevManifest?.files || []).map((f) => [f.target || f.path, f]))
  const skillsProfile = options.skillsProfile || prevManifest?.skillsProfile || "core"
  if (!SKILL_PROFILES.includes(skillsProfile)) throw new Error(`Unknown skills profile "${skillsProfile}". Use ${SKILL_PROFILES.join(", ")}.`)
  const inheritModel = Boolean(options.inheritModel)
  const models = { standard: preset.standard, deep: preset.deep }
  const deepAgents = { has: (id) => ctx.deepAgents?.has?.(id) || false }
  const assets = collectHostAssets(host, {
    scopeInfo,
    sourceRoot: ctx.sourceRoot,
    skillsProfile,
    models: { ...models, deepAgents },
  })
  const dryRun = Boolean(options.dryRun)
  const actions = []
  const nextFiles = []
  for (const asset of assets) {
    const target = asset.target
    const hash = sha256(asset.content)
    const managed = prevFiles.has(target)
    const targetExists = exists(target)
    if (targetExists && !managed && !options.force) {
      actions.push({ type: "conflict", rel: asset.rel, target, message: "already exists and is not managed by OCM (use --force to overwrite)" })
      nextFiles.push({ path: asset.rel, target, sha256: sha256(readText(target)), kind: asset.kind, preserved: true })
      continue
    }
    if (targetExists && managed && readText(target) === asset.content) {
      actions.push({ type: "unchanged", rel: asset.rel, target })
      nextFiles.push({ path: asset.rel, target, sha256: hash, kind: asset.kind })
      continue
    }
    actions.push({ type: targetExists ? "update" : "create", rel: asset.rel, target })
    if (!dryRun) writeText(target, asset.content)
    nextFiles.push({ path: asset.rel, target, sha256: hash, kind: asset.kind })
  }

  let agentsMd = prevManifest?.agentsMd || null
  if (scopeInfo.agentsMdFile) {
    const installAgentsBlock = options.withAgentsMd ?? true
    if (installAgentsBlock) {
      const current = exists(scopeInfo.agentsMdFile) ? readText(scopeInfo.agentsMdFile) : ""
      const next = upsertAgentsBlock(current)
      const rel = toPosix(path.relative(scopeInfo.displayBase, scopeInfo.agentsMdFile))
      if (next.status !== "unchanged" && next.text !== current) {
        actions.push({ type: next.status, rel, target: scopeInfo.agentsMdFile })
        if (!dryRun) writeText(scopeInfo.agentsMdFile, next.text)
      } else {
        actions.push({ type: "unchanged", rel, target: scopeInfo.agentsMdFile })
      }
      agentsMd = { path: scopeInfo.agentsMdFile, managed: true }
    }
  }

  let mcpConfig = prevManifest?.mcpConfig || null
  const mcpIds = options.mcp
    ? String(options.mcp).split(/[,\s]+/).map((s) => s.trim()).filter(Boolean)
    : mcpConfig?.ids || []
  let previousMcpConfig = prevManifest?.previousMcpConfig || prevManifest?.mcpConfig?.previousMcpConfig || {}
  if (mcpIds.length > 0) {
    const context = { ...(prevManifest || {}), previousMcpConfig }
    const result = host === "codex"
      ? applyTomlHostMcp(scopeInfo, context, mcpIds, { dryRun, force: Boolean(options.force), actions })
      : applyJsonHostMcp(scopeInfo, context, mcpIds, { dryRun, force: Boolean(options.force), actions })
    if (result) {
      if (result.previousMcpConfig) previousMcpConfig = result.previousMcpConfig
      const { previousMcpConfig: _ignore, ...mcpMeta } = result
      mcpConfig = { ...(mcpConfig || {}), ...mcpMeta }
    }
  }

  const manifest = {
    tool: "opencode-master",
    host,
    version: ctx.version,
    scope: scopeInfo.scope,
    root: scopeInfo.root,
    provider: preset.name,
    providerId: preset.providerId || null,
    models,
    imageModel: preset.imageModel || null,
    inheritModel,
    skillsProfile,
    rules: prevManifest?.rules || null,
    env: preset.env,
    createdAt: prevManifest?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    files: nextFiles,
    agentsMd,
    config: null,
    previousConfig: {},
    mcpConfig,
    previousMcpConfig,
  }
  if (!dryRun) writeText(scopeInfo.manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
  return { scopeInfo, preset, manifest, actions, dryRun, models, inheritModel, host }
}

function uninstallHost(host, options) {
  const scopeInfo = resolveHostScope(host, options.scope, options.dir)
  const manifest = loadHostManifest(scopeInfo.manifestFile)
  if (!manifest) return { scopeInfo, manifest: null, actions: [], dryRun: Boolean(options.dryRun), host }
  const dryRun = Boolean(options.dryRun)
  const actions = []
  for (const file of manifest.files || []) {
    const target = file.target || path.join(scopeInfo.root, file.path)
    if (!exists(target)) {
      actions.push({ type: "missing", rel: file.path, target })
      continue
    }
    if (file.preserved) continue
    const currentHash = sha256(readText(target))
    if (currentHash !== file.sha256 && !options.force) {
      actions.push({ type: "modified", rel: file.path, target, message: "was modified after install; kept (use --force to remove)" })
      continue
    }
    actions.push({ type: "remove", rel: file.path, target })
    if (!dryRun) {
      fs.rmSync(target, { force: true })
      cleanupEmptyDirs(path.dirname(target), scopeInfo.displayBase)
    }
  }
  if (manifest.agentsMd?.path && exists(manifest.agentsMd.path)) {
    const current = readText(manifest.agentsMd.path)
    const next = removeAgentsBlock(current)
    if (next !== current) {
      actions.push({ type: next.trim() ? "update" : "remove", rel: toPosix(path.relative(scopeInfo.displayBase, manifest.agentsMd.path)), target: manifest.agentsMd.path })
      if (!dryRun) {
        if (next.trim()) writeText(manifest.agentsMd.path, next)
        else fs.rmSync(manifest.agentsMd.path, { force: true })
      }
    }
  }
  if (manifest.mcpConfig?.path && exists(manifest.mcpConfig.path) && !options.noConfig) {
    const mcp = manifest.mcpConfig
    if (mcp.format === "json") {
      const state = readConfig(mcp.path)
      let changed = false
      for (const [key, entry] of Object.entries(mcp.previousMcpConfig || manifest.previousMcpConfig || {})) {
        const current = getPath(state.data || {}, entry.path)
        if (!current.exists) continue
        if (!deepEqual(current.value, entry.written) && !options.force) {
          actions.push({ type: "config-kept", rel: key, target: mcp.path, message: "modified after install; kept current value" })
          continue
        }
        if (entry.previous?.exists) applySet(state, entry.path, entry.previous.value)
        else applyDelete(state, entry.path)
        changed = true
        actions.push({ type: entry.previous?.exists ? "config-restore" : "remove", rel: key, target: mcp.path })
      }
      if (changed && !dryRun) {
        const parsed = parseJsonc(state.text, [], { allowTrailingComma: true, disallowComments: false }) || {}
        const servers = parsed.mcpServers && typeof parsed.mcpServers === "object" ? parsed.mcpServers : {}
        if (mcp.created && Object.keys(servers).length === 0 && Object.keys(parsed).every((k) => k === "mcpServers" || k === "$schema")) {
          fs.rmSync(mcp.path, { force: true })
          actions.push({ type: "remove", rel: path.basename(mcp.path), target: mcp.path })
        } else {
          writeConfig(mcp.path, state)
        }
      }
    } else if (mcp.format === "toml") {
      const original = fs.readFileSync(mcp.path, "utf8")
      const markerStart = "# OCM:MCP:START"
      const markerEnd = "# OCM:MCP:END"
      const start = original.indexOf(markerStart)
      const end = original.indexOf(markerEnd)
      if (start !== -1 && end !== -1 && end > start) {
        const next = `${original.slice(0, start)}${original.slice(end + markerEnd.length)}`.replace(/\n{3,}/g, "\n\n").trimEnd() + (original.trim() ? "\n" : "")
        actions.push({ type: next.trim() ? "update" : "remove", rel: "config.toml", target: mcp.path })
        if (!dryRun) {
          if (!next.trim() && mcp.created) fs.rmSync(mcp.path, { force: true })
          else writeText(mcp.path, next.trim() ? next : "")
        }
      }
    }
  }
  if (!dryRun) fs.rmSync(scopeInfo.manifestFile, { force: true })
  actions.push({ type: "remove-manifest", rel: ".ocm-manifest.json", target: scopeInfo.manifestFile })
  return { scopeInfo, manifest, actions, dryRun, host }
}

export { installHost, uninstallHost, loadHostManifest }
