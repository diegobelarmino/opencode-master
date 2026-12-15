import test from "node:test"
import assert from "node:assert/strict"
import { resolvePreset } from "../src/presets.mjs"

test("default preset targets OpenCode Go DeepSeek V4.1", () => {
  const preset = resolvePreset({})
  assert.equal(preset.name, "opencode-go")
  assert.equal(preset.standard, "opencode-go/deepseek-v4.1-flash")
  assert.equal(preset.deep, "opencode-go/deepseek-v4-pro")
  assert.equal(preset.providerEntry, null)
})

test("deepseek preset uses official provider env", () => {
  const preset = resolvePreset({ provider: "deepseek" })
  assert.equal(preset.standard, "deepseek/deepseek-flash")
  assert.equal(preset.deep, "deepseek/deepseek-v4-pro")
  assert.deepEqual(preset.env, ["DEEPSEEK_API_KEY"])
})

test("model and deep-model overrides work for any preset", () => {
  const preset = resolvePreset({
    provider: "anthropic",
    model: "anthropic/claude-sonnet-5-5",
    deepModel: "anthropic/claude-opus-5-5",
  })
  assert.equal(preset.standard, "anthropic/claude-sonnet-5-5")
  assert.equal(preset.deep, "anthropic/claude-opus-5-5")
})

test("ollama requires a model", () => {
  assert.throws(() => resolvePreset({ provider: "ollama" }), /--model ollama/)
  const preset = resolvePreset({ provider: "ollama", model: "ollama/qwen3-coder" })
  assert.equal(preset.standard, "ollama/qwen3-coder")
  assert.equal(preset.deep, "ollama/qwen3-coder")
})

test("openai-compatible builds provider entry", () => {
  assert.throws(() => resolvePreset({ provider: "openai-compatible", model: "x/y" }), /--base-url/)
  assert.throws(
    () => resolvePreset({ provider: "openai-compatible", baseUrl: "https://x/v1" }),
    /--model or --model-id/,
  )
  const preset = resolvePreset({
    provider: "openai-compatible",
    providerId: "gateway",
    baseUrl: "https://gateway.example.com/v1",
    apiKeyEnv: "GATEWAY_API_KEY",
    model: "gateway/deepseek-v4.1",
    modelId: "deepseek-v4.1",
    modelName: "DeepSeek V4.1",
    reasoningField: "reasoning_content",
    contextLimit: "128000",
    outputLimit: "16000",
  })
  assert.equal(preset.standard, "gateway/deepseek-v4.1")
  assert.equal(preset.deep, "gateway/deepseek-v4.1")
  assert.equal(preset.providerId, "gateway")
  assert.deepEqual(preset.providerEntry.env, ["GATEWAY_API_KEY"])
  assert.equal(preset.providerEntry.settings.baseURL, "https://gateway.example.com/v1")
  assert.equal(preset.providerEntry.models["deepseek-v4.1"].modelID, "deepseek-v4.1")
  assert.equal(preset.providerEntry.models["deepseek-v4.1"].compatibility.reasoningField, "reasoning_content")
  assert.equal(preset.providerEntry.models["deepseek-v4.1"].limit.context, 128000)
})

test("unknown provider throws helpful error", () => {
  assert.throws(() => resolvePreset({ provider: "nope" }), /Valid presets/)
})
