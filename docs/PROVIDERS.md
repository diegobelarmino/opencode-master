# Provedores e modelos

O OCM não tem runtime de LLM próprio: ele usa os provedores nativos do OpenCode
2. O instalador escolhe apenas **quais strings `provider/model`** entram nos
agentes e na configuração.

## Presets do `ocm install`

| Preset | Standard | Deep (`planner`, `architect`) | Config gerada |
| --- | --- | --- | --- |
| `opencode-go` (padrão) | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4-pro` | `model` + `default_agent` |
| `deepseek` | `deepseek/deepseek-flash` | `deepseek/deepseek-v4-pro` | `model` + `default_agent` (provedor nativo; conecte com `/connect` ou `DEEPSEEK_API_KEY`) |
| `opencode-free` | `opencode/deepseek-v4.1-flash-free` | igual | `model` + `default_agent` |
| `openai-compatible` | `--model` / `--model-id` | igual ao standard ou `--deep-model` | `model`, `default_agent` e `providers.<id>` |
| `ollama` | `--model ollama/<modelo>` | igual ao standard | `model`, `default_agent` e, se `--base-url`, `providers.ollama.settings.baseURL` |
| `anthropic` | `anthropic/claude-sonnet-5-5` | `anthropic/claude-opus-5-5` | `model` + `default_agent` |
| `openai` | `openai/gpt-6.1-sol` | `openai/gpt-6.1-terra` | `model` + `default_agent` |
| `openrouter` | `openrouter/deepseek/deepseek-v4.1-flash` | `openrouter/deepseek/deepseek-v4-pro` | `model` + `default_agent` (provedor nativo; conecte com `/connect` ou `OPENROUTER_API_KEY`) |

Sobrescritas:

- `--model <provider/model>` troca o modelo standard de todos os agentes.
- `--deep-model <provider/model>` troca o modelo de `planner` e `architect`.
- `--inherit-model` remove a linha `model:` do frontmatter de todos os agentes;
  eles passam a herdar o modelo selecionado na sessão do OpenCode.

## OpenRouter (nativo)

O OpenCode 2 já tem o provider OpenRouter nativo
(`@opencode/ai/providers/openrouter`); o OCM configura os modelos dos agentes
para `openrouter/<openrouter-slug>`, grava `model`, `default_agent` e o modelo
de imagem no `opencode.jsonc` e orienta a credencial:

```bash
# Defaults do preset: DeepSeek V4.1 Flash / V4 Pro + Gemini 3 Pro Image via OpenRouter
ocm install --provider openrouter

# Escolhendo modelos/snapshots específicos do catálogo OpenRouter
ocm install --provider openrouter \
  --model openrouter/deepseek/deepseek-v4.1-flash-1214 \
  --deep-model openrouter/deepseek/deepseek-v4-pro \
  --image-model openrouter/google/gemini-3-pro-image
```

- **Credencial:** defina `OPENROUTER_API_KEY` no processo/servidor OpenCode ou
  use `/connect` → OpenRouter. O instalador nunca escreve a chave no config.
- **Config gerada:** como o provider é nativo, não é necessário criar
  `providers.openrouter`; o `model` fica `openrouter/deepseek/deepseek-v4.1-flash`
  e o modelo de imagem `openrouter/google/gemini-3-pro-image`.
- **Override de endpoint:** se precisar de um gateway compatível com OpenRouter,
  configure `providers.openrouter.settings.baseURL` no `opencode.jsonc` mantendo
  o runtime nativo.
- **Diagnóstico:** `ocm doctor --ping` consulta `https://openrouter.ai/api/v1/models`
  quando `OPENROUTER_API_KEY` está definido; `ocm sessions stats` mostra tokens,
  custo e taxa de cache por agente/modelo.
- **Exemplo completo:** [`examples/opencode.openrouter.jsonc`](../examples/opencode.openrouter.jsonc).

## Gateway OpenAI-compatível

Para gateways OpenAI-compatíveis próprios (LiteLLM, vLLM, proxies internos ou
um endpoint OpenRouter customizado que não use o runtime nativo):

```bash
ocm install --provider openai-compatible \
  --provider-id gateway \
  --provider-name "Meu gateway" \
  --base-url https://gateway.example.com/v1 \
  --api-key-env GATEWAY_API_KEY \
  --model gateway/deepseek-v4.1 \
  --model-id deepseek-v4.1 \
  --model-name "DeepSeek V4.1" \
  --reasoning-field reasoning_content \
  --context-limit 128000 \
  --output-limit 16000
```

Gera em `opencode.jsonc`:

```json
{
  "providers": {
    "gateway": {
      "name": "Meu gateway",
      "package": "@opencode/ai/providers/openai-compatible",
      "env": ["GATEWAY_API_KEY"],
      "settings": { "baseURL": "https://gateway.example.com/v1" },
      "models": {
        "deepseek-v4.1": {
          "name": "DeepSeek V4.1",
          "modelID": "deepseek-v4.1",
          "capabilities": { "tools": true, "input": ["text"], "output": ["text"] },
          "compatibility": { "reasoningField": "reasoning_content" },
          "limit": { "context": 128000, "output": 16000 }
        }
      }
    }
  }
}
```

Se o provedor já existir na config, o instalador faz merge em `settings`,
`models` e `env` em vez de sobrescrever tudo. No `uninstall`, a entrada é
restaurada ao estado anterior.

## Ollama / modelos locais

```bash
ocm install --provider ollama --model ollama/qwen3-coder
# servidor remoto:
ocm install --provider ollama --model ollama/qwen3-coder \
  --base-url http://gpu-host:11434/v1
```

O OpenCode descobre modelos do Ollama automaticamente em
`http://127.0.0.1:11434`; modelos descobertos podem variar de nome — confira
com `/models` no OpenCode.

## Outros LLMs

Qualquer provedor configurado no OpenCode funciona:

```bash
# herdando o modelo da sessão (mais flexível)
ocm install --inherit-model

# ou fixando outro provedor/modelo
ocm install --provider anthropic \
  --model anthropic/claude-sonnet-5-5 --deep-model anthropic/claude-opus-5-5
```

Depois de instalar, os modelos ficam gravados no frontmatter de cada agente
(`.opencode/agents/*.md` ou `~/.config/opencode/agents/*.md`) e podem ser
editados manualmente ou trocados com `/models` na sessão.

## Variantes DeepSeek

DeepSeek aplica `temperature` apenas com thinking desligado. No OpenCode 2,
configure variantes no provedor/modelo (não em `request.body` do agente):

```jsonc
{
  "providers": {
    "opencode": {
      "models": {
        "deepseek-v4.1-flash": {
          "variants": [
            {
              "id": "review",
              "body": { "thinking": { "type": "disabled" }, "temperature": 0.2 }
            }
          ]
        }
      }
    }
  }
}
```

Uso em um agente: `model: opencode/deepseek-v4.1-flash#review`. Verifique se o
seu provedor aceita o campo `thinking` no body antes de usar em produção.
