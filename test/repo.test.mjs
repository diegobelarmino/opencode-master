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

test("agents are native V2 markdown files with expected models and permissions (full OCM catalog)", () => {
  const dir = path.join(root, ".opencode", "agents")
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()
  assert.equal(files.length, 92)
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
    "reverse-engineer",
    "malware-analyst",
    "security-planner",
    "security-recon-worker",
    "security-code-worker",
    "security-web-worker",
    "security-validator",
    "security-judge",
    "frontend-designer",
    "vps-engineer",
  ]
  const ids = new Set(files.map((f) => f.slice(0, -3)))
  for (const id of coreAgents) assert.ok(ids.has(id), `missing core agent ${id}`)
  for (const id of ["go-reviewer", "python-reviewer", "e2e-runner", "database-reviewer", "docs-lookup", "performance-optimizer", "healthcare-reviewer", "spec-miner"]) {
    assert.ok(ids.has(id), `missing bundled OCM agent ${id}`)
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
      for (const allowed of ["frontend-designer", "vps-engineer", "security-planner", "security-recon-worker", "security-code-worker", "security-web-worker", "security-validator", "security-judge"]) {
        assert.match(fm, new RegExp(`resource: ${allowed}\\n\\s+effect: allow`), `orchestrator must allow ${allowed}`)
      }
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
    if (["planner", "architect", "explorer", "code-reviewer", "security-reviewer", "test-runner", "pentester", "go-reviewer", "docs-lookup", "reverse-engineer", "malware-analyst", "security-planner", "security-recon-worker", "security-code-worker", "security-web-worker", "security-validator", "security-judge"].includes(id)) {
      assert.match(fm, /action: edit\n\s+resource: "\*"\n\s+effect: deny/, `${id} must be read-only`)
    }
    assert.ok(!/^subtask:/m.test(fm))
  }
  // agent permissions follow the OCM catalog defaults
  const goReviewer = frontmatter(read(".opencode/agents/go-reviewer.md"))
  assert.match(goReviewer, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
  assert.ok(!/action: shell\n\s+resource: "\*"\n\s+effect: deny/.test(goReviewer), "go-reviewer must deny shell")
  const docsLookup = frontmatter(read(".opencode/agents/docs-lookup.md"))
  assert.match(docsLookup, /action: shell\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(docsLookup, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(docsLookup, /action: webfetch\n\s+resource: "\*"\n\s+effect: deny/, "docs-lookup denies web fetch")
  const e2e = frontmatter(read(".opencode/agents/e2e-runner.md"))
  assert.ok(!/action: edit\n\s+resource: "\*"\n\s+effect: deny/.test(e2e), "e2e-runner writes tests")
  assert.match(e2e, /action: subagent\n\s+resource: "\*"\n\s+effect: deny/)
  // computer-use must stay on the Computer Use checkpoint model (flash)
  assert.match(frontmatter(read(".opencode/agents/computer-use.md")), /^model: opencode-go\/deepseek-v4\.1-flash$/m)
  // pentester, reverse-engineering/malware, VPS and security workers shell commands require approval
  for (const id of ["pentester", "reverse-engineer", "malware-analyst", "vps-engineer", "security-recon-worker", "security-code-worker", "security-web-worker", "security-validator"]) {
    assert.match(
      frontmatter(read(`.opencode/agents/${id}.md`)),
      /action: shell\n\s+resource: "\*"\n\s+effect: ask/,
      `${id} shell commands must require approval`,
    )
  }
  // security planner and judge never run shell; frontend-designer denies subagents
  for (const id of ["security-planner", "security-judge"]) {
    assert.match(
      frontmatter(read(`.opencode/agents/${id}.md`)),
      /action: shell\n\s+resource: "\*"\n\s+effect: deny/,
      `${id} shell must be denied`,
    )
  }
  assert.match(frontmatter(read(".opencode/agents/frontend-designer.md")), /action: subagent\n\s+resource: "\*"\n\s+effect: deny/)
  // imported agents include OCM execution rules
  assert.match(read(".opencode/agents/go-reviewer.md"), /OCM execution rules/)
  // cross-reviewer is read-only and pointable to another provider
  const crossReviewer = frontmatter(read(".opencode/agents/cross-reviewer.md"))
  assert.match(crossReviewer, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(crossReviewer, /action: shell\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(frontmatter(read(".opencode/agents/orchestrator.md")), /resource: cross-reviewer\n\s+effect: allow/)
})

test("commands use V2 fields and reference real agents (full OCM catalog)", () => {
  const agents = new Set(
    fs
      .readdirSync(path.join(root, ".opencode", "agents"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.slice(0, -3)),
  )
  const builtinAgents = new Set(["build", "plan", "general", "explore"])
  const coreCommands = [
    "orchestrate",
    "ocm",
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
    "reverse",
    "re-static",
    "re-dynamic",
    "re-mobile",
    "re-managed",
    "re-firmware",
    "re-malware",
    "re-protocol",
    "re-patch",
    "re-report",
    "security-audit",
    "frontend",
    "vps",
  ]
  const dir = path.join(root, ".opencode", "commands")
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()
  assert.equal(files.length, 123)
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
  const ocmAlias = frontmatter(read(".opencode/commands/ocm.md"))
  assert.match(ocmAlias, /^agent: orchestrator$/m)
  assert.match(ocmAlias, /^subagent: false$/m)
  assert.match(ocmAlias, /alias for \/orchestrate/i)
})

test("skills have frontmatter and description (full OCM catalog)", () => {
  const catalog = buildCatalog()
  assert.equal(catalog.skills.length, 386)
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
    "leanrea",
    "reverse-engineering-workflow",
    "reverse-engineering-toolchain",
    "binary-static-analysis",
    "binary-dynamic-analysis",
    "binary-format-reconstruction",
    "binary-patching-reimplementation",
    "mobile-reverse-engineering",
    "managed-and-bytecode-re",
    "firmware-reverse-engineering",
    "malware-analysis",
    "protocol-reverse-engineering",
    "crypto-obfuscation-identification",
    "frontend-design-engineering",
    "ui-reference-replication",
    "responsive-and-adaptive-design",
    "ui-visual-craft",
    "web-motion-implementation",
    "ios-interface-craft",
    "android-interface-craft",
    "react-native-expo-ui",
    "flutter-ui-craft",
    "shadcn-ui",
    "tailwind-css",
    "playwright-visual-qa",
    "multidive-security-engine",
    "security-audit-scope-guard",
    "security-traffic-evidence",
    "vps-production-hardening",
    "vps-provisioning",
    "vps-reverse-proxy-tls",
    "vps-process-and-containers",
    "vps-operations-backup-monitoring",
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
  assert.ok(skillFiles.length > 600, "expected bundled skill supporting files")
  // context budget: extended skills are hidden from auto-invoke by default; OCM core skills stay visible
  const imported = read(".opencode/skills/accessibility/SKILL.md")
  assert.match(imported, /metadata:\n  opencode\/autoinvoke: false/)
  const core = read(".opencode/skills/tdd-workflow/SKILL.md")
  assert.ok(!/opencode\/autoinvoke:\s*false/.test(core), "OCM core skills must stay visible by default")
})

test("OCM rules packs are included for optional install", () => {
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
  assert.match(plugin, /name: "ocm_command"/)
  assert.ok(fs.existsSync(path.join(root, ".opencode/plugins/ocm/lib.ts")))

  const rePlugin = read(".opencode/plugins/ocm-re/index.ts")
  assert.match(rePlugin, /id: "ocm\.re"/)
  for (const tool of ["ocm_re_triage", "ocm_re_workspace", "ocm_re_tools"]) {
    assert.ok(rePlugin.includes(`name: "${tool}"`), `missing reverse-engineering tool ${tool}`)
  }
  assert.ok(fs.existsSync(path.join(root, ".opencode/plugins/ocm-re/lib.ts")))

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

  const multidive = read(".opencode/plugins/multidive-security/index.ts")
  assert.match(multidive, /id: "multidive\.security"/)
  assert.ok(multidive.includes('name: "ocm_security_call"'), "missing MultiDive security tool ocm_security_call")
  assert.match(multidive, /security\.approveAction/)
  assert.match(multidive, /human-only/i)
  assert.match(multidive, /AGENT_ALLOWED_OPERATIONS/)
  assert.ok(!multidive.includes("ocm_security_approve"), "plugin must not expose an approval tool")
  assert.ok(fs.existsSync(path.join(root, "src", "security-cli.mjs")))
  assert.ok(fs.existsSync(path.join(root, "security-engine", "index.mjs")))
  assert.ok(fs.existsSync(path.join(root, "security-engine", "orchestrator", "engine.mjs")))
  assert.ok(fs.existsSync(path.join(root, "security-engine", "orchestrator", "operations.mjs")))
  assert.ok(fs.existsSync(path.join(root, "security-engine", "store.mjs")))

  const pkg = JSON.parse(read("package.json"))
  assert.equal(pkg.name, "opencode-master")
  assert.equal(pkg.version, "0.11.10")
  assert.equal(pkg.bin.ocm, "bin/ocm.mjs")
  assert.equal(pkg.exports["."], "./.opencode/plugins/ocm/index.ts")
  assert.ok(fs.existsSync(path.join(root, "bin", "ocm.mjs")))
  assert.ok(fs.existsSync(path.join(root, "LICENSE")))
  assert.match(read("LICENSE"), /Diego Belarmino/)
  assert.match(read("NOTICE"), /OpenCode Master/)

  for (const file of fs.readdirSync(path.join(root, "examples"))) {
    if (!file.endsWith(".jsonc")) continue
    const errors = []
    parse(read(path.join("examples", file)), errors, { allowTrailingComma: true })
    assert.deepEqual(errors, [], `${file} has JSONC errors`)
  }
})
