# OpenCode Master (OCM)

**Português** | [English](README.en.md)

Projeto completo de multiagentes para **OpenCode 2**, inspirado no
[ECC](https://github.com/affaan-m/ECC) e afinado para **DeepSeek V4.1** —
incluindo **Computer Use** (DeepSeek V4.1-Flash-1214), **geração de imagens
orientada ao projeto** (Gemini 3 / qualquer API de imagem conectada), **edição
de mídia** (ffmpeg/ImageMagick), **automação n8n** (API + MCP), **kit de
segurança/pentest** e **MCPs curados** — funcionando com qualquer provedor/LLM
do OpenCode (DeepSeek oficial, OpenCode Go, gateways OpenAI-compatíveis, Ollama,
Anthropic, OpenAI...).

> **Catálogo ECC completo portado e melhorado:** todos os **72 agentes**, **328
> skills** e **99 comandos** canônicos do ECC estão no OCM em formato nativo do
> OpenCode 2, além de agentes/skills/comandos/plugins extras do OCM — **82
> agentes, 336 skills e 109 comandos** no total. Onde o ID já existia (8 agentes,
> 5 skills, 5 comandos), a versão OCM aprimorada é mantida. Também foram
> portados **23 hooks de guardrail + hookify** (`ocm-hooks`), **22 rules packs
> opcionais**, **perfis de contexto**, **vaults de memória/sessões/instintos**, **MCP de
> memória** (`ocm-memory`), **Plan/UI Canvas locais**, **observações automáticas → instintos**,
> **inspeção do DB de sessões do OpenCode**, **worktrees/orquestração nativa** e o **cofre de
> credenciais do SO** (`ocm secrets`). Veja [`docs/ECC-PARITY.md`](docs/ECC-PARITY.md) para
> detalhes; restam apenas integrações de serviços externos (APIs/MCPs de terceiros) e
> adapters de outros harnesses.

> **Orquestrador + especialistas:** o agente principal (`orchestrator`) planeja,
> delega para subagentes especializados com contexto limpo e verifica o resultado
> com evidência antes de responder.

```text
plan → delegate → implement/test → review + security → verify → report
                                   ├─ computer-use (desktop/browser)
                                   └─ pentester (authorized security testing)
```

## O que vem incluído

| Componente | Quantidade | Conteúdo |
| --- | ---: | --- |
| Agentes | 82 | `orchestrator` + 81 especialistas: 18 agentes OCM (inclui `pentester`, `computer-use`, `image-designer`, `cross-reviewer`, `automation-engineer`, `media-editor`) + 64 agentes ECC portados (revisores por linguagem, `e2e-runner`, `database-reviewer`, `docs-lookup`, `performance-optimizer` etc.) |
| Comandos | 109 | Os 15 comandos OCM abaixo + 94 comandos ECC portados (`/security-scan`, `/go-review`, `/evolve`, `/prp-plan`, `/plan-canvas`, `/multi-plan`...) |
| Skills | 336 | 13 skills OCM + 323 skills ECC portadas com arquivos de apoio (perfil `core` esconde as 323 ECC do auto-anúncio por padrão, mantendo-as carregáveis via `@skill-id`) |
| Plugins V2 | 4 | `ocm` (git summary/lembrete), `ocm-security` (7 ferramentas incl. AgentShield), `ocm-desktop` (12 ferramentas), `ocm-hooks` (23 guardas/avisos + hookify) |
| Vaults/CLI | — | `ocm memory`, `ocm sessions`, `ocm instincts`, `ocm secrets`, `ocm worktree`, `ocm agentshield`, `ocm canvas`, `ocm rules`, `ocm skills`, `ocm mcp`, `ocm doctor`, `ocm tools` |
| Canvas/MCP extra | 3 | Plan Canvas e UI Canvas locais (`ocm canvas plan\|ui`); presets MCP `ocm-memory`, `firecrawl`, `exa`, `jira`, `linear`, `notion` |
| Rules packs | 22 | `common`, `typescript`, `python`, `react`, `golang`, `rust`, `java`, ... opcionais via `ocm rules add` |
| MCPs curados | 17 | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `ocm-memory`, `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`, `jira`, `linear`, `notion`, `pentest-anything`, `pentest-method` |
| CLI | 1 | `ocm` — install, doctor, uninstall, mcp, tools, list, models |

Tudo é **nativo do OpenCode 2**: agentes em Markdown com frontmatter V2
(`mode`, `model`, `permissions`), comandos V2, skills em `.opencode/skills/` e
plugins V2 (`Plugin.define`).

## Hospedagens suportadas

O **OpenCode 2** é o host principal (todos os recursos: agentes, skills,
comandos, plugins/hooks, ferramentas de segurança/desktop, modelos e
`generate_image`). Cursor, Codex e Antigravity recebem instalação nativa por
adaptador, com regras, agentes, skills, comandos e MCPs convertidos para o
formato de cada um:

```bash
ocm install --scope project --host cursor       # .cursor/ (rules, agents, skills, commands, mcp.json)
ocm install --scope project --host codex        # .codex/ + .agents/skills + AGENTS.md + config.toml
ocm install --scope project --host antigravity  # .agents/ (rules, agents, skills, workflows, mcp_config.json)
ocm install --scope project --host opencode     # padrão (completo)
ocm doctor --host cursor --scope project        # verificação por host
```

Matriz completa, caminhos globais, MCPs e limitações (plugins/hooks e
ferramentas OpenCode-only não são portados; modelos são configurados em cada
host): [`docs/HOSTS.md`](docs/HOSTS.md).

## Requisitos

- [OpenCode](https://opencode.ai) 2.x (validado com **2.4.4**)
- Node.js **22.5+**
- Git (opcional, para o repositório e para o comando `ocm_git_summary`)

Opcionais (detectados por `ocm tools` e `ocm doctor`):

- **DeepSeek Harness** (`dsh`) para o MCP oficial `dsh-cua` de Computer Use
- CLIs de segurança (`semgrep`, `gitleaks`, `trivy`, `nmap`, `nuclei`, `ffuf`,
  `sqlmap`, `nikto`, `osv-scanner`...) e `docker`/`gh`/`python`/`uvx`

## Instalação

### 0. Setup guiado (recomendado para a primeira vez)

```bash
npx opencode-master setup
```

O wizard pergunta escopo (global/projeto), provedor, modelo de imagem, MCPs
curados e perfil de skills — Enter aceita o padrão em cada passo — e instala
em seguida. Em scripts/CI, `ocm setup --yes` usa os padrões sem prompts.
Depois, `ocm doctor --ping` verifica a instalação **e** testa se o endpoint
do provedor responde com a sua chave; `ocm update` compara com o npm e
reinstala preservando escopo e provedor (`--check` só reporta).

Escolha **um** caminho manual:

### 1. Via npx (pacote publicado)

```bash
# Global (~/.config/opencode) — vale para todos os projetos
npx opencode-master install

# Local no projeto atual (.opencode/ + opencode.jsonc + bloco no AGENTS.md)
npx opencode-master install --scope project

# Já adicionando MCPs curados
npx opencode-master install --mcp dsh-cua,playwright,pentest-method

# Escolhendo o modelo de imagem (padrão: google/gemini-3-pro-image)
npx opencode-master install --image-model google/gemini-3-pro-image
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
- Não sobrescreve arquivos que já existem e não pertencem ao OCM (use `--force`).
- No escopo `project`, adiciona um bloco gerenciado no `AGENTS.md`.
- `--dry-run` mostra o plano sem escrever nada.

### 3. Provedor e modelo

O padrão é **`opencode-go/deepseek-v4.1-flash`** para a maioria dos agentes e
**`opencode-go/deepseek-v4-pro`** para `planner`, `architect` e `pentester`.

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
```

| Preset | Modelo padrão (standard) | Modelo "deep" | Env |
| --- | --- | --- | --- |
| `opencode-go` (padrão) | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4-pro` | — |
| `deepseek` | `deepseek/deepseek-flash` | `deepseek/deepseek-v4-pro` | `DEEPSEEK_API_KEY` |
| `opencode-free` | `opencode/deepseek-v4.1-flash-free` | igual | — |
| `openai-compatible` | `--model`/`--model-id` | standard ou `--deep-model` | `OCM_API_KEY` ou `--api-key-env` |
| `ollama` | `--model ollama/<modelo>` | igual | — |
| `anthropic` | `anthropic/claude-sonnet-5-5` | `anthropic/claude-opus-5-5` | `ANTHROPIC_API_KEY` |
| `openai` | `openai/gpt-6.1-sol` | `openai/gpt-6.1-terra` | `OPENAI_API_KEY` |

Mais detalhes em [`docs/PROVIDERS.md`](docs/PROVIDERS.md) e [`examples/`](examples/).

## Usando no OpenCode

```text
/orchestrate Adicionar autenticação OAuth com testes
/plan Refatorar o módulo de pagamentos
/tdd Implementar cálculo de frete com testes primeiro
/code-review
/security
/verify
/pentest Avaliar a API local em http://localhost:3000 com escopo autorizado
/computer Abrir o Bloco de Notas e escrever "oi"
```

O agente padrão (`default_agent`) é o `orchestrator`. Ele **não edita arquivos
diretamente**: toda mudança vai para um especialista de escrita, e depois passa
por verificação (`test-runner`) e revisão (`code-reviewer` / `security-reviewer`).

> As tabelas abaixo destacam o **núcleo OCM**. O catálogo completo (82 agentes,
> 109 comandos, 336 skills) fica disponível via `ocm list` e em
> `.opencode/agents/`, `.opencode/commands/` e `.opencode/skills/`.

### Agentes do núcleo OCM

| Agente | Modo | Modelo padrão | Permissões | Use para |
| --- | --- | --- | --- | --- |
| `orchestrator` | primary | flash | sem edição; só subagentes OCM | Planejar, delegar, verificar e reportar |
| `explorer` | subagent | flash | leitura, sem shell | Mapear código, rastrear fluxos, achar símbolos |
| `planner` | subagent | pro | leitura, sem shell | Plano de implementação em fases |
| `architect` | subagent | pro | leitura, sem shell | Decisões de arquitetura, trade-offs, ADRs |
| `implementer` | subagent | flash | edição + shell | Implementar tarefa delimitada com diff mínimo |
| `tdd-guide` | subagent | flash | edição + shell | Red → Green → Refactor com evidência |
| `test-runner` | subagent | flash | shell + leitura, sem edição | Typecheck, lint, testes, coverage, build |
| `code-reviewer` | subagent | flash | leitura + shell, sem edição | Revisão em contexto novo com `file:line` |
| `security-reviewer` | subagent | flash | leitura + shell, sem edição | OWASP Top 10, segredos, auth, injeção |
| `build-error-resolver` | subagent | flash | edição + shell | Corrigir build/type/lint com diff mínimo |
| `refactor-cleaner` | subagent | flash | edição + shell | Remover código morto/duplicação |
| `doc-updater` | subagent | flash | edição + shell | Atualizar README/docs/exemplos/changelog |
| `pentester` | subagent | pro | leitura, sem edição; shell pede aprovação | Avaliação de segurança autorizada + plano de remediação |
| `computer-use` | subagent | flash (1214) | operador de desktop; regras de segurança | Operar apps via `dsh-cua` MCP ou `ocm_desktop_*` |
| `image-designer` | subagent | flash | edição + shell | Analisar o projeto, gerar imagem com `generate_image`, inspecionar com visão, otimizar e integrar no código |
| `cross-reviewer` | subagent | pro | leitura, sem shell/edição | Segunda opinião independente em contexto novo (aponte o `model` para outro provedor para revisão cross-provider) |
| `automation-engineer` | subagent | flash | edição + shell | Integrações via n8n: workflows, webhooks, API `/api/v1`, validação com `n8n-mcp` e boas práticas de idempotência/segurança |
| `media-editor` | subagent | flash | edição + shell | Editar/processar imagens, vídeo e áudio com ffmpeg, ImageMagick, sharp/Pillow e `ffmpeg-media`, preservando originais e verificando com visão |

### Comandos

| Comando | Agente | O que faz |
| --- | --- | --- |
| `/orchestrate` | `orchestrator` | Fluxo completo multiagente para uma tarefa |
| `/plan` | `planner` | Plano detalhado (aguarda confirmação antes de implementar) |
| `/implement` | `implementer` | Implementação delimitada e verificada |
| `/tdd` | `tdd-guide` | Testes primeiro com relatório de evidência |
| `/code-review` | `code-reviewer` | Revisão do diff em contexto novo |
| `/security` | `security-reviewer` | Revisão de segurança de código |
| `/verify` | `test-runner` | Tabela PASS/FAIL/NOT CONFIGURED dos checks |
| `/build-fix` | `build-error-resolver` | Corrige erros de build/tipo |
| `/refactor-clean` | `refactor-cleaner` | Limpeza de código morto/duplicação |
| `/update-docs` | `doc-updater` | Sincroniza documentação com o código |
| `/pentest` | `pentester` | Avaliação de segurança autorizada (local → recon → achados → remediação) |
| `/computer` | `computer-use` | Tarefa em app de desktop com loop observar → agir → verificar |
| `/image` | `image-designer` | Analisa o projeto, gera a imagem, otimiza, coloca no caminho certo e integra no código |
| `/n8n` | `automation-engineer` | Desenha, valida, implementa ou depura workflow n8n / integração de API |
| `/media` | `media-editor` | Edita, converte, otimiza ou processa imagens, vídeo e áudio localmente |

### Skills

| Skill | Quando ativa |
| --- | --- |
| `deepseek-playbook` | Roteamento de modelos, variantes, prompting, Computer Use e recuperação de falhas |
| `multi-agent-orchestration` | Contratos de brief, paralelismo, fan-out/fan-in, loop de reparo |
| `tdd-workflow` | Detecção do runner, RED/GREEN/REFACTOR, casos de borda, coverage |
| `verification-loop` | Typecheck, lint, testes, coverage, build e varredura de segredos |
| `coding-standards` | Imutabilidade, tamanho de funções/arquivos, validação, erros |
| `security-review` | Checklist OWASP Top 10 (2025) e formato de relatório |
| `context-budget` | Manter contexto enxuto com subagentes e leituras direcionadas |
| `pentest-workflow` | Ciclo de avaliação de segurança autorizado, escopo, ferramentas, relatório |
| `computer-use` | Loop observar → agir → verificar com `dsh-cua` ou `ocm_desktop`, regras de segurança |
| `image-generation` | Análise do projeto, escolha de modelo/prompt, inspeção com visão, otimização, destino e integração da imagem |
| `n8n-automation` | Integrações com n8n: REST API `/api/v1`, webhooks, JSON de workflow, `n8n-mcp`, segredos, retries, idempotência e troubleshooting |
| `media-editing` | Edição local de mídia existente: ffmpeg, ImageMagick, sharp/Pillow, `ffmpeg-media`, receitas de vídeo/imagem/áudio, QA visual e segurança |
| `secrets-vault` | Cofre de credenciais do SO (`ocm secrets`): metadados de finalidade/origem/env, `exec` sem imprimir segredo, injeção `{env:...}` nos MCPs |

## Computer Use (DeepSeek V4.1-Flash-1214)

O **DeepSeek V4.1-Flash-1214** tem suporte nativo a Computer Use. O OCM integra
isso ao OpenCode de três formas (detalhes em [`docs/COMPUTER-USE.md`](docs/COMPUTER-USE.md)):

1. **`dsh-cua` (recomendado)** — MCP oficial do DeepSeek Harness:
   `dsh --profile cua-mcp`, ferramentas `cua_get_api_reference`,
   `cua_run_code`, `cua_reset`, com consentimento por app
   (`DSH_CUA_CONSENT=elicit`). Instale o app DeepSeek Harness e adicione o
   comando `dsh`; depois:

   ```bash
   ocm mcp add dsh-cua
   ```

2. **Fallback embutido `ocm_desktop_*`** — funciona sem apps extras (Windows via
   PowerShell/.NET; macOS/Linux best effort). Leitura sempre ativa
   (`info`, `windows`, `screenshot` → PNG lido com `read`); controle (click,
   type, key, scroll, focus, open, clipboard) exige `OCM_DESKTOP_CONTROL=1` no
   ambiente do servidor OpenCode ou `{ "allowControl": true }` na opção do plugin.

3. **Navegador** — `ocm mcp add playwright` e/ou `chrome-devtools` para
   automação/debug de browser (mais confiável que clicar na UI).

O agente `computer-use` segue regras rígidas: só apps autorizados, nunca digitar
senhas/2FA/API keys, sem compras/mensagens externas/exclusões/mudanças de
segurança sem aprovação, parar em UAC/tela bloqueada/diálogos de permissão.

## Geração de imagens (Gemini 3 e outras APIs)

O OpenCode 2 tem a ferramenta nativa **`generate_image`** (experimental), que
aparece quando um provedor conectado expõe um modelo de imagem. O OCM configura
o padrão **`google/gemini-3-pro-image`** (Gemini 3 Pro Image / Nano Banana Pro)
em `experimental.image_generate.model` e adiciona o fluxo de projeto:

```bash
ocm install                                                  # padrão Gemini 3 Pro Image
ocm install --image-model google/gemini-3.1-flash-image      # Nano Banana 2 (rápido)
ocm install --image-model openai/gpt-image-2                 # OpenAI
ocm install --image-model xai/grok-imagine-image-2.0         # xAI
ocm install --no-image-model                                 # não configurar
```

Conecte o provedor com `/connect` ou a env de API (`GEMINI_API_KEY` /
`GOOGLE_API_KEY`, `OPENAI_API_KEY`, `XAI_API_KEY`). O `ocm doctor` mostra o
modelo configurado e avisa se a chave não estiver no ambiente.

Use `/image <pedido>` (ou o orquestrador delega para `image-designer`):

1. O agente **analisa o projeto**: framework, pastas/nomes de assets, design
   tokens, componente/área onde a imagem entra, tamanho/aspect ratio e tema.
2. Define **onde a imagem vai ficar** e a spec (dimensões, formato, variantes,
   paleta, composição, alt text, o que evitar — textos/UI ficam em HTML/CSS/SVG).
3. Gera com `generate_image` (`prompt`, `path`, `model` opcional, `images` para
   referência/edição); o `path` já é o destino final no projeto.
4. Abre o resultado com `read` (visão), verifica se encaixa e refina/regenera
   até 2–3 vezes ou edita a partir da imagem anterior.
5. **Otimiza** (formato/compressão/variantes responsivas) e **integra** no
   código: imports, `alt`, dimensões, lazy loading, `next/image`/`astro:assets`/
   `<img>` e metadata OG/favicon quando for o caso.
6. Roda os checks rápidos e reporta caminho, dimensões, modelo, prompt, alt,
   arquivos alterados e pendências.

Detalhes, tabela de tamanhos e exemplo de prompt em
[`docs/IMAGE-GENERATION.md`](docs/IMAGE-GENERATION.md) e
[`examples/opencode.image-models.jsonc`](examples/opencode.image-models.jsonc).

## Hooks, Rules, perfis de skills e comandos nativos

### Hooks de guardrail (`ocm-hooks`)

Plugin V2 que intercepta `tool.execute.before` antes de shell/edição:

| Perfil | Hooks ativos |
| --- | --- |
| `minimal` | `pre:shell:destructive-guard` (rm -rf /, mkfs, dd em disco, fork bomb...), `pre:git:force-guard` (force push, reset --hard, clean -f), `pre:edit:protect-env` (.env e .git) |
| `standard` (padrão) | minimal + `pre:shell:secret-command-guard` + `pre:edit:secret-write-guard` |
| `strict` | standard + `pre:shell:recursive-delete-guard` + `pre:shell:privilege-guard` (sudo/runas) |

```bash
export OCM_HOOK_PROFILE=standard
export OCM_DISABLED_HOOKS="pre:shell:secret-command-guard,pre:git:force-guard"
```

Os hooks nunca imprimem valores de segredos; caminhos de teste/fixtures e tokens
falsos repetidos são ignorados pelo guard de escrita. O `ocm doctor` mostra o
perfil ativo.

### Rules packs opcionais (do ECC)

22 stacks (`common`, `typescript`, `python`, `react`, `golang`, `rust`, `java`,
`kotlin`, `nuxt`, `vue`, `ruby`, `php`, `swift`, `cpp`, `csharp`, `dart`,
`fsharp`, `arkts`, `angular`, `perl`, `react-native`, `web`) podem ser
adicionados como blocos gerenciados no `AGENTS.md`:

```bash
ocm rules list
ocm rules add common,typescript
ocm rules remove typescript
```

O `ocm uninstall` remove os blocos de rules junto com os demais blocos do OCM.

### Perfis de contexto das 336 skills

Por padrão o OCM instala com perfil **`core`**: as 13 skills OCM ficam
auto-anunciadas e as 323 skills ECC portadas ficam ocultas do catálogo
automático (continuam instaladas e carregáveis via `@skill-id` ou pela tool
`skill`), evitando milhares de tokens por requisição.

```bash
ocm skills list                      # visíveis/ocultas por origem
ocm skills profile core              # padrão: 13 OCM visíveis, 323 ECC ocultas
ocm skills profile minimal           # só 4 essenciais visíveis
ocm skills profile full              # todas as 336 visíveis
ocm skills enable accessibility      # tornar uma skill visível
ocm skills disable tdd-workflow      # ocultar uma skill específica
ocm install --skills-profile full    # escolher o perfil já na instalação
```

Mudanças de perfil atualizam os hashes do manifesto, então `ocm doctor`
continua válido.

### Comandos nativos (sem runtimes externos)

- `/multi-plan`, `/multi-execute`, `/multi-backend`, `/multi-frontend` e
  `/multi-workflow` foram reescritos para usar os subagentes nativos do OCM
  (`planner`, `architect`, `implementer`, `tdd-guide`, `test-runner`,
  `code-reviewer`, `security-reviewer`, `cross-reviewer`...) — não dependem
  mais do `ccg-workflow`/Codex/Antigravity.
- `/astra-review` agora usa o subagente `cross-reviewer` em vez do Codex CLI;
  edite `model:` em `.opencode/agents/cross-reviewer.md` para apontar para outro
  provedor conectado (Gemini/Claude/OpenAI) e ter uma revisão cross-provider
  real.

### Recomendações de MCP no doctor

O `ocm doctor` agora avisa quando faltam MCPs úteis para skills/agentes
portados: `ocm mcp add context7` (docs-lookup/documentation-lookup) e
`ocm mcp add playwright` (e2e-runner/browser-qa).

## Fase 2: memória, sessões, instintos, AgentShield e hooks extras

### Memória, sessões e instintos (vault local)

CLI embutida (padrão `project` → `.ocm/` no repositório; `--scope global` →
`~/.config/opencode/ocm/`):

```bash
ocm memory save --title "Auth design" --content "JWT com rotação..." --kind decision --tags auth
ocm memory search "rotação" --json
ocm memory list | show <id> | remove <id>

ocm sessions save --title "OAuth" --content "Feito: ...; Pendente: ..."
ocm sessions resume latest
ocm sessions list | show <id> | remove <id>

ocm instincts add "Validar input na borda" --trigger "quando receber input externo" \
  --action "validar e rejeitar formatos inválidos na fronteira" --domain security --confidence 0.6
ocm instincts list | status | reinforce <id> | promote <id> | remove <id>
ocm instincts export --file instincts.json
ocm instincts import instincts.json
ocm instincts evolve --json
```

Os comandos `/save-session`, `/resume-session`, `/sessions`, `/learn`,
`/evolve`, `/instinct-status`, `/instinct-export`, `/instinct-import`,
`/promote` e `/projects` foram reescritos para usar essa CLI (sem scripts
Python/Claude antigos). Use `--content`, `--file <arquivo>` ou `--stdin`.

### AgentShield adaptado ao OpenCode

`ocm agentshield [path] [--json]` (e a ferramenta de plugin
`ocm_security_agent_config`) audita `.opencode/agents`, `.opencode/commands`,
`.opencode/skills`, `.opencode/plugins`, `AGENTS.md`, `opencode.jsonc`/`.mcp.json`
e servidores MCP:

- segredos hardcoded (valores redigidos), Unicode invisível e frases de
  prompt-injection em instruções (negações como "do not/never/off-limits" são
  ignoradas para reduzir falsos positivos);
- agentes sem `permissions` explícitas, revisores read-only que permitem edição,
  campos V1 legados;
- comandos apontando para agentes inexistentes ou com campos legados;
- MCPs com `npx -y` sem versão fixada, URL `http://`, credenciais literais em
  `environment`/`headers`;
- permissão `external_directory * allow` e plugins usando `eval`/`new Function`.

O comando `/security-scan` agora usa essa auditoria nativa (e o `ocm-security`
segue com `ocm_security_audit`, segredos, deps, headers e recon).

### Hooks extras e Hookify

O plugin `ocm-hooks` (perfil `standard`/`strict`) agora inclui também:

- `pre:edit:doc-file-warning` (aviso sobre `.md`/`.txt` fora de `docs/`/`skills/`),
  `pre:edit:suggest-compact` (sugere checkpoint após many edits),
  `post:edit:debug-code-warning` (`console.log`/`debugger` após edição);
- `pre:edit:config-protection` (strict: bloqueia edição de configs de
  eslint/prettier/biome/ruff/flake8/stylelint);
- `pre:edit:read-before-edit` (strict gateguard: exige `read` do arquivo
  existente antes de editar);
- `project:hookify`: regras de projeto em `.opencode/hookify/*.md` ou
  `.ocm/hookify/*.md` (ou `.claude/hookify.*.local.md`), com frontmatter
  `name`, `enabled`, `event: bash|file|prompt|stop|all`, `action: warn|block`, `pattern` ou
  `conditions` (`field`, `operator`, `pattern`) e mensagem no corpo.

Avisos (warn/doc/suggest-compact/hookify warn) são injetados como notas no
próximo contexto do modelo; bloqueios (block) lançam erro antes da ferramenta
executar. Perfis/disable continuam via `OCM_HOOK_PROFILE` e
`OCM_DISABLED_HOOKS`.

## Fase 3 e 4: hooks de ciclo de vida, observações, canvases, DB de sessões e worktrees

### Hooks (23 no total)

Além dos 13 hooks da Fase 2, o `ocm-hooks` inclui os 10 hooks abaixo (23 no total):

- `post:edit:format` (standard): formata JS/TS editado com Prettier/Biome local quando há config + binário em `node_modules/.bin`.
- `post:edit:typecheck` (strict): roda `tsc --noEmit` local após editar TS e injeta diagnósticos do arquivo editado.
- `context:context-monitor` (standard): avisa quando o contexto cresce; `OCM_CONTEXT_GATE_MODE=enforce` transforma em ordem de checkpoint/parada limpa (`OCM_CONTEXT_WARN_CHARS`, `OCM_CONTEXT_WARN_INTERVAL`).
- `session:session-start-checkpoint` e `pre:session:compaction-checkpoint` (standard): lembram do último checkpoint no início/compactação da sessão.
- `session:session-end-checkpoint` (standard): grava um checkpoint automático de atividade de ferramentas em `.ocm/sessions/auto-*.md` quando a sessão fica idle ou antes de compactar.
- `post:tool:observation-capture` (standard): registra observações compactas e com segredos redigidos em `.ocm/observations.jsonl`.
- `prompt:hookify` e `stop:hookify` (minimal): avaliam regras Hookify para eventos `prompt` (bloqueia/avisa antes do envio) e `stop` (ao ficar idle; notas entregues no próximo contexto).
- `governance:capture` (minimal): com `OCM_GOVERNANCE_CAPTURE=1`, registra bloqueios em `.ocm/governance.jsonl`.

### Observações automáticas → instintos

As observações de ferramentas coletadas pelo hook alimentam `ocm instincts suggest` (agrupa comandos repetidos como testes/typecheck/lint/build/git e áreas editadas com frequência, com evidência e confiança):

```bash
ocm instincts suggest --json
ocm instincts suggest --apply     # salva os candidatos novos como instintos do projeto
```

Os comandos `/learn`, `/evolve` e `/instinct-*` continuam disponíveis; instintos aplicados usam `source: "observations"`.

### Inspeção do banco de sessões do OpenCode

`ocm sessions inspect` lê o SQLite real do OpenCode em modo somente leitura (`node:sqlite`; `OPENCODE_DB` ou `--db <path>` sobrescrevem o caminho padrão `~/.local/share/opencode/opencode.db`), listando sessões, modelo/agente, custo, tokens, contagem de mensagens e estatísticas agregadas:

```bash
ocm sessions inspect --limit 10
ocm sessions inspect --query "auth" --json
ocm sessions inspect --db C:\caminho\opencode.db --limit 5
```

### Plan Canvas e UI Canvas locais

Portados do ECC em `scripts/` (`plan-canvas.js`, `ui-canvas.js`, `lib/plan-canvas`, `lib/ui-canvas`) com estado padrão em `~/.config/opencode/ocm/plan-canvas`:

```bash
ocm canvas plan open .ocm/plans/feature.plan.md
ocm canvas plan await .ocm/plans/feature.plan.md
ocm canvas ui open components/card.html --viewport mobile
```

Também disponíveis como bins `ocm-plan-canvas`/`ocm-ui-canvas`; comandos/skills `plan-canvas` e `ui-canvas` atualizados. O servidor é loopback local com guarda de host/origem.

### Worktrees e orquestração nativos

O CLI `ocm worktree` substitui os scripts tmux/dmux externos do ECC sem dependências:

```bash
ocm worktree status [--json] [--conflicts] [--stale] [--cleanup-plan]
ocm worktree create feature-auth [--base main] [--branch ocm/feature-auth] [--path <dir>]
ocm worktree remove feature-auth [--force]
ocm worktree plan plan.json --execute     # cria worktrees + task.md/handoff.md/status.md por worker
ocm worktree cleanup [--apply]            # remove apenas worktrees 100% merged
```

Estados de ciclo de vida (`main`, `detached`, `dirty`, `conflict`, `merge-ready`, `merged`, `stale`, `idle`), previsão de conflitos com `git merge-tree`, plano de limpeza seguro (nunca remove trabalho dirty/não mergeado). O plano JSON aceita `workers: [{ name, task }]` (ou `tasks`), com arquivos de coordenação em `.ocm/orchestration/<session>/` e prompt sugerido de subagente para cada worker. Skills `dmux-workflows`, `team-agent-orchestration`, `gan-style-harness`, `orch-pipeline` e `continuous-agent-loop` apontam para esse fluxo nativo + agentes `gan-*`.

### MCPs de memória e externos

- `ocm mcp add ocm-memory`: servidor MCP stdio local (`bin/ocm-memory-mcp.mjs`) com `memory_save`, `memory_search`, `memory_list` e `memory_read` sobre o vault de `ocm memory`.
- Catálogo com **17 presets**: adicionados `firecrawl`, `exa`, `jira` (mcp-atlassian), `linear` (remoto oficial OAuth), `notion` (oficial) além de `n8n-mcp` e `ffmpeg-media`. Detalhes em [`docs/MCP.md`](docs/MCP.md).

## Segurança, Pentest e Remediação

Detalhes em [`docs/SECURITY.md`](docs/SECURITY.md).

### Ferramentas embutidas (plugin `ocm.security`)

| Ferramenta | Função |
| --- | --- |
| `ocm_security_audit` | Auditoria local: segredos + dependências + ferramentas instaladas |
| `ocm_security_secrets` | Detecta tokens/chaves/credenciais hardcoded (reporta só `file:line:kind`, valor redigido) |
| `ocm_security_deps` | `npm audit --json` + orientação para Python/Go/Rust |
| `ocm_security_headers` | Headers HTTP (HSTS, CSP, XCTO, clickjacking, cookies, banners) |
| `ocm_pentest_recon` | DNS, headers, TLS, `robots.txt`, `security.txt` |
| `ocm_security_tools` | Lista CLIs de segurança e computer-use detectados |
| `ocm_security_agent_config` | AgentShield: auditoria de agentes, comandos, skills, plugins, AGENTS.md e configs OpenCode/MCP |

### Regras de escopo

- **Allowlist obrigatória** para rede: `OCM_SECURITY_ALLOWLIST` (aceita host
  exato, `*.dominio.com`, `.dominio.com`). Sem ela, só `localhost`/`127.0.0.1`/`::1`.
- Endpoints de metadata de nuvem são sempre bloqueados; redirects são
  revalidados a cada salto.
- Apenas testes **autorizados**; proibido DoS, força bruta, payload destrutivo,
  exfiltração, persistência, movimento lateral, engenharia social.
- `pentester` não edita arquivos e roda shell com aprovação (`ask`); correções
  vão para `implementer` e revisão para `security-reviewer`.
- MCPs opcionais: `pentest-method` (metodologia offline) e `pentest-anything`
  (Semgrep/Trivy/SQLMap/Nuclei com escopo no código; alvos ativos só por humano
  via `npx -y pentest-anything@2.6.0 scope add`; `PTA_ALLOW_AGENT_SCOPE=0`).

## MCPs curados

```bash
ocm mcp list                          # catálogo + status
ocm mcp add dsh-cua,playwright        # adiciona e faz backup do estado anterior
ocm mcp add memory --disabled         # adiciona desabilitado
ocm mcp remove playwright             # restaura/remove só o que o OCM gerencia
ocm install --mcp pentest-method      # instala OCM + MCP juntos

# Automação e mídia (novos):
ocm mcp add n8n-mcp                   # workflows n8n: docs/validação + gestão via N8N_API_URL/N8N_API_KEY
ocm mcp add ffmpeg-media              # edição local de vídeo/áudio via MCP (ffmpeg/ffprobe + Python 3.9+)

# Projetos/pesquisa:
ocm mcp add jira,linear,notion        # Jira/Confluence (env), Linear (OAuth remoto) e Notion (NOTION_TOKEN)
ocm mcp add firecrawl,exa             # pesquisa web profunda (FIRECRAWL_API_KEY / EXA_API_KEY)
```

Catálogo completo e observações em [`docs/MCP.md`](docs/MCP.md).

## Cofre de credenciais (`ocm secrets`)

O OCM guarda credenciais no **cofre do sistema operacional** — Windows DPAPI
(`CurrentUser`), macOS Keychain ou Linux libsecret (`secret-tool`) — e **nunca
em texto puro**. A metadata local (`.ocm/secrets.json` no projeto ou
`~/.config/opencode/ocm/secrets.json` no escopo global) tem só o que a IA precisa
para saber **para que serve e de onde veio**: `id`, `label`, `provider`, `env`,
`purpose`, `source`, `owner`, `notes`, `backend` e timestamps — **sem o valor**.

```bash
ocm secrets backend                              # backend ativo e disponibilidade
ocm secrets list [--json]                        # metadados; valor mascarado ********
ocm secrets show <id> [--json] [--reveal]        # metadados; --reveal imprime o valor
ocm secrets add <id> --env VAR --label "..." --purpose "..." --source "..." --value-stdin
ocm secrets update <id> --purpose "..." --notes "..." --value-stdin
ocm secrets remove <id>
ocm secrets exec <id[,id...]> -- <comando>       # injeta env no comando sem imprimir o segredo
ocm secrets exec --all -- opencode               # injeta tudo para MCPs {env:...} funcionarem
```

- Se o backend do SO não estiver disponível, o comando **falha** (sem fallback
  em texto puro).
- `list`/`show` mascaram o valor; `exec` é o caminho recomendado. `reveal` só
  quando for realmente necessário e nunca deve ser ecoado em resposta/log.
- `.ocm/secrets*.json` está no `.gitignore` e protegido contra escrita direta
  pelos hooks — altere via `ocm secrets`.
- Detalhes e regras em [`docs/CREDENTIALS.md`](docs/CREDENTIALS.md) e na skill
  `secrets-vault`.

### Automação n8n e edição de mídia

- **`/n8n` / `automation-engineer`:** integra sistemas via webhooks, API pública
  do n8n (`/api/v1`, `X-N8N-API-KEY`, `Idempotency-Key`, execuções) e o MCP
  opcional `n8n-mcp`. Sem credenciais o `n8n-mcp` ainda serve documentação de
  nós, templates e validação de workflow; com `N8N_API_URL` + `N8N_API_KEY` no
  ambiente do servidor OpenCode habilita ferramentas de gestão. Nunca ativar,
  alterar ou apagar workflows de produção sem aprovação.
- **`/media` / `media-editor`:** edita/processa mídia existente com `ffmpeg`,
  `ffprobe`, ImageMagick (`magick`), `sharp`/Pillow e opcionalmente o MCP
  `ffmpeg-media` (`ffmpeg-skill`). Preserva originais, valida metadata e faz QA
  visual com `read`/contact sheet. Para gerar arte nova com IA, use `/image`.
- **Configs de exemplo:** `examples/opencode.mcp-automation-media.jsonc`.

## Variáveis de ambiente

| Variável | Efeito |
| --- | --- |
| `OCM_SECURITY_ALLOWLIST` | Hosts permitidos para ferramentas de rede (`host,*.dominio.com`) |
| `OCM_DESKTOP_CONTROL=1` | Habilita ferramentas de controle do `ocm_desktop_*` |
| `DSH_CUA_CONSENT` | Consentimento do MCP `dsh-cua`: `elicit` (padrão) ou `allow` |
| `N8N_API_URL` / `N8N_API_KEY` | Instância e chave da API pública do n8n (usadas pelo `n8n-mcp` e integrações) |
| `N8N_MCP_ACCESS_TOKEN` | Token opcional do MCP nativo do n8n (recursos extras do `n8n-mcp`) |
| `FFMPEG_SKILL_ROOTS` | Diretórios permitidos para o MCP `ffmpeg-media` ler/gravar mídia |
| `OCM_HOOK_PROFILE` | Perfil dos hooks `ocm-hooks`: `minimal`, `standard` (padrão) ou `strict` |
| `OCM_DISABLED_HOOKS` | IDs de hooks a desativar, separados por vírgula (ex.: `pre:git:force-guard`) |
| `OCM_CONTEXT_WARN_CHARS` | Limite de caracteres do contexto para o aviso do `context-monitor` (padrão 250000) |
| `OCM_CONTEXT_WARN_INTERVAL` | Intervalo de crescimento para reemitir o aviso de contexto (padrão 100000) |
| `OCM_CONTEXT_GATE_MODE` | `enforce` transforma o aviso em ordem de checkpoint/parada limpa |
| `OCM_GOVERNANCE_CAPTURE` | `1` registra bloqueios dos hooks em `.ocm/governance.jsonl` |
| `OPENCODE_DB` | Caminho alternativo do SQLite do OpenCode para `ocm sessions inspect` |
| `OCM_POWERSHELL` | Executável PowerShell alternativo no Windows |
| `NO_COLOR` | Desliga cores na CLI |

## CLI `ocm`

```text
ocm install [opções]      Instala agentes, comandos, skills, plugins e config
ocm uninstall [--dry-run] Remove apenas o que o OCM instalou (restaura config)
ocm doctor [--json]       Verifica instalação, config, MCP, env e ferramentas
ocm mcp <list|add|remove> Gerencia servidores MCP do catálogo
ocm rules <list|add|remove> Gerencia rules packs ECC opcionais no AGENTS.md
ocm skills <list|profile|enable|disable> Controla visibilidade/contexto das skills
ocm memory <save|search|list|show|remove> Vault local de memórias
ocm sessions <save|list|show|resume|remove|inspect> Checkpoints + inspeção do DB do OpenCode
ocm instincts <add|list|status|suggest|reinforce|promote|remove|export|import|evolve> Instintos aprendidos
ocm secrets <backend|list|show|reveal|add|update|remove|exec> Cofre de credenciais do SO
ocm worktree <status|create|remove|plan|cleanup> Worktrees git nativos + orquestração de workers
ocm canvas <plan|ui> ...  Plan/UI Canvas locais no navegador
ocm agentshield [path] [--json] Auditoria AgentShield de configs/agentes do OpenCode
ocm tools [--json]        Detecta ferramentas externas (segurança/computer-use/core)
ocm list [--json]         Lista agentes, comandos e skills incluídos
ocm models [--json]       Mostra presets de provedor e modelos padrão
ocm version               Versão
ocm help                  Ajuda completa
```

Opções úteis do `install`: `--scope global|project` (padrão `global`),
`--dir <path>`, `--dry-run`, `--force`, `--no-config`, `--with-agents-md`,
`--inherit-model`, `--provider`, `--model`, `--deep-model`, `--image-model`,
`--no-image-model`, `--skills-profile <minimal|core|full>`, `--mcp <ids>`,
`--provider-id`, `--provider-name`, `--base-url`, `--api-key-env`, `--model-id`,
`--model-name`, `--reasoning-field`, `--context-limit`, `--output-limit`.

## DeepSeek V4.1

- **Roteamento:** `flash` para execução, revisão e Computer Use; `pro` para
  planejamento, arquitetura e análise de segurança. Ajuste com `--model` /
  `--deep-model` ou editando `.opencode/agents/*.md`.
- **Variantes de sampling:** DeepSeek só aplica `temperature` com thinking
  desligado. Veja [`examples/opencode.deepseek-variants.jsonc`](examples/opencode.deepseek-variants.jsonc).
- **Disciplina de execução:** prompts numerados, planejamento curto primeiro,
  leituras em paralelo, um escritor por vez, revisão em contexto novo, evidência
  real de comandos e parada após duas falhas iguais.

## Estrutura do repositório

```text
opencode-master/
├─ .opencode/
│  ├─ agents/              # 82 agentes em Markdown (18 OCM + 64 ECC portados)
│  ├─ commands/            # 109 comandos (15 OCM + 94 ECC portados)
│  ├─ skills/              # 336 skills (13 OCM + 323 ECC portadas com arquivos de apoio)
│  └─ plugins/
│     ├─ ocm/              # plugin base: ocm_git_summary + lembrete OCM
│     ├─ ocm-security/     # 7 ferramentas de segurança/pentest + AgentShield
│     ├─ ocm-desktop/      # 12 ferramentas de desktop (computer-use fallback)
│     └─ ocm-hooks/        # guardrails pré-ferramenta (minimal/standard/strict)
├─ rules/                  # 22 rules packs ECC opcionais (common, typescript...)
├─ bin/ocm.mjs             # entrada da CLI (bins: ocm, ocm-memory-mcp, ocm-plan-canvas, ocm-ui-canvas)
├─ scripts/                # Plan Canvas / UI Canvas (servidores locais + UI)
├─ src/                    # CLI, instalador, doctor, presets, config, MCP, tools, vaults, secrets, opencode-db, worktrees
├─ examples/               # configs de exemplo (provedores, MCPs e imagem)
├─ docs/                   # ARCHITECTURE, PROVIDERS, COMPUTER-USE, SECURITY, MCP, IMAGE-GENERATION, ECC-PARITY
├─ test/                   # testes (node --test + tsx)
├─ opencode.jsonc          # config V2 padrão do repositório
├─ AGENTS.md               # instruções do projeto para o OpenCode
└─ package.json
```

## Desenvolvimento

```bash
npm install
npm run check       # typecheck dos plugins + testes
npm test
npm run typecheck
npm run pack:dry    # confere o conteúdo do pacote npm
```

## Créditos e licença

MIT — veja [LICENSE](LICENSE) e [NOTICE](NOTICE). Adaptado de
[affaan-m/ECC](https://github.com/affaan-m/ECC) (MIT, Copyright (c) 2026 Affaan
Mustafa). Este projeto não é afiliado nem endossado pelo ECC.
