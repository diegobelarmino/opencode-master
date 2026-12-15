# OpenCode Master (OCM)

Projeto completo de multiagentes para **OpenCode 2**, inspirado no
[ECC](https://github.com/affaan-m/ECC) e afinado para **DeepSeek V4.1** —
incluindo **Computer Use** (DeepSeek V4.1-Flash-1214), **geração de imagens
orientada ao projeto** (Gemini 3 / qualquer API de imagem conectada), **kit de
segurança/pentest** e **MCPs curados** — funcionando com qualquer provedor/LLM
do OpenCode (DeepSeek oficial, OpenCode Go, gateways OpenAI-compatíveis, Ollama,
Anthropic, OpenAI...).

> **Catálogo ECC completo portado e melhorado:** todos os **72 agentes**, **328
> skills** e **99 comandos** canônicos do ECC estão no OCM em formato nativo do
> OpenCode 2, além de agentes/skills/comandos/plugins extras do OCM — **80
> agentes, 333 skills e 107 comandos** no total. Onde o ID já existia (8 agentes,
> 5 skills, 5 comandos), a versão OCM aprimorada é mantida. Também foram
> trazidos **hooks de guardrail + hookify** (`ocm-hooks`), **22 rules packs
> opcionais**, **perfis de contexto para as 333 skills**, **vault local de
> memória/sessões/instintos** (`ocm memory`, `ocm sessions`, `ocm instincts`),
> **AgentShield adaptado ao OpenCode** (`ocm agentshield`) e os comandos
> `multi-*`/`astra-review` reescritos para orquestração nativa + `cross-reviewer`.
> Veja [`docs/ECC-PARITY.md`](docs/ECC-PARITY.md) para detalhes e para o que
> ainda falta (canvas/orquestração de worktrees/GAN, MCPs externos etc.).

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
| Agentes | 80 | `orchestrator` + 79 especialistas: 16 agentes OCM (inclui `pentester`, `computer-use`, `image-designer`, `cross-reviewer`) + 64 agentes ECC portados (revisores por linguagem, `e2e-runner`, `database-reviewer`, `docs-lookup`, `performance-optimizer` etc.) |
| Comandos | 107 | Os 13 comandos OCM abaixo + 94 comandos ECC portados (`/security-scan`, `/go-review`, `/evolve`, `/prp-plan`, `/plan-canvas`, `/multi-plan`...) |
| Skills | 333 | 10 skills OCM + 323 skills ECC portadas com arquivos de apoio (perfil `core` esconde as 323 ECC do auto-anúncio por padrão, mantendo-as carregáveis via `@skill-id`) |
| Plugins V2 | 4 | `ocm` (git summary/lembrete), `ocm-security` (7 ferramentas incl. AgentShield), `ocm-desktop` (12 ferramentas), `ocm-hooks` (13 guardas/avisos + hookify) |
| Vaults/CLI | — | `ocm memory`, `ocm sessions`, `ocm instincts`, `ocm agentshield`, `ocm rules`, `ocm skills`, `ocm mcp`, `ocm doctor`, `ocm tools` |
| Rules packs | 22 | `common`, `typescript`, `python`, `react`, `golang`, `rust`, `java`, ... opcionais via `ocm rules add` |
| MCPs curados | 9 | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `pentest-anything`, `pentest-method` |
| CLI | 1 | `ocm` — install, doctor, uninstall, mcp, tools, list, models |

Tudo é **nativo do OpenCode 2**: agentes em Markdown com frontmatter V2
(`mode`, `model`, `permissions`), comandos V2, skills em `.opencode/skills/` e
plugins V2 (`Plugin.define`).

## Requisitos

- [OpenCode](https://opencode.ai) 2.x (validado com **2.4.4**)
- Node.js **18.17+**
- Git (opcional, para o repositório e para o comando `ocm_git_summary`)

Opcionais (detectados por `ocm tools` e `ocm doctor`):

- **DeepSeek Harness** (`dsh`) para o MCP oficial `dsh-cua` de Computer Use
- CLIs de segurança (`semgrep`, `gitleaks`, `trivy`, `nmap`, `nuclei`, `ffuf`,
  `sqlmap`, `nikto`, `osv-scanner`...) e `docker`/`gh`/`python`/`uvx`

## Instalação

Escolha **um** caminho:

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

> As tabelas abaixo destacam o **núcleo OCM**. O catálogo completo (79 agentes,
> 107 comandos, 333 skills) fica disponível via `ocm list` e em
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

### Perfis de contexto das 333 skills

Por padrão o OCM instala com perfil **`core`**: as 10 skills OCM ficam
auto-anunciadas e as 323 skills ECC portadas ficam ocultas do catálogo
automático (continuam instaladas e carregáveis via `@skill-id` ou pela tool
`skill`), evitando milhares de tokens por requisição.

```bash
ocm skills list                      # visíveis/ocultas por origem
ocm skills profile core              # padrão: 10 OCM visíveis, 323 ECC ocultas
ocm skills profile minimal           # só 4 essenciais visíveis
ocm skills profile full              # todas as 333 visíveis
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
  `name`, `enabled`, `event: bash|file|all`, `action: warn|block`, `pattern` ou
  `conditions` (`field`, `operator`, `pattern`) e mensagem no corpo.

Avisos (warn/doc/suggest-compact/hookify warn) são injetados como notas no
próximo contexto do modelo; bloqueios (block) lançam erro antes da ferramenta
executar. Perfis/disable continuam via `OCM_HOOK_PROFILE` e
`OCM_DISABLED_HOOKS`.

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
```

Catálogo completo e observações em [`docs/MCP.md`](docs/MCP.md).

## Variáveis de ambiente

| Variável | Efeito |
| --- | --- |
| `OCM_SECURITY_ALLOWLIST` | Hosts permitidos para ferramentas de rede (`host,*.dominio.com`) |
| `OCM_DESKTOP_CONTROL=1` | Habilita ferramentas de controle do `ocm_desktop_*` |
| `DSH_CUA_CONSENT` | Consentimento do MCP `dsh-cua`: `elicit` (padrão) ou `allow` |
| `OCM_HOOK_PROFILE` | Perfil dos hooks `ocm-hooks`: `minimal`, `standard` (padrão) ou `strict` |
| `OCM_DISABLED_HOOKS` | IDs de hooks a desativar, separados por vírgula (ex.: `pre:git:force-guard`) |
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
ocm sessions <save|list|show|resume|remove> Checkpoints de sessão
ocm instincts <add|list|status|reinforce|promote|remove|export|import|evolve> Instintos aprendidos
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
│  ├─ agents/              # 79 agentes em Markdown (15 OCM + 64 ECC portados)
│  ├─ commands/            # 107 comandos (13 OCM + 94 ECC portados)
│  ├─ skills/              # 333 skills (10 OCM + 323 ECC portadas com arquivos de apoio)
│  └─ plugins/
│     ├─ ocm/              # plugin base: ocm_git_summary + lembrete OCM
│     ├─ ocm-security/     # 6 ferramentas de segurança/pentest
│     ├─ ocm-desktop/      # 12 ferramentas de desktop (computer-use fallback)
│     └─ ocm-hooks/        # guardrails pré-ferramenta (minimal/standard/strict)
├─ rules/                  # 22 rules packs ECC opcionais (common, typescript...)
├─ bin/ocm.mjs             # entrada da CLI
├─ src/                    # CLI, instalador, doctor, presets, config, MCP, tools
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
