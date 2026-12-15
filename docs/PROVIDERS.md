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

Sobrescritas:

- `--model <provider/model>` troca o modelo standard de todos os agentes.
- `--deep-model <provider/model>` troca o modelo de `planner` e `architect`.
- `--inherit-model` remove a linha `model:` do frontmatter de todos os agentes;
  eles passam a herdar o modelo selecionado na sessão do OpenCode.

## Gateway OpenAI-compatível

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
