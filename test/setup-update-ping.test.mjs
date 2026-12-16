import assert from "node:assert/strict"
import test from "node:test"
import { collectSetupOptions, defaultSetupOptions, runSetup } from "../src/setup.mjs"
import { compareVersions, buildUpdateArgs } from "../src/update.mjs"
import { pingProvider, resolvePingTarget } from "../src/ping.mjs"

function scriptedAsk(answers) {
  const queue = [...answers]
  return async () => (queue.length > 0 ? queue.shift() : "")
}

test("setup defaults: global scope, opencode-go, core profile", () => {
  const opts = defaultSetupOptions({})
  assert.equal(opts.scope, "global")
  assert.equal(opts.provider, "opencode-go")
  assert.equal(opts.skillsProfile, "core")
})

test("setup wizard: project scope + deepseek + MCPs + full profile", async () => {
  // scope=2(project), provider=2(deepseek), image=1, mcps=1,2, skills=3(full), confirm=Y
  const opts = await collectSetupOptions(scriptedAsk(["2", "2", "1", "1,2", "3", ""]))
  assert.equal(opts.scope, "project")
  assert.equal(opts.provider, "deepseek")
  assert.equal(opts.imageModel, "google/gemini-3-pro-image")
  assert.equal(opts.mcp, "context7,playwright")
  assert.equal(opts.skillsProfile, "full")
})

test("setup wizard: ollama asks for the model name", async () => {
  // scope=1, provider=5(ollama), model=qwen3-coder, image=7(none), mcps=empty, skills=1, confirm=Y
  const opts = await collectSetupOptions(scriptedAsk(["1", "5", "qwen3-coder", "7", "", "1", ""]))
  assert.equal(opts.provider, "ollama")
  assert.equal(opts.model, "ollama/qwen3-coder")
  assert.equal(opts.noImageModel, true)
  assert.equal(opts.mcp, undefined)
})

test("setup wizard: openrouter defaults to OpenRouter model refs and image model", async () => {
  // scope=1, provider=8(openrouter), image=default(enter), mcps=empty, skills=1, confirm=Y
  const opts = await collectSetupOptions(scriptedAsk(["1", "8", "", "", "1", ""]))
  assert.equal(opts.provider, "openrouter")
  assert.equal(opts.imageModel, "openrouter/google/gemini-3-pro-image")
  assert.equal(opts.noImageModel, false)
})

test("setup wizard: answering n cancels", async () => {
  const opts = await collectSetupOptions(scriptedAsk(["", "", "", "", "", "n"]))
  assert.equal(opts, null)
})

test("runSetup with --yes returns defaults without prompts", async () => {
  const opts = await runSetup({ yes: true, scope: "project" })
  assert.equal(opts.scope, "project")
  assert.equal(opts.provider, "opencode-go")
})

test("compareVersions orders releases numerically", () => {
  assert.equal(compareVersions("0.9.0", "0.8.0"), 1)
  assert.equal(compareVersions("0.8.0", "0.8.0"), 0)
  assert.equal(compareVersions("0.8.0", "0.10.0"), -1)
  assert.equal(compareVersions("1.0.0", "0.9.9"), 1)
})

test("buildUpdateArgs preserves scope and provider", () => {
  const args = buildUpdateArgs({
    latest: "0.9.0",
    scopeInfo: { scope: "project", root: "/tmp/proj/.opencode" },
    manifest: { provider: "deepseek" },
  })
  assert.deepEqual(args, ["-y", "opencode-master@0.9.0", "install", "--scope", "project", "--dir", "/tmp/proj", "--provider", "deepseek"])
})

test("ping target: managed presets are skipped with guidance", () => {
  const target = resolvePingTarget({ provider: "opencode-go" }, null)
  assert.equal(target.kind, "skip")
  assert.match(target.reason, /\/models/)
})

test("ping target: deepseek without key is skipped, with key pings models", async () => {
  const saved = process.env.DEEPSEEK_API_KEY
  delete process.env.DEEPSEEK_API_KEY
  assert.equal(resolvePingTarget({ provider: "deepseek" }, null).kind, "skip")
  process.env.DEEPSEEK_API_KEY = "test-key"
  try {
    const target = resolvePingTarget({ provider: "deepseek" }, null)
    assert.equal(target.url, "https://api.deepseek.com/models")
    assert.equal(target.headers.authorization, "Bearer test-key")
    const okFetch = async () => ({ ok: true, status: 200 })
    const check = await pingProvider(target, okFetch)
    assert.equal(check.status, "ok")
    assert.match(check.detail, /HTTP 200/)
    const rejected = await pingProvider(target, async () => ({ ok: false, status: 401 }))
    assert.equal(rejected.status, "fail")
    assert.match(rejected.detail, /rejected/)
  } finally {
    if (saved === undefined) delete process.env.DEEPSEEK_API_KEY
    else process.env.DEEPSEEK_API_KEY = saved
  }
})

test("ping target: ollama defaults to localhost tags endpoint", () => {
  const target = resolvePingTarget({ provider: "ollama" }, null)
  assert.equal(target.url, "http://localhost:11434/api/tags")
})

test("ping target: openrouter uses OPENROUTER_API_KEY and config baseURL override", () => {
  const saved = process.env.OPENROUTER_API_KEY
  delete process.env.OPENROUTER_API_KEY
  try {
    assert.equal(resolvePingTarget({ provider: "openrouter" }, null).kind, "skip")
    process.env.OPENROUTER_API_KEY = "or-test-key"
    const target = resolvePingTarget({ provider: "openrouter" }, null)
    assert.equal(target.kind, "http")
    assert.equal(target.url, "https://openrouter.ai/api/v1/models")
    assert.equal(target.headers.authorization, "Bearer or-test-key")
    const custom = resolvePingTarget(
      { provider: "openrouter" },
      { providers: { openrouter: { settings: { baseURL: "https://gw.example.com/api/v1" } } } },
    )
    assert.equal(custom.url, "https://gw.example.com/api/v1/models")
  } finally {
    if (saved === undefined) delete process.env.OPENROUTER_API_KEY
    else process.env.OPENROUTER_API_KEY = saved
  }
})

test("ping target: custom provider uses config baseURL", () => {
  const saved = process.env.OCM_API_KEY
  process.env.OCM_API_KEY = "k"
  try {
    const config = { providers: { gateway: { settings: { baseURL: "https://gw.example.com/v1" }, env: ["OCM_API_KEY"] } } }
    const target = resolvePingTarget({ provider: "openai-compatible", providerId: "gateway" }, config)
    assert.equal(target.url, "https://gw.example.com/v1/models")
  } finally {
    if (saved === undefined) delete process.env.OCM_API_KEY
    else process.env.OCM_API_KEY = saved
  }
})
