# Arquitetura do OCM

## Visão geral

O OCM adapta o modelo "orquestrador + especialistas" do ECC para o formato
nativo do **OpenCode 2**:

```text
                    ┌──────────────────────────────┐
                    │        orchestrator          │  primary, sem edição
                    │  decompõe, delega, verifica  │
                    └──────────────┬───────────────┘
                                   │ tool `subagent`
        ┌──────────────────────────┼───────────────────────────┐
        │ leitura (paralelo)       │ escrita (um por vez)      │ verificação
        ▼                          ▼                           ▼
  explorer / planner        implementer / tdd-guide      test-runner
  architect                 build-error-resolver          code-reviewer
                            refactor-cleaner              security-reviewer
                            doc-updater
```

Cada subagente roda em uma **sessão filha com contexto próprio** (comportamento
nativo do OpenCode 2) e devolve um relatório estruturado ao orquestrador. O
orquestrador nunca edita arquivos diretamente — isso força a separação entre
quem planeja, quem executa e quem revisa.

## Por que OpenCode 2 nativo

- Agentes em `.opencode/agents/<id>.md` com frontmatter V2 (`description`,
  `mode`, `model`, `permissions`).
- Comandos em `.opencode/commands/<id>.md` com `subagent: true`.
- Skills em `.opencode/skills/<id>/SKILL.md` descobertas automaticamente.
- Plugin em `.opencode/plugins/ocm/index.ts` usando `Plugin.define` do pacote
  `@opencode/plugin` 2.x.
- Configuração V2 em `opencode.jsonc` (`model`, `default_agent`, `permissions`,
  `providers`, `experimental.todo`).

O `src/llm` Python do ECC não é usado pelo OpenCode (ele tem runtime de
provedores próprio), então a adaptação usa o runtime nativo — sem ponte, sem
processo extra.

## Modelo de permissões

As permissões V2 são listas ordenadas (`action`, `resource`, `effect`) e a
última regra que casa vence. O OpenCode aplica a política base e depois as
regras do agente.

| Papel | Edição | Shell | Subagentes |
| --- | --- | --- | --- |
| `orchestrator` | `deny` | permitido (com regras globais de segurança) | só agentes OCM listados |
| `explorer`, `planner`, `architect` | `deny` | `deny` | `deny` |
| `code-reviewer`, `security-reviewer`, `test-runner` | `deny` | permitido | `deny` |
| `implementer`, `tdd-guide`, `build-error-resolver`, `refactor-cleaner`, `doc-updater` | permitido | permitido | `deny` |

Regras globais no `opencode.jsonc` (escopo do projeto/global) pedem aprovação
para `git push`, `git reset --hard`, `git clean` e diretórios externos.

## Fluxo de instalação

1. `src/presets.mjs` resolve o provedor/modelos (standard + deep) e a eventual
   entrada `providers.<id>` para gateways OpenAI-compatíveis/Ollama.
2. `src/install.mjs` lê os assets de `.opencode/` no pacote, troca os modelos
   nos frontmatters dos agentes e copia para o destino (`~/.config/opencode` ou
   `<projeto>/.opencode`), pulando arquivos não gerenciados por padrão.
3. `src/config.mjs` faz merge no `opencode.jsonc` com `jsonc-parser`
   preservando comentários; guarda os valores anteriores no manifesto.
4. `.ocm-manifest.json` registra arquivos (com hash SHA-256), provider, modelos,
   bloco de `AGENTS.md` e backup das chaves de config editadas.
5. `ocm doctor` valida arquivos, hashes, config, provider e variáveis de
   ambiente. `ocm uninstall` restaura a config e remove apenas o que ainda não
   foi modificado pelo usuário (a menos que `--force`).

## Plugin

O plugin `ocm.opencode-master` usa a API Promise do `@opencode/plugin`:

- `ctx.tool.transform(...)` adiciona a ferramenta `ocm_git_summary`, que roda
  `git` no diretório do projeto via `execFile` (sem shell), com timeout e
  limite de linhas.
- `ctx.session.hook("context", ...)` adiciona um lembrete curto de disciplina
  OCM ao contexto de cada requisição (desligável via opção `injectGuidance`).
