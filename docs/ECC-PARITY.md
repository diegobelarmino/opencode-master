# Paridade ECC × OCM

Atualizado em **2026-12-15** para o **OpenCode Master 0.7.0**. O catálogo foi
comparado com a árvore `main` do [affaan-m/ECC](https://github.com/affaan-m/ECC)
(`agents/`, `skills/`, `commands/`, `rules/`).

## Resumo

**Catálogo canônico do ECC: 100% presente no OCM**, mais 22 rules packs
opcionais, hooks de guardrail, perfis de skills e comandos nativos. Todos os 72
agentes, todas as 328 skills e todos os 99 comandos de `commands/` do ECC foram
portados ou substituídos por versões OCM aprimoradas quando o ID já existia.
Além disso, o OCM adicionou agentes, skills, comandos, plugins, MCPs e recursos
próprios.

| Catálogo | ECC (canônico) | OCM 0.7.0 | Composição do OCM |
| --- | ---: | ---: | --- |
| Agentes | 72 | **82** | 8 IDs do ECC com versão OCM aprimorada + 64 agentes ECC portados + 10 agentes novos OCM (`orchestrator`, `explorer`, `implementer`, `test-runner`, `pentester`, `computer-use`, `image-designer`, `cross-reviewer`, `automation-engineer`, `media-editor`) |
| Skills | 328 | **335** | 5 IDs do ECC com versão OCM aprimorada + 323 skills ECC portadas + 7 skills novas OCM |
| Comandos (`commands/`) | 99 | **109** | 5 IDs do ECC com versão OCM aprimorada + 94 comandos ECC portados + 10 comandos OCM extras/adaptados do adapter OpenCode do ECC |
| Rules packs (`rules/`) | 22 | **22** | Todos portados; instalação opcional via `ocm rules add <packs>` |
| Plugins OpenCode V2 | adapter parcial | **4** | `ocm` (git summary/lembrete), `ocm-security` (7 ferramentas incl. AgentShield), `ocm-desktop` (12 ferramentas), `ocm-hooks` (19 guardas/avisos + hookify) |
| Presets MCP com CLI | catálogo/configs | **14** | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `ocm-memory`, `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`, `pentest-anything`, `pentest-method` |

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
- **7 skills novas:** `deepseek-playbook`, `multi-agent-orchestration`,
  `pentest-workflow`, `computer-use`, `image-generation`, `n8n-automation`,
  `media-editing`.
- **10 comandos extras:** `orchestrate`, `implement`, `tdd`, `security`,
  `verify`, `pentest`, `computer`, `image`, `n8n`, `media` (os quatro primeiros
  adaptados do adapter `.opencode/commands` do ECC; os demais novos).
- **Automação e mídia (OCM nativo):** agente/skill/comando de n8n (API pública
  `/api/v1`, webhooks, workflow JSON, MCP `n8n-mcp`) e de edição de mídia local
  (ffmpeg/ImageMagick/sharp/Pillow, MCP `ffmpeg-media`, QA com visão).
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

### Skills (323 portadas do ECC + 12 OCM)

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

## O que já foi trazido do runtime do ECC (0.5.0 → 0.7.0)

- **Hooks + Hookify:** `ocm-hooks` porta 13 hooks: destructive shell guard, git
  force guard, `.env`/`.git` write guard, secret command/write guards, recursive
  delete guard (strict), privilege guard (strict), `doc-file-warning`,
  `suggest-compact`, `debug-code-warning`, `config-protection` (strict),
  `read-before-edit` gateguard (strict) e `project:hookify` (regras markdown
  `pattern`/`conditions`, `warn`/`block`), com perfis
  `minimal`/`standard`/`strict`, `OCM_DISABLED_HOOKS` e avisos injetados no
  próximo contexto do modelo.
- **Rules packs:** os 22 pacotes de `rules/` do ECC são instaláveis por
  `ocm rules add`.
- **Skills em perfis:** `minimal`/`core`/`full` com autoinvoke off para as 323
  skills ECC por padrão.
- **Memória/sessões/instintos:** CLI local `ocm memory`, `ocm sessions`,
  `ocm instincts` (save/search/list/show/remove/resume/reinforce/promote/
  export/import/evolve) com vault em `.ocm/` (projeto) ou
  `~/.config/opencode/ocm/` (global); comandos `/save-session`,
  `/resume-session`, `/sessions`, `/learn`, `/evolve`, `/instinct-*`,
  `/promote`, `/projects` reescritos para usar a CLI.
- **AgentShield adaptado:** `ocm agentshield [path] [--json]` + tool
  `ocm_security_agent_config` auditam agentes, comandos, skills, plugins,
  `AGENTS.md`, configs OpenCode/MCP (segredos redigidos, Unicode invisível,
  prompt-injection, permissões, campos V1, MCPs sem versão/http/credencial
  literal, permissões amplas, execução dinâmica). `/security-scan` reescrito.
- **`multi-*` e `astra-review` nativos:** sem `ccg-workflow`/Codex CLI —
  orquestração via subagentes OCM + agente `cross-reviewer` (configurável para
  outro provedor).

## O que ainda não tem paridade total (runtime/harness do ECC)

O **catálogo** está completo e boa parte do runtime já foi trazida, mas ainda
falta no OpenCode:

- **Hooks restantes do ECC:** formatação/typecheck pós-edit (`post-edit-format`,
  `post-edit-typecheck`, `stop-format-typecheck`), `context-monitor`/
  `context-gate` em modo enforce, `hookify` para eventos `prompt`/`stop`
  (o OCM cobre `bash`/`file`/`all`), hooks de ciclo de vida
  (`SessionStart`/`SessionEnd`/`PreCompact`) e persistência automática de
  memória, observação automática de instintos, lembretes tmux/dev-server/
  MCP-health/governance-capture/cost-tracker e automações de stop assíncronas.
- **Aprendizado contínuo automático:** a CLI de instintos e os comandos
  existem, mas a captura automática por hooks (observações de ferramentas →
  instintos com confiança) ainda é manual via `/learn`/`ocm instincts add`.
- **Memória/sessões:** vault local funciona, mas ainda não há MCP
  (`ecc-memory-mcp`) nem integração com o banco de sessões do OpenCode
  (`session-inspect`/`sessions-cli` adaptados).
- **Canvas e utilitários:** `plan-canvas`/`ui-canvas` (servidores locais),
  scripts de worktrees/loops (`orchestrate-worktrees.js`,
  `worktree-lifecycle.js`), `dmux-workflows` (tmux externo), GAN
  planner/generator/evaluator como pipeline executável, `orchestration-status`.
- **Dependências externas de alguns comandos/agentes/skills portados:**
  - `docs-lookup`/`documentation-lookup` precisam do MCP `context7`
    (`ocm mcp add context7`);
  - `e2e-runner`/`browser-qa`/`ui-demo` precisam do MCP `playwright`
    (`ocm mcp add playwright`) ou similar;
  - `deep-research` usa MCPs firecrawl/exa; `jira-integration` usa MCP Jira;
    várias skills de domínio dependem de serviços externos (fal.ai, Stripe,
    etc.) e só funcionam quando o MCP/API correspondente é conectado;
  - comandos/skills que ainda referenciam scripts ou caminhos `~/.claude/...`/
    `.claude/...` (ex.: `plan-canvas`, `ui-canvas`, `sessions`, `learn`,
    `evolve`, `instinct-*`) precisam de adaptação/port dos scripts
    correspondentes;
  - o `ocm doctor` já recomenda `context7`/`playwright` quando faltam.
- **Adapters nativos do ECC** para Claude Code, Codex, Cursor, Qoder, Kimi
  Code, Gemini, Zed, Copilot, Antigravity, Qwen etc. (o OCM é focado em
  OpenCode 2).

Esses itens continuam no roadmap caso queira paridade também de runtime. Para o
uso em OpenCode 2 + DeepSeek, o OCM já cobre todos os agentes, skills, comandos
e rules do ECC, com hooks de guardrail, perfis de contexto, permissões
isoladas, Computer Use, segurança/pentest, geração de imagens e MCPs
gerenciados.
