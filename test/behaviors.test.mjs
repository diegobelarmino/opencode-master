import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { parse } from "jsonc-parser"
import { install, loadManifest, uninstall } from "../src/install.mjs"
import { resolveScope } from "../src/paths.mjs"
import { doctor } from "../src/doctor.mjs"
import { desiredSkillHidden, isSkillHidden, setSkillVisibility } from "../src/skills.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-beh-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function cli(args, { cwd } = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd || root,
    env: { ...process.env, NO_COLOR: "1" },
    encoding: "utf8",
  })
}

test("setSkillVisibility toggles metadata.opencode/autoinvoke cleanly", () => {
  const visible = `---\nname: "demo"\ndescription: "Demo skill"\n---\n\n# Demo\n`
  const hidden = setSkillVisibility(visible, true)
  assert.equal(hidden.changed, true)
  assert.match(hidden.text, /metadata:\n  opencode\/autoinvoke: false/)
  assert.equal(isSkillHidden(hidden.text), true)
  const again = setSkillVisibility(hidden.text, true)
  assert.equal(again.changed, false)
  const shown = setSkillVisibility(hidden.text, false)
  assert.equal(shown.changed, true)
  assert.equal(isSkillHidden(shown.text), false)
  assert.ok(!shown.text.includes("metadata:"), "empty metadata block should be removed")
  assert.match(shown.text, /# Demo/)
  assert.equal(desiredSkillHidden("accessibility", "core"), true)
  assert.equal(desiredSkillHidden("tdd-workflow", "core"), false)
  assert.equal(desiredSkillHidden("reverse-engineering-workflow", "core"), false)
  assert.equal(desiredSkillHidden("leanrea", "core"), false)
  assert.equal(desiredSkillHidden("frontend-design-engineering", "core"), false)
  assert.equal(desiredSkillHidden("ui-reference-replication", "core"), false)
  assert.equal(desiredSkillHidden("responsive-and-adaptive-design", "core"), false)
  assert.equal(desiredSkillHidden("multidive-security-engine", "core"), false)
  assert.equal(desiredSkillHidden("security-audit-scope-guard", "core"), false)
  assert.equal(desiredSkillHidden("security-traffic-evidence", "core"), false)
  assert.equal(desiredSkillHidden("vps-production-hardening", "core"), false)
  assert.equal(desiredSkillHidden("vps-provisioning", "core"), false)
  assert.equal(desiredSkillHidden("vps-reverse-proxy-tls", "core"), false)
  assert.equal(desiredSkillHidden("vps-process-and-containers", "core"), false)
  assert.equal(desiredSkillHidden("vps-operations-backup-monitoring", "core"), false)
  assert.equal(desiredSkillHidden("ui-visual-craft", "core"), true)
  assert.equal(desiredSkillHidden("image-generation", "minimal"), true)
  assert.equal(desiredSkillHidden("tdd-workflow", "minimal"), false)
  assert.equal(desiredSkillHidden("accessibility", "full"), false)
})

test("rules packs add/remove are managed in AGENTS.md and uninstall cleans them", (t) => {
  const project = tempDir(t)
  const installRes = cli(["install", "--scope", "project", "--dir", project])
  assert.equal(installRes.status, 0, installRes.stderr)

  const list = cli(["rules", "list", "--scope", "project", "--dir", project, "--json"])
  assert.equal(list.status, 0, list.stderr)
  const packs = JSON.parse(list.stdout)
  assert.equal(packs.length, 22)
  assert.ok(packs.some((p) => p.id === "common" && p.files > 0 && p.installed === false))
  assert.ok(packs.some((p) => p.id === "typescript"))

  const add = cli(["rules", "add", "common,typescript", "--scope", "project", "--dir", project])
  assert.equal(add.status, 0, add.stderr)
  let agentsMd = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")
  assert.match(agentsMd, /<!-- OCM:RULES:common:START -->/)
  assert.match(agentsMd, /## OCM Rules Pack: common/)
  assert.match(agentsMd, /## OCM Rules Pack: typescript/)
  assert.match(agentsMd, /<!-- OCM:START -->/, "core OCM instructions block must be preserved")
  let scopeInfo = resolveScope("project", project)
  let manifest = loadManifest(scopeInfo.manifestFile)
  assert.deepEqual(manifest.rules.packs, ["common", "typescript"])

  const again = cli(["rules", "add", "common", "--scope", "project", "--dir", project])
  assert.equal(again.status, 0)
  assert.match(again.stdout, /unchanged/)
  const afterAgain = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")
  const occurrences = afterAgain.match(/<!-- OCM:RULES:common:START -->/g) || []
  assert.equal(occurrences.length, 1, "re-adding must not duplicate rules")

  const remove = cli(["rules", "remove", "common", "--scope", "project", "--dir", project])
  assert.equal(remove.status, 0, remove.stderr)
  agentsMd = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")
  assert.ok(!agentsMd.includes("OCM:RULES:common:START"))
  assert.match(agentsMd, /OCM:RULES:typescript:START/)
  assert.match(agentsMd, /<!-- OCM:START -->/)
  manifest = loadManifest(scopeInfo.manifestFile)
  assert.deepEqual(manifest.rules.packs, ["typescript"])

  const bad = cli(["rules", "add", "nope", "--scope", "project", "--dir", project])
  assert.equal(bad.status, 1)

  const un = cli(["uninstall", "--scope", "project", "--dir", project])
  assert.equal(un.status, 0, un.stderr)
  assert.ok(!fs.existsSync(path.join(project, "AGENTS.md")), "only managed blocks remained; file should be removed")
  assert.ok(!fs.existsSync(path.join(project, "opencode.jsonc")))
})

test("skills profiles control auto-advertised skills and keep manifest hashes valid", (t) => {
  const project = tempDir(t)
  const installRes = cli(["install", "--scope", "project", "--dir", project])
  assert.equal(installRes.status, 0, installRes.stderr)

  const scopeInfo = resolveScope("project", project)
  const manifest = loadManifest(scopeInfo.manifestFile)
  assert.equal(manifest.skillsProfile, "core")
  // Extended skills are hidden by default; OCM core skills are visible.
  const hiddenSkill = fs.readFileSync(path.join(project, ".opencode", "skills", "accessibility", "SKILL.md"), "utf8")
  assert.equal(isSkillHidden(hiddenSkill), true)
  const coreSkill = fs.readFileSync(path.join(project, ".opencode", "skills", "tdd-workflow", "SKILL.md"), "utf8")
  assert.equal(isSkillHidden(coreSkill), false)

  let list = cli(["skills", "list", "--scope", "project", "--dir", project, "--json"])
  assert.equal(list.status, 0, list.stderr)
  let rows = JSON.parse(list.stdout)
  assert.equal(rows.length, 386)
  assert.equal(rows.filter((r) => r.hidden).length, 349)
  assert.equal(rows.filter((r) => !r.hidden).length, 37)

  const minimal = cli(["skills", "profile", "minimal", "--scope", "project", "--dir", project])
  assert.equal(minimal.status, 0, minimal.stderr)
  list = cli(["skills", "list", "--scope", "project", "--dir", project, "--json"])
  rows = JSON.parse(list.stdout)
  assert.equal(rows.filter((r) => !r.hidden).length, 4)
  assert.deepEqual(
    rows.filter((r) => !r.hidden).map((r) => r.id).sort(),
    ["coding-standards", "deepseek-playbook", "security-review", "tdd-workflow"],
  )
  assert.equal(doctor({ scope: "project", dir: project }).ok, true, "manifest hashes must stay valid after profile change")

  const enable = cli(["skills", "enable", "accessibility", "image-generation", "--scope", "project", "--dir", project])
  assert.equal(enable.status, 0, enable.stderr)
  list = cli(["skills", "list", "--scope", "project", "--dir", project, "--json"])
  rows = JSON.parse(list.stdout)
  assert.equal(rows.find((r) => r.id === "accessibility").hidden, false)
  assert.equal(rows.find((r) => r.id === "image-generation").hidden, false)

  const full = cli(["skills", "profile", "full", "--scope", "project", "--dir", project])
  assert.equal(full.status, 0, full.stderr)
  list = cli(["skills", "list", "--scope", "project", "--dir", project, "--json"])
  rows = JSON.parse(list.stdout)
  assert.equal(rows.filter((r) => r.hidden).length, 0)

  const disable = cli(["skills", "disable", "tdd-workflow", "--scope", "project", "--dir", project])
  assert.equal(disable.status, 0, disable.stderr)
  list = cli(["skills", "list", "--scope", "project", "--dir", project, "--json"])
  rows = JSON.parse(list.stdout)
  assert.equal(rows.find((r) => r.id === "tdd-workflow").hidden, true)
  assert.equal(doctor({ scope: "project", dir: project }).ok, true)

  const bad = cli(["skills", "profile", "nope", "--scope", "project", "--dir", project])
  assert.equal(bad.status, 2)

  const dry = cli(["skills", "profile", "core", "--dry-run", "--scope", "project", "--dir", project])
  assert.equal(dry.status, 0)
  assert.equal(dry.stdout.includes("Dry run"), true)

  const un = cli(["uninstall", "--scope", "project", "--dir", project])
  assert.equal(un.status, 0, un.stderr)
  assert.ok(!fs.existsSync(path.join(project, ".opencode", ".ocm-manifest.json")))
})

test("install output is compact by default and lists every file with --verbose", (t) => {
  const project = tempDir(t)
  const compact = cli(["install", "--scope", "project", "--dir", project])
  assert.equal(compact.status, 0, compact.stderr)
  assert.match(compact.stdout, /OCM install/)
  assert.match(compact.stdout, /Summary:/)
  assert.match(compact.stdout, /Run with --verbose to list every file\./)
  assert.match(compact.stdout, /config \(/)
  assert.match(compact.stdout, /AGENTS\.md/)
  assert.match(compact.stdout, /Next steps/)
  assert.doesNotMatch(compact.stdout, /agents\/orchestrator\.md/)
  assert.doesNotMatch(compact.stdout, /skills\/deepseek-playbook\/SKILL\.md/)

  const verbose = cli(["install", "--scope", "project", "--dir", project, "--verbose"])
  assert.equal(verbose.status, 0, verbose.stderr)
  assert.match(verbose.stdout, /agents\/orchestrator\.md/)
  assert.match(verbose.stdout, /Summary:/)
  assert.doesNotMatch(verbose.stdout, /Run with --verbose to list every file\./)
})

test("install --dry-run stays compact and keeps the dry-run notice", (t) => {
  const project = tempDir(t)
  const dry = cli(["install", "--scope", "project", "--dir", project, "--dry-run"])
  assert.equal(dry.status, 0, dry.stderr)
  assert.match(dry.stdout, /Dry run/)
  assert.match(dry.stdout, /Run with --verbose to list every file\./)
  assert.ok(!fs.existsSync(path.join(project, ".opencode")))
})

test("setup --yes prints a quick doctor summary and skips it on --dry-run", (t) => {
  const project = tempDir(t)
  const setupRes = cli(["setup", "--yes", "--scope", "project", "--dir", project])
  assert.equal(setupRes.status, 0, setupRes.stderr)
  assert.match(setupRes.stdout, /OCM install/)
  assert.match(setupRes.stdout, /Quick check: \d+ ok, \d+ warnings?, \d+ issues? — run `ocm doctor` for details\./)
  assert.match(setupRes.stdout, /Run with --verbose to list every file\./)

  const dryProject = tempDir(t)
  const dry = cli(["setup", "--yes", "--scope", "project", "--dir", dryProject, "--dry-run"])
  assert.equal(dry.status, 0, dry.stderr)
  assert.match(dry.stdout, /Dry run/)
  assert.doesNotMatch(dry.stdout, /Quick check:/)
})

test("install --skills-profile is honored and preserved", (t) => {
  const project = tempDir(t)
  const res = cli(["install", "--scope", "project", "--dir", project, "--skills-profile", "full"])
  assert.equal(res.status, 0, res.stderr)
  const scopeInfo = resolveScope("project", project)
  const manifest = loadManifest(scopeInfo.manifestFile)
  assert.equal(manifest.skillsProfile, "full")
  const skill = fs.readFileSync(path.join(project, ".opencode", "skills", "accessibility", "SKILL.md"), "utf8")
  assert.equal(isSkillHidden(skill), false)
  const bad = cli(["install", "--scope", "project", "--dir", project, "--skills-profile", "bogus"])
  assert.equal(bad.status, 1)
})
