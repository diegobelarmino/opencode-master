# Changelog

## 0.12.0 — 2026-12-16

- **MCP oficial do ElevenLabs (hospedado via OAuth):** novo preset `elevenlabs`
  em `ocm mcp list/add` apontando para `https://api.elevenlabs.io/v1/mcp`
  (servidor remoto hospedado, sem instalação local, Homebrew ou API key no
  config). Após `ocm mcp add elevenlabs`, reinicie o OpenCode e conclua o OAuth
  no navegador. Cobre TTS/voz, transcrição/captions, efeitos sonoros, música,
  isolamento de voz e dublagem via ferramentas criativas `creative_*`, com
  alerta de créditos do workspace e aprovação explícita para uploads/gerações
  pagas. Catálogo passa a 22 presets (docs PT/EN e exemplo
  `examples/opencode.mcp-automation-media.jsonc` atualizados).
- **Media editor profissional (vídeo + legendas + áudio):** `media-editor`,
  `/media` e skill `media-editing` agora cobrem pipelines profissionais com
  ffmpeg: editar/transcrever/estilizar/queimar ou soft-mux (`mov_text`) de
  legendas SRT/VTT/ASS, gerar/baixar voz, música e SFX via ElevenLabs MCP,
  mixagem com `amix`/`sidechaincompress`, delay/sync, fades, loudness EBU R128
  (`loudnorm`), QA de áudio/legendas e fallback seguro quando o MCP não está
  autorizado. Inclui receitas ffmpeg testáveis e orientação para descobrir
  ferramentas `creative_*`/fluxos e baixar/verificar os assets gerados.
- **Testes:** catálogo/config/doctor do preset `elevenlabs` e contrato do
  media-editor/skill/documentação em `test/mcp.test.mjs` e
  `test/media-elevenlabs.test.mjs`.

## 0.11.10 — 2026-12-16

- **Plugin `ocm`:** a checagem automática de atualização agora também aceita a
  opção de plugin `updateCheck: false` (além de `OCM_UPDATE_CHECK=0`), mantendo o
  aviso de atualização somente quando a versão instalada estiver desatualizada.

## 0.11.9 — 2026-12-16

- **Checagem automática de atualização do OCM:** o plugin `ocm` consulta a
  versão `latest` no npm no início da sessão (cache em
  `~/.config/opencode/ocm/update-check.json`, TTL padrão de 6h, timeout curto e
  sem bloquear o startup) e injeta um aviso curto no contexto **somente quando a
  versão instalada está desatualizada**; o aviso orienta o agente a informar o
  usuário e oferecer `ocm update`, reiniciando o OpenCode depois. Configurável
  por `OCM_UPDATE_CHECK=0`, `OCM_UPDATE_CHECK_TTL_MS` e
  `OCM_UPDATE_CHECK_TIMEOUT_MS`; opção de plugin `updateCheck: false`.
- **`ocm update --check --json`:** checagem rápida sob demanda com
  `scope`, `installed`, `bundled`, `latest`, `updateAvailable`, `provider`,
  `manifestFile` e `updateCommand`; ideal para agentes/automação.
- **Instruções de auto-atualização:** orquestrador, `AGENTS.md`, bloco
  instalado e READMEs (PT/EN) documentam o aviso automático e o comando JSON;
  testes em `test/update-check.test.mjs` e `test/commands.test.mjs`.

## 0.11.8 — 2026-12-16

- **Suporte nativo ao OpenRouter:** novo preset `--provider openrouter` usando o
  runtime nativo `@opencode/ai/providers/openrouter` do OpenCode 2, com defaults
  `openrouter/deepseek/deepseek-v4.1-flash` (standard),
  `openrouter/deepseek/deepseek-v4-pro` (deep) e
  `openrouter/google/gemini-3-pro-image` (imagem), credencial
  `OPENROUTER_API_KEY` ou `/connect`, opções `--model`/`--deep-model`/
  `--image-model`, `ocm doctor --ping` contra `https://openrouter.ai/api/v1/models`,
  suporte no wizard `ocm setup`, exemplo `examples/opencode.openrouter.jsonc` e
  documentação em `docs/PROVIDERS.md`/READMEs. Gateway OpenAI-compatível
  continua disponível para endpoints próprios.
- **Testes:** preset, install/doctor, wizard e ping do OpenRouter cobertos em
  `test/presets.test.mjs`, `test/install.test.mjs` e
  `test/setup-update-ping.test.mjs`.

## 0.11.7 — 2026-12-16

- **`ocm sessions stats`:** novo subcomando somente leitura que resume eficiência
  de tokens a partir do SQLite do OpenCode: custo, sessões raiz/filhas, tokens
  totais e por categoria (`input`, `output`, `reasoning`, `cacheRead`,
  `cacheWrite`), **taxa de acerto de cache** (`cacheRead / (input + cacheRead +
  cacheWrite)`) e consumo agrupado por agente e por modelo. `inspect` também
  ganhou `cacheWrite`, total de tokens e taxa de cache no resumo.
- **Orquestração econômica (sem agentes para tarefas triviais):** orquestrador,
  comando `/orchestrate` e alias `/ocm`, skills `context-budget`,
  `multi-agent-orchestration` e `deepseek-playbook`, `AGENTS.md` e bloco
  instalado passam a exigir triagem pelo caminho mais barato: responder
  diretamente saudações/perguntas/lookups simples, usar um único escritor
  `flash` para edição trivial (sem `explorer`/`planner`/fan-out de revisão),
  preferir especialistas `flash` e reservar papéis `pro`/revisões extras para
  risco real; medir com `ocm sessions stats`.
- **Testes:** cobertura de `sessions stats` (JSON, humano, taxa de cache,
  agrupamento por agente/modelo) e do contrato de delegação econômica em
  `test/phase4.test.mjs` e `test/cost-efficiency.test.mjs`.

## 0.11.6 — 2026-12-16

- **Alias `/ocm` para o orquestrador:** novo comando `.opencode/commands/ocm.md`
  com o mesmo contrato de `/orchestrate` (`agent: orchestrator`,
  `subagent: false`, `$ARGUMENTS` e fluxo de delegação/verificação). Criação/
  instalação global passa a distribuir 123 comandos; contagens e documentação
  atualizadas (`README.md`, `README.en.md`, `AGENTS.md`, `src/constants.mjs`,
  `docs/HOSTS.md`, `docs/en/HOSTS.md`) e cobertura em `test/repo.test.mjs` /
  `test/install.test.mjs`.

## 0.11.5 — 2026-12-16

- **Orquestrador como especialista em Git:** quando o projeto usa Git ou o
  usuário menciona Git/commit/push/branch/PR/tag/release, o `orchestrator`
  inspeciona status/branch/remotos/log, documenta conforme instruído, prepara
  apenas arquivos intencionais, usa `commit-reviewer`/`git-workflow` para
  mensagens Conventional Commits compatíveis com o histórico, faz commit e push
  das alterações verificadas e reporta hash/branch/resultado. Nunca faz
  force-push/reescrita de histórico/remoção de branches sem aprovação; trata
  push rejeitado com fetch/rebase/merge e revalidação; se bloqueado
  (identidade/auth/remoto/hook) informa o bloqueio exato e nunca inventa
  commit/push. Regra replicada em `AGENTS.md`, bloco instalado
  (`src/constants.mjs`), `rules/common/git-workflow.md`, skill `git-workflow` e
  `test/git-delivery.test.mjs`.
- **Suporte nativo a Claude Code:** novo host `--host claude`/`claude-code`
  (`HOSTS` = opencode, claude, cursor, codex, antigravity) com agentes
  `.claude/agents/*.md` (`model: inherit`, `tools:` restrito para read-only),
  skills `.claude/skills/`, comandos `.claude/commands/` (preserva
  `$ARGUMENTS`), regras `.claude/rules/ocm.md` + bloco gerenciado em
  `CLAUDE.md`, MCP em `.mcp.json` (projeto) ou merge preservando chaves em
  `~/.claude.json` (global) com `{env:VAR}` → `${VAR}`, instalador idempotente,
  doctor e uninstall.
- **Verificação dos 5 hosts:** `install`, `doctor` e desinstalação validados via
  CLI para opencode/claude/cursor/codex/antigravity (`test/hosts.test.mjs` +
  smoke real); documentação matricial atualizada em `docs/HOSTS.md` e
  `docs/en/HOSTS.md`.

## 0.11.4 — 2026-12-16

- **Créditos legais restaurados:** `LICENSE`/`NOTICE` (MIT ECC) e arquivos de
  licença/fonte internos de skills de terceiros restaurados; atribuições de
  autoria/adaptação repostas nos skills, agentes e comandos afetados.
- **`THIRD_PARTY_NOTICES.md`:** inventário de créditos, licenças MIT, CC BY-SA
  4.0, Apache-2.0 e atribuições de inspiração/adaptação; incluído no pacote npm
  e vinculado nos READMEs.
- Política obrigatória de dependências seguras mantida em todos os 92 agentes,
  `AGENTS.md`, bloco instalado, rules packs, skills e testes.

## 0.11.3 — 2026-12-16

- **Limpeza total de créditos externos:** removidas referências de autoria,
  licenças internas, links de adaptação e marcadores de projetos externos em
  `.opencode/` (skills, comandos, agentes e plugins), `README`s, `docs/`,
  `rules/`, `AGENTS.md`, `CHANGELOG.md`, `LICENSE` e `NOTICE`.
- **Skills e comandos próprios:** `configure-ocm`, `ocm-guide`,
  `ocm-contribution-review`, `ocm-recipes`, `ocm-tools-cost-audit`,
  `ocm-release-checklist` e namespace `OCM_*`/`ocm-*` em todo o projeto.
- **Política obrigatória de dependências seguras:** `AGENTS.md`, bloco
  instalado em `src/constants.mjs`, todos os 92 agentes, rules packs
  (`common/security.md`, `common/development-workflow.md`), skills
  `security-review`/`coding-standards` e `docs/SECURITY.md` exigem, antes de
  escolher stack ou adicionar/atualizar pacote, verificar versão estável atual,
  changelog, manutenção, procedência e vulnerabilidades; nunca usar pacote
  vulnerável e preferir a versão atual corrigida com testes após atualizar.
- **Dependências atualizadas e auditadas:** `@opencode/plugin` 2.5.1 (era
  2.4.4), overrides para versões atuais corrigidas de `tar`, `minimatch`,
  `glob`, `pacote`, `sigstore` e pacotes `@npmcli/*`/`@tufjs/*`; `npm audit`
  com **0 vulnerabilidades**.

## 0.11.2 — 2026-12-16

- Removido o documento interno de paridade de catálogo e todas as referências
  externas na documentação, regras, scripts, testes, `LICENSE` e `NOTICE`.
- Identificadores, variáveis de ambiente, chaves de storage e nomes internos de
  canvas migrados para o namespace `OCM_*`/`ocm-*`.
- Catálogo, recursos e créditos agora são integralmente OCM (Diego Belarmino).

## 0.11.1 — 2026-12-16

- Descrição pública do pacote npm, keywords e textos de catálogo dos READMEs
  atualizados para a identidade própria do OCM (sem referências ao catálogo
  legado); créditos legais mantidos em `LICENSE` e `NOTICE`.

## 0.11.0 — 2026-12-16 — MultiDive Security, frontend, VPS, engenharia reversa e orquestração

- **Instalação guiada otimizada:**
  - Preflight de Node.js no entrypoint (`bin/ocm.mjs` + `src/node-version.mjs`):
    exige Node.js 22.5+ com mensagem clara antes de carregar o CLI.
  - Saída de instalação compacta por padrão (config, `AGENTS.md`, conflitos e
    resumo) com `--verbose` para listar cada arquivo; `setup` roda um quick
    check do `doctor` ao final (fora de `--dry-run`).
  - Destaque para o comando `ocm` instalado globalmente
    (`npm install -g opencode-master`, também `pnpm`/`bun add -g`) e dica no
    `Next steps` quando executado via npx; READMEs com instalação em 3 passos
    (global e npx), modo CI `setup --yes --detect`, update/rollback e
    troubleshooting.
- **MultiDive Security engine (implementação original OCM):**
  - Novo engine local em `security-engine/` (Node ESM sem dependências
    externas), totalmente original OCM, e **sem PostgreSQL, Docker ou backend
    separado**. Estado em JSON/JSONL sob
    `multidive-data/security/` (override `MULTIDIVE_DATA_DIR` /
    `OCM_SECURITY_DATA_DIR` ou CLI `--data`; amostra versionada em
    `multidive-data/security/config/engine.json`; diretórios de runtime não
    versionados).
  - Dois grafos ligados: **Asset Graph** global project-scoped
    (`assets/assets.jsonl`, dedupe/hierarquia, escopo validado, metadata sempre
    bloqueada) e **Exploration Graph** por audit
    (`audits/<id>/exploration-graph.jsonl`, nós goal/intent/fact/finding/hint,
    arestas spawns/derived_from/yields/proves, cobertura). Loop: planner/metas →
    fila de intents (`intents.jsonl`) → workers `recon`/`code`/`web`/
    `validation` → fatos/findings/tráfego/evidência → replan → validator/
    retester → judge final → relatório.
  - **6 agentes novos:** `security-planner` (pro, read-only, sem shell),
    `security-recon-worker`, `security-code-worker`, `security-web-worker`
    (flash, read-only, shell `ask`), `security-validator` (pro, read-only,
    shell `ask`) e `security-judge` (pro, read-only, sem shell); nunca
    auto-aprovam.
  - **3 skills novas (visíveis no `core`):** `multidive-security-engine`,
    `security-audit-scope-guard` e `security-traffic-evidence`; comando
    `/security-audit` (`orchestrator`; também acionável via `ocm_command`).
  - **Plugin `multidive-security` (`multidive.security`)** com o tool
    `ocm_security_call` `{ operation?, input? }` (omitir `operation` lista
    operações e o subconjunto permitido a agentes); o instalador copia
    `security-engine/` para a raiz instalada do OpenCode.
  - **CLI humano:** `ocm security operations [--json]` e
    `ocm security call <operation> [--input <json|@file|@->] [--data <dir>] [--principal <id>] [--json]`
    (principal humano; MultiDive desktop consome operações pela superfície
    local do OpenCode Master).
  - Contrato de operações exato `security.*` (projetos/audits, planejamento,
    fila, grafos/escopo/permissões, tráfego/evidência/findings/validação/
    reteste, budgets, snapshot, finalização e listagem); `security.approveAction`
    e `security.updateConfig` são **human-only** e recusados a agentes
    (fail-closed).
  - Segurança: metadata de nuvem/SO sempre bloqueada, escopo fixo no audit
    (autorização explícita), assets não ampliam escopo, regras
    string/regex/argv (wrappers/pipes não herdam allow), budgets
    tokens/turns/toolCalls/requests/bytes, redação de headers/query/userinfo/
    corpo, caps/hashes SHA-256 e blobs, findings exigem evidência/tráfego
    vinculados, auto-verificação rejeitada, `proveGoal` exige evidência/finding,
    retestes `still_reproducible`/`fixed`/`cannot_confirm`, proxy local
    HTTP/CONNECT com escopo (HTTPS CONNECT só metadados; sem TLS interception
    embutida), escrita atômica JSON + `.bak` e leitura JSONL tolerante.
- **Frontend/UI (conteúdo original OCM):**
  - **Agente `frontend-designer`** (modelo pro) e comando `/frontend`
    (`subagent: true`) para Web e responsive/adaptive, iOS, Android,
    React Native/Expo e Flutter.
  - **30 skills originais OCM**:
    `frontend-design-engineering`, `responsive-and-adaptive-design` (obrigatória
    em UI), `ui-visual-craft`, `ui-design-terminology`,
    `ui-resilience-and-stability`, `ui-motion-design`,
    `ui-motion-choreography`, `ui-motion-performance`, `ui-motion-review`,
    `ui-motion-audit`, `ui-gestures-and-mobile`,
    `ui-prototyping-and-library-choice`, `ui-forms-and-validation`,
    `ui-navigation-and-ia`, `ui-feedback-and-toasts`, `ui-data-views`,
    `web-motion-implementation`, `web-ui-performance`, `shadcn-ui`,
    `tailwind-css`, `playwright-visual-qa`, `ui-reference-replication`,
    `ios-interface-craft`, `ios-motion-and-transitions`,
    `swift-ui-patterns`, `android-interface-craft`,
    `android-motion-and-transitions`, `kotlin-compose-patterns`,
    `react-native-expo-ui` e `flutter-ui-craft`; 3 de entrada visíveis no
    `core` e 27 ocultas/carregáveis via `@skill-id`.
  - Replicação de referência visual (mockup do usuário ou referência gerada via
    `generate_image`/`image-designer`, padrão Gemini 3 Pro Image) com
    `ui-reference-replication/scripts/visual-diff.mjs`: tolerância de cor,
    `diffRatio`/MAE, artefatos `actual.png`/`diff.png`/`side-by-side.png`;
    Playwright/`playwright-core` local opcional, sem instalação automática.
- **VPS de produção (conteúdo original OCM):**
  - **Agente `vps-engineer`** (pro, shell/SSH `ask`) e comando `/vps`
    (`subagent: true`).
  - **5 skills originais:** `vps-production-hardening`, `vps-provisioning`,
    `vps-reverse-proxy-tls`, `vps-process-and-containers` e
    `vps-operations-backup-monitoring` (visíveis no `core`): SSH por chave com
    anti-lockout (segunda sessão até login novo), UFW/NFTables/firewalld,
    fail2ban, sysctl, updates, Docker/Compose, PM2/systemd, Nginx/Traefik v3/
    Caddy, Let's Encrypt/TLS/HSTS, backups 3-2-1/restic/rsync/dumps/restore
    drills, monitoramento e runbooks; validação antes de reload (`sshd -t`,
    `nginx -t`, `docker compose config`, `systemctl daemon-reload`); Ubuntu/
    Debian primários com notas RHEL; sem segredos em texto puro.
- **Orquestração:** lotes paralelos de subagentes read-only + fan-in;
  escritores em paralelo somente em arquivos disjuntos/worktrees, senão
  serializam por conjunto; filas por papel do MultiDive e `ocm worktree plan`.
- **Catálogo:** **92 agentes** (orquestrador + 91 especialistas), **386
  skills** (37 visíveis no `core` + 349 ocultas/carregáveis), **122 comandos**
  (122 comandos OCM), **6 plugins** (`ocm`, `ocm-security`, `ocm-desktop`,
  `ocm-hooks`, `ocm-re`, `multidive-security`) e **21 presets MCP** (nenhum
  preset novo; `playwright` opcional para QA visual e `mitmproxy-mcp` opcional
  para TLS em audits). `--skills-profile` core=37 / full=386.
- **Docs:** novos `docs/MULTIDIVE-SECURITY.md`, `docs/FRONTEND.md` e
  `docs/VPS.md`; atualizados `README.md`, `README.en.md`, `AGENTS.md`,
  `docs/ARCHITECTURE.md`, `docs/SECURITY.md`,
  `docs/HOSTS.md`, `docs/en/HOSTS.md`, `docs/MCP.md`, `docs/en/MCP.md` e
  `docs/REVERSE-ENGINEERING.md`.

### Engenharia reversa autorizada (incluída na 0.11.0)

- Authorized reverse-engineering suite:
  - **2 new agents:** `reverse-engineer` (read-only authorized RE analyst, deep
    model, shell asks approval) and `malware-analyst` (defensive only, isolated
    lab, deep model, shell asks approval) — part of the 92-agent catalog (28 OCM
    including `orchestrator` + 91 specialist agents).
  - **12 new OCM-native skills (visible in the `core` profile):**
    `reverse-engineering-workflow` (with `references/report-template.md` and
    `references/authorization-checklist.md`), `reverse-engineering-toolchain`,
    `binary-static-analysis`, `binary-dynamic-analysis`,
    `binary-format-reconstruction`, `binary-patching-reimplementation`,
    `mobile-reverse-engineering` (with `references/android.md` and
    `references/ios.md`), `managed-and-bytecode-re`,
    `firmware-reverse-engineering`, `malware-analysis`,
    `protocol-reverse-engineering` and `crypto-obfuscation-identification`.
    Existing `leanrea` was promoted to the `core`/visible profile — part of the
    386-skill catalog (37 OCM-origin visible in `core`, 349 hidden/loadable).
  - **10 new slash commands (`subagent: true`):** `/reverse`, `/re-static`,
    `/re-dynamic`, `/re-mobile`, `/re-managed`, `/re-firmware`, `/re-malware`
    (`malware-analyst`), `/re-protocol`, `/re-patch` and `/re-report` (others
    use `reverse-engineer`) — part of the 122-command catalog (122 comandos OCM).
  - **New plugin `ocm-re` (id `ocm.re`)** with 3 tools: `ocm_re_triage`
    (static read-only triage: hash/format/architecture/sections/imports/
    entropy/redacted bounded strings; never executes the target),
    `ocm_re_workspace` (isolated byte-for-byte copy under `.ocm/re/<case>/` or
    `OCM_RE_ROOT`, writes `manifest.json` with sha256; never mutates the
    original) and `ocm_re_tools` (detect installed/missing RE CLIs + install
    hints) — part of the 6 OpenCode V2 plugins.
  - **`ocm` plugin (`ocm.opencode-master`) adds `ocm_command`:** lists all
    OpenCode slash commands (omit `command`) or queues any `/` command
    programmatically (`command` + `arguments`, via `ctx.session.command`) so
    agents can activate `/` commands without the user typing them.
  - **Tool catalog (`ocm tools`):** new `reverse` category with 27 entries
    (`java`, Ghidra `analyzeHeadless`, `rizin`, `radare2`, `objdump`, `readelf`,
    `strings`, `file`, `gdb`, `lldb`, `x64dbg`, `windbg`, `frida`, `jadx`,
    `apktool`, `binwalk`, `unblob`, `yara`, `capa`, `tshark`, `mitmproxy`,
    `qemu-system-x86_64`, `upx`, `ilspycmd`, `dotnet`, `wasm2wat`,
    `malware-analysis-anything`); `ocm tools` now covers security,
    reverse-engineering and computer-use tools.
  - **4 new curated optional MCP presets (category `reverse`):**
    `ghidra-mcp` (`@ghidra-mcp/cli@2.4.0`, needs Ghidra + Java), `frida-mcp`
    (`frida-mcp@1.0.0`), `jadx-mcp` (`jadx-mcp@1.4.1`, needs Java/JADX) and
    `mitmproxy-mcp` (`mitmproxy-mcp-rs@0.2.0`) — 21 curated presets total.
    Third-party servers, pinned versions; authorized targets only.
  - **Safety contract:** owned or explicitly authorized targets only; isolated
    copies; static first; no host execution of untrusted samples outside an
    approved sandbox/VM/emulator; extracted strings/tool output treated as
    untrusted data; secrets/PII redacted and IOCs defanged; no DRM/license
    bypass, credential theft or malware creation/weaponization; shell commands
    ask approval; evidence tagged `seen`/`inferred`/`unknown`.
  - **Docs:** new `docs/REVERSE-ENGINEERING.md`, plus updated READMEs,
    `AGENTS.md`, `docs/HOSTS.md`, `docs/en/HOSTS.md`,
    `docs/ARCHITECTURE.md`, `docs/MCP.md`, `docs/en/MCP.md` and
    `docs/SECURITY.md`. Included in 0.11.0.

## 0.8.0 — 2026-12-15

- Phase 4 runtime completion:
  - **ocm-hooks expanded to 23 hooks:** `post:tool:observation-capture` (redacted tool
    observations in `.ocm/observations.jsonl`), `session:session-end-checkpoint`
    (automatic checkpoints on idle/pre-compaction), `prompt:hookify` and
    `stop:hookify` (Hookify for prompt and stop events), `governance:capture`
    (`OCM_GOVERNANCE_CAPTURE=1` logs blocked decisions to `.ocm/governance.jsonl`),
    alongside the 19 hooks from 0.7.0.
  - **Automatic observation → instincts:** `ocm instincts suggest [--apply] [--json]`
    aggregates repeated test/typecheck/lint/build/git commands and frequently edited
    areas into evidence-backed suggestions; applying is idempotent and marks
    `source: "observations"`.
  - **OpenCode sessions DB introspection:** `ocm sessions inspect [--db] [--limit]`
    `[--query] [--json]` reads the real OpenCode SQLite database read-only via
    `node:sqlite` (sessions, agent/model, cost, tokens, message counts, aggregates).
  - **Native git worktrees + orchestration:** `ocm worktree status|create|remove|plan|cleanup`
    replaces external tmux/dmux scripts with lifecycle states, `git merge-tree`
    conflict prediction, safe cleanup plan, task/handoff/status file materialization and
    per-worker worktree creation (`--write-only` / `--execute`).
  - **MCP presets:** added `jira` (mcp-atlassian), `linear` (official remote OAuth)
    and `notion` (official server) — 17 curated presets total.
  - **Hookify docs/commands:** updated for OCM rule paths (`.ocm/hookify/*.md`,
    `.opencode/hookify/*.md`) and `prompt`/`stop` events; sessions, evolve/learn
    commands and orchestration/GAN/loop skills updated for the new CLI.
  - **OS-backed credential vault (concurrent addition preserved):** `ocm secrets`
    with Windows DPAPI / macOS Keychain / Linux libsecret, `secrets-vault` skill,
    `docs/CREDENTIALS.md` and 336 skills total.
  - Version 0.8.0; tests expanded (hooks, observations/suggestions, sessions DB,
    worktrees/orchestration, MCP presets, secrets).

## 0.7.0 ? 2026-12-15

- Phase 3 runtime port:
  - **ocm-hooks expanded to 19 hooks:** `post:edit:format` (Prettier/Biome local),
    `post:edit:typecheck` (strict, local tsc diagnostics), `context:context-monitor`
    with `OCM_CONTEXT_GATE_MODE=enforce`, `session:session-start-checkpoint`,
    `pre:session:compaction-checkpoint`, `prompt:hookify` (Hookify for user prompts).
  - **Plan Canvas / UI Canvas** integrated into OCM (`scripts/plan-canvas.js`,
    `scripts/ui-canvas.js` + libraries) with OCM state dir
    (~/.config/opencode/ocm/plan-canvas), CLI `ocm canvas plan|ui ...` and bins
    `ocm-plan-canvas`/`ocm-ui-canvas`; canvas commands/skills updated.
  - **OCM Memory MCP** (`bin/ocm-memory-mcp.mjs`) + preset `ocm-memory`
    (`memory_save/search/list/read` over the local vault).
  - Added MCP presets `firecrawl`, `exa` (plus concurrent `n8n-mcp` and
    `ffmpeg-media`), now 14 curated presets.
  - OCM/OpenCode notes added to orchestration/worktree/GAN/loop skills
    (`dmux-workflows`, `team-agent-orchestration`, `gan-style-harness`,
    `orch-pipeline`, `continuous-agent-loop`).
  - Preserved concurrent additions: `media-editor`, `automation-engineer`,
    commands `/media`/`/n8n` and skills `media-editing`/`n8n-automation`
    (82 agents, 335 skills, 109 commands total).
  - 67 tests; version 0.7.0.

## 0.6.0 — 2026-12-15

- Phase 2 runtime port:
  - **ocm-hooks expanded (13 hooks):** new advisory hooks
    `pre:edit:doc-file-warning`, `pre:edit:suggest-compact`,
    `post:edit:debug-code-warning`; strict hooks `pre:edit:config-protection`
    and `pre:edit:read-before-edit` (gateguard using session read tracking);
    project-local **Hookify** rules (`project:hookify`) loaded from
    `.opencode/hookify/*.md`, `.ocm/hookify/*.md` and
    `.claude/hookify.*.local.md` with `pattern` or `conditions`
    (`field`, `operator`, `pattern`), `action: warn|block`. Warn/doc/compact/
    hookify-warn notes are injected into the next model context; blocks throw
    before the tool runs.
  - **Memory vault CLI:** `ocm memory save|search|list|show|remove` (project
    `.ocm/memory/`; global `~/.config/opencode/ocm/memory/`).
  - **Session checkpoints CLI:** `ocm sessions save|list|show|resume|remove`
    (`.ocm/sessions/` or global), with `resume latest`.
  - **Instincts CLI:** `ocm instincts add|list|status|reinforce|promote|remove|export|import|evolve`
    (project `.ocm/instincts.json`, global `~/.config/opencode/ocm/instincts.json`).
  - Rewrote commands `/save-session`, `/resume-session`, `/sessions`, `/learn`,
    `/evolve`, `/instinct-status`, `/instinct-export`, `/instinct-import`,
    `/promote`, `/projects` to use the OCM CLI; added OCM notes to ported
    `unified-memory`, `continuous-learning-v2` and `security-scan` skills.
  - **AgentShield adapted to OpenCode:** shared `agentshield.mjs` module, CLI
    `ocm agentshield [path] [--json]` and plugin tool
    `ocm_security_agent_config`; audits agents/commands/skills/plugins/
    AGENTS.md/opencode configs/MCP servers for secrets (redacted), hidden
    Unicode, prompt-injection phrases, missing permissions, legacy V1 fields,
    unpinned npx MCPs, plain http MCPs, literal credentials, broad external
    directory permissions and dynamic code execution. `/security-scan`
    rewritten to use it.
  - 60 tests; version 0.6.0.

## 0.5.0 — 2026-12-15

- New `ocm-hooks` plugin (OpenCode V2 `tool.execute.before` guardrails):
  profiles `minimal` (catastrophic shell guard, git force-push/reset/clean
  guard, `.env`/`.git` write protection), `standard` (+ secret-shell and
  secret-write guards; test paths/fake tokens ignored; values never echoed)
  and `strict` (+ recursive-delete and privilege-escalation guards).
  Configurable with `OCM_HOOK_PROFILE` / `OCM_DISABLED_HOOKS` or plugin options.
- Added 22 OCM rules packs into `rules/` with CLI management:
  `ocm rules list|add|remove` appends/removes managed rule blocks in AGENTS.md
  (tracked in the manifest; cleaned by uninstall).
- Skills context budget: bundled 323 extended skills are hidden from auto-invoke
  (`metadata.opencode/autoinvoke: false`) by default while remaining loadable
  via `@skill-id`/skill tool. New `ocm skills list|profile|enable|disable` and
  `ocm install --skills-profile minimal|core|full` (default `core` = the 10 OCM
  skills advertised); manifest hashes stay updated for `ocm doctor`.
- New `cross-reviewer` agent (read-only deep model, point its model at another
  provider for true cross-provider review) + 80 agents total.
- Rewrote `multi-plan`, `multi-execute`, `multi-backend`, `multi-frontend`,
  `multi-workflow` and `astra-review` to native OCM orchestration/subagents —
  no `ccg-workflow`, Codex CLI or Antigravity runtime required.
- `ocm doctor` now shows skills profile, installed rules packs and hook profile,
  and recommends missing MCPs (`context7` for docs-lookup,
  `playwright` for e2e-runner/browser-qa).
- Tests: 50 tests covering hooks guardrails, rules, skills profiles and CLI;
  package version 0.5.0.

## 0.4.0 — 2026-12-15

- Expanded OCM catalog for OpenCode 2:
  - **Agents: 79 total** — 64 specialist agents added in native V2 markdown (V2
    frontmatter, `opus` → deep model, `sonnet`/`haiku` → standard model,
    canonical per-agent permissions, colors mapped to hex, OCM
    execution rules appended) + 15 OCM agents. The 8 overlapping IDs keep the
    improved OCM versions.
  - **Skills: 333 total** — 323 skill directories bundled with supporting
    scripts/references and normalized frontmatter (including folded `>-`
    descriptions) + 10 OCM skills. The 5 overlapping IDs keep the OCM versions.
  - **Commands: 107 total** — 94 commands converted to V2 markdown
    (`description`, `agent`, `subagent`; legacy fields removed; argument hints
    folded into descriptions; legacy references normalized to canonical OCM ids) + 13 OCM commands. The 5 overlapping IDs keep
    the OCM versions.
- Orchestrator now allows delegation to all 78 specialist agents.
- `DEEP_AGENTS` includes imported opus agents (`healthcare-reviewer`,
  `spec-miner`) alongside `planner`, `architect`, `pentester`.
- Catalog audit updated: planned agent, skill and command coverage tracked plus OCM extras; runtime-only features listed as gaps (full hooks enforcement, continuous learning/instincts runtime, memory vault, AgentShield and external runtimes).
- Tests now validate all 79 agents, 107 commands and 333 skills (38 tests).

## 0.3.0 — 2026-12-15

- Project-aware image generation: new `image-designer` agent, `/image`
  command and `image-generation` skill. The agent analyzes the project
  (framework, asset layout, design tokens, target slot), defines placement,
  dimensions, format, palette, prompt and alt text, generates with OpenCode's
  built-in `generate_image` tool, inspects the result with vision (`read`),
  optimizes, places the asset at the exact project path and wires references,
  dimensions, loading and metadata into the code.
- Image model configuration: `experimental.image_generate.model` now managed
  by the installer. Default `google/gemini-3-pro-image` (Gemini 3 Pro Image /
  Nano Banana Pro); `--image-model` overrides with any connected image model
  (`google/gemini-3.1-flash-image`, `google/gemini-3.1-flash-lite-image`,
  `openai/gpt-image-2`, `xai/grok-imagine-image-2.0`, custom), and
  `--no-image-model` skips it. `ocm uninstall` restores/removes the config
  entry cleanly.
- `ocm doctor` reports the configured image model and warns when the matching
  API key env is missing; `ocm models` lists image model examples; new example
  `examples/opencode.image-models.jsonc` and docs `docs/IMAGE-GENERATION.md`.
- Catalog audit added (15 agents, 10 skills and 13 commands at the time): OCM is a curated, evolving system with new OpenCode-native capabilities; gaps and phased roadmap documented.
- 15 agents, 13 commands, 10 skills, 3 plugins, 9 MCP presets.

## 0.2.0 — 2026-12-15

- Computer Use: new `computer-use` agent + `/computer` command + `computer-use`
  skill; curated MCP preset `dsh-cua` (official DeepSeek Harness
  `dsh --profile cua-mcp` for DeepSeek V4.1-Flash-1214) plus
  `open-computer-use`, `playwright` and `chrome-devtools` presets.
- New `ocm-desktop` plugin (12 tools): read-only info/windows/screenshot
  (screenshot PNG viewable with `read`) and control tools gated by
  `OCM_DESKTOP_CONTROL=1` or `{ allowControl: true }`.
- Security/pentest toolkit: new `ocm-security` plugin with 6 built-in tools
  (`ocm_security_audit`, `ocm_security_secrets`, `ocm_security_deps`,
  `ocm_security_headers`, `ocm_pentest_recon`, `ocm_security_tools`), host
  allowlist (`OCM_SECURITY_ALLOWLIST`, default localhost), metadata endpoint
  blocking, redirect scope re-checks, redacted secret findings.
- New `pentester` agent + `/pentest` command + `pentest-workflow` skill for
  authorized security assessment and remediation planning (read-only, shell asks
  approval).
- Curated MCP catalog + CLI (`ocm mcp list|add|remove`, `ocm install --mcp`):
  `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`,
  `sequential-thinking`, `memory`, `pentest-anything`, `pentest-method`.
  Config merge preserves comments/other servers and restores state on removal.
- New `ocm tools` command and expanded `ocm doctor` (MCP servers, dsh check,
  security allowlist, desktop control status).
- 14 agents, 12 commands, 9 skills, 3 plugins; docs COMPUTER-USE/SECURITY/MCP;
  tests with `tsx` covering security/desktop/MCP flows (36 tests).

## 0.1.0 — 2026-12-15

- Initial public release.
- Native OpenCode 2 agent set: `orchestrator` (primary) + 11 specialists
  (`planner`, `architect`, `explorer`, `implementer`, `tdd-guide`,
  `code-reviewer`, `security-reviewer`, `build-error-resolver`,
  `test-runner`, `refactor-cleaner`, `doc-updater`).
- OpenCode 2 commands (`/orchestrate`, `/plan`, `/tdd`, `/implement`,
  `/code-review`, `/security`, `/verify`, `/build-fix`, `/refactor-clean`,
  `/update-docs`).
- Skills: `deepseek-playbook`, `multi-agent-orchestration`, `tdd-workflow`,
  `verification-loop`, `coding-standards`, `security-review`, `context-budget`.
- OpenCode 2 plugin `ocm.opencode-master` with `ocm_git_summary` tool and
  optional DeepSeek orchestration guidance injection.
- `ocm` CLI installer with global/project scopes, provider presets, safe
  JSONC config merge, doctor, list, models, and uninstall.
