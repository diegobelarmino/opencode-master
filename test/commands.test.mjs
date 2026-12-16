import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  canInvokeSlashCommand,
  deniesEditFromFrontmatter,
  evaluateCommandRequest,
  formatCommandCatalog,
  formatCommandQueued,
  MAX_COMMAND_ARGUMENTS,
  normalizeCommandName,
  parseCommandAgent,
  resolveCommandName,
} from "../.opencode/plugins/ocm/lib.ts"
import { detectTool, isPathInsideDirectory, parseTrustedWhereOutput } from "../src/tools.mjs"

const root = fileURLToPath(new URL("..", import.meta.url))

function tempDir(t, prefix = "ocm-commands-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test("normalizeCommandName strips leading slashes, lowercases and rejects invalid names", () => {
  assert.equal(normalizeCommandName("plan"), "plan")
  assert.equal(normalizeCommandName("/plan"), "plan")
  assert.equal(normalizeCommandName("  /Plan  "), "plan")
  assert.equal(normalizeCommandName("//orchestrate"), "orchestrate")
  assert.equal(normalizeCommandName("/code-review_2"), "code-review_2")
  assert.equal(normalizeCommandName(""), null)
  assert.equal(normalizeCommandName("   "), null)
  assert.equal(normalizeCommandName("/"), null)
  assert.equal(normalizeCommandName("///"), null)
  assert.equal(normalizeCommandName("bad command"), null)
  assert.equal(normalizeCommandName("/plan!"), null)
  assert.equal(normalizeCommandName("-plan"), null)
  assert.equal(normalizeCommandName(null), null)
  assert.equal(normalizeCommandName(undefined), null)
  assert.equal(normalizeCommandName(42), null)
})

test("resolveCommandName finds exact normalized matches only", () => {
  const commands = [
    { name: "plan", description: "Plan work" },
    { name: "orchestrate", description: "Orchestrate" },
    { name: "code-review", description: "" },
  ]
  assert.equal(resolveCommandName("/plan", commands), "plan")
  assert.equal(resolveCommandName("PLAN", commands), "plan")
  assert.equal(resolveCommandName("/code-review", commands), "code-review")
  assert.equal(resolveCommandName("planx", commands), null)
  assert.equal(resolveCommandName("/", commands), null)
  assert.equal(resolveCommandName("", commands), null)
  assert.equal(resolveCommandName("/missing", []), null)
})

test("formatCommandCatalog sorts rows and shows count/header", () => {
  const output = formatCommandCatalog([
    { name: "zeta" },
    { name: "alpha", description: "Do alpha" },
    { name: "middle", description: "  Middle command  " },
  ])
  const lines = output.split("\n")
  assert.ok(lines[0].includes("OpenCode commands"))
  assert.ok(lines[0].includes("3"))
  const rowLines = lines.filter((line) => line.startsWith("- /"))
  assert.deepEqual(rowLines, [
    "- /alpha — Do alpha",
    "- /middle — Middle command",
    "- /zeta",
  ])
  const empty = formatCommandCatalog([])
  assert.ok(empty.includes("(0)"))
  assert.ok(empty.includes("(no commands available)"))
  const queued = formatCommandQueued("plan", "ship it")
  assert.ok(queued.includes("/plan"))
  assert.ok(queued.includes("ship it"))
  assert.ok(queued.match(/not a shell command/i))
})

test("ocm plugin registers ocm_command backed by the session command API", () => {
  const indexFile = fileURLToPath(new URL("../.opencode/plugins/ocm/index.ts", import.meta.url))
  const libFile = fileURLToPath(new URL("../.opencode/plugins/ocm/lib.ts", import.meta.url))
  assert.ok(fs.existsSync(libFile), "ocm plugin lib.ts must exist")
  const source = fs.readFileSync(indexFile, "utf8")
  assert.ok(source.includes("ocm_command"), "index.ts must register ocm_command")
  assert.ok(source.includes("updateNote"), "index.ts must inject the OCM update notice when available")
  assert.ok(source.includes("ocmUpdateCheckSettings"), "index.ts must load update check settings")
  assert.ok(source.includes('delivery: "queue"'), "index.ts must queue rather than steer")
  assert.ok(source.includes("ctx.command.list"), "index.ts must list commands via ctx.command.list")
  assert.ok(source.includes("ctx.session.command"), "index.ts must queue via ctx.session.command")
  assert.ok(source.includes("from \"./lib.ts\""), "index.ts must import command helpers from ./lib.ts")
  assert.ok(source.includes("deniesEditFromFrontmatter"), "index.ts must check caller read-only frontmatter")
  assert.ok(source.includes("parseCommandAgent"), "index.ts must resolve command target agent")
  assert.ok(source.includes("evaluateCommandRequest"), "index.ts must evaluate command requests")
  assert.ok(fs.existsSync(fileURLToPath(new URL("../package.json", import.meta.url))))
  assert.ok(fs.existsSync(root))
})

test("parseCommandAgent extracts the agent from the first frontmatter block only", () => {
  const crlf =
    "---\r\ndescription: sample\r\nagent: reverse-engineer\r\nsubagent: true\r\n---\r\n\r\nBody\r\nagent: implementer\r\n"
  assert.equal(parseCommandAgent(crlf), "reverse-engineer")
  assert.equal(parseCommandAgent("---\nagent: \"Malware-Analyst\"\n---\nbody"), "malware-analyst")
  assert.equal(parseCommandAgent("---\nagent: 'reverse-engineer'\n---\n"), "reverse-engineer")
  assert.equal(parseCommandAgent("---\ndescription: no agent here\n---\nagent: implementer\n"), undefined)
  assert.equal(parseCommandAgent("---\nagent:   \n---\n"), undefined)
  assert.equal(parseCommandAgent("no frontmatter\nagent: implementer\n"), undefined)
  assert.equal(parseCommandAgent(""), undefined)
})

test("deniesEditFromFrontmatter detects edit deny rules across CRLF, indentation and quotes", () => {
  const readOnly =
    "---\r\ndescription: x\r\npermissions:\r\n  - action: edit\r\n    resource: \"*\"\r\n    effect: deny\r\n  - action: shell\r\n    resource: \"*\"\r\n    effect: ask\r\n---\r\n"
  assert.equal(deniesEditFromFrontmatter(readOnly), true)
  const quoted = "---\npermissions:\n- action: 'edit'\n  resource: '*'\n  effect: \"DENY\"\n---\n"
  assert.equal(deniesEditFromFrontmatter(quoted), true)
  const reordered = "---\npermissions:\n  - effect: deny\n    resource: \"*\"\n    action: edit\n---\n"
  assert.equal(deniesEditFromFrontmatter(reordered), true)
  const writer =
    "---\ndescription: x\npermissions:\n  - action: edit\n    resource: \"src/**\"\n    effect: allow\n  - action: shell\n    resource: \"*\"\n    effect: allow\n---\n"
  assert.equal(deniesEditFromFrontmatter(writer), false)
  const bodyOnly =
    "---\ndescription: no permissions\n---\npermissions:\n  - action: edit\n    resource: \"*\"\n    effect: deny\n"
  assert.equal(deniesEditFromFrontmatter(bodyOnly), false)
  assert.equal(deniesEditFromFrontmatter(""), false)
})

test("canInvokeSlashCommand restricts read-only callers to commands targeting themselves", () => {
  assert.equal(canInvokeSlashCommand({ callerAgent: "orchestrator", callerReadOnly: false }), true)
  assert.equal(
    canInvokeSlashCommand({ callerAgent: "implementer", callerReadOnly: false, commandAgent: "implementer" }),
    true,
  )
  assert.equal(
    canInvokeSlashCommand({ callerAgent: "reverse-engineer", callerReadOnly: true, commandAgent: "reverse-engineer" }),
    true,
  )
  assert.equal(
    canInvokeSlashCommand({ callerAgent: " Reverse-Engineer ", callerReadOnly: true, commandAgent: "reverse-engineer" }),
    true,
  )
  assert.equal(
    canInvokeSlashCommand({ callerAgent: "reverse-engineer", callerReadOnly: true, commandAgent: "implementer" }),
    false,
  )
  assert.equal(canInvokeSlashCommand({ callerAgent: "reverse-engineer", callerReadOnly: true }), false)
  assert.equal(canInvokeSlashCommand({ callerAgent: "", callerReadOnly: true, commandAgent: "" }), false)
  assert.equal(canInvokeSlashCommand(null), false)
  assert.equal(canInvokeSlashCommand(undefined), false)
  assert.equal(canInvokeSlashCommand("orchestrator"), false)
  assert.equal(canInvokeSlashCommand(42), false)
  assert.equal(canInvokeSlashCommand(true), false)
  assert.equal(canInvokeSlashCommand([]), false)
})

test("evaluateCommandRequest lists, validates, authorizes and queues slash commands", () => {
  const commands = [
    { name: "reverse", description: "Start RE" },
    { name: "re-static", description: "Static RE" },
    { name: "re-malware", description: "Malware lab" },
    { name: "implement", description: "Implement" },
  ]
  const commandAgentFor = (name) =>
    ({
      reverse: "reverse-engineer",
      "re-static": "reverse-engineer",
      "re-malware": "malware-analyst",
      implement: "implementer",
    })[name]

  const listed = evaluateCommandRequest({
    commands,
    callerAgent: "reverse-engineer",
    callerReadOnly: true,
    commandAgentFor,
  })
  assert.equal(listed.kind, "list")
  assert.ok(listed.content.includes("/reverse"))
  const listedBlank = evaluateCommandRequest({
    requested: "   ",
    commands,
    callerAgent: "orchestrator",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(listedBlank.kind, "list")

  const invalid = evaluateCommandRequest({
    requested: "bad command!",
    commands,
    callerAgent: "orchestrator",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(invalid.kind, "error")
  assert.match(invalid.content, /Invalid command name/)

  const notFound = evaluateCommandRequest({
    requested: "/nope",
    commands,
    callerAgent: "orchestrator",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(notFound.kind, "error")
  assert.match(notFound.content, /Command \/nope was not found/)
  assert.ok(notFound.content.includes("/reverse"))

  const tooLong = evaluateCommandRequest({
    requested: "reverse",
    arguments: "a".repeat(MAX_COMMAND_ARGUMENTS + 1),
    commands,
    callerAgent: "orchestrator",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(tooLong.kind, "error")
  assert.match(tooLong.content, /8000/)
  const badArgs = evaluateCommandRequest({
    requested: "reverse",
    arguments: 123,
    commands,
    callerAgent: "orchestrator",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(badArgs.kind, "error")
  assert.match(badArgs.content, /must be a string/)
  const boundary = evaluateCommandRequest({
    requested: "reverse",
    arguments: "b".repeat(MAX_COMMAND_ARGUMENTS),
    commands,
    callerAgent: "orchestrator",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(boundary.kind, "invoke")
  assert.equal(boundary.text.length, MAX_COMMAND_ARGUMENTS)
  assert.ok(!boundary.content.includes("b".repeat(MAX_COMMAND_ARGUMENTS)), "queued confirmation must cap echoed args")

  const orchestrator = evaluateCommandRequest({
    requested: "/implement",
    arguments: "ship it",
    commands,
    callerAgent: "orchestrator",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(orchestrator.kind, "invoke")
  assert.equal(orchestrator.name, "implement")
  assert.equal(orchestrator.text, "ship it")
  assert.ok(orchestrator.content.includes("/implement"))

  const writer = evaluateCommandRequest({
    requested: "implement",
    commands,
    callerAgent: "implementer",
    callerReadOnly: false,
    commandAgentFor,
  })
  assert.equal(writer.kind, "invoke")
  assert.equal(writer.text, "")

  const allowed = evaluateCommandRequest({
    requested: "/re-static",
    arguments: "target.bin",
    commands,
    callerAgent: "reverse-engineer",
    callerReadOnly: true,
    commandAgentFor,
  })
  assert.equal(allowed.kind, "invoke")
  assert.equal(allowed.name, "re-static")
  assert.equal(allowed.text, "target.bin")

  const deniedOther = evaluateCommandRequest({
    requested: "/implement",
    commands,
    callerAgent: "reverse-engineer",
    callerReadOnly: true,
    commandAgentFor,
  })
  assert.equal(deniedOther.kind, "error")
  assert.match(
    deniedOther.content,
    /Read-only agent "reverse-engineer" cannot invoke \/implement targeting "implementer"/,
  )
  assert.match(deniedOther.content, /shell tool/)
  assert.ok(!deniedOther.content.includes("Queued"))

  const deniedMissing = evaluateCommandRequest({
    requested: "/reverse",
    commands,
    callerAgent: "reverse-engineer",
    callerReadOnly: true,
    commandAgentFor: () => undefined,
  })
  assert.equal(deniedMissing.kind, "error")
  assert.match(deniedMissing.content, /targeting "unknown"/)

  const deniedMalware = evaluateCommandRequest({
    requested: "/re-malware",
    commands,
    callerAgent: "reverse-engineer",
    callerReadOnly: true,
    commandAgentFor,
  })
  assert.equal(deniedMalware.kind, "error")
  assert.match(deniedMalware.content, /targeting "malware-analyst"/)

  const malwareAllowed = evaluateCommandRequest({
    requested: "/re-malware",
    commands,
    callerAgent: "malware-analyst",
    callerReadOnly: true,
    commandAgentFor,
  })
  assert.equal(malwareAllowed.kind, "invoke")
})

test("formatCommandQueued caps echoed arguments while keeping a short preview", () => {
  const long = "x".repeat(500)
  const output = formatCommandQueued("reverse", long)
  assert.ok(output.includes("/reverse"))
  assert.ok(output.includes("x".repeat(200)))
  assert.ok(!output.includes(long))
  assert.ok(output.length < 400)
  assert.ok(output.match(/not a shell command/i))
  const short = formatCommandQueued("plan", "ship it")
  assert.ok(short.includes("ship it"))
})

test("isPathInsideDirectory and parseTrustedWhereOutput reject project-local candidates", (t) => {
  const project = tempDir(t)
  const externalDir = tempDir(t)
  const localFile = path.join(project, "bin", "tool.cmd")
  const externalFile = path.join(externalDir, "bin", "tool.cmd")
  fs.mkdirSync(path.dirname(localFile), { recursive: true })
  fs.mkdirSync(path.dirname(externalFile), { recursive: true })
  fs.writeFileSync(localFile, "")
  fs.writeFileSync(externalFile, "")

  assert.equal(isPathInsideDirectory(project, localFile), true)
  assert.equal(isPathInsideDirectory(project, externalFile), false)
  assert.equal(isPathInsideDirectory(project, project), true)
  assert.equal(
    isPathInsideDirectory(project, path.join(externalDir, "..", `${path.basename(project)}-sibling`, "tool.exe")),
    false,
  )
  if (process.platform === "win32") {
    assert.equal(isPathInsideDirectory(project.toUpperCase(), localFile), true)
    assert.equal(isPathInsideDirectory(project, localFile.toUpperCase()), true)
  }

  const trustedFile = process.execPath
  const output = [
    localFile,
    externalFile,
    trustedFile,
    "relative\\tool.exe",
    path.join(project, "bin", "missing.exe"),
    trustedFile,
    `"${trustedFile}"`,
  ].join("\r\n")
  assert.deepEqual(parseTrustedWhereOutput(output, project), [path.resolve(trustedFile)])
  assert.deepEqual(parseTrustedWhereOutput("", project), [])
  assert.deepEqual(parseTrustedWhereOutput(null, project), [])
  assert.deepEqual(parseTrustedWhereOutput(trustedFile, project), [path.resolve(trustedFile)])
  const unrelatedCwd = path.join(path.parse(project).root, "ocm-not-a-real-cwd")
  assert.deepEqual(parseTrustedWhereOutput(externalFile, unrelatedCwd), [])
})

test("detectTool resolves trusted absolute binaries and rejects missing or invalid names", () => {
  const node = detectTool("node")
  assert.equal(node.available, true)
  assert.match(node.version, /\d+\./)
  assert.equal(detectTool("definitely-not-installed-ocm-tool").available, false)
  assert.equal(detectTool("").available, false)
  assert.equal(detectTool("bad name; rm -rf").available, false)
  assert.equal(detectTool(null).available, false)
})
