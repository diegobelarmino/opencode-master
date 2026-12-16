import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { parse } from "jsonc-parser"
import { applyModelsToAgent, install, loadManifest, uninstall } from "../src/install.mjs"
import { doctor } from "../src/doctor.mjs"
import { parseFrontmatter } from "../src/catalog.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-test-") {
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

function cli(args, { cwd, env } = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd || root,
    env: { ...process.env, NO_COLOR: "1", ...env },
    encoding: "utf8",
  })
}

test("applyModelsToAgent swaps models and can remove the model line", () => {
  const sample = `---\ndescription: test\nmode: subagent\nmodel: opencode-go/deepseek-v4.1-flash\npermissions:\n  - action: edit\n    resource: "*"\n    effect: deny\n---\nBody\n`
  const std = applyModelsToAgent(sample, "explorer", { standard: "a/std", deep: "a/deep" }, false)
  assert.match(std, /^model: a\/std$/m)
  const deep = applyModelsToAgent(sample, "planner", { standard: "a/std", deep: "a/deep" }, false)
  assert.match(deep, /^model: a\/deep$/m)
  const inherited = applyModelsToAgent(sample, "explorer", { standard: "a/std", deep: "a/deep" }, true)
  assert.ok(!/^model:/m.test(inherited))
  assert.match(inherited, /description: test/)
})

test("project install creates agents, commands, skills, plugin, config and AGENTS block", (t) => {
  const project = tempDir(t)
  const existing = `{\n  // user comment\n  "$schema": "https://opencode.ai/config.json",\n  "mcp": { "servers": { "demo": { "type": "remote", "url": "https://example.com/mcp" } } },\n  "model": "old/model"\n}\n`
  fs.writeFileSync(path.join(project, "opencode.jsonc"), existing, "utf8")
  fs.writeFileSync(path.join(project, "AGENTS.md"), "# My project rules\n\nKeep me.\n", "utf8")

  const result = install({ scope: "project", dir: project })
  assert.equal(result.scopeInfo.scope, "project")
  assert.equal(result.preset.standard, "opencode-go/deepseek-v4.1-flash")

  const agentsDir = path.join(project, ".opencode", "agents")
  const agentFiles = fs.readdirSync(agentsDir).filter((f) => f.endsWith(".md"))
  assert.equal(agentFiles.length, 92)
  assert.ok(fs.existsSync(path.join(project, ".opencode", "commands", "orchestrate.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "skills", "deepseek-playbook", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "skills", "reverse-engineering-workflow", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "skills", "frontend-design-engineering", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "skills", "vps-production-hardening", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "skills", "ui-reference-replication", "scripts", "visual-diff.mjs")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "agents", "frontend-designer.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "agents", "vps-engineer.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "agents", "security-planner.md")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm", "index.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm", "lib.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm-security", "index.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm-security", "lib.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm-desktop", "index.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm-desktop", "lib.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm-re", "index.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "ocm-re", "lib.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "multidive-security", "index.ts")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", "security-engine", "index.mjs")))
  assert.ok(fs.existsSync(path.join(project, ".opencode", ".ocm-manifest.json")))

  const planner = parseFrontmatter(fs.readFileSync(path.join(agentsDir, "planner.md"), "utf8"))
  const explorer = parseFrontmatter(fs.readFileSync(path.join(agentsDir, "explorer.md"), "utf8"))
  assert.equal(planner.data.model, "opencode-go/deepseek-v4-pro")
  assert.equal(explorer.data.model, "opencode-go/deepseek-v4.1-flash")

  const configText = fs.readFileSync(path.join(project, "opencode.jsonc"), "utf8")
  assert.match(configText, /user comment/, "comments must be preserved")
  const config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.model, "opencode-go/deepseek-v4.1-flash")
  assert.equal(config.default_agent, "orchestrator")
  assert.equal(config.experimental.image_generate.model, "google/gemini-3-pro-image")
  assert.equal(config.mcp.servers.demo.url, "https://example.com/mcp")

  const agentsMd = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")
  assert.match(agentsMd, /Keep me\./)
  assert.match(agentsMd, /<!-- OCM:START -->/)
  assert.match(agentsMd, /<!-- OCM:END -->/)

  const doctorRes = doctor({ scope: "project", dir: project })
  assert.equal(doctorRes.ok, true)
  assert.ok(doctorRes.checks.some((c) => c.name === "Default agent" && c.status === "ok"))
  assert.ok(doctorRes.checks.some((c) => c.name === "Default model" && c.detail === "opencode-go/deepseek-v4.1-flash"))
  assert.ok(doctorRes.checks.some((c) => c.name === "Image model" && c.detail.startsWith("google/gemini-3-pro-image")))
})

test("reinstall is idempotent and uninstall restores previous state", (t) => {
  const project = tempDir(t)
  const originalConfig = `{\n  // keep\n  "$schema": "https://opencode.ai/config.json",\n  "model": "old/model",\n  "mcp": { "servers": {} }\n}\n`
  fs.writeFileSync(path.join(project, "opencode.jsonc"), originalConfig, "utf8")
  fs.writeFileSync(path.join(project, "AGENTS.md"), "# Existing\n", "utf8")

  install({ scope: "project", dir: project })
  const second = install({ scope: "project", dir: project })
  assert.equal(second.actions.filter((a) => a.type === "create" || a.type === "update").length, 0)

  const un = uninstall({ scope: "project", dir: project })
  assert.equal(un.manifest.version, "0.11.10")
  assert.ok(!fs.existsSync(path.join(project, ".opencode", "agents", "orchestrator.md")))
  assert.ok(!fs.existsSync(path.join(project, ".opencode", ".ocm-manifest.json")))
  assert.ok(!fs.existsSync(path.join(project, ".opencode", "plugins", "ocm", "index.ts")))
  assert.ok(fs.existsSync(path.join(project, "AGENTS.md")))
  const agentsMd = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")
  assert.ok(!agentsMd.includes("OCM:START"))
  assert.match(agentsMd, /# Existing/)

  const restored = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(restored.model, "old/model")
  assert.equal(restored.default_agent, undefined)
  assert.equal(restored.experimental, undefined, "empty experimental container should be pruned on uninstall")
  assert.deepEqual(restored.mcp.servers, {})
  assert.match(fs.readFileSync(path.join(project, "opencode.jsonc"), "utf8"), /keep/)
})

test("install creates and uninstall removes a previously absent config and AGENTS.md", (t) => {
  const project = tempDir(t)
  const result = install({ scope: "project", dir: project })
  assert.ok(result.actions.some((a) => a.type === "create" && a.rel === "config"))
  assert.ok(fs.existsSync(path.join(project, "opencode.jsonc")))
  const config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.model, "opencode-go/deepseek-v4.1-flash")
  assert.equal(config.default_agent, "orchestrator")

  const un = uninstall({ scope: "project", dir: project })
  assert.ok(un.actions.some((a) => a.type === "remove" && a.rel === "config"))
  assert.ok(!fs.existsSync(path.join(project, "opencode.jsonc")))
  assert.ok(!fs.existsSync(path.join(project, "AGENTS.md")))
})

test("dry-run writes nothing and conflicts are skipped unless --force", (t) => {
  const project = tempDir(t)
  const dry = install({ scope: "project", dir: project, dryRun: true })
  assert.ok(dry.actions.some((a) => a.type === "create"))
  assert.ok(!fs.existsSync(path.join(project, ".opencode")))
  assert.ok(!fs.existsSync(path.join(project, "AGENTS.md")))
  assert.ok(!fs.existsSync(path.join(project, "opencode.jsonc")))

  fs.mkdirSync(path.join(project, ".opencode", "agents"), { recursive: true })
  const custom = path.join(project, ".opencode", "agents", "explorer.md")
  fs.writeFileSync(custom, "my custom explorer\n", "utf8")
  const conflicted = install({ scope: "project", dir: project })
  assert.ok(conflicted.actions.some((a) => a.type === "conflict" && a.rel === "agents/explorer.md"))
  assert.equal(fs.readFileSync(custom, "utf8"), "my custom explorer\n")

  const forced = install({ scope: "project", dir: project, force: true })
  assert.ok(forced.actions.some((a) => a.type === "update" && a.rel === "agents/explorer.md"))
  assert.match(fs.readFileSync(custom, "utf8"), /description:/)
})

test("inherit-model removes pinned models from all agents", (t) => {
  const project = tempDir(t)
  install({ scope: "project", dir: project, inheritModel: true })
  for (const file of fs.readdirSync(path.join(project, ".opencode", "agents"))) {
    if (!file.endsWith(".md")) continue
    const { data } = parseFrontmatter(fs.readFileSync(path.join(project, ".opencode", "agents", file), "utf8"))
    assert.equal(data.model, undefined, `${file} should inherit the session model`)
  }
  const config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.experimental.image_generate.model, "google/gemini-3-pro-image")
})

test("image model can be customized or skipped", (t) => {
  const project = tempDir(t)
  install({ scope: "project", dir: project, imageModel: "google/gemini-3.1-flash-image" })
  let config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.experimental.image_generate.model, "google/gemini-3.1-flash-image")
  const doctorRes = doctor({ scope: "project", dir: project })
  assert.ok(doctorRes.checks.some((c) => c.name === "Image model" && c.detail.startsWith("google/gemini-3.1-flash-image")))

  const project2 = tempDir(t)
  install({ scope: "project", dir: project2, noImageModel: true })
  config = readJsonc(path.join(project2, "opencode.jsonc"))
  assert.equal(config.experimental, undefined)
  const doctor2 = doctor({ scope: "project", dir: project2 })
  assert.ok(doctor2.checks.some((c) => c.name === "Image model" && c.status === "info"))
})

test("openai-compatible provider writes providers config and doctor validates it", (t) => {
  const project = tempDir(t)
  const result = install({
    scope: "project",
    dir: project,
    provider: "openai-compatible",
    providerId: "gateway",
    baseUrl: "https://gateway.example.com/v1",
    apiKeyEnv: "OCM_TEST_GATEWAY_KEY",
    model: "gateway/deepseek-v4.1",
    modelId: "deepseek-v4.1",
    modelName: "DeepSeek V4.1 (test)",
    reasoningField: "reasoning_content",
    contextLimit: "128000",
    outputLimit: "16000",
  })
  assert.equal(result.preset.standard, "gateway/deepseek-v4.1")
  const config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.model, "gateway/deepseek-v4.1")
  assert.equal(config.providers.gateway.settings.baseURL, "https://gateway.example.com/v1")
  assert.deepEqual(config.providers.gateway.env, ["OCM_TEST_GATEWAY_KEY"])
  assert.equal(config.providers.gateway.package, "@opencode/ai/providers/openai-compatible")
  assert.equal(config.providers.gateway.models["deepseek-v4.1"].modelID, "deepseek-v4.1")
  assert.equal(config.providers.gateway.models["deepseek-v4.1"].limit.context, 128000)
  const explorer = parseFrontmatter(
    fs.readFileSync(path.join(project, ".opencode", "agents", "explorer.md"), "utf8"),
  )
  assert.equal(explorer.data.model, "gateway/deepseek-v4.1")

  const before = doctor({ scope: "project", dir: project })
  assert.ok(before.checks.some((c) => c.name === "Env OCM_TEST_GATEWAY_KEY" && c.status === "warn"))
  process.env.OCM_TEST_GATEWAY_KEY = "dummy"
  try {
    const after = doctor({ scope: "project", dir: project })
    assert.equal(after.ok, true)
    assert.ok(after.checks.some((c) => c.name === "Custom provider" && c.status === "ok"))
    assert.ok(after.checks.some((c) => c.name === "Env OCM_TEST_GATEWAY_KEY" && c.status === "ok"))
  } finally {
    delete process.env.OCM_TEST_GATEWAY_KEY
  }

  uninstall({ scope: "project", dir: project })
  assert.ok(!fs.existsSync(path.join(project, "opencode.jsonc")))
})

test("openrouter provider pins agent models, image model and manifest env", (t) => {
  const project = tempDir(t)
  const result = install({ scope: "project", dir: project, provider: "openrouter" })
  assert.equal(result.preset.name, "openrouter")
  assert.equal(result.preset.standard, "openrouter/deepseek/deepseek-v4.1-flash")
  assert.deepEqual(result.manifest.env, ["OPENROUTER_API_KEY"])
  const config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.model, "openrouter/deepseek/deepseek-v4.1-flash")
  assert.equal(config.default_agent, "orchestrator")
  assert.equal(config.experimental.image_generate.model, "openrouter/google/gemini-3-pro-image")
  assert.equal(config.providers, undefined)
  const agentsDir = path.join(project, ".opencode", "agents")
  assert.equal(
    parseFrontmatter(fs.readFileSync(path.join(agentsDir, "explorer.md"), "utf8")).data.model,
    "openrouter/deepseek/deepseek-v4.1-flash",
  )
  assert.equal(
    parseFrontmatter(fs.readFileSync(path.join(agentsDir, "planner.md"), "utf8")).data.model,
    "openrouter/deepseek/deepseek-v4-pro",
  )

  const saved = process.env.OPENROUTER_API_KEY
  delete process.env.OPENROUTER_API_KEY
  try {
    const before = doctor({ scope: "project", dir: project })
    assert.ok(before.checks.some((c) => c.name === "Env OPENROUTER_API_KEY" && c.status === "warn"))
    assert.ok(before.checks.some((c) => c.name === "Image model" && c.status === "warn"))
    process.env.OPENROUTER_API_KEY = "dummy"
    const after = doctor({ scope: "project", dir: project })
    assert.equal(after.ok, true)
    assert.ok(after.checks.some((c) => c.name === "Env OPENROUTER_API_KEY" && c.status === "ok"))
    assert.ok(after.checks.some((c) => c.name === "Image model" && c.status === "ok"))
  } finally {
    if (saved === undefined) delete process.env.OPENROUTER_API_KEY
    else process.env.OPENROUTER_API_KEY = saved
  }
})

test("uninstall keeps user-modified managed files unless --force", (t) => {
  const project = tempDir(t)
  install({ scope: "project", dir: project })
  const file = path.join(project, ".opencode", "agents", "explorer.md")
  fs.writeFileSync(file, "customized by user\n", "utf8")
  const un = uninstall({ scope: "project", dir: project })
  assert.ok(un.actions.some((a) => a.type === "modified" && a.rel === "agents/explorer.md"))
  assert.ok(fs.existsSync(file))
  assert.ok(!fs.existsSync(path.join(project, ".opencode", ".ocm-manifest.json")))
  assert.ok(!fs.existsSync(path.join(project, ".opencode", "agents", "orchestrator.md")))
  void loadManifest
})

test("CLI works end-to-end in global scope with isolated home", (t) => {
  const home = tempDir(t, "ocm-home-")
  const env = { USERPROFILE: home, HOME: home, NO_COLOR: "1" }

  const version = cli(["version"], { env })
  assert.equal(version.status, 0)
  assert.match(version.stdout, /opencode-master 0\.11\.10/)

  const list = cli(["list", "--json"], { env })
  assert.equal(list.status, 0)
  const catalog = JSON.parse(list.stdout)
  assert.equal(catalog.agents.length, 92)
  assert.equal(catalog.commands.length, 123)
  assert.equal(catalog.skills.length, 386)

  const models = cli(["models", "--json"], { env })
  assert.equal(models.status, 0)
  assert.equal(JSON.parse(models.stdout)["opencode-go"].standard, "opencode-go/deepseek-v4.1-flash")

  const installRes = cli(["install", "--scope", "global"], { env })
  assert.equal(installRes.status, 0, installRes.stderr)
  const configRoot = path.join(home, ".config", "opencode")
  assert.ok(fs.existsSync(path.join(configRoot, "agents", "orchestrator.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "commands", "orchestrate.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "skills", "deepseek-playbook", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "skills", "pentest-workflow", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "skills", "reverse-engineering-workflow", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "agents", "frontend-designer.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "agents", "vps-engineer.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "agents", "security-planner.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "skills", "vps-production-hardening", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "skills", "frontend-design-engineering", "SKILL.md")))
  assert.ok(fs.existsSync(path.join(configRoot, "skills", "ui-reference-replication", "scripts", "visual-diff.mjs")))
  assert.ok(fs.existsSync(path.join(configRoot, "plugins", "ocm", "index.ts")))
  assert.ok(fs.existsSync(path.join(configRoot, "plugins", "ocm", "lib.ts")))
  assert.ok(fs.existsSync(path.join(configRoot, "plugins", "ocm-security", "index.ts")))
  assert.ok(fs.existsSync(path.join(configRoot, "plugins", "ocm-desktop", "index.ts")))
  assert.ok(fs.existsSync(path.join(configRoot, "plugins", "ocm-re", "index.ts")))
  assert.ok(fs.existsSync(path.join(configRoot, "plugins", "ocm-re", "lib.ts")))
  assert.ok(fs.existsSync(path.join(configRoot, "plugins", "multidive-security", "index.ts")))
  assert.ok(fs.existsSync(path.join(configRoot, "security-engine", "index.mjs")))
  assert.ok(fs.existsSync(path.join(configRoot, ".ocm-manifest.json")))
  const config = readJsonc(path.join(configRoot, "opencode.jsonc"))
  assert.equal(config.model, "opencode-go/deepseek-v4.1-flash")
  assert.equal(config.default_agent, "orchestrator")
  assert.equal(config.experimental.image_generate.model, "google/gemini-3-pro-image")

  const doctorRes = cli(["doctor", "--scope", "global", "--json"], { env })
  assert.equal(doctorRes.status, 0, doctorRes.stdout + doctorRes.stderr)
  assert.equal(JSON.parse(doctorRes.stdout).ok, true)

  const dryUninstall = cli(["uninstall", "--scope", "global", "--dry-run"], { env })
  assert.equal(dryUninstall.status, 0)
  assert.ok(fs.existsSync(path.join(configRoot, "agents", "orchestrator.md")))

  const uninstallRes = cli(["uninstall", "--scope", "global"], { env })
  assert.equal(uninstallRes.status, 0)
  assert.ok(!fs.existsSync(path.join(configRoot, "agents", "orchestrator.md")))
  assert.ok(!fs.existsSync(path.join(configRoot, ".ocm-manifest.json")))
  assert.ok(!fs.existsSync(path.join(configRoot, "opencode.jsonc")))
})

test("CLI reports errors with non-zero exit codes", () => {
  const badCmd = cli(["nope"])
  assert.equal(badCmd.status, 2)
  const badOpt = cli(["install", "--wat"])
  assert.equal(badOpt.status, 2)
  const badPreset = cli(["install", "--scope", "project", "--provider", "nope", "--dir", os.tmpdir()])
  assert.equal(badPreset.status, 1)
  assert.match(badPreset.stderr, /Unknown provider preset/)
})
