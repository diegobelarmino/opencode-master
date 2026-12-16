import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { parse } from "jsonc-parser"
import { install, uninstall } from "../src/install.mjs"
import { doctor } from "../src/doctor.mjs"
import { normalizeHost, HOSTS, resolveHostScope } from "../src/hosts.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-host-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function readJsonc(file) {
  const errors = []
  const data = parse(fs.readFileSync(file, "utf8"), errors, { allowTrailingComma: true })
  assert.deepEqual(errors, [], `invalid JSONC in ${file}`)
  return data
}

function frontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  assert.ok(match, "missing frontmatter")
  return match[1]
}

test("normalizeHost accepts supported hosts and aliases", () => {
  assert.deepEqual(HOSTS, ["opencode", "claude", "cursor", "codex", "antigravity"])
  assert.equal(normalizeHost(undefined), "opencode")
  assert.equal(normalizeHost("opencode"), "opencode")
  assert.equal(normalizeHost("claude"), "claude")
  assert.equal(normalizeHost("claude-code"), "claude")
  assert.equal(normalizeHost("ClaudeCode"), "claude")
  assert.equal(normalizeHost("CURSOR"), "cursor")
  assert.equal(normalizeHost("google-antigravity"), "antigravity")
  assert.throws(() => normalizeHost("vscode"), /Unknown host/)
})

test("claude project install uses CLAUDE.md, .claude agents/skills/commands/rules and .mcp.json", (t) => {
  const project = tempDir(t)
  const existingMcp = `{\n  // keep comment\n  "mcpServers": {\n    "user-server": { "command": "echo", "args": ["hi"] }\n  }\n}\n`
  fs.writeFileSync(path.join(project, ".mcp.json"), existingMcp, "utf8")
  fs.writeFileSync(path.join(project, "CLAUDE.md"), "# User rules\n\nKeep me.\n", "utf8")
  const result = install({ host: "claude", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp,firecrawl" })
  assert.equal(result.host, "claude")
  assert.equal(result.scopeInfo.root, path.join(project, ".claude"))

  const agentsDir = path.join(project, ".claude", "agents")
  assert.equal(fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md")).length, 92)
  const planner = fs.readFileSync(path.join(agentsDir, "planner.md"), "utf8")
  const plannerFm = frontmatter(planner)
  assert.match(plannerFm, /^name: planner$/m)
  assert.match(plannerFm, /^model: inherit$/m)
  assert.match(plannerFm, /^tools: Read, Grep, Glob, LS(?:, WebFetch)?(?:, WebSearch)?$/m)
  assert.ok(!/Bash/.test(plannerFm), "read-only planner with shell deny must not receive Bash")
  assert.ok(!/Edit|Write/.test(plannerFm), "read-only planner must not receive edit tools")
  const implementerFm = frontmatter(fs.readFileSync(path.join(agentsDir, "implementer.md"), "utf8"))
  assert.match(implementerFm, /^name: implementer$/m)
  assert.ok(!/^tools:/m.test(implementerFm), "writing agents inherit all Claude Code tools")

  const skillDir = path.join(project, ".claude", "skills")
  assert.ok(fs.existsSync(path.join(skillDir, "tdd-workflow", "SKILL.md")))
  assert.ok(!fs.existsSync(path.join(skillDir, "accessibility")), "core profile must not copy hidden skills")
  const skillFm = frontmatter(fs.readFileSync(path.join(skillDir, "tdd-workflow", "SKILL.md"), "utf8"))
  assert.match(skillFm, /^name: tdd-workflow$/m)
  assert.ok(!/opencode\/autoinvoke/.test(skillFm))

  const command = fs.readFileSync(path.join(project, ".claude", "commands", "orchestrate.md"), "utf8")
  assert.match(frontmatter(command), /^description: /m)
  assert.ok(!/^subagent:/m.test(frontmatter(command)))
  assert.match(command, /\$ARGUMENTS/)
  assert.ok(fs.existsSync(path.join(project, ".claude", "rules", "ocm.md")))
  const claudeMd = fs.readFileSync(path.join(project, "CLAUDE.md"), "utf8")
  assert.match(claudeMd, /Keep me\./)
  assert.match(claudeMd, /<!-- OCM:START -->/)

  const mcp = readJsonc(path.join(project, ".mcp.json"))
  assert.equal(mcp.mcpServers["user-server"].command, "echo")
  assert.equal(mcp.mcpServers["n8n-mcp"].command, "npx")
  assert.deepEqual(mcp.mcpServers["firecrawl"].env, { FIRECRAWL_API_KEY: "${FIRECRAWL_API_KEY}" })
  assert.match(fs.readFileSync(path.join(project, ".mcp.json"), "utf8"), /keep comment/)
  assert.ok(!fs.existsSync(path.join(project, ".opencode")))

  const check = doctor({ host: "claude", scope: "project", dir: project })
  assert.equal(check.ok, true)
  assert.ok(check.checks.some((c) => c.name === "Host notes" && /Claude Code/.test(c.detail)))

  const again = install({ host: "claude", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp,firecrawl" })
  assert.equal(again.actions.filter((a) => ["create", "update", "add"].includes(a.type)).length, 0)

  const un = uninstall({ host: "claude", scope: "project", dir: project })
  assert.ok(un.actions.some((a) => a.type === "remove"))
  assert.ok(!fs.existsSync(path.join(project, ".claude", "agents", "planner.md")))
  assert.ok(!fs.existsSync(path.join(project, ".claude", ".ocm-manifest.json")))
  const restoredMcp = readJsonc(path.join(project, ".mcp.json"))
  assert.equal(restoredMcp.mcpServers["user-server"].command, "echo")
  assert.equal(restoredMcp.mcpServers["n8n-mcp"], undefined)
  assert.match(fs.readFileSync(path.join(project, "CLAUDE.md"), "utf8"), /Keep me\./)
  assert.ok(!fs.readFileSync(path.join(project, "CLAUDE.md"), "utf8").includes("OCM:START"))
})

test("CLI install --host claude --scope global writes CLAUDE.md, agents/skills/commands/rules and ~/.claude.json MCP", (t) => {
  const home = tempDir(t, "ocm-home-claude-")
  const env = { ...process.env, USERPROFILE: home, HOME: home, NO_COLOR: "1" }
  const run = (args) => spawnSync(process.execPath, [bin, ...args], { cwd: root, env, encoding: "utf8" })
  const installRes = run(["install", "--host", "claude-code", "--scope", "global", "--mcp", "n8n-mcp"])
  assert.equal(installRes.status, 0, installRes.stderr)
  assert.ok(fs.existsSync(path.join(home, ".claude", "agents", "orchestrator.md")))
  assert.ok(fs.existsSync(path.join(home, ".claude", "skills", "tdd-workflow", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(home, ".claude", "commands", "orchestrate.md")))
  assert.ok(fs.existsSync(path.join(home, ".claude", "rules", "ocm.md")))
  assert.ok(fs.existsSync(path.join(home, ".claude", "CLAUDE.md")))
  assert.ok(fs.existsSync(path.join(home, ".claude", ".ocm-manifest.json")))
  const userConfig = readJsonc(path.join(home, ".claude.json"))
  assert.equal(userConfig.mcpServers["n8n-mcp"].command, "npx")
  const un = run(["uninstall", "--host", "claude", "--scope", "global"])
  assert.equal(un.status, 0, un.stderr)
  assert.ok(!fs.existsSync(path.join(home, ".claude", "agents", "orchestrator.md")))
  assert.ok(!fs.existsSync(path.join(home, ".claude", ".ocm-manifest.json")))
  assert.ok(!fs.existsSync(path.join(home, ".claude.json")))
})

test("cursor project install uses native rules, agents, skills, commands and MCP config", (t) => {
  const project = tempDir(t)
  const existingMcp = `{\n  // keep comment\n  "mcpServers": {\n    "user-server": { "command": "echo", "args": ["hi"] }\n  }\n}\n`
  fs.mkdirSync(path.join(project, ".cursor"), { recursive: true })
  fs.writeFileSync(path.join(project, ".cursor", "mcp.json"), existingMcp, "utf8")

  const result = install({ host: "cursor", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp,ffmpeg-media" })
  assert.equal(result.host, "cursor")
  assert.equal(result.scopeInfo.root, path.join(project, ".cursor"))

  const agentsDir = path.join(project, ".cursor", "agents")
  assert.equal(fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md")).length, 92)
  const planner = fs.readFileSync(path.join(agentsDir, "planner.md"), "utf8")
  const plannerFm = frontmatter(planner)
  assert.match(plannerFm, /^name: planner$/m)
  assert.match(plannerFm, /^model: inherit$/m)
  assert.match(plannerFm, /^readonly: true$/m)
  assert.match(frontmatter(fs.readFileSync(path.join(agentsDir, "implementer.md"), "utf8")), /^readonly: false$/m)

  assert.ok(fs.existsSync(path.join(project, ".cursor", "rules", "ocm.mdc")))
  assert.match(frontmatter(fs.readFileSync(path.join(project, ".cursor", "rules", "ocm.mdc"), "utf8")), /^alwaysApply: true$/m)
  assert.ok(fs.existsSync(path.join(project, ".cursor", "commands", "orchestrate.md")))

  const skillDir = path.join(project, ".cursor", "skills")
  assert.ok(fs.existsSync(path.join(skillDir, "tdd-workflow", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(skillDir, "secrets-vault", "SKILL.md")))
  assert.ok(!fs.existsSync(path.join(skillDir, "accessibility")), "core profile must not copy hidden extended skills")
  const skillFm = frontmatter(fs.readFileSync(path.join(skillDir, "tdd-workflow", "SKILL.md"), "utf8"))
  assert.match(skillFm, /^name: tdd-workflow$/m)
  assert.ok(!/opencode\/autoinvoke/.test(skillFm), "OpenCode metadata must be stripped for Cursor skills")

  const mcp = readJsonc(path.join(project, ".cursor", "mcp.json"))
  assert.equal(mcp.mcpServers["user-server"].command, "echo")
  assert.equal(mcp.mcpServers["n8n-mcp"].command, "npx")
  assert.ok(mcp.mcpServers["n8n-mcp"].args.includes("n8n-mcp@2.107.0"))
  assert.equal(mcp.mcpServers["ffmpeg-media"].command, "npx")
  assert.match(fs.readFileSync(path.join(project, ".cursor", "mcp.json"), "utf8"), /keep comment/)
  assert.ok(!fs.existsSync(path.join(project, ".opencode")))

  const again = install({ host: "cursor", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp,ffmpeg-media" })
  assert.equal(again.actions.filter((a) => ["create", "update", "add"].includes(a.type)).length, 0)

  const un = uninstall({ host: "cursor", scope: "project", dir: project })
  assert.ok(un.actions.some((a) => a.type === "remove"))
  assert.ok(!fs.existsSync(path.join(project, ".cursor", "agents", "planner.md")))
  assert.ok(!fs.existsSync(path.join(project, ".cursor", ".ocm-manifest.json")))
  const restoredMcp = readJsonc(path.join(project, ".cursor", "mcp.json"))
  assert.equal(restoredMcp.mcpServers["user-server"].command, "echo")
  assert.equal(restoredMcp.mcpServers["n8n-mcp"], undefined)
})

test("codex project install uses AGENTS.md, TOML agents, skills and config.toml MCP block", (t) => {
  const project = tempDir(t)
  fs.writeFileSync(path.join(project, "AGENTS.md"), "# User rules\n\nKeep me.\n", "utf8")
  fs.mkdirSync(path.join(project, ".codex"), { recursive: true })
  fs.writeFileSync(path.join(project, ".codex", "config.toml"), 'model = "gpt-5"\n', "utf8")

  const result = install({ host: "codex", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp" })
  assert.equal(result.host, "codex")
  const tomlAgent = fs.readFileSync(path.join(project, ".codex", "agents", "planner.toml"), "utf8")
  assert.match(tomlAgent, /^name = "planner"$/m)
  assert.match(tomlAgent, /^description = ".+"$/m)
  assert.match(tomlAgent, /^developer_instructions = '''/m)
  assert.equal(fs.readdirSync(path.join(project, ".codex", "agents")).filter((f) => f.endsWith(".toml")).length, 92)

  const skill = fs.readFileSync(path.join(project, ".agents", "skills", "tdd-workflow", "SKILL.md"), "utf8")
  assert.match(frontmatter(skill), /^name: tdd-workflow$/m)
  assert.ok(!fs.existsSync(path.join(project, ".agents", "skills", "accessibility")))
  assert.ok(fs.existsSync(path.join(project, ".agents", "skills", "ocm-cmd-orchestrate", "SKILL.md")))
  assert.match(frontmatter(fs.readFileSync(path.join(project, ".agents", "skills", "ocm-cmd-orchestrate", "SKILL.md"), "utf8")), /^name: ocm-cmd-orchestrate$/m)

  const agentsMd = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")
  assert.match(agentsMd, /Keep me\./)
  assert.match(agentsMd, /<!-- OCM:START -->/)

  const config = fs.readFileSync(path.join(project, ".codex", "config.toml"), "utf8")
  assert.match(config, /^model = "gpt-5"$/m)
  assert.match(config, /# OCM:MCP:START/)
  assert.match(config, /\[mcp_servers\.n8n-mcp\]/)
  assert.match(config, /command = "npx"/)
  assert.match(config, /args = \["-y", "n8n-mcp@2\.107\.0"\]/)
  assert.match(config, /# OCM:MCP:END/)

  const again = install({ host: "codex", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp" })
  assert.equal(again.actions.filter((a) => ["create", "update", "add"].includes(a.type)).length, 0)

  const un = uninstall({ host: "codex", scope: "project", dir: project })
  assert.ok(!fs.existsSync(path.join(project, ".codex", "agents", "planner.toml")))
  assert.ok(!fs.existsSync(path.join(project, ".agents", "skills", "tdd-workflow", "SKILL.md")))
  assert.ok(!fs.existsSync(path.join(project, ".codex", ".ocm-manifest.json")))
  const finalConfig = fs.readFileSync(path.join(project, ".codex", "config.toml"), "utf8")
  assert.equal(finalConfig.trim(), 'model = "gpt-5"')
  const finalAgentsMd = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")
  assert.match(finalAgentsMd, /Keep me\./)
  assert.ok(!finalAgentsMd.includes("OCM:START"))
})

test("antigravity project install uses .agents rules, agents, skills, workflows and mcp_config.json", (t) => {
  const project = tempDir(t)
  const result = install({ host: "antigravity", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp" })
  assert.equal(result.host, "antigravity")
  assert.ok(fs.existsSync(path.join(project, ".agents", "rules", "ocm.md")))
  assert.match(frontmatter(fs.readFileSync(path.join(project, ".agents", "rules", "ocm.md"), "utf8")), /^trigger: always_on$/m)
  assert.ok(fs.existsSync(path.join(project, ".agents", "skills", "tdd-workflow", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(project, ".agents", "workflows", "orchestrate.md")))
  const agent = fs.readFileSync(path.join(project, ".agents", "agents", "planner.md"), "utf8")
  const agentFm = frontmatter(agent)
  assert.match(agentFm, /^name: planner$/m)
  assert.match(agentFm, /^model: pro$/m)
  assert.match(agentFm, /^subagent: true$/m)
  assert.match(frontmatter(fs.readFileSync(path.join(project, ".agents", "agents", "orchestrator.md"), "utf8")), /^mainAgent: true$/m)
  const mcp = readJsonc(path.join(project, ".agents", "mcp_config.json"))
  assert.equal(mcp.mcpServers["n8n-mcp"].command, "npx")
  assert.ok(!fs.existsSync(path.join(project, ".opencode")))

  const again = install({ host: "antigravity", scope: "project", dir: project, skillsProfile: "core", mcp: "n8n-mcp" })
  assert.equal(again.actions.filter((a) => ["create", "update", "add"].includes(a.type)).length, 0)

  const un = uninstall({ host: "antigravity", scope: "project", dir: project })
  assert.ok(un.actions.some((a) => a.type === "remove"))
  assert.ok(!fs.existsSync(path.join(project, ".agents", "skills", "tdd-workflow", "SKILL.md")))
  assert.ok(!fs.existsSync(path.join(project, ".agents", ".ocm-manifest.json")))
  assert.ok(!fs.existsSync(path.join(project, ".agents", "mcp_config.json")))
})

test("CLI install --host works for codex global scope and uninstall restores isolation", (t) => {
  const home = tempDir(t, "ocm-home-host-")
  const env = { ...process.env, USERPROFILE: home, HOME: home, NO_COLOR: "1" }
  const run = (args) => spawnSync(process.execPath, [bin, ...args], { cwd: root, env, encoding: "utf8" })
  const installRes = run(["install", "--host", "codex", "--scope", "global"])
  assert.equal(installRes.status, 0, installRes.stderr)
  assert.ok(fs.existsSync(path.join(home, ".codex", "agents", "orchestrator.toml")))
  assert.ok(fs.existsSync(path.join(home, ".agents", "skills", "tdd-workflow", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(home, ".codex", "AGENTS.md")))
  assert.ok(fs.existsSync(path.join(home, ".codex", ".ocm-manifest.json")))
  const un = run(["uninstall", "--host", "codex", "--scope", "global"])
  assert.equal(un.status, 0, un.stderr)
  assert.ok(!fs.existsSync(path.join(home, ".codex", "agents", "orchestrator.toml")))
  assert.ok(!fs.existsSync(path.join(home, ".codex", ".ocm-manifest.json")))
})

test("resolveHostScope maps project and global roots for every host", () => {
  const project = path.resolve(os.tmpdir(), "ocm-scope-demo")
  assert.equal(resolveHostScope("claude", "project", project).root, path.join(project, ".claude"))
  assert.equal(resolveHostScope("claude", "project", project).agentsMdFile, path.join(project, "CLAUDE.md"))
  assert.equal(resolveHostScope("cursor", "project", project).root, path.join(project, ".cursor"))
  assert.equal(resolveHostScope("codex", "project", project).root, path.join(project, ".codex"))
  assert.equal(resolveHostScope("codex", "project", project).skillsRoot, path.join(project, ".agents", "skills"))
  assert.equal(resolveHostScope("antigravity", "project", project).root, path.join(project, ".agents"))
  assert.ok(resolveHostScope("claude", "global").root.endsWith(path.join(".claude")))
  assert.ok(resolveHostScope("cursor", "global").root.endsWith(path.join(".cursor")))
  assert.ok(resolveHostScope("antigravity", "global").root.endsWith(path.join(".gemini", "config")))
})
