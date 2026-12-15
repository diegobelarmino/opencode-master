import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "jsonc-parser"
import { buildCatalog } from "../src/catalog.mjs"
import { DEEP_AGENTS } from "../src/constants.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

function frontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  assert.ok(match, "missing frontmatter")
  return match[1]
}

test("root opencode.jsonc is valid V2 config", () => {
  const errors = []
  const data = parse(read("opencode.jsonc"), errors, { allowTrailingComma: true })
  assert.deepEqual(errors, [])
  assert.equal(data.model, "opencode-go/deepseek-v4.1-flash")
  assert.equal(data.default_agent, "orchestrator")
  assert.ok(Array.isArray(data.permissions))
  assert.equal(data.agents, undefined, "agents are markdown files, not inline config")
  assert.equal(data.experimental.todo, true)
  assert.equal(data.experimental.image_generate.model, "google/gemini-3-pro-image")
})

test("agents are native V2 markdown files with expected models and permissions (full ECC catalog)", () => {
  const dir = path.join(root, ".opencode", "agents")
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()
  assert.equal(files.length, 82)
  const coreAgents = [
    "orchestrator",
    "planner",
    "architect",
    "explorer",
    "implementer",
    "tdd-guide",
    "code-reviewer",
    "security-reviewer",
    "build-error-resolver",
    "test-runner",
    "refactor-cleaner",
    "doc-updater",
    "pentester",
    "computer-use",
    "image-designer",
    "cross-reviewer",
    "automation-engineer",
    "media-editor",
  ]
  const ids = new Set(files.map((f) => f.slice(0, -3)))
  for (const id of coreAgents) assert.ok(ids.has(id), `missing core agent ${id}`)
  for (const id of ["go-reviewer", "python-reviewer", "e2e-runner", "database-reviewer", "docs-lookup", "performance-optimizer", "healthcare-reviewer", "spec-miner"]) {
    assert.ok(ids.has(id), `missing ported ECC agent ${id}`)
  }

  for (const file of files) {
    const id = file.slice(0, -3)
    const content = read(path.join(".opencode", "agents", file))
    const fm = frontmatter(content)
    const topKeys = fm
      .split(/\r?\n/)
      .filter((l) => l && !/^\s/.test(l) && l.trim() !== "-")
      .map((l) => l.split(":")[0].trim())
    for (const key of topKeys) {
      assert.ok(["description", "mode", "model", "permissions", "color"].includes(key), `${file}: invalid V2 key ${key}`)
    }
    assert.match(fm, /^description: .+/m, `${file}: description missing`)
    assert.match(fm, /^mode: (primary|subagent)$/m)
    assert.match(fm, /^permissions:/m, `${file}: permissions missing`)
    if (id === "orchestrator") {
      assert.match(fm, /^mode: primary$/m)
      assert.match(fm, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
      assert.match(fm, /resource: go-reviewer\n\s+effect: allow/, "orchestrator must allow ported agents")
      assert.match(fm, /resource: planner\n\s+effect: allow/)
    } else {
      assert.match(fm, /^mode: subagent$/m)
    }
    if (DEEP_AGENTS.has(id)) {
      assert.match(fm, /^model: opencode-go\/deepseek-v4-pro$/m, `${id}: expected deep model`)
    } else {
      assert.match(fm, /^model: opencode-go\/deepseek-v4\.1-flash$/m, `${id}: expected standard model`)
    }
    for (const forbidden of ["tools:", "permission:", "prompt:", "temperature:", "maxSteps:"]) {
      assert.ok(!new RegExp(`^${forbidden}`, "m").test(fm), `${file}: legacy V1 field ${forbidden}`)
    }
    if (["planner", "architect", "explorer", "code-reviewer", "security-reviewer", "test-runner", "pentester", "go-reviewer", "docs-lookup"].includes(id)) {
      assert.match(fm, /action: edit\n\s+resource: "\*"\n\s+effect: deny/, `${id} must be read-only`)
    }
    assert.ok(!/^subtask:/m.test(fm))
  }
  // imported agent permissions derived from ECC tool lists
  const goReviewer = frontmatter(read(".opencode/agents/go-reviewer.md"))
  assert.match(goReviewer, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
  assert.ok(!/action: shell\n\s+resource: "\*"\n\s+effect: deny/.test(goReviewer), "go-reviewer had Bash in ECC")
  const docsLookup = frontmatter(read(".opencode/agents/docs-lookup.md"))
  assert.match(docsLookup, /action: shell\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(docsLookup, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(docsLookup, /action: webfetch\n\s+resource: "\*"\n\s+effect: deny/, "docs-lookup only had Context7 MCP tools in ECC")
  const e2e = frontmatter(read(".opencode/agents/e2e-runner.md"))
  assert.ok(!/action: edit\n\s+resource: "\*"\n\s+effect: deny/.test(e2e), "e2e-runner writes tests in ECC")
  assert.match(e2e, /action: subagent\n\s+resource: "\*"\n\s+effect: deny/)
  // computer-use must stay on the Computer Use checkpoint model (flash)
  assert.match(frontmatter(read(".opencode/agents/computer-use.md")), /^model: opencode-go\/deepseek-v4\.1-flash$/m)
  // pentester shell commands require approval
  assert.match(frontmatter(read(".opencode/agents/pentester.md")), /action: shell\n\s+resource: "\*"\n\s+effect: ask/)
  // imported agents include OCM execution rules
  assert.match(read(".opencode/agents/go-reviewer.md"), /OCM execution rules/)
  // cross-reviewer is read-only and pointable to another provider
  const crossReviewer = frontmatter(read(".opencode/agents/cross-reviewer.md"))
  assert.match(crossReviewer, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(crossReviewer, /action: shell\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(frontmatter(read(".opencode/agents/orchestrator.md")), /resource: cross-reviewer\n\s+effect: allow/)
})

test("commands use V2 fields and reference real agents (full ECC catalog)", () => {
  const agents = new Set(
    fs
      .readdirSync(path.join(root, ".opencode", "agents"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.slice(0, -3)),
  )
  const builtinAgents = new Set(["build", "plan", "general", "explore"])
  const coreCommands = [
    "orchestrate",
    "plan",
    "implement",
    "tdd",
    "code-review",
    "security",
    "verify",
    "build-fix",
    "refactor-clean",
    "update-docs",
    "pentest",
    "computer",
    "image",
    "n8n",
    "media",
  ]
  const dir = path.join(root, ".opencode", "commands")
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()
  assert.equal(files.length, 109)
  const ids = new Set(files.map((f) => f.slice(0, -3)))
  for (const id of [...coreCommands, "security-scan", "go-review", "evolve", "plan-canvas", "prp-plan", "multi-plan"]) {
    assert.ok(ids.has(id), `missing command ${id}`)
  }
  for (const file of files) {
    const id = file.slice(0, -3)
    const content = read(path.join(".opencode", "commands", file))
    const fm = frontmatter(content)
    const topKeys = fm
      .split(/\r?\n/)
      .filter((l) => l && !/^\s/.test(l) && l.trim() !== "-")
      .map((l) => l.split(":")[0].trim())
    for (const key of topKeys) {
      assert.ok(["description", "agent", "subagent"].includes(key), `${file}: invalid V2 command key ${key}`)
    }
    assert.match(fm, /^description: .+/m, `${file}: missing description`)
    const agent = fm.match(/^agent: (.+)$/m)?.[1]?.trim()
    if (agent) assert.ok(agents.has(agent) || builtinAgents.has(agent), `${file}: unknown agent ${agent}`)
    for (const forbidden of ["subtask:", "model:", "argument-hint:", "allowed-tools:", "disable-model-invocation:"]) {
      assert.ok(!new RegExp(`^${forbidden}`, "m").test(fm), `${file}: legacy/unwanted field ${forbidden}`)
    }
    if (coreCommands.includes(id)) {
      assert.ok(agent && agents.has(agent), `${file}: core command must reference an OCM agent`)
      assert.match(fm, /^subagent: (true|false)$/m)
      assert.match(content, /\$ARGUMENTS/)
    }
    if (/^subagent:/m.test(fm)) assert.match(fm, /^subagent: (true|false)$/m)
    assert.ok(!/\/ecc:/.test(content), `${file}: legacy /ecc: command references should be normalized`)
  }
  const securityScan = frontmatter(read(".opencode/commands/security-scan.md"))
  assert.match(securityScan, /^agent: security-reviewer$/m)
  assert.match(securityScan, /^subagent: true$/m)
  assert.ok(files.includes("pentest.md"))
  assert.ok(files.includes("computer.md"))
  assert.ok(files.includes("image.md"))
  for (const multi of ["multi-plan", "multi-execute", "multi-backend", "multi-frontend", "multi-workflow"]) {
    const body = read(`.opencode/commands/${multi}.md`)
    assert.ok(!body.includes("codeagent-wrapper"), `${multi} must not depend on ccg-workflow`)
    assert.ok(!/ccg-workflow runtime is \\*not\\*/i.test(body), `${multi} still mentions external runtime prerequisite`)
    assert.match(body, /cross-reviewer/, `${multi} should use native cross-reviewer`)
  }
  const astra = read(".opencode/commands/astra-review.md")
  assert.match(astra, /cross-reviewer/)
  assert.ok(!/codex login/i.test(astra), "astra-review must not depend on Codex CLI login")
  assert.match(astra, /^agent: orchestrator$/m)
})

test("skills have frontmatter and description (full ECC catalog)", () => {
  const catalog = buildCatalog()
  assert.equal(catalog.skills.length, 336)
  const ids = new Set(catalog.skills.map((s) => s.id))
  for (const id of [
    "deepseek-playbook",
    "multi-agent-orchestration",
    "pentest-workflow",
    "computer-use",
    "image-generation",
    "n8n-automation",
    "media-editing",
    "secrets-vault",
    "accessibility",
    "benchmark-optimization-loop",
    "fal-ai-media",
    "continuous-learning-v2",
    "backend-patterns",
  ]) {
    assert.ok(ids.has(id), `missing skill ${id}`)
  }
  for (const skill of catalog.skills) {
    assert.ok(skill.name.length > 0, `${skill.id} missing name`)
    assert.ok(skill.description.length > 10, `${skill.id} needs a descriptive description`)
    assert.ok(!skill.description.startsWith(">-") && !skill.description.startsWith("|"), `${skill.id}: block scalar not parsed`)
  }
  const nuanced = catalog.skills.find((s) => s.id === "benchmark-optimization-loop")
  assert.ok(nuanced.description.startsWith("Turn a user's improvement goal"), "folded description should be parsed")
  // imported skill support files were copied
  const skillFiles = fs.readdirSync(path.join(root, ".opencode", "skills"), { recursive: true })
  assert.ok(skillFiles.length > 600, "expected ECC skill supporting files to be copied")
  // context budget: imported ECC skills are hidden from auto-invoke by default; OCM core skills stay visible
  const imported = read(".opencode/skills/accessibility/SKILL.md")
  assert.match(imported, /metadata:\n  opencode\/autoinvoke: false/)
  const core = read(".opencode/skills/tdd-workflow/SKILL.md")
  assert.ok(!/opencode\/autoinvoke:\s*false/.test(core), "OCM core skills must stay visible by default")
})

test("ECC rules packs are included for optional install", () => {
  const rulesDir = path.join(root, "rules")
  assert.ok(fs.existsSync(rulesDir))
  const packs = fs.readdirSync(rulesDir, { withFileTypes: true }).filter((e) => e.isDirectory())
  assert.equal(packs.length, 22)
  assert.ok(fs.existsSync(path.join(rulesDir, "common", "coding-style.md")))
  assert.ok(fs.existsSync(path.join(rulesDir, "typescript")))
})

test("plugins, package metadata and examples are consistent", () => {
  const plugin = read(".opencode/plugins/ocm/index.ts")
  assert.match(plugin, /Plugin\.define\(\{/)
  assert.match(plugin, /id: "ocm\.opencode-master"/)
  assert.match(plugin, /name: "ocm_git_summary"/)

  const security = read(".opencode/plugins/ocm-security/index.ts")
  assert.match(security, /id: "ocm\.security"/)
  for (const tool of [
    "ocm_security_audit",
    "ocm_security_secrets",
    "ocm_security_deps",
    "ocm_security_headers",
    "ocm_pentest_recon",
    "ocm_security_tools",
    "ocm_security_agent_config",
  ]) {
    assert.ok(security.includes(`name: "${tool}"`), `missing security tool ${tool}`)
  }
  assert.ok(fs.existsSync(path.join(root, ".opencode/plugins/ocm-security/lib.ts")))

  const desktop = read(".opencode/plugins/ocm-desktop/index.ts")
  assert.match(desktop, /id: "ocm\.desktop"/)
  for (const tool of [
    "ocm_desktop_info",
    "ocm_desktop_windows",
    "ocm_desktop_screenshot",
    "ocm_desktop_open",
    "ocm_desktop_click",
    "ocm_desktop_type",
    "ocm_desktop_key",
    "ocm_desktop_focus",
    "ocm_desktop_clipboard_get",
    "ocm_desktop_clipboard_set",
  ]) {
    assert.ok(desktop.includes(`name: "${tool}"`), `missing desktop tool ${tool}`)
  }
  assert.ok(fs.existsSync(path.join(root, ".opencode/plugins/ocm-desktop/lib.ts")))

  const hooks = read(".opencode/plugins/ocm-hooks/index.ts")
  assert.match(hooks, /id: "ocm\.hooks"/)
  assert.match(read(".opencode/plugins/ocm-hooks/lib.ts"), /pre:shell:destructive-guard/)
  assert.ok(fs.existsSync(path.join(root, ".opencode/plugins/ocm-hooks/lib.ts")))

  const pkg = JSON.parse(read("package.json"))
  assert.equal(pkg.name, "opencode-master")
  assert.equal(pkg.version, "0.8.0")
  assert.equal(pkg.bin.ocm, "./bin/ocm.mjs")
  assert.equal(pkg.exports["."], "./.opencode/plugins/ocm/index.ts")
  assert.ok(fs.existsSync(path.join(root, "bin", "ocm.mjs")))
  assert.ok(fs.existsSync(path.join(root, "LICENSE")))
  assert.match(read("LICENSE"), /Affaan Mustafa/)

  for (const file of fs.readdirSync(path.join(root, "examples"))) {
    if (!file.endsWith(".jsonc")) continue
    const errors = []
    parse(read(path.join("examples", file)), errors, { allowTrailingComma: true })
    assert.deepEqual(errors, [], `${file} has JSONC errors`)
  }
})
