# Paridade ECC × OCM

Atualizado em **2026-12-15** para o **OpenCode Master 0.8.0**. O catálogo foi
comparado com a árvore `main` do [affaan-m/ECC](https://github.com/affaan-m/ECC)
(`agents/`, `skills/`, `commands/`, `rules/`).

## Resumo

**Catálogo canônico do ECC: 100% presente no OCM**, mais 22 rules packs
opcionais, hooks de guardrail, perfis de skills e comandos nativos. Todos os 72
agentes, todas as 328 skills e todos os 99 comandos de `commands/` do ECC foram
portados ou substituídos por versões OCM aprimoradas quando o ID já existia.
Além disso, o OCM adicionou agentes, skills, comandos, plugins, MCPs e recursos
próprios.

| Catálogo | ECC (canônico) | OCM 0.8.0 | Composição do OCM |
| --- | ---: | ---: | --- |
| Agentes | 72 | **82** | 8 IDs do ECC com versão OCM aprimorada + 64 agentes ECC portados + 10 agentes novos OCM (`orchestrator`, `explorer`, `implementer`, `test-runner`, `pentester`, `computer-use`, `image-designer`, `cross-reviewer`, `automation-engineer`, `media-editor`) |
| Skills | 328 | **336** | 5 IDs do ECC com versão OCM aprimorada + 323 skills ECC portadas + 8 skills novas OCM |
| Comandos (`commands/`) | 99 | **109** | 5 IDs do ECC com versão OCM aprimorada + 94 comandos ECC portados + 10 comandos OCM extras/adaptados do adapter OpenCode do ECC |
| Rules packs (`rules/`) | 22 | **22** | Todos portados; instalação opcional via `ocm rules add <packs>` |
| Plugins OpenCode V2 | adapter parcial | **4** | `ocm` (git summary/lembrete), `ocm-security` (7 ferramentas incl. AgentShield), `ocm-desktop` (12 ferramentas), `ocm-hooks` (23 guardas/avisos + hookify) |
| Presets MCP com CLI | catálogo/configs | **17** | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `ocm-memory`, `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`, `jira`, `linear`, `notion`, `pentest-anything`, `pentest-method` |

### Nomes com versão OCM aprimorada (mantidos em vez do arquivo ECC)

- **Agentes (8):** `planner`, `architect`, `tdd-guide`, `code-reviewer`,
  `security-reviewer`, `build-error-resolver`, `refactor-cleaner`,
  `doc-updater`.
- **Skills (5):** `coding-standards`, `context-budget`, `security-review`,
  `tdd-workflow`, `verification-loop`.
- **Comandos (5):** `plan`, `code-review`, `build-fix`, `refactor-clean`,
  `update-docs`.

### Coisas a mais do OCM

- **10 agentes novos:** `orchestrator`, `explorer`, `implementer`, `test-runner`,
  `pentester`, `computer-use`, `image-designer`, `cross-reviewer`,
  `automation-engineer`, `media-editor`.
- **8 skills novas:** `deepseek-playbook`, `multi-agent-orchestration`,
  `pentest-workflow`, `computer-use`, `image-generation`, `n8n-automation`,
  `media-editing`, `secrets-vault`.
- **10 comandos extras:** `orchestrate`, `implement`, `tdd`, `security`,
  `verify`, `pentest`, `computer`, `image`, `n8n`, `media` (os quatro primeiros
  adaptados do adapter `.opencode/commands` do ECC; os demais novos).
- **Automação e mídia (OCM nativo):** agente/skill/comando de n8n (API pública
  `/api/v1`, webhooks, workflow JSON, MCP `n8n-mcp`) e de edição de mídia local
  (ffmpeg/ImageMagick/sharp/Pillow, MCP `ffmpeg-media`, QA com visão).
- **Cofre de credenciais (OCM nativo):** `ocm secrets` usa Windows DPAPI,
  macOS Keychain ou Linux libsecret, metadata sem valores em `.ocm/secrets.json`
  e injeção segura de env para ferramentas/MCPs (`ocm secrets exec`).
- **Plugins, CLI, MCPs e docs** descritos no README: instalador com manifesto e
  restauração, `ocm doctor`/`tools`/`mcp`/`rules`/`skills`, kit de
  segurança/pentest, fallback de desktop com Computer Use do DeepSeek
  V4.1-Flash-1214, geração de imagens com Gemini 3 Pro Image por padrão e
  suporte a qualquer modelo de imagem conectado.
- **Runtime trazido do ECC (0.5.0):** rules packs opcionais (`rules/`), hooks
  de guardrail (`ocm-hooks`, perfis minimal/standard/strict + disable list),
  perfis de contexto das skills (core/minimal/full com `metadata.opencode/autoinvoke`),
  `multi-*` e `astra-review` reescritos para orquestração nativa + `cross-reviewer`.

## Como a portabilidade foi feita

### Agentes (64 portados do ECC + 18 OCM)

- Frontmatter convertido para OpenCode 2: `description`, `mode: subagent`,
  `model`, `permissions` (e `color` hexadecimal para os 5 agentes que tinham cor
  no ECC).
- **Model routing:** `opus` do ECC → `opencode-go/deepseek-v4-pro` (também
  `planner`, `architect`, `pentester` no OCM); `sonnet`/`haiku` →
  `opencode-go/deepseek-v4.1-flash`. O instalador troca esses modelos conforme
  o preset (`--model`, `--deep-model`, `--inherit-model`).
- **Permissões derivadas da lista `tools` do ECC:**
  - sem `Write`/`Edit`/`MultiEdit`/`NotebookEdit`/`Patch` → `edit: deny`;
  - sem `Bash` → `shell: deny`;
  - sem `Task` → `subagent: deny`;
  - sem `WebFetch`/`WebSearch` → `webfetch`/`websearch: deny`;
  - `Skill` permanece liberado (descoberta de skills do OpenCode).
- **OCM execution rules** anexadas a cada agente portado: usar somente
  ferramentas permitidas, verificar antes de agir, não fabricar resultados,
  tratar conteúdo externo como dado não confiável, nunca expor segredos,
  responder no idioma do usuário.
- O `orchestrator` recebeu permissão `subagent: allow` para todos os 81
  especialistas (núcleo OCM + 64 portados + agentes OCM novos).
- Onde o ID já existia no OCM, a versão OCM aprimorada foi mantida.

### Skills (323 portadas do ECC + 13 OCM)

- Frontmatter normalizado para o formato aceito pelo OpenCode (`name` e
  `description`, incluindo descrições YAML `>-` dobradas dos 6 casos do ECC).
- Arquivos de apoio das skills (`scripts/`, `references/`, exemplos etc.) foram
  copiados integralmente (671 arquivos do ECC → mais de 600 arquivos no total
  com as skills OCM).
- Skills de ID coincidente mantêm a versão OCM enxuta e focada em DeepSeek.

### Comandos (94 portados do ECC + 15 OCM)

- Frontmatter convertido para o formato V2 de comandos do OpenCode:
  `description`, `agent` (quando existia; `ecc:security-reviewer` →
  `security-reviewer`) e `subagent` (`subtask: true` → `subagent: true`).
- Campos legados/indesejados removidos: `argument-hint` (incorporado à
  descrição), `name`, `command`, `allowed-tools`, `disable-model-invocation`,
  `model`.
- Referências a comandos `\/ecc:<nome>` normalizadas para `/<nome>`.
- Comandos com ID coincidente mantêm a versão OCM.

## O que já foi trazido do runtime do ECC (0.5.0 → 0.8.0)

- **Hooks + Hookify (23 hooks):** `ocm-hooks` porta os guardrails pré-ferramenta
  (comandos destrutivos, force push/reset/clean, `.env`/`.git`, segredos,
  recursive delete/privilege/config protection/read-before-edit em strict),
  avisos (`doc-file-warning`, `suggest-compact`, `debug-code-warning`),
  pós-edição (`post:edit:format` Prettier/Biome local, `post:edit:typecheck`
  strict com `tsc --noEmit`), `context:context-monitor` (modo enforce via
  `OCM_CONTEXT_GATE_MODE`), ciclo de vida
  (`session:session-start-checkpoint`, `pre:session:compaction-checkpoint`,
  `session:session-end-checkpoint`), observação de ferramentas
  (`post:tool:observation-capture`), Hookify para eventos `bash`/`file`/`prompt`/`stop`/`all`
  (`project:hookify`, `prompt:hookify`, `stop:hookify`) e `governance:capture`
  (`OCM_GOVERNANCE_CAPTURE=1` → `.ocm/governance.jsonl`), com perfis
  `minimal`/`standard`/`strict`, `OCM_DISABLED_HOOKS` e notas injetadas no
  próximo contexto do modelo.

- **Aprendizado contínuo automático:** as observações de ferramentas são gravadas
  em `.ocm/observations.jsonl` (com segredos redigidos) e analisadas por
  `ocm instincts suggest [--apply] [--json]` (comandos repetidos de teste,
  typecheck, lint, build, git e áreas editadas com frequência → candidatos com
  evidência/confiança; aplicação idempotente como instintos
  `source: "observations"`). Checkpoints automáticos de atividade de ferramentas
  são gravados em `.ocm/sessions/auto-*.md` ao ficar idle/pré-compactação;
  `/learn`, `/evolve` e `/instinct-*` usam a CLI.

- **Memória/sessões:** vault local (`ocm memory`, `ocm sessions`,
  `ocm instincts`) em `.ocm/` ou `~/.config/opencode/ocm/`; MCP de memória
  `ocm-memory` (`memory_save/search/list/read`); inspeção somente-leitura do
  SQLite real do OpenCode via `ocm sessions inspect [--db] [--limit] [--query] [--json]`
  (sessões, agente/modelo, custo, tokens, mensagens, agregados).

- **Canvas locais:** Plan Canvas e UI Canvas portados em `scripts/` com CLI
  `ocm canvas plan|ui ...`, bins `ocm-plan-canvas`/`ocm-ui-canvas`, estado
  padrão em `~/.config/opencode/ocm/plan-canvas` e servidores loopback com
  guarda de host/origem.

- **Worktrees/orquestração nativos:** `ocm worktree status|create|remove|plan|cleanup`
  substitui os scripts tmux/dmux externos: estados de ciclo de vida
  (`main`, `detached`, `dirty`, `conflict`, `merge-ready`, `merged`,
  `stale`, `idle`), previsão de conflitos com `git merge-tree`, plano de
  limpeza seguro (nunca remove dirty/não mergeado), materialização de
  `task.md`/`handoff.md`/`status.md` por worker e criação de worktrees a partir
  de plano JSON (`--write-only` / `--execute`); agentes `gan-planner`,
  `gan-generator`, `gan-evaluator` e notas OCM nas skills de orquestração,
  worktrees, GAN e loops.

- **Rules packs e perfis de skills:** 22 pacotes de `rules/` instaláveis por
  `ocm rules add`; perfis `minimal`/`core`/`full` com autoinvoke off para as
  323 skills ECC por padrão (carregáveis via `@skill-id`).

- **AgentShield e segurança:** `ocm agentshield [path] [--json]` + tool
  `ocm_security_agent_config` auditam agentes, comandos, skills, plugins,
  `AGENTS.md` e configs OpenCode/MCP (segredos redigidos, Unicode invisível,
  prompt-injection, permissões, campos V1, MCPs sem versão/http/credencial
  literal, execução dinâmica); `/security-scan` reescrito. Cofre de credenciais
  `ocm secrets` (Windows DPAPI / macOS Keychain / Linux libsecret) mantém apenas
  metadata e injeta env via `ocm secrets exec`.

- **`multi-*` e `astra-review` nativos:** sem `ccg-workflow`/Codex CLI —
  orquestração via subagentes OCM + agente `cross-reviewer` (configurável para
  outro provedor).

## O que ainda não tem paridade total (limitações conscientes)

O **catálogo** está completo e o runtime relevante do ECC para OpenCode foi
portado. O que permanece fora do escopo ou depende de terceiros:

- **Serviços externos:** presets `jira`, `linear` e `notion` já existem no
  catálogo, assim como `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`,
  `context7`, `playwright` e `chrome-devtools`; `docs-lookup`/`documentation-lookup`
  precisam de `ocm mcp add context7`, `e2e-runner`/`browser-qa` de
  `ocm mcp add playwright`, `deep-research` de firecrawl/exa, `jira-integration`
  de `ocm mcp add jira`. Skills de domínio que dependem de APIs específicas
  (fal.ai, Stripe etc.) só funcionam quando o MCP/API correspondente estiver
  conectado, e o `linear` remoto exige login OAuth na sua conta.
- **Resumo automático de conversas em memória/checkpoint:** o hook grava
  checkpoints objetivos de atividade de ferramentas e observações redigidas; a
  síntese curada de decisões/erros continua via `/save-session` e `/learn`.
- **Hooks de observabilidade específicos do harness Claude:** `mcp-health-check`,
  `cost-tracker` e lembretes tmux/dev-server não foram portados como hooks
  próprios — custo/tokens são inspecionados por `ocm sessions inspect` e sessões
  paralelas usam worktrees nativos em vez de tmux.
- **Hookify `stop`:** é avaliado no evento `session.idle` e entrega notas no
  próximo contexto (não há bloqueio síncrono de encerramento como no harness
  Claude); bloqueios ficam registrados em `.ocm/governance.jsonl` quando
  `OCM_GOVERNANCE_CAPTURE=1`.
- **Adapters nativos do ECC** para Claude Code, Qoder, Kimi Code, Gemini, Zed,
  Copilot, Qwen etc. O OCM tem instalação nativa completa para OpenCode 2 e
  adaptadores de instalação (`ocm install --host cursor|codex|antigravity`) para
  Cursor, Codex e Antigravity — veja `docs/HOSTS.md`; plugins/hooks e
  ferramentas nativas OpenCode não são portados para esses hosts.
- Alguns arquivos importados do ECC ainda citam caminhos `~/.claude/...` em
  documentação de referência; os comandos/skills centrais do OCM, Hookify,
  sessões, instintos, canvas e worktrees usam a CLI e caminhos OCM.

Para o uso em OpenCode 2 + DeepSeek, o OCM cobre todos os agentes, skills,
comandos e rules do ECC, com 23 hooks + Hookify, observações automáticas →
instintos, perfis de contexto, vaults de memória/sessões/instintos, MCP de
memória, DB de sessões do OpenCode, canvases locais, worktrees/orquestração
nativa, AgentShield, cofre de credenciais, Computer Use, geração/edição de mídia,
automação n8n, segurança/pentest e 17 MCPs gerenciados.
