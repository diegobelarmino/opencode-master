// `ocm setup` — guided first-run wizard. Collects scope, provider, image
// model, MCP presets and skills profile with numbered prompts, then hands
// the resulting options to the regular installer. `--yes` accepts defaults
// without prompts (also used automatically when stdin is not a TTY).
import readline from "node:readline/promises"
import { IMAGE_MODEL_EXAMPLES, PROVIDER_PRESETS } from "./presets.mjs"

export const SETUP_MCP_CHOICES = [
  { id: "context7", label: "Context7 — up-to-date library docs for agents" },
  { id: "playwright", label: "Playwright — browser automation and E2E checks" },
  { id: "sequential-thinking", label: "Sequential Thinking — structured reasoning" },
  { id: "ocm-memory", label: "OCM Memory — local memory vault MCP" },
  { id: "firecrawl", label: "Firecrawl — web scraping (needs API key)" },
  { id: "exa", label: "Exa — web search (needs API key)" },
  { id: "n8n-mcp", label: "n8n — workflow automation MCP" },
  { id: "chrome-devtools", label: "Chrome DevTools — browser inspection" },
]

export function defaultSetupOptions(opts = {}) {
  return {
    scope: opts.scope || "global",
    dir: opts.dir,
    provider: opts.provider || "opencode-go",
    model: opts.model,
    deepModel: opts.deepModel,
    providerId: opts.providerId,
    baseUrl: opts.baseUrl,
    modelId: opts.modelId,
    apiKeyEnv: opts.apiKeyEnv,
    imageModel: opts.imageModel,
    noImageModel: Boolean(opts.noImageModel),
    mcp: opts.mcp,
    skillsProfile: opts.skillsProfile || "core",
    dryRun: Boolean(opts.dryRun),
    force: Boolean(opts.force),
  }
}

function parseChoice(answer, count, fallbackIndex) {
  const n = Number.parseInt(String(answer).trim(), 10)
  if (Number.isInteger(n) && n >= 1 && n <= count) return n - 1
  return fallbackIndex
}

function parseMultiChoice(answer, count) {
  const picked = new Set()
  for (const part of String(answer).split(/[,\s]+/)) {
    const n = Number.parseInt(part, 10)
    if (Number.isInteger(n) && n >= 1 && n <= count) picked.add(n - 1)
  }
  return [...picked]
}

/**
 * Run the question flow. `ask(question)` must return the user's answer text.
 * Returns installer options.
 */
export async function collectSetupOptions(ask, opts = {}) {
  const out = defaultSetupOptions(opts)
  const say = opts.say || (() => {})

  say("OCM setup — a few quick choices, Enter accepts the default.\n")

  say("Install scope:")
  say("  1) global — ~/.config/opencode, applies to every project (default)")
  say("  2) project — .opencode/ in the current project")
  out.scope = parseChoice(await ask("Scope [1]: "), 2, 0) === 1 ? "project" : "global"

  const presetNames = Object.keys(PROVIDER_PRESETS)
  say("\nProvider preset:")
  presetNames.forEach((name, i) => {
    const preset = PROVIDER_PRESETS[name]
    const models = preset.standard ? ` — ${preset.standard}` : ""
    say(`  ${i + 1}) ${preset.label}${models}`)
  })
  const defaultPreset = Math.max(0, presetNames.indexOf(out.provider))
  out.provider = presetNames[parseChoice(await ask(`Provider [${defaultPreset + 1}]: `), presetNames.length, defaultPreset)]

  if (out.provider === "ollama") {
    const model = (await ask("Ollama model name (e.g. qwen3-coder): ")).trim()
    out.model = model.startsWith("ollama/") ? model : `ollama/${model || "qwen3-coder"}`
  }
  if (out.provider === "openai-compatible") {
    out.baseUrl = (await ask("Gateway base URL (e.g. https://gateway.example.com/v1): ")).trim()
    out.providerId = (await ask("Provider id [gateway]: ")).trim() || "gateway"
    out.modelId = (await ask("Model id served by the gateway: ")).trim()
    out.apiKeyEnv = (await ask("API key env var [OCM_API_KEY]: ")).trim() || "OCM_API_KEY"
  }

  say("\nImage model (generate_image):")
  IMAGE_MODEL_EXAMPLES.forEach((m, i) => say(`  ${i + 1}) ${m.label}`))
  say(`  ${IMAGE_MODEL_EXAMPLES.length + 1}) none — do not configure image generation`)
  const imageChoice = parseChoice(
    await ask("Image model [1]: "),
    IMAGE_MODEL_EXAMPLES.length + 1,
    0,
  )
  if (imageChoice === IMAGE_MODEL_EXAMPLES.length) out.noImageModel = true
  else out.imageModel = IMAGE_MODEL_EXAMPLES[imageChoice].id

  say("\nMCP presets to add now (comma-separated numbers, empty = none):")
  SETUP_MCP_CHOICES.forEach((m, i) => say(`  ${i + 1}) ${m.label}`))
  const mcpPicked = parseMultiChoice(await ask("MCPs []: "), SETUP_MCP_CHOICES.length)
  if (mcpPicked.length > 0) out.mcp = mcpPicked.map((i) => SETUP_MCP_CHOICES[i].id).join(",")

  say("\nSkills profile:")
  say("  1) core — 13 OCM skills advertised, ECC skills loadable on demand (default)")
  say("  2) minimal — smallest context footprint")
  say("  3) full — all 336 skills advertised")
  out.skillsProfile = ["core", "minimal", "full"][parseChoice(await ask("Skills profile [1]: "), 3, 0)]

  say("\nSummary:")
  say(`  scope: ${out.scope}`)
  say(`  provider: ${out.provider}${out.model ? ` (${out.model})` : ""}`)
  say(`  image model: ${out.noImageModel ? "none" : out.imageModel || "(preset default)"}`)
  say(`  MCPs: ${out.mcp || "none"}`)
  say(`  skills profile: ${out.skillsProfile}`)
  const confirm = (await ask("Install with these choices? [Y/n]: ")).trim().toLowerCase()
  if (confirm === "n" || confirm === "no") return null
  return out
}

export async function runSetup(opts = {}, deps = {}) {
  const log = deps.log || console.log
  const interactive = deps.interactive ?? Boolean(process.stdin.isTTY && process.stdout.isTTY)
  if (opts.yes || !interactive) {
    if (!opts.yes && !interactive) log("Non-interactive shell — using setup defaults (pass flags to customize).")
    return defaultSetupOptions(opts)
  }
  const rl = deps.readline || readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    const ask = deps.ask || ((q) => rl.question(q))
    return await collectSetupOptions(ask, { ...opts, say: log })
  } finally {
    if (!deps.readline) rl.close()
  }
}
