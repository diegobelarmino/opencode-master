import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  HOOK_CATALOG,
  checkEditInput,
  checkHookifyCall,
  checkHookifyPrompt,
  checkReadBeforeEdit,
  checkShellCommand,
  checkToolCall,
  collectEditWarnings,
  collectPostEditWarnings,
  evaluateContextMonitor,
  extractCommand,
  extractPaths,
  extractPromptText,
  extractWritableContent,
  filterTypecheckErrors,
  findLatestSessionCheckpoint,
  findSecretKinds,
  formatBlockMessage,
  isHookActive,
  isNonStandardDocFile,
  isTestLikePath,
  loadHookifyRules,
  normalizeProfile,
  parseDisabled,
  parseHookifyRule,
  resolveFormatterInvocation,
  resolveTypecheckInvocation,
} from "../.opencode/plugins/ocm-hooks/lib.ts"

const GH_TOKEN = "ghp_aB3dE5fG7hI9jK1lM2nO4pQ6rS8tU0vW1xY2z"
const FAKE_GH = "ghp_" + "A".repeat(36)

test("hook catalog, profiles and disable lists work", () => {
  assert.equal(HOOK_CATALOG.length, 19)
  assert.equal(normalizeProfile(undefined), "standard")
  assert.equal(normalizeProfile("STRICT"), "strict")
  assert.equal(normalizeProfile("nope"), "standard")
  assert.deepEqual([...parseDisabled(" a, b  c ")], ["a", "b", "c"])

  assert.equal(isHookActive("pre:shell:destructive-guard", "minimal"), true)
  assert.equal(isHookActive("pre:shell:secret-command-guard", "minimal"), false)
  assert.equal(isHookActive("pre:shell:secret-command-guard", "standard"), true)
  assert.equal(isHookActive("pre:shell:recursive-delete-guard", "standard"), false)
  assert.equal(isHookActive("pre:shell:recursive-delete-guard", "strict"), true)
  assert.equal(isHookActive("pre:shell:recursive-delete-guard", "strict", "pre:shell:recursive-delete-guard"), false)
  assert.equal(isHookActive("unknown:hook", "strict"), false)
})

test("destructive shell guard blocks catastrophic commands and allows normal ones", () => {
  for (const cmd of [
    "rm -rf /",
    "rm -fr ~/",
    "rm -rf --no-preserve-root /",
    "sudo rm -rf /etc",
    "mkfs.ext4 /dev/sda1",
    "dd if=/dev/zero of=/dev/sda bs=1M",
    ":(){ :|:& };:",
    "format C:",
    "del /f /s /q C:\\",
    'Remove-Item -Recurse -Force C:\\',
  ]) {
    const decision = checkShellCommand(cmd, "minimal")
    assert.ok(decision, `expected block for: ${cmd}`)
    assert.equal(decision.hookId, "pre:shell:destructive-guard")
  }
  for (const cmd of ["rm -rf node_modules", "npm test", "git status", "echo hello", "ls -la"]) {
    assert.equal(checkShellCommand(cmd, "minimal"), null, `should allow: ${cmd}`)
  }
})

test("git force guard blocks force push/reset hard/clean -f but allows safe variants", () => {
  for (const cmd of [
    "git push --force origin main",
    "git push -f origin main",
    "git reset --hard HEAD~1",
    "git clean -fd",
    "git clean -fdx",
  ]) {
    const decision = checkShellCommand(cmd, "standard")
    assert.ok(decision, `expected block for: ${cmd}`)
    assert.equal(decision.hookId, "pre:git:force-guard")
  }
  for (const cmd of [
    "git push origin main",
    "git push --force-with-lease origin main",
    "git reset --soft HEAD~1",
    "git status",
    "git diff --stat",
  ]) {
    assert.equal(checkShellCommand(cmd, "standard"), null, `should allow: ${cmd}`)
  }
})

test("secret guards detect high-confidence tokens, skip test paths and fake runs", () => {
  const cmd = `curl -H "Authorization: Bearer ${GH_TOKEN}" https://example.com`
  const decision = checkShellCommand(cmd, "standard")
  assert.ok(decision)
  assert.equal(decision.hookId, "pre:shell:secret-command-guard")
  assert.ok(!decision.reason.includes(GH_TOKEN), "reason must not echo the secret")
  assert.equal(checkShellCommand(cmd, "minimal"), null, "secret command guard is standard+")

  assert.deepEqual(findSecretKinds(`token = "${FAKE_GH}"`), [], "repeated-character fake token is ignored")
  assert.deepEqual(findSecretKinds(`aws ${"AKIA" + "ABCDEFGHIJKLMNOP"}`), ["aws-access-key"])
  assert.ok(findSecretKinds("-----BEGIN PRIVATE KEY-----").includes("private-key"))
  assert.deepEqual(findSecretKinds("const token = process.env.TOKEN"), [])

  const write = checkEditInput("write", { filePath: "src/config.ts", content: `const k = "${GH_TOKEN}"` }, "standard")
  assert.ok(write)
  assert.equal(write.hookId, "pre:edit:secret-write-guard")
  assert.ok(!write.reason.includes(GH_TOKEN))

  assert.equal(
    checkEditInput("write", { filePath: "tests/config.test.ts", content: `const k = "${GH_TOKEN}"` }, "standard"),
    null,
    "test-like paths are skipped",
  )
  assert.equal(
    checkEditInput("write", { filePath: "src/config.ts", content: `const k = "${FAKE_GH}"` }, "standard"),
    null,
    "obvious fake repeated tokens are skipped",
  )
  const patch = checkEditInput(
    "patch",
    { patchText: `*** Begin Patch\n*** Update File: src/app.ts\n@@\n-const old = 1\n+const k = "${GH_TOKEN}"\n*** End Patch` },
    "standard",
  )
  assert.ok(patch, "added patch lines with secrets are blocked")
  const removal = checkEditInput(
    "patch",
    { patchText: `*** Update File: src/app.ts\n@@\n-const k = "${GH_TOKEN}"\n+const k = process.env.K\n` },
    "standard",
  )
  assert.equal(removal, null, "removing a secret should not be blocked")
})

test("env and git internals are protected from writes/edits", () => {
  for (const input of [
    { path: ".env", content: "A=1" },
    { filePath: ".env.local", content: "A=1" },
    { path: "config/.env.production", content: "A=1" },
    { patchText: "*** Update File: .env\n+A=1\n" },
    { path: ".git/config", content: "x" },
  ]) {
    const decision = checkEditInput("write", input, "minimal")
    assert.ok(decision, `expected block for ${JSON.stringify(input)}`)
    assert.equal(decision.hookId, "pre:edit:protect-env")
  }
  for (const input of [
    { path: ".env.example", content: "A=placeholder" },
    { path: "src/env.ts", content: "export const x = 1" },
    { path: "README.md", content: "docs" },
  ]) {
    assert.equal(checkEditInput("write", input, "minimal"), null, `should allow ${JSON.stringify(input)}`)
  }
})

test("strict profile adds recursive-delete and privilege guards", () => {
  assert.equal(checkShellCommand("rm -rf node_modules", "standard"), null)
  const rm = checkShellCommand("rm -rf node_modules", "strict")
  assert.ok(rm)
  assert.equal(rm.hookId, "pre:shell:recursive-delete-guard")
  assert.equal(checkShellCommand("rm -rf node_modules", "strict", "pre:shell:recursive-delete-guard"), null)

  const sudo = checkShellCommand("sudo apt update", "strict")
  assert.ok(sudo)
  assert.equal(sudo.hookId, "pre:shell:privilege-guard")
  assert.equal(checkShellCommand("sudo apt update", "standard"), null)
  assert.equal(checkShellCommand("sudo apt update", "strict", "pre:shell:privilege-guard"), null)
  assert.ok(checkShellCommand("runas /user:Admin cmd", "strict"))
  assert.ok(checkShellCommand("Remove-Item -Recurse build", "strict"))
})

test("tool call dispatcher, input extraction and message formatting", () => {
  assert.equal(extractCommand({ command: "echo hi" }), "echo hi")
  assert.equal(extractCommand({ cmd: ["git", "status"] }), "git status")
  assert.deepEqual(extractPaths({ path: ".env", filePath: "src/a.ts" }), [".env", "src/a.ts"])
  assert.deepEqual(extractPaths({ patchText: "*** Add File: a.txt\n*** Update File: b/c.ts\n" }), ["a.txt", "b/c.ts"])
  assert.equal(extractWritableContent({ newString: "x" }), "x")
  assert.equal(extractWritableContent({ patchText: "*** Update File: a\n-old\n+new\n" }), "new")
  assert.equal(isTestLikePath("src/foo.test.ts"), true)
  assert.equal(isTestLikePath("tests/integration/a.ts"), true)
  assert.equal(isTestLikePath("src/app.ts"), false)

  const shellDecision = checkToolCall("shell", { command: "git push --force origin main" }, "standard")
  assert.ok(shellDecision)
  const bashDecision = checkToolCall("bash", { cmd: "rm -rf /" }, "standard")
  assert.ok(bashDecision)
  const editDecision = checkToolCall("write", { filePath: ".env", content: "A=1" }, "standard")
  assert.ok(editDecision)
  assert.equal(checkToolCall("read", { filePath: ".env" }, "strict"), null, "read is handled by OpenCode permissions")
  assert.equal(checkToolCall("webfetch", { url: "https://example.com" }, "strict"), null)

  const message = formatBlockMessage(shellDecision)
  assert.match(message, /\[OCM hook pre:git:force-guard\]/)
  assert.match(message, /OCM_DISABLED_HOOKS=pre:git:force-guard/)
})

test("advisory hooks: doc-file warning and debug-code warning", () => {
  assert.equal(isNonStandardDocFile("NOTES-2.md"), true)
  assert.equal(isNonStandardDocFile("src/random.txt"), true)
  assert.equal(isNonStandardDocFile("README.md"), false)
  assert.equal(isNonStandardDocFile("AGENTS.md"), false)
  assert.equal(isNonStandardDocFile("docs/guide.md"), false)
  assert.equal(isNonStandardDocFile("skills/foo/SKILL.md"), false)
  assert.equal(isNonStandardDocFile(".opencode/agents/x.md"), false)

  assert.deepEqual(collectEditWarnings("write", { filePath: "README.md", content: "x" }, "standard"), [])
  const warnings = collectEditWarnings("write", { filePath: "NOTES-2.md", content: "x" }, "standard")
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /doc-file-warning/)
  assert.deepEqual(collectEditWarnings("write", { filePath: "NOTES-2.md", content: "x" }, "minimal"), [])

  const debug = collectPostEditWarnings("write", { filePath: "src/a.ts", content: "console.log('x')" }, "standard")
  assert.equal(debug.length, 1)
  assert.match(debug[0], /debug-code-warning/)
  assert.deepEqual(collectPostEditWarnings("write", { filePath: "src/a.ts", content: "const a = 1" }, "standard"), [])
  assert.deepEqual(collectPostEditWarnings("write", { filePath: "tests/a.test.ts", content: "console.log('x')" }, "standard"), [])
})

test("strict config-protection blocks linter/formatter config edits", () => {
  for (const filePath of ["eslint.config.mjs", ".eslintrc.json", ".prettierrc", "prettier.config.js", "biome.json", "ruff.toml", ".flake8", "stylelint.config.js"]) {
    const decision = checkEditInput("write", { filePath, content: "x" }, "strict")
    assert.ok(decision, `expected block for ${filePath}`)
    assert.equal(decision.hookId, "pre:edit:config-protection")
    assert.equal(checkEditInput("write", { filePath, content: "x" }, "standard"), null, "config protection is strict+")
  }
  assert.equal(checkEditInput("write", { filePath: "src/config.ts", content: "x" }, "strict"), null)
})

test("strict gateguard requires existing files to be read before editing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ocm-gate-"))
  try {
    const existing = path.join(dir, "src", "app.ts")
    fs.mkdirSync(path.dirname(existing), { recursive: true })
    fs.writeFileSync(existing, "export const a = 1\n")
    const readPaths = new Set()
    const blocked = checkReadBeforeEdit("write", { filePath: "src/app.ts", content: "x" }, readPaths, dir, "strict")
    assert.ok(blocked)
    assert.equal(blocked.hookId, "pre:edit:read-before-edit")
    // new files do not need a previous read
    assert.equal(checkReadBeforeEdit("write", { filePath: "src/new.ts", content: "x" }, readPaths, dir, "strict"), null)
    // standard profile is not gated
    assert.equal(checkReadBeforeEdit("write", { filePath: "src/app.ts", content: "x" }, readPaths, dir, "standard"), null)
    readPaths.add(path.resolve(dir, "src/app.ts"))
    assert.equal(checkReadBeforeEdit("write", { filePath: "src/app.ts", content: "x" }, readPaths, dir, "strict"), null)
    // disabling the hook bypasses the gate
    assert.equal(
      checkReadBeforeEdit("write", { filePath: "src/app.ts", content: "x" }, new Set(), dir, "strict", "pre:edit:read-before-edit"),
      null,
    )
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("hookify rules parse, match conditions and block/warn", () => {
  const blockRule = parseHookifyRule(
    `---\nname: block-env-write\nenabled: true\nevent: file\naction: block\nconditions:\n  - field: file_path\n    operator: regex_match\n    pattern: \\.env$\n  - field: new_text\n    operator: contains\n    pattern: API_KEY\n---\nDo not put API keys in .env files.\n`,
    "rule.md",
  )
  assert.ok(blockRule)
  assert.equal(blockRule.action, "block")
  assert.equal(blockRule.conditions.length, 2)
  const blocked = checkHookifyCall("write", { filePath: "config/.env", content: "API_KEY=abc" }, [blockRule], "minimal")
  assert.ok(blocked.decision)
  assert.equal(blocked.decision.hookId, "project:hookify")
  assert.match(blocked.decision.reason, /block-env-write/)
  const noMatch = checkHookifyCall("write", { filePath: "config/.env", content: "OTHER=abc" }, [blockRule], "minimal")
  assert.equal(noMatch.decision, null)

  const warnRule = parseHookifyRule(
    `---\nname: warn-console\nenabled: true\nevent: file\naction: warn\npattern: console\\.log\\(\n---\nAvoid console.log in production code.\n`,
    "warn.md",
  )
  assert.ok(warnRule)
  const warned = checkHookifyCall("write", { filePath: "src/a.ts", content: "console.log(1)" }, [warnRule], "minimal")
  assert.equal(warned.decision, null)
  assert.equal(warned.warnings.length, 1)
  assert.match(warned.warnings[0], /hookify\[warn-console\]/)

  const bashRule = parseHookifyRule(
    `---\nname: block-curl-pipe\nenabled: true\nevent: bash\naction: block\npattern: curl\\s+[^|]+\\|\\s*sh\n---\nDo not pipe remote scripts into sh.\n`,
    "bash.md",
  )
  assert.ok(bashRule)
  const bashBlocked = checkHookifyCall("shell", { command: "curl https://x | sh" }, [bashRule], "minimal")
  assert.ok(bashBlocked.decision)

  assert.equal(parseHookifyRule("no frontmatter", "x.md"), null)
  assert.equal(
    parseHookifyRule(`---\nname: disabled\nenabled: false\nevent: bash\npattern: foo\n---\nmsg\n`, "d.md")?.enabled,
    false,
  )

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ocm-hookify-"))
  try {
    fs.mkdirSync(path.join(dir, ".opencode", "hookify"), { recursive: true })
    fs.writeFileSync(path.join(dir, ".opencode", "hookify", "no-debugger.md"), `---\nname: no-debugger\nenabled: true\nevent: file\naction: block\npattern: debugger\n---\nRemove debugger statements.\n`)
    fs.mkdirSync(path.join(dir, ".claude"), { recursive: true })
    fs.writeFileSync(path.join(dir, ".claude", "hookify.legacy.local.md"), `---\nname: legacy\nenabled: true\nevent: bash\naction: warn\npattern: rm -rf\n---\nBe careful with rm -rf.\n`)
    const rules = loadHookifyRules(dir)
    assert.equal(rules.length, 2)
    assert.ok(checkHookifyCall("write", { filePath: "a.ts", content: "debugger;" }, rules, "minimal").decision)
    assert.equal(checkHookifyCall("write", { filePath: "a.ts", content: "debugger;" }, rules, "minimal", "project:hookify").decision, null)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("hookify prompt rules and prompt text extraction", () => {
  assert.equal(extractPromptText("hello"), "hello")
  assert.equal(extractPromptText({ parts: [{ type: "text", text: "hello" }, { type: "text", text: "world" }] }), "hello\nworld")
  assert.equal(extractPromptText([{ content: "a" }, { text: "b" }]), "a\nb")
  const rule = parseHookifyRule(
    `---\nname: block-prod-deploy\nenabled: true\nevent: prompt\naction: block\nconditions:\n  - field: user_prompt\n    operator: contains\n    pattern: deploy prod\n---\nProduction deploys need manual approval.\n`,
    "p.md",
  )
  assert.ok(rule)
  const blocked = checkHookifyPrompt("please deploy prod now", [rule], "standard")
  assert.ok(blocked.decision)
  assert.equal(blocked.decision.hookId, "prompt:hookify")
  assert.equal(checkHookifyPrompt("fix a test", [rule], "standard").decision, null)
  const warnRule = parseHookifyRule(
    `---\nname: warn-todo\nenabled: true\nevent: all\naction: warn\npattern: TODO\n---\nDo not leave TODOs.\n`,
    "w.md",
  )
  const warned = checkHookifyPrompt("add TODO later", [warnRule], "standard")
  assert.equal(warned.decision, null)
  assert.equal(warned.warnings.length, 1)
})

test("post-edit formatter and typecheck detection", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ocm-fmt-"))
  try {
    fs.mkdirSync(path.join(dir, "node_modules", ".bin"), { recursive: true })
    fs.mkdirSync(path.join(dir, "src"), { recursive: true })
    fs.writeFileSync(path.join(dir, ".prettierrc"), "{}\n")
    fs.writeFileSync(path.join(dir, "node_modules", ".bin", "prettier"), "#!/bin/sh\n")
    const prettier = resolveFormatterInvocation(dir, "src/a.ts", "linux")
    assert.ok(prettier)
    assert.equal(prettier.formatter, "prettier")
    assert.match(prettier.command.replace(/\\/g, "/"), /node_modules\/\.bin\/prettier$/)
    assert.deepEqual(prettier.args, ["--write", path.join(dir, "src", "a.ts")])
    assert.equal(resolveFormatterInvocation(dir, "README.md", "linux"), null, "unsupported extension")

    fs.mkdirSync(path.join(dir, "node_modules", ".bin"), { recursive: true })
    fs.writeFileSync(path.join(dir, "biome.json"), "{}")
    fs.writeFileSync(path.join(dir, "node_modules", ".bin", "biome"), "#!/bin/sh\n")
    assert.equal(resolveFormatterInvocation(dir, "src/a.ts", "linux").formatter, "biome")

    fs.writeFileSync(path.join(dir, "tsconfig.json"), "{}")
    fs.writeFileSync(path.join(dir, "node_modules", ".bin", "tsc"), "#!/bin/sh\n")
    const tc = resolveTypecheckInvocation(dir, "src/a.ts", "linux")
    assert.ok(tc)
    assert.match(tc.command.replace(/\\/g, "/"), /node_modules\/\.bin\/tsc$/)
    assert.ok(tc.args.includes("--noEmit"))
    assert.equal(tc.tsconfig, path.join(dir, "tsconfig.json"))
    assert.equal(resolveTypecheckInvocation(dir, "src/a.js", "linux"), null)

    const output = [
      `${path.join(dir, "src", "a.ts")}(2,5): error TS2322: bad type`,
      `${path.join(dir, "src", "other.ts")}(1,1): error TS1005: other file`,
      "some noise",
    ].join("\n")
    const errors = filterTypecheckErrors(output, path.join(dir, "src", "a.ts"))
    assert.equal(errors.length, 1)
    assert.match(errors[0], /TS2322/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("context monitor thresholds and enforcement message", () => {
  const none = evaluateContextMonitor({ messageChars: 500, messageCount: 3, threshold: 1000, interval: 500 })
  assert.equal(none.note, null)
  const first = evaluateContextMonitor({ messageChars: 1200, messageCount: 9, threshold: 1000, interval: 500 })
  assert.ok(first.note)
  assert.match(first.note, /context-monitor/)
  assert.equal(first.nextWarned, 1200)
  const quiet = evaluateContextMonitor({ messageChars: 1500, messageCount: 10, threshold: 1000, interval: 500, lastWarned: 1200 })
  assert.equal(quiet.note, null)
  assert.equal(quiet.nextWarned, 1200)
  const again = evaluateContextMonitor({ messageChars: 1800, messageCount: 12, threshold: 1000, interval: 500, lastWarned: 1200 })
  assert.ok(again.note)
  assert.equal(again.nextWarned, 1800)
  const enforce = evaluateContextMonitor({ messageChars: 1000, messageCount: 5, threshold: 1000, mode: "enforce" })
  assert.match(enforce.note, /context-gate \(enforce\)/)
  assert.match(enforce.note, /save-session/)
})

test("latest session checkpoint lookup", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ocm-sess-"))
  try {
    assert.equal(findLatestSessionCheckpoint(dir), null)
    const sessions = path.join(dir, ".ocm", "sessions")
    fs.mkdirSync(sessions, { recursive: true })
    fs.writeFileSync(path.join(sessions, "ses-1.md"), `---\nid: "ses-1"\ntitle: "First checkpoint"\ncreatedAt: "2026-01-01T00:00:00.000Z"\n---\nbody\n`)
    const found = findLatestSessionCheckpoint(dir)
    assert.deepEqual(found, { id: "ses-1", title: "First checkpoint" })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
