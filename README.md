# OpenCode Master (OCM)

Multiagentes para **OpenCode 2**, inspirados no [ECC](https://github.com/affaan-m/ECC)
e afinados para **DeepSeek V4.1** — funcionando com qualquer provedor/LLM do
OpenCode (DeepSeek oficial, OpenCode Go, gateways OpenAI-compatíveis, Ollama,
Anthropic, OpenAI...).

> **Orquestrador + especialistas:** o agente principal (`orchestrator`) planeja,
> delega para subagentes especializados com contexto limpo e verifica o resultado
> com evidência antes de responder.

```text
plan → delegate → implement/test → review + security → verify → report
```

## O que vem incluído

| Componente | Quantidade | Conteúdo |
| --- | ---: | --- |
| Agentes | 12 | `orchestrator` (primário) + 11 especialistas em `.opencode/agents/` |
| Comandos | 10 | `/orchestrate` `/plan` `/implement` `/tdd` `/code-review` `/security` `/verify` `/build-fix` `/refactor-clean` `/update-docs` |
| Skills | 7 | `deepseek-playbook`, `multi-agent-orchestration`, `tdd-workflow`, `verification-loop`, `coding-standards`, `security-review`, `context-budget` |
| Plugin | 1 | `ocm.opencode-master` (OpenCode 2) com a ferramenta `ocm_git_summary` |
| CLI | 1 | `ocm` — instalador, doctor, uninstall, list, models |

Tudo é **nativo do OpenCode 2**: agentes em Markdown com frontmatter V2
(`mode`, `model`, `permissions`), comandos V2, skills em `.opencode/skills/` e
plugin V2 (`Plugin.define`).

## Requisitos

- [OpenCode](https://opencode.ai) 2.x (validado com **2.4.4**)
- Node.js **18.17+**
- Git (opcional, para o repositório e para o comando `ocm_git_summary`)

## Instalação

Escolha **um** caminho:

### 1. Via npx (pacote publicado)

```bash
# Global (~/.config/opencode) — vale para todos os projetos
npx opencode-master install

# Local no projeto atual (.opencode/ + opencode.jsonc + bloco no AGENTS.md)
npx opencode-master install --scope project
```

### 2. A partir do código

```bash
git clone https://github.com/diegobelarmino/opencode-master.git
cd opencode-master
npm install
node bin/ocm.mjs install            # global
node bin/ocm.mjs install --scope project --dir /caminho/do/projeto
```

O instalador é **não destrutivo**:

- Faz merge seguro no `opencode.jsonc` preservando comentários e outras chaves
  (`mcp`, `permissions`, etc.) via `jsonc-parser`; guarda os valores anteriores
  para restaurar no `uninstall`.
- Não sobrescreve arquivos que já existem e não pertencem ao OCM (use `--force`
  se quiser sobrescrever).
- No escopo `project`, adiciona um bloco gerenciado no `AGENTS.md` do projeto
  (preservando o conteúdo existente).
- `--dry-run` mostra o plano sem escrever nada.

### 3. Provedor e modelo

O padrão é **`opencode-go/deepseek-v4.1-flash`** para a maioria dos agentes e
**`opencode-go/deepseek-v4-pro`** para `planner` e `architect`.

```bash
# Padrão (OpenCode Go — use /models no OpenCode se necessário)
npx opencode-master install

# API oficial DeepSeek (DEEPSEEK_API_KEY)
npx opencode-master install --provider deepseek

# Gateway OpenAI-compatível (OpenRouter, LiteLLM, vLLM...)
npx opencode-master install --provider openai-compatible \
  --provider-id gateway --base-url https://gateway.example.com/v1 \
  --api-key-env GATEWAY_API_KEY \
  --model gateway/deepseek-v4.1 --model-id deepseek-v4.1

# Ollama local
npx opencode-master install --provider ollama --model ollama/qwen3-coder

# Qualquer outro LLM, sem fixar modelo nos agentes (herdam o da sessão)
npx opencode-master install --inherit-model

# Sobrescrever modelos mantendo o preset
npx opencode-master install --provider anthropic \
  --model anthropic/claude-sonnet-5-5 --deep-model anthropic/claude-opus-5-5
```

| Preset | Modelo padrão (standard) | Modelo "deep" (`planner`/`architect`) | Env |
| --- | --- | --- | --- |
| `opencode-go` (padrão) | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4-pro` | — |
| `deepseek` | `deepseek/deepseek-flash` | `deepseek/deepseek-v4-pro` | `DEEPSEEK_API_KEY` |
| `opencode-free` | `opencode/deepseek-v4.1-flash-free` | `opencode/deepseek-v4.1-flash-free` | — |
| `openai-compatible` | definido por `--model`/`--model-id` | igual ao standard (ou `--deep-model`) | `OCM_API_KEY` ou `--api-key-env` |
| `ollama` | definido por `--model ollama/<modelo>` | igual ao standard | — |
| `anthropic` | `anthropic/claude-sonnet-5-5` | `anthropic/claude-opus-5-5` | `ANTHROPIC_API_KEY` |
| `openai` | `openai/gpt-6.1-sol` | `openai/gpt-6.1-terra` | `OPENAI_API_KEY` |

Mais detalhes e exemplos de JSONC em [`docs/PROVIDERS.md`](docs/PROVIDERS.md) e
[`examples/`](examples/).

## Usando no OpenCode

Abra o OpenCode em um projeto e rode:

```text
/orchestrate Adicionar autenticação OAuth com testes
/plan Refatorar o módulo de pagamentos
/tdd Implementar cálculo de frete com testes primeiro
/code-review
/security
/verify
/build-fix
```

O agente padrão (`default_agent`) é o `orchestrator`. Ele **não edita arquivos
diretamente**: toda mudança vai para um especialista de escrita, e depois passa
por verificação (`test-runner`) e revisão (`code-reviewer` / `security-reviewer`).

Você também pode chamar comandos ou subagentes manualmente e trocar o modelo da
sessão com `/models`. Skills são carregadas sob demanda pelo OpenCode (veja as
descrições em `ocm list`).

### Agentes

| Agente | Modo | Modelo padrão | Permissões | Use para |
| --- | --- | --- | --- | --- |
| `orchestrator` | primary | flash | sem edição; só delega para os especialistas OCM | Planejar, delegar, verificar e reportar |
| `explorer` | subagent | flash | somente leitura, sem shell | Mapear código, rastrear fluxos, achar símbolos |
| `planner` | subagent | pro | somente leitura, sem shell | Plano de implementação em fases com arquivos |
| `architect` | subagent | pro | somente leitura, sem shell | Decisões de arquitetura, trade-offs, ADRs |
| `implementer` | subagent | flash | edição + shell | Implementar tarefa delimitada com diff mínimo |
| `tdd-guide` | subagent | flash | edição + shell | Red → Green → Refactor com evidência |
| `test-runner` | subagent | flash | shell + leitura, sem edição | Rodar typecheck, lint, testes, coverage, build |
| `code-reviewer` | subagent | flash | leitura + shell, sem edição | Revisão em contexto novo com `file:line` |
| `security-reviewer` | subagent | flash | leitura + shell, sem edição | OWASP Top 10, segredos, auth, injeção |
| `build-error-resolver` | subagent | flash | edição + shell | Corrigir build/type/lint com diff mínimo |
| `refactor-cleaner` | subagent | flash | edição + shell | Remover código morto/duplicação com testes verdes |
| `doc-updater` | subagent | flash | edição + shell | Atualizar README/docs/exemplos/changelog |

### Comandos

| Comando | Agente | O que faz |
| --- | --- | --- |
| `/orchestrate` | `orchestrator` | Fluxo completo multiagente para uma tarefa |
| `/plan` | `planner` | Plano detalhado (aguarda confirmação antes de implementar) |
| `/implement` | `implementer` | Implementação delimitada e verificada |
| `/tdd` | `tdd-guide` | Testes primeiro com relatório de evidência |
| `/code-review` | `code-reviewer` | Revisão do diff em contexto novo |
| `/security` | `security-reviewer` | Revisão de segurança |
| `/verify` | `test-runner` | Tabela PASS/FAIL/NOT CONFIGURED dos checks |
| `/build-fix` | `build-error-resolver` | Corrige erros de build/tipo |
| `/refactor-clean` | `refactor-cleaner` | Limpeza de código morto/duplicação |
| `/update-docs` | `doc-updater` | Sincroniza documentação com o código |

### Skills

| Skill | Quando ativa |
| --- | --- |
| `deepseek-playbook` | Roteamento de modelos, variantes, prompting e recuperação de falhas com DeepSeek V4.1 |
| `multi-agent-orchestration` | Contratos de brief, paralelismo, fan-out/fan-in, loop de reparo |
| `tdd-workflow` | Detecção do runner, RED/GREEN/REFACTOR, casos de borda, coverage |
| `verification-loop` | Typecheck, lint, testes, coverage, build e varredura de segredos |
| `coding-standards` | Imutabilidade, tamanho de funções/arquivos, validação, erros |
| `security-review` | Checklist OWASP Top 10 (2025) e formato de relatório |
| `context-budget` | Manter contexto enxuto com subagentes e leituras direcionadas |

### Plugin

`.opencode/plugins/ocm/index.ts` registra:

- **`ocm_git_summary`** — resumo compacto de git (branch, status, diff staged e
  unstaged, commits recentes) para orientar o orquestrador e revisores.
- **Lembrete OCM no contexto** — injeta 4 linhas de disciplina (verificar antes
  de agir, não inventar resultados, agentes read-only não editam, não vazar
  segredos). Para desligar, configure o plugin com
  `{ "package": "./.opencode/plugins/ocm", "options": { "injectGuidance": false } }`
  ou `~/.config/opencode/plugins/ocm` no escopo global.

## DeepSeek V4.1

- **Roteamento:** `flash` para execução e revisão; `pro` para planejamento e
  arquitetura. Ajuste com `--model` / `--deep-model` ou editando os arquivos em
  `.opencode/agents/`.
- **Variantes de sampling:** DeepSeek só aplica `temperature` com thinking
  desligado. Veja [`examples/opencode.deepseek-variants.jsonc`](examples/opencode.deepseek-variants.jsonc)
  para um exemplo de variante `review`/`strict` (configure no provider/modelo,
  não em `request.body` do agente).
- **Disciplina de execução:** prompts numerados, planejamento curto primeiro,
  leituras em paralelo, um escritor por vez, revisão em contexto novo, evidência
  real de comandos e parada após duas falhas iguais.

## Outros LLMs

Todos os prompts são agnósticos de provedor. Para usar com qualquer LLM:

- `--provider <preset>` para os provedores nativos do OpenCode;
- `--provider openai-compatible ...` para gateways compatíveis com OpenAI;
- `--provider ollama ...` para modelos locais;
- `--inherit-model` para não fixar modelo nos agentes (herdam o da sessão);
- ou simplesmente edite `model:` no frontmatter de cada agente.

## CLI `ocm`

```text
ocm install [opções]      Instala agentes, comandos, skills, plugin e config
ocm uninstall [--dry-run] Remove apenas o que o OCM instalou (restaura config)
ocm doctor [--json]       Verifica instalação, config, plugin e variáveis de ambiente
ocm list [--json]         Lista agentes, comandos e skills incluídos
ocm models [--json]       Mostra presets de provedor e modelos padrão
ocm version               Versão
ocm help                  Ajuda completa
```

Opções úteis do `install`: `--scope global|project` (padrão `global`),
`--dir <path>`, `--dry-run`, `--force`, `--no-config`, `--with-agents-md`,
`--inherit-model`, `--provider`, `--model`, `--deep-model`, `--provider-id`,
`--provider-name`, `--base-url`, `--api-key-env`, `--model-id`, `--model-name`,
`--reasoning-field`, `--context-limit`, `--output-limit`.

Exemplos:

```bash
ocm install --dry-run
ocm install --scope project --dir .
ocm doctor
ocm install --provider openai-compatible --provider-id gateway \
  --base-url https://gateway.example.com/v1 --api-key-env GATEWAY_API_KEY \
  --model gateway/deepseek-v4.1 --model-id deepseek-v4.1
ocm uninstall --dry-run
```

## Segurança e permissões

- `orchestrator` não pode editar/arquivar arquivos (`edit deny`).
- Agentes de leitura (`explorer`, `planner`, `architect`, `code-reviewer`,
  `security-reviewer`, `test-runner`) têm `edit deny`; `explorer`, `planner` e
  `architect` também têm `shell deny`.
- Subagentes não podem disparar outros subagentes (`subagent deny`).
- O `opencode.jsonc` pede aprovação (`ask`) para `git push`, `git reset --hard`,
  `git clean` e acesso a diretórios externos ao projeto.
- Segredos nunca devem ser impressos; revisores reportam apenas `file:line` e o
  tipo de segredo.

## Estrutura do repositório

```text
opencode-master/
├─ .opencode/
│  ├─ agents/          # 12 agentes em Markdown (frontmatter V2)
│  ├─ commands/        # 10 comandos
│  ├─ skills/          # 7 skills (SKILL.md)
│  └─ plugins/ocm/     # plugin V2 (index.ts)
├─ bin/ocm.mjs         # entrada da CLI
├─ src/                # CLI, instalador, doctor, presets, config JSONC
├─ examples/           # configs de exemplo para outros provedores
├─ docs/               # ARCHITECTURE.md, PROVIDERS.md
├─ test/               # testes (node --test)
├─ opencode.jsonc      # config V2 padrão do repositório
├─ AGENTS.md           # instruções do projeto para o OpenCode
└─ package.json
```

## Desenvolvimento

```bash
npm install
npm run check       # typecheck do plugin + testes
npm test
npm run typecheck
npm run pack:dry    # confere o conteúdo do pacote npm
```

## Créditos e licença

MIT — veja [LICENSE](LICENSE) e [NOTICE](NOTICE). Adaptado de
[affaan-m/ECC](https://github.com/affaan-m/ECC) (MIT, Copyright (c) 2026 Affaan
Mustafa). Este projeto não é afiliado nem endossado pelo ECC.
