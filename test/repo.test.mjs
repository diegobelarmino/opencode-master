import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "jsonc-parser"
import { buildCatalog } from "../src/catalog.mjs"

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

test("agents are native V2 markdown files with expected models and permissions", () => {
  const dir = path.join(root, ".opencode", "agents")
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()
  assert.equal(files.length, 15)
  const expected = [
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
  ].sort()
  assert.deepEqual(
    files.map((f) => f.slice(0, -3)),
    expected,
  )

  for (const file of files) {
    const id = file.slice(0, -3)
    const content = read(path.join(".opencode", "agents", file))
    const fm = frontmatter(content)
    const topKeys = fm
      .split(/\r?\n/)
      .filter((l) => l && !/^\s/.test(l) && l.trim() !== "-")
      .map((l) => l.split(":")[0].trim())
    for (const key of topKeys) {
      assert.ok(["description", "mode", "model", "permissions"].includes(key), `${file}: invalid V2 key ${key}`)
    }
    assert.ok(fm.includes("description:"), `${file}: description missing`)
    assert.match(fm, /^mode: (primary|subagent)$/m)
    if (id === "orchestrator") {
      assert.match(fm, /^mode: primary$/m)
      assert.match(fm, /action: edit\n\s+resource: "\*"\n\s+effect: deny/)
    } else {
      assert.match(fm, /^mode: subagent$/m)
    }
    if (["planner", "architect", "pentester"].includes(id)) {
      assert.match(fm, /^model: opencode-go\/deepseek-v4-pro$/m)
    } else {
      assert.match(fm, /^model: opencode-go\/deepseek-v4\.1-flash$/m)
    }
    for (const forbidden of ["tools:", "permission:", "prompt:", "temperature:", "maxSteps:"]) {
      assert.ok(!new RegExp(`^${forbidden}`, "m").test(fm), `${file}: legacy V1 field ${forbidden}`)
    }
    if (["planner", "architect", "explorer", "code-reviewer", "security-reviewer", "test-runner", "pentester"].includes(id)) {
      assert.match(fm, /action: edit\n\s+resource: "\*"\n\s+effect: deny/, `${id} must be read-only`)
    }
    assert.ok(!/^subtask:/m.test(fm))
  }
  // computer-use must stay on the Computer Use checkpoint model (flash)
  assert.match(frontmatter(read(".opencode/agents/computer-use.md")), /^model: opencode-go\/deepseek-v4\.1-flash$/m)
  // pentester shell commands require approval
  assert.match(frontmatter(read(".opencode/agents/pentester.md")), /action: shell\n\s+resource: "\*"\n\s+effect: ask/)
})

test("commands use V2 fields and reference real agents", () => {
  const agents = new Set(
    fs
      .readdirSync(path.join(root, ".opencode", "agents"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.slice(0, -3)),
  )
  const dir = path.join(root, ".opencode", "commands")
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()
  assert.equal(files.length, 13)
  assert.ok(files.includes("pentest.md"))
  assert.ok(files.includes("computer.md"))
  assert.ok(files.includes("image.md"))
  for (const file of files) {
    const fm = frontmatter(read(path.join(".opencode", "commands", file)))
    assert.match(fm, /^description: .+/m, `${file}: missing description`)
    const agent = fm.match(/^agent: (.+)$/m)?.[1]?.trim()
    assert.ok(agent && agents.has(agent), `${file}: unknown agent ${agent}`)
    assert.ok(!/^subtask:/m.test(fm), `${file}: legacy subtask field`)
    assert.match(fm, /^subagent: (true|false)$/m)
    assert.match(read(path.join(".opencode", "commands", file)), /\$ARGUMENTS/)
  }
})

test("skills have frontmatter and description", () => {
  const catalog = buildCatalog()
  assert.equal(catalog.skills.length, 10)
  for (const skill of catalog.skills) {
    assert.ok(skill.name.length > 0)
    assert.ok(skill.description.length > 30, `${skill.id} needs a descriptive description`)
  }
  assert.ok(catalog.skills.some((s) => s.id === "deepseek-playbook"))
  assert.ok(catalog.skills.some((s) => s.id === "multi-agent-orchestration"))
  assert.ok(catalog.skills.some((s) => s.id === "pentest-workflow"))
  assert.ok(catalog.skills.some((s) => s.id === "computer-use"))
  assert.ok(catalog.skills.some((s) => s.id === "image-generation"))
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

  const pkg = JSON.parse(read("package.json"))
  assert.equal(pkg.name, "opencode-master")
  assert.equal(pkg.version, "0.3.0")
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
