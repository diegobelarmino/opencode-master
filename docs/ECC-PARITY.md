# Paridade ECC × OCM

Atualizado em **2026-12-16** para o **OpenCode Master 0.11.0** (suíte de
engenharia reversa autorizada, MultiDive Security, frontend/UI e VPS). O
catálogo canônico do ECC foi comparado com a árvore `main` do
[affaan-m/ECC](https://github.com/affaan-m/ECC) (`agents/`, `skills/`,
`commands/`, `rules/`); os totais canônicos do ECC permanecem 72 agentes, 328
skills e 99 comandos.

## Resumo

**Catálogo canônico do ECC: 100% presente no OCM**, mais 22 rules packs
opcionais, hooks de guardrail, perfis de skills e comandos nativos. Todos os 72
agentes, todas as 328 skills e todos os 99 comandos de `commands/` do ECC foram
portados ou substituídos por versões OCM aprimoradas quando o ID já existia.
Além disso, o OCM adicionou agentes, skills, comandos, plugins, MCPs e recursos
próprios.

| Catálogo | ECC (canônico) | OCM 0.11.0 | Composição do OCM |
| --- | ---: | ---: | --- |
| Agentes | 72 | **92** | 8 IDs do ECC com versão OCM aprimorada + 64 agentes ECC portados + 20 agentes novos OCM (12 anteriores: `orchestrator`, `explorer`, `implementer`, `test-runner`, `pentester`, `computer-use`, `image-designer`, `cross-reviewer`, `automation-engineer`, `media-editor`, `reverse-engineer`, `malware-analyst`; + 6 da equipe MultiDive Security `security-planner`, `security-recon-worker`, `security-code-worker`, `security-web-worker`, `security-validator`, `security-judge`; + `frontend-designer` e `vps-engineer`) — 28 OCM-origem incluindo o orquestrador |
| Skills | 328 | **386** | 5 IDs do ECC com versão OCM aprimorada + 322 skills ECC portadas + 8 skills novas OCM anteriores + 12 skills de engenharia reversa + `leanrea` promovida + 3 skills MultiDive Security + 5 skills VPS + 30 skills originais de frontend/UI (total: 37 OCM-origem visíveis no perfil `core` + 349 restantes ocultas/carregáveis via `@skill-id` ou perfil `full`) |
| Comandos (`commands/`) | 99 | **122** | 5 IDs do ECC com versão OCM aprimorada + 94 comandos ECC portados + 23 comandos OCM extras/novos (10 base/adaptados do adapter OpenCode do ECC + 10 de engenharia reversa `reverse`/`re-*` + `/security-audit`, `/frontend` e `/vps`) |
| Rules packs (`rules/`) | 22 | **22** | Todos portados; instalação opcional via `ocm rules add <packs>` |
| Plugins OpenCode V2 | adapter parcial | **6** | `ocm` (git summary + `ocm_command` + lembrete), `ocm-security` (7 ferramentas incl. AgentShield), `ocm-desktop` (12 ferramentas), `ocm-re` (3 ferramentas de engenharia reversa), `ocm-hooks` (23 guardas/avisos + hookify), `multidive-security` (`ocm_security_call` sobre o engine local) |
| Presets MCP com CLI | catálogo/configs | **21** | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `ocm-memory`, `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`, `jira`, `linear`, `notion`, `pentest-anything`, `pentest-method`, `ghidra-mcp`, `frida-mcp`, `jadx-mcp`, `mitmproxy-mcp` (nenhum preset novo; `playwright` é opcional para QA visual do frontend e `mitmproxy-mcp` opcional para captura TLS em audits MultiDive) |

### Nomes com versão OCM aprimorada (mantidos em vez do arquivo ECC)

- **Agentes (8):** `planner`, `architect`, `tdd-guide`, `code-reviewer`,
  `security-reviewer`, `build-error-resolver`, `refactor-cleaner`,
  `doc-updater`.
- **Skills (5):** `coding-standards`, `context-budget`, `security-review`,
  `tdd-workflow`, `verification-loop`.
- **Comandos (5):** `plan`, `code-review`, `build-fix`, `refactor-clean`,
  `update-docs`.

### Coisas a mais do OCM

- **12 agentes novos anteriores:** `orchestrator`, `explorer`,
  `implementer`, `test-runner`, `pentester`, `computer-use`, `image-designer`,
  `cross-reviewer`, `automation-engineer`, `media-editor`, `reverse-engineer`,
  `malware-analyst`.
- **8 agentes novos na 0.11.0:** MultiDive Security (`security-planner`,
  `security-recon-worker`, `security-code-worker`, `security-web-worker`,
  `security-validator`, `security-judge`), `frontend-designer` e
  `vps-engineer`.
- **8 skills novas anteriores:** `deepseek-playbook`,
  `multi-agent-orchestration`, `pentest-workflow`, `computer-use`,
  `image-generation`, `n8n-automation`, `media-editing`, `secrets-vault`.
- **12 skills novas de engenharia reversa:** `reverse-engineering-workflow`
  (referências `report-template.md` e `authorization-checklist.md`),
  `reverse-engineering-toolchain`, `binary-static-analysis`,
  `binary-dynamic-analysis`, `binary-format-reconstruction`,
  `binary-patching-reimplementation`, `mobile-reverse-engineering` (referências
  `android.md`/`ios.md`), `managed-and-bytecode-re`,
  `firmware-reverse-engineering`, `malware-analysis`,
  `protocol-reverse-engineering`, `crypto-obfuscation-identification`; a skill
  `leanrea` (do ECC) foi promovida para o perfil `core`/visível.
- **3 skills MultiDive Security:** `multidive-security-engine`,
  `security-audit-scope-guard` e `security-traffic-evidence` (visíveis no
  `core`).
- **30 skills originais de frontend/UI (clean-room OCM, sem créditos de
  adaptação):** `frontend-design-engineering`, `responsive-and-adaptive-design`,
  `ui-visual-craft`, `ui-design-terminology`, `ui-resilience-and-stability`,
  `ui-motion-design`, `ui-motion-choreography`, `ui-motion-performance`,
  `ui-motion-review`, `ui-motion-audit`, `ui-gestures-and-mobile`,
  `ui-prototyping-and-library-choice`, `ui-forms-and-validation`,
  `ui-navigation-and-ia`, `ui-feedback-and-toasts`, `ui-data-views`,
  `web-motion-implementation`, `web-ui-performance`, `shadcn-ui`,
  `tailwind-css`, `playwright-visual-qa`, `ui-reference-replication`, iOS
  (`ios-interface-craft`, `ios-motion-and-transitions`, `swift-ui-patterns`),
  Android (`android-interface-craft`, `android-motion-and-transitions`,
  `kotlin-compose-patterns`), React Native/Expo (`react-native-expo-ui`) e
  Flutter (`flutter-ui-craft`). Cobertura: Web/responsive/iOS/Android/RN-Expo/
  Flutter; 3 de entrada ficam visíveis no `core` e 27 ocultas/carregáveis.
- **5 skills VPS originais:** `vps-production-hardening`, `vps-provisioning`,
  `vps-reverse-proxy-tls`, `vps-process-and-containers`,
  `vps-operations-backup-monitoring` (visíveis no `core`).
- **23 comandos extras/novos:** `orchestrate`, `implement`, `tdd`, `security`,
  `verify`, `pentest`, `computer`, `image`, `n8n`, `media` (os quatro primeiros
  adaptados do adapter `.opencode/commands` do ECC; os demais novos), os 10 de
  engenharia reversa `reverse`, `re-static`, `re-dynamic`, `re-mobile`,
  `re-managed`, `re-firmware`, `re-malware` (`malware-analyst`), `re-protocol`,
  `re-patch`, `re-report` (todos `subagent: true`) e os 3 novos
  `/security-audit` (`orchestrator`), `/frontend` (`frontend-designer`) e
  `/vps` (`vps-engineer`).
- **MultiDive Security engine (OCM nativo, 0.11.0):** implementação original
  em `security-engine/` (Node ESM sem dependências externas), inspirada em
  conceitos de arquitetura de agentes de auditoria; **sem código ARTEX/AGPL
  incorporado, sem PostgreSQL, Docker ou backend separado**. Dois grafos (Asset
  Graph global project-scoped e Exploration Graph por audit), lifecycle
  planner→intents→workers (`recon`/`code`/`web`/`validation`)→validator→judge,
  operações `security.*`, aprovação humana (`security.approveAction` e
  `security.updateConfig` human-only), budgets, evidência/tráfego redigidos com
  hashes/caps, proxy local com escopo e relatório. Plugin `multidive-security`
  (`multidive.security`) com tool `ocm_security_call`; CLI
  `ocm security operations|call`; storage padrão
  `multidive-data/security/`. Guia: `docs/MULTIDIVE-SECURITY.md`.
- **Frontend/UI:** agente `frontend-designer`, comando `/frontend` e as 30
  skills acima; replicação de referência visual com `scripts/visual-diff.mjs`
  (Playwright opcional local; sem instalação automática). Guia:
  `docs/FRONTEND.md`.
- **VPS de produção:** agente `vps-engineer`, comando `/vps` e as 5 skills
  acima; autorização/ownership, shell `ask`, anti-lockout, validação de configs,
  backups 3-2-1 e segredos fora de texto puro. Guia: `docs/VPS.md`.
- **Suíte de engenharia reversa (OCM nativo, 0.11.0):** plugin `ocm-re`
  (`ocm.re`) com `ocm_re_triage`, `ocm_re_workspace` e `ocm_re_tools`; tool
  `ocm_command` no plugin `ocm` para listar/acionar qualquer comando `/`;
  categoria `reverse` com 27 entradas no catálogo de `ocm tools`; 4 presets MCP
  opcionais (`ghidra-mcp`, `frida-mcp`, `jadx-mcp`, `mitmproxy-mcp`);
  contrato de segurança (alvos autorizados, cópias isoladas, estático primeiro,
  sem execução no host fora de sandbox/VM aprovado, evidências
  `seen`/`inferred`/`unknown`).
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

### Agentes (64 portados do ECC + 28 OCM)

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
- O `orchestrator` recebeu permissão `subagent: allow` para todos os 91
  especialistas (núcleo OCM + 64 portados + agentes OCM novos, incluindo
  `reverse-engineer`, `malware-analyst`, a equipe MultiDive Security,
  `frontend-designer` e `vps-engineer`).
- Onde o ID já existia no OCM, a versão OCM aprimorada foi mantida.

### Skills (322 portadas do ECC + 64 OCM-origem)

- Frontmatter normalizado para o formato aceito pelo OpenCode (`name` e
  `description`, incluindo descrições YAML `>-` dobradas dos 6 casos do ECC).
- Arquivos de apoio das skills (`scripts/`, `references/`, exemplos etc.) foram
  copiados integralmente (671 arquivos do ECC → mais de 600 arquivos no total
  com as skills OCM).
- Skills de ID coincidente mantêm a versão OCM enxuta e focada em DeepSeek.
- As 30 skills de frontend/UI, 5 de VPS e 3 MultiDive Security são conteúdo
  original OCM (clean-room), sem adaptação de skills de terceiros.

### Comandos (94 portados do ECC + 28 OCM)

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
  349 skills ocultas por padrão (carregáveis via `@skill-id`) e 37 skills
  OCM-origem visíveis no perfil `core` (26 anteriores + 3 MultiDive + 5 VPS +
  3 de entrada do frontend).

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
automação n8n, segurança/pentest, engenharia reversa autorizada (2 agentes, 12
skills, 10 comandos, plugin `ocm-re` e 4 presets MCP `reverse`), MultiDive
Security local (6 agentes, 3 skills, `/security-audit`, plugin
`multidive-security`, engine próprio sem Postgres/Docker/ARTEX), frontend/UI
(`frontend-designer`, `/frontend`, 30 skills originais com replicação visual),
VPS (`vps-engineer`, `/vps`, 5 skills originais) e 21 MCPs gerenciados — 92
agentes, 386 skills, 122 comandos e 6 plugins no total.
