import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

test("orchestrator and skills avoid subagents for trivial work and keep routing cost-aware", () => {
  const orchestrator = read(".opencode/agents/orchestrator.md")
  assert.match(orchestrator, /## Cost-aware delegation/)
  assert.match(orchestrator, /Answer directly first/)
  assert.match(orchestrator, /Greeting, thanks, yes\/no, wording, trivial math/)
  assert.match(orchestrator, /Trivial one-line edit\/typo\/docs\/config tweak/)
  assert.match(orchestrator, /Single flash writer/)
  assert.match(orchestrator, /Prefer flash unless depth is needed/)
  assert.match(orchestrator, /Scale review to risk/)
  assert.match(orchestrator, /Do not over-delegate/)
  assert.match(orchestrator, /ocm sessions stats/)

  const contextBudget = read(".opencode/skills/context-budget/SKILL.md")
  assert.match(contextBudget, /## Triage before spawning/)
  assert.match(contextBudget, /No tool/)
  assert.match(contextBudget, /Direct read-only tools in this session/)
  assert.match(contextBudget, /never spawn an agent/i)
  assert.match(contextBudget, /single-file lookup/)
  assert.match(contextBudget, /do not spawn\s+agents for trivial questions/)

  const orchestration = read(".opencode/skills/multi-agent-orchestration/SKILL.md")
  assert.match(orchestration, /## Right-size delegation \(token discipline\)/)
  assert.match(orchestration, /One flash specialist by default/)
  assert.match(orchestration, /Deep `pro` roles only when needed/)
  assert.match(orchestration, /Review proportional to risk/)
  assert.match(orchestration, /ocm sessions stats/)

  const playbook = read(".opencode/skills/deepseek-playbook/SKILL.md")
  assert.match(playbook, /each subagent pays its own prompt\/tool tokens/)
  assert.match(playbook, /do not spawn a subagent for a\s+greeting/i)

  for (const command of [".opencode/commands/orchestrate.md", ".opencode/commands/ocm.md"]) {
    const text = read(command)
    assert.match(text, /greetings, quick lookups/)
    assert.match(text, /never\s+create planner\/explorer\/reviewer fan-out/)
    assert.match(text, /Prefer flash specialists/)
    assert.match(text, /\$ARGUMENTS/)
  }

  const constants = read("src/constants.mjs")
  assert.match(constants, /do not spawn subagents for trivial/)
  assert.match(constants, /ocm sessions stats/)

  const agents = read("AGENTS.md")
  assert.match(agents, /do not spawn subagents for trivial tasks/i)
  assert.match(agents, /ocm sessions stats/)
})
