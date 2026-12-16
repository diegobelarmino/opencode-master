import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

test("dependency safety policy is present in project instructions and installed AGENTS block", () => {
  const agents = read("AGENTS.md")
  assert.match(agents, /Dependências seguras e atuais \(obrigatório\)/)
  assert.match(agents, /versão estável\s+atual/)
  assert.match(agents, /vulnerabilidade conhecida/)
  assert.match(agents, /ocm_security_deps/)

  const constants = read("src/constants.mjs")
  assert.match(constants, /Dependency safety \(mandatory\)/)
  assert.match(constants, /newest stable version/)
  assert.match(constants, /known vulnerability/)
  assert.match(constants, /ocm_security_deps/)
})

test("every bundled agent enforces the dependency safety gate", () => {
  const agentsDir = path.join(root, ".opencode", "agents")
  const files = fs.readdirSync(agentsDir).filter((name) => name.endsWith(".md"))
  assert.equal(files.length, 92)
  for (const file of files) {
    const text = fs.readFileSync(path.join(agentsDir, file), "utf8")
    assert.match(text, /## Dependency safety gate \(mandatory\)/, file)
    assert.match(text, /known vulnerability/, file)
    assert.match(text, /newest stable version/, file)
    assert.match(text, /ocm_security_deps/, file)
  }
})

test("rules packs and core security/coding skills require safe, current dependencies", () => {
  for (const rel of ["rules/common/security.md", "rules/common/development-workflow.md"]) {
    const text = read(rel)
    assert.match(text, /vulnerabilit/i, rel)
    assert.match(text, /current patched|current patched versions/i, rel)
    assert.match(text, /npm audit|ocm_security_deps/, rel)
  }
  const security = read(".opencode/skills/security-review/SKILL.md")
  assert.match(security, /newest stable version/)
  assert.match(security, /known vulnerability/)
  assert.match(security, /ocm_security_deps/)
  const standards = read(".opencode/skills/coding-standards/SKILL.md")
  assert.match(standards, /newest stable version/)
  assert.match(standards, /known vulnerability/)
  assert.match(standards, /ocm_security_deps/)
})

test("package runtime dependencies stay minimal and audit tooling is pinned", () => {
  const pkg = JSON.parse(read("package.json"))
  assert.deepEqual(Object.keys(pkg.dependencies), ["jsonc-parser"])
  assert.ok(pkg.devDependencies["@opencode/plugin"])
  assert.ok(pkg.overrides && pkg.overrides.tar && pkg.overrides.minimatch)
})

test("legal credits and third-party notices are packaged and referenced", () => {
  const pkg = JSON.parse(read("package.json"))
  for (const file of ["LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.md"]) {
    assert.ok(fs.existsSync(path.join(root, file)), `missing ${file}`)
    assert.ok(pkg.files.includes(file), `${file} must be in npm package files`)
  }
  assert.match(read("NOTICE"), /Affaan Mustafa/)
  assert.match(read("THIRD_PARTY_NOTICES.md"), /Matt Pocock/)
  assert.match(read("THIRD_PARTY_NOTICES.md"), /CC BY-SA 4\.0/)
  assert.match(read(".opencode/skills/context-and-decisions/SKILL.md"), /Matt Pocock/)
  assert.match(read(".opencode/skills/osint-investigation/SKILL.md"), /THE HUNTER/)
  assert.match(read(".opencode/skills/context-and-decisions/SKILL.md"), /references\/source\.md/)
  assert.ok(fs.existsSync(path.join(root, ".opencode/skills/context-and-decisions/LICENSE")))
  assert.ok(fs.existsSync(path.join(root, ".opencode/skills/osint-investigation/LICENSE.txt")))
  assert.ok(fs.existsSync(path.join(root, ".opencode/skills/taste-application/SOURCE.md")))
})
