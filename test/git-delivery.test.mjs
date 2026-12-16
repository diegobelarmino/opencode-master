import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

test("orchestrator prompt implements Git-specialist delivery: document, commit and push", () => {
  const orchestrator = read(".opencode/agents/orchestrator.md")
  assert.match(orchestrator, /## Git delivery — act as the Git specialist/)
  assert.match(orchestrator, /git status --short --branch/)
  assert.match(orchestrator, /git remote -v/)
  assert.match(orchestrator, /document/i)
  assert.match(orchestrator, /commit-reviewer/)
  assert.match(orchestrator, /Conventional Commits/)
  assert.match(orchestrator, /git commit -m/)
  assert.match(orchestrator, /git push -u origin <branch>/)
  assert.match(orchestrator, /Never force-push, rewrite shared history/)
  assert.match(orchestrator, /instead of inventing a commit or push|never claim a commit\/push/i)
  assert.match(orchestrator, /delegate the exact Git commands to a writing/)
  assert.ok(!/Do not push, rewrite history, delete branches,/.test(orchestrator))
})

test("project instructions, installed AGENTS block, rules pack and git-workflow skill share the contract", () => {
  const agents = read("AGENTS.md")
  assert.match(agents, /Git specialist delivery/)
  assert.match(agents, /commits\/pushes completed verified work unless the user explicitly opts out/)
  assert.match(agents, /Never force-push, rewrite shared history/)
  assert.ok(!/Do not commit, push, or rewrite history unless the user asks\./.test(agents))

  const constants = read("src/constants.mjs")
  assert.match(constants, /Git specialist delivery: when the project uses Git/)
  assert.match(constants, /commit-reviewer/)
  assert.match(constants, /git push -u origin <branch>/)
  assert.match(constants, /Never force-push/)

  const rule = read("rules/common/git-workflow.md")
  assert.match(rule, /## Orchestrator Git Delivery Contract/)
  assert.match(rule, /documented|Document/i)
  assert.match(rule, /git commit -m|commit-reviewer/)
  assert.match(rule, /git push -u origin <branch>/)

  const skill = read(".opencode/skills/git-workflow/SKILL.md")
  assert.match(skill, /## OCM Git Delivery \(act as Git specialist\)/)
  assert.match(skill, /Document changes as instructed/)
  assert.match(skill, /commit-reviewer/)
  assert.match(skill, /git push -u origin <branch>/)
  assert.match(skill, /never claim an unexecuted commit\/push/i)
})

test("host docs and READMEs cover Claude Code, Cursor, Codex and Antigravity", () => {
  const hostsPt = read("docs/HOSTS.md")
  const hostsEn = read("docs/en/HOSTS.md")
  for (const text of [hostsPt, hostsEn]) {
    assert.match(text, /Claude Code/)
    assert.match(text, /Cursor/)
    assert.match(text, /Codex/)
    assert.match(text, /Antigravity/)
    assert.match(text, /--host claude/)
    assert.match(text, /\.mcp\.json/)
    assert.match(text, /CLAUDE\.md/)
    assert.match(text, /models?\b.*host|host.*models?/i)
  }
  assert.match(read("README.md"), /--host claude/)
  assert.match(read("README.en.md"), /--host claude/)
  assert.match(read("AGENTS.md"), /--host claude\|cursor\|codex\|antigravity/)
})
