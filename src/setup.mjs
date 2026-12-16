// `ocm setup` — guided first-run wizard. Collects scope, provider, image
// model, MCP presets and skills profile with numbered prompts, then hands
// the resulting options to the regular installer. `--yes` accepts defaults
// without prompts (also used automatically when stdin is not a TTY).
import readline from "node:readline/promises"
import { IMAGE_MODEL_EXAMPLES, PROVIDER_PRESETS } from "./presets.mjs"
import { detectProject } from "./detect.mjs"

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
  // Project-aware defaults (--detect): read the project's manifests and let
  // the detected stack pre-fill scope and MCP suggestions. Without the flag
  // the wizard behaves exactly as before.
  const detection = opts.detect ? detectProject(opts.dir || process.cwd()) : null
  if (detection?.detected) {
    const stack = [...detection.languages, ...detection.frameworks].join(", ")
    say(`Detected project stack: ${stack}`)
    say(`Suggested rules packs: ${detection.suggestions.rulesPacks.join(", ") || "none"} (apply later with "ocm rules add")`)
    say(`First task worth delegating: ${detection.suggestions.firstTask}\n`)
  }

  say("Install scope:")
  say("  1) global — ~/.config/opencode, applies to every project (default)")
  say("  2) project — .opencode/ in the current project")
  const scopeDefault = detection?.suggestions.scope === "project" ? 1 : 0
  out.scope = parseChoice(await ask(`Scope [${scopeDefault + 1}]: `), 2, scopeDefault) === 1 ? "project" : "global"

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

  const preset = PROVIDER_PRESETS[out.provider]
  const presetImageIndex = preset ? IMAGE_MODEL_EXAMPLES.findIndex((m) => m.id === preset.image) : 0
  const defaultImageIndex = Math.max(0, presetImageIndex)
  say("\nImage model (generate_image):")
  IMAGE_MODEL_EXAMPLES.forEach((m, i) => say(`  ${i + 1}) ${m.label}`))
  say(`  ${IMAGE_MODEL_EXAMPLES.length + 1}) none — do not configure image generation`)
  const imageChoice = parseChoice(
    await ask(`Image model [${defaultImageIndex + 1}]: `),
    IMAGE_MODEL_EXAMPLES.length + 1,
    defaultImageIndex,
  )
  if (imageChoice === IMAGE_MODEL_EXAMPLES.length) out.noImageModel = true
  else out.imageModel = IMAGE_MODEL_EXAMPLES[imageChoice].id

  const suggestedMcpIds = (detection?.suggestions.mcps || []).map((m) => m.id)
  const suggestedMcpNumbers = suggestedMcpIds
    .map((id) => SETUP_MCP_CHOICES.findIndex((m) => m.id === id) + 1)
    .filter((n) => n > 0)
  say("\nMCP presets to add now (comma-separated numbers, empty = none):")
  SETUP_MCP_CHOICES.forEach((m, i) => say(`  ${i + 1}) ${m.label}`))
  if (suggestedMcpNumbers.length > 0) {
    say(`Suggested for this project: ${suggestedMcpNumbers.join(",")} (${suggestedMcpIds.join(", ")}) — Enter accepts the suggestion, "none" skips it.`)
  }
  const mcpAnswer = await ask(suggestedMcpNumbers.length > 0 ? `MCPs [${suggestedMcpNumbers.join(",")}]: ` : "MCPs []: ")
  const mcpPicked =
    suggestedMcpNumbers.length > 0 && String(mcpAnswer).trim() === ""
      ? suggestedMcpNumbers.map((n) => n - 1)
      : parseMultiChoice(mcpAnswer, SETUP_MCP_CHOICES.length)
  if (mcpPicked.length > 0) out.mcp = mcpPicked.map((i) => SETUP_MCP_CHOICES[i].id).join(",")

  say("\nSkills profile:")
  say("  1) core — 37 OCM skills advertised, remaining skills loadable on demand (default)")
  say("  2) minimal — smallest context footprint")
  say("  3) full — all 386 skills advertised")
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
    const out = defaultSetupOptions(opts)
    if (opts.detect) {
      const detection = detectProject(opts.dir || process.cwd())
      if (detection.detected) {
        if (!opts.scope) out.scope = detection.suggestions.scope
        if (!opts.mcp && detection.suggestions.mcps.length > 0) {
          out.mcp = detection.suggestions.mcps.map((m) => m.id).join(",")
        }
        log(`Detected project stack: ${[...detection.languages, ...detection.frameworks].join(", ")}`)
        log(`Suggested rules packs (apply with "ocm rules add"): ${detection.suggestions.rulesPacks.join(", ") || "none"}`)
      }
    }
    return out
  }
  const rl = deps.readline || readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    const ask = deps.ask || ((q) => rl.question(q))
    return await collectSetupOptions(ask, { ...opts, say: log })
  } finally {
    if (!deps.readline) rl.close()
  }
}
