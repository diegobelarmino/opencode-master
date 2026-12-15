export const PROVIDER_PRESETS = {
  "opencode-go": {
    label: "OpenCode Go (default)",
    standard: "opencode-go/deepseek-v4.1-flash",
    deep: "opencode-go/deepseek-v4-pro",
    env: [],
    notes: "Uses the OpenCode Go subscription models available in this OpenCode install.",
  },
  deepseek: {
    label: "DeepSeek API (official)",
    standard: "deepseek/deepseek-flash",
    deep: "deepseek/deepseek-v4-pro",
    env: ["DEEPSEEK_API_KEY"],
    notes: "Uses the built-in deepseek provider. Run /connect or set DEEPSEEK_API_KEY.",
  },
  "opencode-free": {
    label: "OpenCode free DeepSeek",
    standard: "opencode/deepseek-v4.1-flash-free",
    deep: "opencode/deepseek-v4.1-flash-free",
    env: [],
    notes: "Free OpenCode model; subject to OpenCode availability and rate limits.",
  },
  "openai-compatible": {
    label: "OpenAI-compatible gateway",
    standard: null,
    deep: null,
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
    env: [],
    needsModel: true,
    notes: "Requires --model ollama/<name>. OpenCode discovers local Ollama models automatically.",
  },
  anthropic: {
    label: "Anthropic (native)",
    standard: "anthropic/claude-sonnet-5-5",
    deep: "anthropic/claude-opus-5-5",
    env: ["ANTHROPIC_API_KEY"],
    notes: "Example Claude routing; override with --model and --deep-model.",
  },
  openai: {
    label: "OpenAI (native)",
    standard: "openai/gpt-6.1-sol",
    deep: "openai/gpt-6.1-terra",
    env: ["OPENAI_API_KEY"],
    notes: "Example OpenAI routing; override with --model and --deep-model.",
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

  return {
    name,
    label: preset.label,
    standard,
    deep,
    env: providerEntry?.env ? [...providerEntry.env] : [...(preset.env || [])],
    providerId: providerEntry ? providerId : null,
    providerEntry,
    notes: preset.notes,
  }
}
