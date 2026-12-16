export const DEFAULT_IMAGE_MODEL = "google/gemini-3-pro-image"

export const IMAGE_MODEL_HINTS = {
  google: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
  openai: ["OPENAI_API_KEY"],
  xai: ["XAI_API_KEY"],
  openrouter: ["OPENROUTER_API_KEY"],
}

export const IMAGE_MODEL_EXAMPLES = [
  { id: "google/gemini-3-pro-image", label: "Gemini 3 Pro Image (Nano Banana Pro) — default, high quality + editing" },
  { id: "google/gemini-3.1-flash-image", label: "Gemini 3.1 Flash Image (Nano Banana 2) — fast drafts, icons, small assets" },
  { id: "google/gemini-3.1-flash-lite-image", label: "Gemini 3.1 Flash Lite Image — cheapest Gemini image option" },
  { id: "openai/gpt-image-2", label: "OpenAI GPT Image 2 — OpenAI/ChatGPT image models" },
  { id: "xai/grok-imagine-image-2.0", label: "xAI Grok Imagine 2.0 — xAI/SuperGrok" },
  { id: "openrouter/google/gemini-3-pro-image", label: "OpenRouter Gemini 3 Pro Image (Nano Banana Pro) — uses OPENROUTER_API_KEY" },
]

export const PROVIDER_PRESETS = {
  "opencode-go": {
    label: "OpenCode Go (default)",
    standard: "opencode-go/deepseek-v4.1-flash",
    deep: "opencode-go/deepseek-v4-pro",
    image: DEFAULT_IMAGE_MODEL,
    env: [],
    notes: "Uses the OpenCode Go subscription models available in this OpenCode install.",
  },
  deepseek: {
    label: "DeepSeek API (official)",
    standard: "deepseek/deepseek-flash",
    deep: "deepseek/deepseek-v4-pro",
    image: DEFAULT_IMAGE_MODEL,
    env: ["DEEPSEEK_API_KEY"],
    notes: "Uses the built-in deepseek provider. Run /connect or set DEEPSEEK_API_KEY. Image model defaults to Gemini 3 Pro Image (override with --image-model).",
  },
  "opencode-free": {
    label: "OpenCode free DeepSeek",
    standard: "opencode/deepseek-v4.1-flash-free",
    deep: "opencode/deepseek-v4.1-flash-free",
    image: DEFAULT_IMAGE_MODEL,
    env: [],
    notes: "Free OpenCode model; subject to OpenCode availability and rate limits.",
  },
  "openai-compatible": {
    label: "OpenAI-compatible gateway",
    standard: null,
    deep: null,
    image: DEFAULT_IMAGE_MODEL,
    env: ["OCM_API_KEY"],
    custom: true,
    notes:
      "Requires --provider-id, --base-url, and a model (--model or --model-id). " +
      "Writes a providers.<id> entry using @opencode/ai/providers/openai-compatible.",
  },
  ollama: {
    label: "Ollama (local)",
    standard: null,
    deep: null,
    image: DEFAULT_IMAGE_MODEL,
    env: [],
    needsModel: true,
    notes: "Requires --model ollama/<name>. OpenCode discovers local Ollama models automatically.",
  },
  anthropic: {
    label: "Anthropic (native)",
    standard: "anthropic/claude-sonnet-5-5",
    deep: "anthropic/claude-opus-5-5",
    image: DEFAULT_IMAGE_MODEL,
    env: ["ANTHROPIC_API_KEY"],
    notes: "Example Claude routing; override with --model, --deep-model and --image-model.",
  },
  openai: {
    label: "OpenAI (native)",
    standard: "openai/gpt-6.1-sol",
    deep: "openai/gpt-6.1-terra",
    image: "openai/gpt-image-2",
    env: ["OPENAI_API_KEY"],
    notes: "Example OpenAI routing; image generation defaults to openai/gpt-image-2.",
  },
  openrouter: {
    label: "OpenRouter (native)",
    standard: "openrouter/deepseek/deepseek-v4.1-flash",
    deep: "openrouter/deepseek/deepseek-v4-pro",
    image: "openrouter/google/gemini-3-pro-image",
    env: ["OPENROUTER_API_KEY"],
    notes:
      "Uses OpenCode's built-in native OpenRouter runtime. Set OPENROUTER_API_KEY or connect via /connect; " +
      "model refs use openrouter/<openrouter-slug> (override with --model/--deep-model/--image-model).",
  },
}

export function resolvePreset(options) {
  const name = options.provider || "opencode-go"
  const preset = PROVIDER_PRESETS[name]
  if (!preset) {
    const valid = Object.keys(PROVIDER_PRESETS).join(", ")
    throw new Error(`Unknown provider preset "${name}". Valid presets: ${valid}`)
  }

  let providerEntry = null
  let standard = preset.standard
  let deep = preset.deep
  let providerId = options.providerId || (name === "openai-compatible" ? "custom" : name)
  let modelId = options.modelId || null

  if (name === "openai-compatible") {
    if (!options.baseUrl) {
      throw new Error("--base-url is required for --provider openai-compatible")
    }
    if (!options.model && !options.modelId) {
      throw new Error("--model or --model-id is required for --provider openai-compatible")
    }
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(providerId)) {
      throw new Error(`Invalid --provider-id "${providerId}"`)
    }
    let alias
    if (options.model) {
      const slash = options.model.indexOf("/")
      if (slash === -1) {
        alias = options.model
      } else {
        const prefix = options.model.slice(0, slash)
        alias = options.model.slice(slash + 1)
        if (prefix !== providerId) providerId = prefix
      }
    } else {
      alias = String(options.modelId).replace(/[^a-zA-Z0-9._-]/g, "-")
    }
    if (!alias) throw new Error("Could not determine a model alias for the custom provider")
    modelId = modelId || alias
    standard = `${providerId}/${alias}`
    deep = options.deepModel || standard

    const apiKeyEnv = options.apiKeyEnv || "OCM_API_KEY"
    const modelEntry = {
      name: options.modelName || alias,
      modelID: modelId,
      capabilities: { tools: true, input: ["text"], output: ["text"] },
    }
    if (options.reasoningField) {
      modelEntry.compatibility = { reasoningField: options.reasoningField }
    }
    const limit = {}
    if (options.contextLimit) limit.context = Number(options.contextLimit)
    if (options.outputLimit) limit.output = Number(options.outputLimit)
    if (Number.isNaN(limit.context) || Number.isNaN(limit.output)) {
      throw new Error("--context-limit and --output-limit must be numbers")
    }
    if (Object.keys(limit).length) modelEntry.limit = limit

    providerEntry = {
      name: options.providerName || providerId,
      package: "@opencode/ai/providers/openai-compatible",
      env: [apiKeyEnv],
      settings: { baseURL: options.baseUrl },
      models: { [alias]: modelEntry },
    }
  } else if (name === "ollama") {
    if (!options.model) {
      throw new Error("--model ollama/<model> is required for --provider ollama")
    }
    if (options.baseUrl) {
      providerEntry = { settings: { baseURL: options.baseUrl } }
    }
  }

  if (options.model) standard = options.model
  if (options.deepModel) deep = options.deepModel

  if (!standard) throw new Error("A standard model could not be determined. Pass --model <provider/model>.")
  deep = deep || standard

  let imageModel = null
  if (!options.noImageModel) {
    imageModel = options.imageModel || options.image || preset.image || DEFAULT_IMAGE_MODEL
    if (!/^[^/\s#]+\/\S+$/.test(imageModel)) {
      throw new Error(`Invalid --image-model "${imageModel}". Use provider/model, e.g. google/gemini-3-pro-image.`)
    }
  }

  return {
    name,
    label: preset.label,
    standard,
    deep,
    imageModel,
    env: providerEntry?.env ? [...providerEntry.env] : [...(preset.env || [])],
    providerId: providerEntry ? providerId : null,
    providerEntry,
    notes: preset.notes,
  }
}
