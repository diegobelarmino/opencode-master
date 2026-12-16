# OpenCode Master (OCM)

**Português** | [English](README.en.md)

Sistema completo de multiagentes para **OpenCode 2**, afinado para
**DeepSeek V4.1** — incluindo **Computer Use**, **geração de imagens
orientada ao projeto** (Gemini 3 / qualquer API de imagem conectada), **edição
de mídia** (ffmpeg/ImageMagick), **automação n8n** (API + MCP), **engenharia
reversa autorizada** (binários, mobile, firmware, protocolos e malware
defensivo), **MultiDive Security** (auditoria autorizada local com dois grafos,
workers e evidências), **frontend/UI** (Web, responsive, iOS, Android, React
Native/Expo, Flutter), **VPS de produção**, **kit de segurança/pentest** e
**MCPs curados** — funcionando com qualquer provedor/LLM do OpenCode
(DeepSeek oficial, OpenCode Go, gateways OpenAI-compatíveis, Ollama, Anthropic,
OpenAI...).

> **Catálogo completo e curado:** **92 agentes, 386 skills, 123 comandos e
> 6 plugins** em formato nativo do OpenCode 2, cobrindo revisão por linguagem,
> testes, banco de dados, segurança, engenharia reversa, frontend/UI, VPS,
> performance, documentação e automação. O perfil `core` anuncia **37 skills**
> (OCM-origem visíveis) e mantém as outras **349** ocultas/carregáveis via
> `@skill-id` ou perfil `full`.
> Inclui **23 guardrails de hooks** com regras configuráveis (`ocm-hooks`),
> **22 pacotes de regras opcionais**, **perfis de contexto**
> (core/minimal/full), **memória persistente** com vaults de sessões e
> instintos, **MCP de memória** próprio (`ocm-memory`), **canvases locais** de
> planejamento e UI, **inspeção do banco de sessões** do OpenCode,
> **orquestração com worktrees** nativas do Git, **MultiDive Security** local
> (sem Postgres, Docker ou backend separado) e **cofre de credenciais** do
> sistema operacional (`ocm secrets`). Consulte o catálogo completo com
> `ocm list`.

> **Orquestrador + especialistas:** o agente principal (`orchestrator`) planeja,
> delega para subagentes especializados com contexto limpo em lotes paralelos e
> filas, e verifica o resultado com evidência antes de responder.

```text
plan → delegate → implement/test → review + security → verify → report
                                   ├─ security team (MultiDive: planner/recon/code/web/validator/judge)
                                   ├─ frontend-designer (Web/responsive/iOS/Android/RN/Flutter)
                                   ├─ vps-engineer (VPS Linux autorizado)
                                   ├─ computer-use (desktop/browser)
                                   ├─ pentester (authorized security testing)
                                   └─ reverse-engineer / malware-analyst (authorized RE)
```

## O que vem incluído

| Componente | Quantidade | Conteúdo |
| --- | ---: | --- |
| Agentes | 92 | `orchestrator` + 91 especialistas, incluindo a equipe MultiDive Security (`security-planner`, `security-recon-worker`, `security-code-worker`, `security-web-worker`, `security-validator`, `security-judge`), `frontend-designer`, `vps-engineer`, `pentester`, `reverse-engineer`, `malware-analyst`, `computer-use`, `image-designer`, `cross-reviewer`, `automation-engineer`, `media-editor`, revisores por linguagem, `e2e-runner`, `database-reviewer`, `docs-lookup` e `performance-optimizer` |
| Comandos | 123 | Fluxos prontos de planejamento, revisão, segurança, engenharia reversa, frontend, VPS e entrega (`/security-audit`, `/frontend`, `/vps`, `/security-scan`, `/reverse`, `/re-static`, `/go-review`, `/evolve`, `/prp-plan`, `/plan-canvas`, `/multi-plan`...) |
| Skills | 386 | Biblioteca de conhecimento com arquivos de apoio; o perfil `core` anuncia 37 skills principais e mantém as outras 349 carregáveis sob demanda via `@skill-id`; inclui 30 skills originais de frontend/UI |
| Plugins V2 | 6 | `ocm` (git summary + `ocm_command` + lembrete), `ocm-security` (7 ferramentas incl. AgentShield), `ocm-desktop` (12 ferramentas), `ocm-re` (3 ferramentas de engenharia reversa), `ocm-hooks` (23 guardas/avisos + hookify), `multidive-security` (`ocm_security_call` sobre o engine local) |
| Vaults/CLI | — | `ocm memory`, `ocm sessions`, `ocm instincts`, `ocm secrets`, `ocm worktree`, `ocm agentshield`, `ocm canvas`, `ocm rules`, `ocm skills`, `ocm mcp`, `ocm security`, `ocm doctor`, `ocm tools` |
| Canvas/MCP extra | 3 | Plan Canvas e UI Canvas locais (`ocm canvas plan\|ui`); presets MCP `ocm-memory`, `firecrawl`, `exa`, `jira`, `linear`, `notion` |
| Rules packs | 22 | `common`, `typescript`, `python`, `react`, `golang`, `rust`, `java`, ... opcionais via `ocm rules add` |
| MCPs curados | 22 | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `ocm-memory`, `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`, `elevenlabs`, `jira`, `linear`, `notion`, `pentest-anything`, `pentest-method`, `ghidra-mcp`, `frida-mcp`, `jadx-mcp`, `mitmproxy-mcp` (`playwright` opcional para QA visual, `mitmproxy-mcp` opcional para TLS em audits, `elevenlabs` remoto OAuth para voz/captions/áudio) |
| CLI | 1 | `ocm` — install, doctor, uninstall, mcp, tools, list, models |

Tudo é **nativo do OpenCode 2**: agentes em Markdown com frontmatter V2
(`mode`, `model`, `permissions`), comandos V2, skills em `.opencode/skills/` e
plugins V2 (`Plugin.define`).

## Hospedagens suportadas

O **OpenCode 2** é o host principal (todos os recursos: agentes, skills,
comandos, plugins/hooks, incluindo o plugin `multidive-security` e o engine
`security-engine/`, ferramentas de segurança/engenharia reversa/desktop,
modelos e `generate_image`). Claude Code, Cursor, Codex e Antigravity recebem
instalação nativa por adaptador, com regras, agentes (92), skills visíveis do
perfil, comandos (123) e MCPs convertidos para o formato de cada um:

```bash
ocm install --scope project --host claude       # .claude/ + CLAUDE.md + .mcp.json (agents, skills, commands, rules)
ocm install --scope project --host cursor       # .cursor/ (rules, agents, skills, commands, mcp.json)
ocm install --scope project --host codex        # .codex/ + .agents/skills + AGENTS.md + config.toml
ocm install --scope project --host antigravity  # .agents/ (rules, agents, skills, workflows, mcp_config.json)
ocm install --scope project --host opencode     # padrão (completo)
ocm doctor --host claude --scope project        # verificação por host
```

Matriz completa, caminhos globais, MCPs e limitações (plugins/hooks, incluindo
`multidive-security`, e ferramentas OpenCode-only não são portados; o CLI
`ocm security` continua humano no terminal; modelos são configurados em cada
host): [`docs/HOSTS.md`](docs/HOSTS.md).

## Requisitos

- [OpenCode](https://opencode.ai) 2.x (validado com **2.4.4**)
- Node.js **22.5+**
- Git (opcional, para o repositório e para o comando `ocm_git_summary`)

Opcionais (detectados por `ocm tools` e `ocm doctor`):

- **DeepSeek Harness** (`dsh`) para o MCP oficial `dsh-cua` de Computer Use
- CLIs de segurança (`semgrep`, `gitleaks`, `trivy`, `nmap`, `nuclei`, `ffuf`,
  `sqlmap`, `nikto`, `osv-scanner`...) e `docker`/`gh`/`python`/`uvx`
- CLIs de engenharia reversa (`java`/JDK 17+, Ghidra `analyzeHeadless`,
  `rizin`/`radare2`, `objdump`/`readelf`/`strings`/`file`, `gdb`/`lldb`,
  `x64dbg`/`windbg`, `frida`, `jadx`/`apktool`, `binwalk`/`unblob`,
  `yara`/`capa`, `tshark`/`mitmproxy`, `qemu-system-x86_64`, `upx`,
  `ilspycmd`/`dotnet`, `wasm2wat`...) — veja [`docs/REVERSE-ENGINEERING.md`](docs/REVERSE-ENGINEERING.md)
- `playwright`/`playwright-core` local do projeto (opcional) para captura e
  pixel-diff do frontend — veja [`docs/FRONTEND.md`](docs/FRONTEND.md)
- Acesso SSH por chave (opcional) para o fluxo VPS — veja [`docs/VPS.md`](docs/VPS.md);
  o MultiDive Security engine não exige Postgres, Docker nem dependências externas

## Instalação

### Instalação em 3 passos

Escolha como rodar:

**Opção A — recomendado para ter `ocm` no terminal (instalação global):**

```bash
npm install -g opencode-master
ocm setup
```

O pacote já expõe os bins `ocm` e `opencode-master`; também funciona com
`pnpm add -g opencode-master` ou `bun add -g opencode-master`. Com o CLI
global, use `ocm setup`, `ocm doctor --ping` e `ocm update --check`.

**Opção B — sem instalação global (npx):**

```bash
npx -y opencode-master@latest setup
```

Roda na hora, mas **não** adiciona `ocm` ao PATH; use a Opção A se quiser o
comando curto em qualquer terminal. Com npx, verifique com
`npx -y opencode-master@latest doctor --ping` e atualize com
`npx -y opencode-master@latest update`.

1. **Rode o assistente** (requer Node.js 22.5+): use um dos comandos acima.
2. **Responda o wizard** — Enter aceita o padrão em cada pergunta; `Ctrl+C` ou
   responder `n` cancela sem instalar nada.
3. **Abra o OpenCode** no seu projeto e peça `/orchestrate <tarefa>` (ou
   `/plan <tarefa>`). Para conferir a instalação e o provedor:

   ```bash
   ocm doctor --ping                            # CLI global (Opção A)
   npx -y opencode-master@latest doctor --ping  # via npx (Opção B)
   ```

O wizard é guiado e usa estes padrões:

| Pergunta | Padrão | Opções |
| --- | --- | --- |
| Escopo | global (`~/.config/opencode`) | global (todos os projetos) ou projeto (`.opencode/`) |
| Provedor | `opencode-go` | DeepSeek, OpenCode Go/Free, gateway OpenAI-compatível, Ollama, Anthropic, OpenAI |
| Modelo de imagem | `google/gemini-3-pro-image` | Gemini 3 Pro/Flash, GPT Image 2, Grok Imagine ou nenhum |
| MCPs | nenhum | presets curados (Context7, Playwright, Sequential Thinking...) |
| Perfil de skills | `core` | `minimal`, `core` ou `full` |

O instalador faz merge seguro do `opencode.jsonc`, preserva comentários e
chaves existentes e mantém um manifesto para rollback. A saída padrão é
compacta (mostra config, `AGENTS.md`, conflitos e o resumo); use `--verbose`
para listar cada arquivo e `--dry-run` para ver o plano sem escrever.

### Instalação não interativa (CI/scripts)

```bash
npx -y opencode-master@latest setup --yes --detect --scope project
```

`--yes` aceita os padrões (também usado automaticamente sem TTY), `--detect`
lê os manifestos do projeto e ajusta escopo e MCPs sugeridos, e `--scope`
define global ou projeto. `ocm detect` mostra a análise sem instalar nada e
`ocm demo` entrega a primeira vitória em 60 segundos: detecção, comando exato
de setup e a primeira tarefa para delegar. Depois, `ocm doctor --ping` valida a
instalação **e** testa se o endpoint do provedor responde com a sua chave;
`ocm update` compara com o npm e reinstala preservando escopo e provedor
(`--check` só reporta).

### 1. Via npx (pacote publicado)

```bash
# Global (~/.config/opencode) — vale para todos os projetos
npx -y opencode-master@latest install

# Local no projeto atual (.opencode/ + opencode.jsonc + bloco no AGENTS.md)
npx -y opencode-master@latest install --scope project

# Já adicionando MCPs curados
npx -y opencode-master@latest install --mcp dsh-cua,playwright,pentest-method

# Escolhendo o modelo de imagem (padrão: google/gemini-3-pro-image)
npx -y opencode-master@latest install --image-model google/gemini-3-pro-image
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
  no manifesto para restaurar no `uninstall`.
- Não sobrescreve arquivos que já existem e não pertencem ao OCM (use `--force`).
- No escopo `project`, adiciona um bloco gerenciado no `AGENTS.md`.
- `--dry-run` mostra o plano sem escrever nada e `--verbose` lista cada arquivo.

### 3. Provedor e modelo

O padrão é **`opencode-go/deepseek-v4.1-flash`** para a maioria dos agentes e
**`opencode-go/deepseek-v4-pro`** para `planner`, `architect` e `pentester`.

```bash
# Padrão (OpenCode Go — use /models no OpenCode se necessário)
npx -y opencode-master@latest install

# API oficial DeepSeek (DEEPSEEK_API_KEY)
npx -y opencode-master@latest install --provider deepseek

# OpenRouter nativo (OPENROUTER_API_KEY)
npx -y opencode-master@latest install --provider openrouter

# Gateway OpenAI-compatível (LiteLLM, vLLM, proxies próprios)
npx -y opencode-master@latest install --provider openai-compatible \
  --provider-id gateway --base-url https://gateway.example.com/v1 \
  --api-key-env GATEWAY_API_KEY \
  --model gateway/deepseek-v4.1 --model-id deepseek-v4.1

# Ollama local
npx -y opencode-master@latest install --provider ollama --model ollama/qwen3-coder

# Qualquer outro LLM, sem fixar modelo nos agentes (herdam o da sessão)
npx -y opencode-master@latest install --inherit-model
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
| `openrouter` | `openrouter/deepseek/deepseek-v4.1-flash` | `openrouter/deepseek/deepseek-v4-pro` | `OPENROUTER_API_KEY` |

Mais detalhes em [`docs/PROVIDERS.md`](docs/PROVIDERS.md) e [`examples/`](examples/).

### Atualizar, reverter e desinstalar

```bash
# CLI global (Opção A)
ocm update --check
ocm update
ocm uninstall --dry-run
ocm uninstall

# Via npx (Opção B)
npx -y opencode-master@latest update --check   # só compara com o npm
npx -y opencode-master@latest update --check --json  # saída JSON para automação/agentes
npx -y opencode-master@latest update           # reinstala preservando escopo e provedor
npx -y opencode-master@latest uninstall --dry-run
npx -y opencode-master@latest uninstall
```

`update` reexecuta o instalador mantendo escopo e provedor. `uninstall` remove
apenas o que o OCM instalou e restaura o `opencode.jsonc` anterior pelo
manifesto (arquivos modificados por você são mantidos, a menos que use
`--force`). O instalador é não destrutivo: teste sempre primeiro com
`--dry-run` e mantenha o manifesto para rollback.

O plugin `ocm` também verifica no início da sessão se há versão mais nova no npm
(cache de 6 horas, sem bloquear o startup) e injeta um aviso curto no contexto
**somente quando a versão instalada está desatualizada**; o agente então avisa
você e pode executar `ocm update`. Use `ocm update --check --json` para uma
checagem rápida sob demanda; desative a verificação automática com
`OCM_UPDATE_CHECK=0`.

### Solução de problemas

- **Node.js**: o OCM exige **Node.js 22.5+**; instale o Node.js 22 LTS e rode o comando novamente.
- **`npx` usando cache antigo**: use `npx -y opencode-master@latest setup` (o `@latest` evita versões antigas em cache).
- **Conflitos com arquivos existentes**: veja o plano com `--dry-run` e use `--force` apenas conscientemente para sobrescrever arquivos que não são do OCM.
- **Comandos ou agentes não aparecem**: reinicie ou recarregue o OpenCode após instalar e confirme com `ocm doctor`.
- **Provedor sem autenticação**: conecte com `/connect` no OpenCode ou defina a variável de ambiente do provedor (ex.: `DEEPSEEK_API_KEY`).
- **Windows**: os mesmos comandos funcionam no PowerShell.

## Usando no OpenCode

```text
/orchestrate Adicionar autenticação OAuth com testes
/plan Refatorar o módulo de pagamentos
/tdd Implementar cálculo de frete com testes primeiro
/code-review
/security
/verify
/pentest Avaliar a API local em http://localhost:3000 com escopo autorizado
/security-audit Auditoria MultiDive autorizada em staging.example.com (escopo e janela confirmados)
/reverse Analisar o binário autorizado ./build/app (escopo e workspace isolado)
/re-static Fazer triagem estática de ./samples/service.elf com evidências
/computer Abrir o Bloco de Notas e escrever "oi"
/frontend Criar a tela de checkout responsiva (mobile + desktop) com estados de loading/erro/vazio
/vps Auditar o host staging.example.com (somente leitura, chave deploy_staging)
```

O agente padrão (`default_agent`) é o `orchestrator`. Ele **não edita arquivos
diretamente**: toda mudança vai para um especialista de escrita, e depois passa
por verificação (`test-runner`) e revisão (`code-reviewer` / `security-reviewer`).
Quando o projeto usa Git, ele também atua como **especialista em Git**: inspeciona
status/branch/remotos, garante documentação conforme instruído, prepara apenas os
arquivos intencionais, usa `commit-reviewer`/`git-workflow` para mensagens
Conventional Commits e faz commit + push das alterações verificadas (sem
force-push/reescrita de histórico sem aprovação explícita).

**Lotes paralelos e filas:** o orquestrador dispara lotes paralelos de leitura e
revisão (subagentes read-only independentes) e faz fan-in dos relatórios.
Especialistas de escrita rodam em paralelo somente em conjuntos de arquivos
disjuntos ou worktrees separadas; quando compartilham arquivos, serializam por
conjunto e passam por integração/verificação depois. Filas dedicadas:
`intents.jsonl` no MultiDive (workers fazem claim apenas das intents da própria
role) e `ocm worktree plan` para materializar `task.md`/`handoff.md`/`status.md`
por worker; o orquestrador não faz claim de intents pelos workers.

Qualquer comando `/` pode ser listado ou acionado pelo próprio agente com a
ferramenta `ocm_command` (sem `command` lista todos; com `command` + `arguments`
enfileira o comando na sessão atual). O orquestrador/primary pode acionar
qualquer comando `/` registrado; subagentes read-only só podem acionar
comandos cujo alvo é o próprio agente. Ela só enfileira comandos `/`
registrados — nunca executa shell; comandos shell exigem aprovação via shell
tool.

> As tabelas abaixo destacam o **núcleo OCM** e os fluxos de produto. O
> catálogo completo (92 agentes, 123 comandos, 386 skills) fica disponível via
> `ocm list` e em `.opencode/agents/`, `.opencode/commands/` e
> `.opencode/skills/`.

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
| `media-editor` | subagent | flash | edição + shell | Editar vídeo/imagens/áudio com ffmpeg, legendas (transcrever, ajustar, queimar ou soft-mux), voz/música/SFX via ElevenLabs MCP, mixagem com ducking/loudness, ImageMagick, sharp/Pillow e `ffmpeg-media`, preservando originais e verificando com visão/ffprobe |
| `reverse-engineer` | subagent | pro | leitura, sem edição; shell pede aprovação | Engenharia reversa autorizada (binários, mobile, firmware, protocolos, formatos, bytecode) com escopo, cópia isolada e evidências |
| `malware-analyst` | subagent | pro | leitura, sem edição; shell pede aprovação | Análise defensiva de malware/arquivos suspeitos em laboratório isolado, IOCs e relatório MITRE |
| `security-planner` | subagent | pro | leitura, sem edição; sem shell | MultiDive: decompõe objetivos em metas testáveis, planeja intents e replaneja com base no snapshot |
| `security-recon-worker` | subagent | flash | leitura, sem edição; shell pede aprovação | MultiDive: claims `recon`, descoberta/fingerprint no escopo, registra assets/fatos/tráfego/evidência |
| `security-code-worker` | subagent | flash | leitura, sem edição; shell pede aprovação | MultiDive: claims `code`, análise local read-only de código/config/artefatos |
| `security-web-worker` | subagent | flash | leitura, sem edição; shell pede aprovação | MultiDive: claims `web`, checagens HTTP/API seguras, tráfego redigido e findings vinculados |
| `security-validator` | subagent | pro | leitura, sem edição; shell pede aprovação | MultiDive: claims `validation`, verifica/descarta achados e retesta correções (verificador ≠ repórter) |
| `security-judge` | subagent | pro | leitura, sem edição; sem shell | MultiDive: gate final de metas/evidência/retestes, finaliza audit e gera relatório |
| `frontend-designer` | subagent | pro | edição + shell (escopo do projeto) | Web e responsive/adaptive, iOS, Android, React Native/Expo e Flutter: design, implementação, motion, acessibilidade e QA visual |
| `vps-engineer` | subagent | pro | edição local escopada; shell/SSH pede aprovação | VPS Linux autorizado: auditoria, hardening/anti-lockout, provisionamento, proxy/TLS, containers, backups e monitoramento |

### Comandos

| Comando | Agente | O que faz |
| --- | --- | --- |
| `/orchestrate` | `orchestrator` | Fluxo completo multiagente para uma tarefa |
| `/ocm` | `orchestrator` | Alias curto de `/orchestrate` (mesmo fluxo multiagente) |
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
| `/security-audit` | `orchestrator` | Auditoria MultiDive autorizada: escopo, planner, workers recon/code/web, validação, judge e relatório (aprovação humana para ações sensíveis) |
| `/frontend` | `frontend-designer` | Design/engenharia frontend e QA visual em Web/responsive, iOS, Android, React Native/Expo ou Flutter |
| `/computer` | `computer-use` | Tarefa em app de desktop com loop observar → agir → verificar |
| `/image` | `image-designer` | Analisa o projeto, gera a imagem, otimiza, coloca no caminho certo e integra no código |
| `/n8n` | `automation-engineer` | Desenha, valida, implementa ou depura workflow n8n / integração de API |
| `/media` | `media-editor` | Edita vídeo com ffmpeg, legendas/captions, adiciona voz/música/SFX e faz mix/ducking/loudness (ElevenLabs MCP), converte/processa imagens e áudio |
| `/reverse` | `reverse-engineer` | Entrada de engenharia reversa autorizada: escopo, workspace isolado, triagem e roteamento |
| `/re-static` | `reverse-engineer` | Análise estática autorizada: formato, arquitetura, seções, imports, strings, entropia e decompilação direcionada |
| `/re-dynamic` | `reverse-engineer` | Análise dinâmica/depuração em sandbox/VM isolada aprovada (snapshots, tracing, Frida, emulação) |
| `/re-mobile` | `reverse-engineer` | Engenharia reversa autorizada de apps Android/iOS (jadx, apktool, Frida, IPA tooling) |
| `/re-managed` | `reverse-engineer` | Bytecode e código gerenciado (.NET/IL, JVM/Kotlin, Python, Lua, WASM, JS/Hermes, Electron asar) |
| `/re-firmware` | `reverse-engineer` | Extração e análise autorizada de firmware/IoT (binwalk/unblob, arquivos, bootloader, QEMU) |
| `/re-malware` | `malware-analyst` | Triagem e análise defensiva de amostra suspeita em laboratório isolado (estática primeiro, IOCs, MITRE) |
| `/re-protocol` | `reverse-engineer` | Reversão autorizada de protocolos e tráfego (pcap/tshark, mitmproxy, framing, schema, replay seguro) |
| `/re-patch` | `reverse-engineer` | Reconstrução de formato, patch, hooking ou reimplementação para interoperabilidade (Kaitai, LIEF, Capstone, Frida) |
| `/re-report` | `reverse-engineer` | Consolida evidências em relatório estruturado com tags `seen`/`inferred`/`unknown`, hashes, offsets, redação e handoff |
| `/vps` | `vps-engineer` | Auditoria, hardening, provisionamento ou deploy de VPS Linux autorizado com SSH/firewall, TLS, containers, backups e monitoramento |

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
| `media-editing` | Edição profissional de vídeo/áudio/imagem: ffmpeg, legendas/captions (transcrição, timing, estilo, burn/soft-mux), voz/música/SFX via ElevenLabs MCP, mixagem com ducking/loudness, ImageMagick, sharp/Pillow, `ffmpeg-media`, QA visual e segurança |
| `secrets-vault` | Cofre de credenciais do SO (`ocm secrets`): metadados de finalidade/origem/env, `exec` sem imprimir segredo, injeção `{env:...}` nos MCPs |
| `reverse-engineering-workflow` | Skill principal de engenharia reversa autorizada: escopo, isolamento, inventário, níveis de evidência, handoff, relatório e roteamento (`references/report-template.md`, `references/authorization-checklist.md`) |
| `reverse-engineering-toolchain` | Seleção e instalação de ferramentas de RE por domínio, com isolamento de laboratório, licenças e higiene de ambiente |
| `binary-static-analysis` | Análise estática read-only de PE/ELF/Mach-O/firmware: triagem, packers/runtimes, seções, imports, strings, disassembly/decompilação com VA e offset |
| `binary-dynamic-analysis` | Análise dinâmica autorizada em sandbox/VM/emulador: snapshots, isolamento de rede, debugger, tracing, Frida, QEMU/Unicorn e rollback |
| `binary-format-reconstruction` | Reconstrução de formatos proprietários a partir de amostras autorizadas, parsers com bounds-checking, Kaitai Struct e testes diferenciais |
| `binary-patching-reimplementation` | Planejamento e patch verificado (LIEF/hex/Keystone/Capstone), hooks Frida e reimplementação com paridade; sem bypass de DRM/licença |
| `mobile-reverse-engineering` | Análise estática-first autorizada de Android/iOS (APK/AAB/IPA, nativas, Flutter/RN/Unity); referências `android.md`/`ios.md` |
| `managed-and-bytecode-re` | Análise autorizada de .NET/JVM/Python/Lua/WASM/JS/Electron asar com cópias isoladas e decompilação baseada em evidência |
| `firmware-reverse-engineering` | Aquisição e análise autorizada de firmware/IoT: extração, filesystems, bootloader/init, toolchain cruzada e emulação isolada |
| `malware-analysis` | Triagem/análise defensiva e autorizada em laboratório isolado: CAPA/YARA/ClamAV/DIE, observação em sandbox, IOCs defanged e ATT&CK |
| `protocol-reverse-engineering` | Reversão autorizada de protocolos/tráfego: captura, correlação com estático, framing/TLV/endianness, harness limitado e schema |
| `crypto-obfuscation-identification` | Identificação de criptografia, encoding, ofuscação, packers e protetores em amostras autorizadas, sem circumvenção ilegítima |
| `leanrea` | Inspeção local com CLI para perguntas focadas de software distribuído (PE, Electron, formatos, SQLite, bundles JS), separando evidência de inferência |
| `multidive-security-engine` | Engine MultiDive local: dois grafos, ciclo planner/workers/validator/judge, operações `security.*`, `ocm_security_call`/`ocm security`, storage JSONL e budgets (sem Postgres/Docker) |
| `security-audit-scope-guard` | Escopo/autorização, bloqueio de metadata, guardas de shell/HTTP, aprovação humana exclusiva, budgets, PoC segura e condições de parada |
| `security-traffic-evidence` | Captura/redação de tráfego, caps/hashes, papéis de tráfego, vínculo e verificação de evidência, validação/reteste e PoE |
| `frontend-design-engineering` | Skill guarda-chuva de frontend: análise do projeto, direção/tokens, craft, motion, responsividade, acessibilidade, QA e handoff |
| `responsive-and-adaptive-design` | Obrigatória para UI: mobile-first, container queries, tipografia fluida, grids, overflow, imagens responsivas, safe areas e matriz de testes |
| `playwright-visual-qa` | QA visual/funcional com Playwright MCP/CLI: viewports, estados, teclado/foco, reduced motion, console/network e screenshots |
| `ui-reference-replication` | Replicação de referência visual (usuário ou IA) com `scripts/visual-diff.mjs`, métricas de diff e relatório de desvios |
| `vps-production-hardening` | Hardening autorizado de VPS: inventário, backups, updates, SSH por chave com anti-lockout, firewall, fail2ban, sysctl, auditd/AIDE |
| `vps-provisioning` | Provisionamento fim a fim: firewall do provedor, bootstrap, usuário deploy/chave, layout, DNS/TLS, deploy, migrations, rollback e verificação |
| `vps-reverse-proxy-tls` | Nginx/Traefik/Caddy, server blocks/WebSocket/headers, rate limits, certbot/ACME, TLS hardening e validação |
| `vps-process-and-containers` | PM2 vs systemd vs Docker Compose, ecosystem/unidades hardened, Docker Engine, compose de produção, validação e updates |
| `vps-operations-backup-monitoring` | Backups 3-2-1, restic/borg/rsync, offsite criptografado, restore drills, uptime/TLS/disco, logs e runbooks |

As 30 skills originais de UI/frontend (incluindo craft, motion, motion
review/audit, gestos, formulários, navegação, feedback, data views, shadcn/Tailwind,
iOS/SwiftUI, Android/Compose, React Native/Expo e Flutter) estão detalhadas em
[`docs/FRONTEND.md`](docs/FRONTEND.md). As 5 skills VPS estão em
[`docs/VPS.md`](docs/VPS.md).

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

### Rules packs opcionais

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

### Perfis de contexto das 386 skills

Por padrão o OCM instala com perfil **`core`**: as 37 skills OCM-origem visíveis
(26 anteriores + 3 MultiDive Security + 5 VPS + 3 de entrada do frontend) ficam
auto-anunciadas e as 349 restantes (skills especializadas por stack e
domínio) ficam fora do anúncio automático (continuam instaladas e
carregáveis via `@skill-id` ou pela tool `skill`), evitando milhares de tokens
por requisição.

```bash
ocm skills list                      # visíveis/ocultas por origem
ocm skills profile core              # padrão: 37 visíveis, demais sob demanda
ocm skills profile minimal           # só 4 essenciais visíveis
ocm skills profile full              # todas as 386 visíveis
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
ocm sessions stats                  # custo, tokens, taxa de acerto de cache e consumo por agente/modelo
ocm sessions stats --json
```

`ocm sessions stats` lê o mesmo banco em modo somente leitura e mostra um resumo de eficiência sem listar sessões: custo, tokens totais e por categoria (`input`, `output`, `reasoning`, `cacheRead`, `cacheWrite`), taxa de acerto de cache (`cacheRead / (input + cacheRead + cacheWrite)`) e consumo agrupado por agente e por modelo. Use para decidir onde vale reduzir delegações, revisões extras ou trocar de modelo.

### Plan Canvas e UI Canvas locais

Implementados em `scripts/` (`plan-canvas.js`, `ui-canvas.js`, `lib/plan-canvas`, `lib/ui-canvas`) com estado padrão em `~/.config/opencode/ocm/plan-canvas`:

```bash
ocm canvas plan open .ocm/plans/feature.plan.md
ocm canvas plan await .ocm/plans/feature.plan.md
ocm canvas ui open components/card.html --viewport mobile
```

Também disponíveis como bins `ocm-plan-canvas`/`ocm-ui-canvas`; comandos/skills `plan-canvas` e `ui-canvas` atualizados. O servidor é loopback local com guarda de host/origem.

### Worktrees e orquestração nativos

O CLI `ocm worktree` gerencia worktrees sem dependências externas:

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
- Catálogo com **22 presets**: adicionados `firecrawl`, `exa`, `jira` (mcp-atlassian), `linear` (remoto oficial OAuth), `notion` (oficial), `elevenlabs` (remoto oficial OAuth para voz/captions/música/SFX) além de `n8n-mcp` e `ffmpeg-media`; a categoria `reverse` traz `ghidra-mcp`, `frida-mcp`, `jadx-mcp` e `mitmproxy-mcp`. Detalhes em [`docs/MCP.md`](docs/MCP.md).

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
- **MultiDive Security:** o engine local em `security-engine/` aplica escopo,
  guards, budgets, evidência e aprovação humana; são human-only
  `security.createProject`, `security.createAudit`, `security.startAudit`,
  `security.resumeAudit`, `security.approveAction` e `security.updateConfig`
  (CLI interativo com TTY ou MultiDive UI; agentes/non-TTY recusados); veja a
  seção abaixo e [`docs/MULTIDIVE-SECURITY.md`](docs/MULTIDIVE-SECURITY.md).
- **VPS e frontend:** regras de anti-lockout/segredos em
  [`docs/VPS.md`](docs/VPS.md); segurança de UI em
  [`docs/FRONTEND.md`](docs/FRONTEND.md).

## MultiDive Security (auditoria autorizada)

O OCM traz o **MultiDive Security engine**, um motor local de auditoria
autorizada com **dois grafos** (Asset Graph global project-scoped +
Exploration Graph por audit), ciclo planner → fila de intents → workers
(`recon`/`code`/`web`/`validation`) → validator/retester → judge → relatório,
evidências vinculadas a tráfego redigido e budgets.

> **Implementação original OCM:** `security-engine/` é código original deste
> repositório. Não há PostgreSQL, Docker nem backend separado — estado local em
> JSON/JSONL sob `multidive-data/security/` (override `MULTIDIVE_DATA_DIR` /
> `OCM_SECURITY_DATA_DIR`; CLI `--data`). O instalador copia `security-engine/`
> para a raiz instalada do OpenCode.

- **Agentes:** `security-planner`, `security-recon-worker`,
  `security-code-worker`, `security-web-worker`, `security-validator` e
  `security-judge` (read-only, nunca auto-aprovam, nunca criam/iniciam audit).
  O orquestrador coordena `/security-audit <auditId>` apenas sobre audit já
  criado/iniciado por humano; identidades vêm do principal e o engine aplica
  allowlist por papel (`orchestrator` read-only; planner/workers/validator/judge
  escopados; agentes desconhecidos só `listOperations`).
- **Skills visíveis no `core`:** `multidive-security-engine`,
  `security-audit-scope-guard`, `security-traffic-evidence`.
- **Plugin `multidive-security` (`multidive.security`):** registra
  `ocm_security_call` `{ operation?, input? }`; omitir `operation` lista
  operações, subconjunto permitido a agentes e `humanOnly`. Operações
  human-only (`createProject`, `createAudit`, `startAudit`, `resumeAudit`,
  `approveAction`, `updateConfig`) são recusadas cedo pelo plugin e pelo engine.
  Resolve o engine só por caminhos confiáveis: `OCM_SECURITY_ENGINE` e
  `PLUGIN_DIR/../../security-engine/index.mjs` (instalado); sem fallback de
  raiz do projeto/repo.
- **CLI humano:** `ocm security operations [--json]` e
  `ocm security call <operation> [--input <json|@file|@->] [--data <dir>] [--principal <id>] [--json]`
  (principal humano); o MultiDive desktop consome operações por essa superfície
  local. Operações human-only exigem terminal interativo (`stdin.isTTY`) e o
  prompt exato `Human-only operation <op>. Type "APPROVE <op>" to confirm:`
  (timeout ~60s; EOF/SIGINT/texto diferente/non-TTY/pipe recusam sem dispatch;
  nenhuma flag/env contorna). `--principal` só define o id exibido após a
  confirmação; operações não human-only continuam não interativas.

```bash
ocm security operations --json
# Human-only: rode em TTY interativo e digite `APPROVE security.createAudit` no prompt:
ocm security call security.createAudit --input @audit.json --json
ocm security call security.listApprovals --input '{"auditId":"aud_example","status":"pending"}' --json
# Aprovação é sempre humana (o agente nunca chama); TTY interativo:
# digite `APPROVE security.approveAction` no prompt:
ocm security call security.approveAction --input '{"auditId":"aud_example","approvalId":"apr_example","decision":"approve","reason":"Janela autorizada confirmada"}' --json
```

- **Segurança:** escopo fixo no audit (autorização explícita com `authorized:
  true` + `authorizedBy`; `createProject` sem escopo), metadata de nuvem/SO
  sempre bloqueada, `checkScope`/`checkAction` fazem resolução DNS assíncrona
  (falha fecha; IPs privados/loopback/CGNAT/reservados resolvidos só passam se
  explicitamente em `scope.ips`/`cidrs`), portas estritas, assets descobertos
  nunca ampliam escopo, wrappers/pipes não herdam allow, budgets
  (`tokens`/`turns`/`toolCalls`/`requests`/`bytes`), `completeIntent` com
  `status: done|failed|blocked`/`summary?`/`hint?`, findings só `verified` com
  evidência/tráfego vinculados, auto-verificação rejeitada, `proveGoal` não
  auto-completa (só `finalizeAudit` judge/humano fecha; audit finalizado é
  imutável), redação de headers/query/userinfo/corpo e blobs com hash/cap.
  Proxy local (`security-engine/traffic/proxy.mjs`) reforça escopo em
  HTTP/`CONNECT` e fixa o IP resolvido validado (HTTPS `CONNECT` só metadados;
  TLS completo via `mitmproxy-mcp` opcional). Comandos shell fora do proxy
  dependem de guard + aprovação.
- **Limitações:** sem TLS interception embutida, sem Postgres/Docker/multi-tenant;
  autenticação é o gate local OpenCode/CLI + TTY; o gate TTY/allowlist não é
  sandbox de SO — um shell do mesmo usuário ainda pode invocar Node/importar o
  engine com principal fabricado (use outro usuário do SO ou UI remota/token
  para isolamento real); fronteiras de análise/PoC e ferramentas que ignoram
  guard/proxy são reforçadas por prompt/skills/permissões além do engine. Guia
  completo em [`docs/MULTIDIVE-SECURITY.md`](docs/MULTIDIVE-SECURITY.md).

## Engenharia reversa (autorizada)

O OCM traz uma suíte nativa de engenharia reversa **defensiva e autorizada**,
guiada por escopo, cópias isoladas e evidências (`seen`/`inferred`/`unknown`).
Detalhes, pré-requisitos de laboratório e exemplos em
[`docs/REVERSE-ENGINEERING.md`](docs/REVERSE-ENGINEERING.md).

- **Agentes:** `reverse-engineer` (analista read-only autorizado para binários,
  mobile, firmware, protocolos, formatos e bytecode; modelo deep, shell pede
  aprovação) e `malware-analyst` (defensivo, laboratório isolado, modelo deep,
  shell pede aprovação).
- **Comandos:** `/reverse` (entrada) e `/re-static`, `/re-dynamic`,
  `/re-mobile`, `/re-managed`, `/re-firmware`, `/re-malware`, `/re-protocol`,
  `/re-patch`, `/re-report` — todos com `subagent: true`.
- **Skills visíveis no perfil `core`:** `reverse-engineering-workflow` (com
  `references/report-template.md` e `references/authorization-checklist.md`),
  `reverse-engineering-toolchain`, `binary-static-analysis`,
  `binary-dynamic-analysis`, `binary-format-reconstruction`,
  `binary-patching-reimplementation`, `mobile-reverse-engineering` (referências
  `android.md`/`ios.md`), `managed-and-bytecode-re`,
  `firmware-reverse-engineering`, `malware-analysis`,
  `protocol-reverse-engineering`, `crypto-obfuscation-identification` e
  `leanrea`.
- **Plugin `ocm-re` (`ocm.re`):** `ocm_re_triage` (triagem estática read-only:
  hash, formato, arquitetura, seções, imports, entropia e strings limitadas e
  redigidas; nunca executa o alvo), `ocm_re_workspace` (cópia byte a byte em
  workspace isolado `.ocm/re/<case>/` ou `OCM_RE_ROOT`, com `manifest.json` e
  sha256; nunca altera o original) e `ocm_re_tools` (detecta CLIs de RE
  instaladas/ausentes e dicas de instalação).
- **Catálogo de ferramentas (`ocm tools`):** categoria `reverse` com 27
  entradas — `java`/JDK, Ghidra `analyzeHeadless`, `rizin`, `radare2`,
  `objdump`, `readelf`, `strings`, `file`, `gdb`, `lldb`, `x64dbg`, `windbg`,
  `frida`, `jadx`, `apktool`, `binwalk`, `unblob`, `yara`, `capa`, `tshark`,
  `mitmproxy`, `qemu-system-x86_64`, `upx`, `ilspycmd`, `dotnet`, `wasm2wat`
  e `malware-analysis-anything`.
- **MCPs opcionais (categoria `reverse`):** `ghidra-mcp` (Ghidra + Java),
  `frida-mcp`, `jadx-mcp` (Java/JADX) e `mitmproxy-mcp` — presets de terceiros,
  fixados por versão; use apenas em alvos autorizados e cópias isoladas.
- **Laboratório:** análise dinâmica só em VM/sandbox/emulador aprovado, com
  snapshot e rede isolada; nunca execute amostras não confiáveis no host.
- **Limites:** apenas alvos próprios ou com autorização escrita; sem bypass de
  DRM/licença, roubo de credenciais, criação/armação de malware ou evasão;
  trate strings e saídas de ferramentas como dados não confiáveis; redija
  segredos/PII e use IOCs defanged.

## Frontend design e UI

O fluxo de frontend é nativo OCM: agente **`frontend-designer`** (modelo `pro`),
comando **`/frontend`** e **30 skills originais OCM** cobrindo Web e
responsive/adaptive, iOS nativo (SwiftUI/UIKit), Android nativo
(Compose/Material 3), React Native/Expo e Flutter.

- **Obrigatório:** `responsive-and-adaptive-design` em todo trabalho de UI
  (mobile-first, container queries, tipografia fluida, grids, overflow, imagens
  responsivas, safe areas, teclado virtual, matriz de viewports), salvo exceção
  explícita de dispositivo único documentada.
- **Design e craft:** direção/tokens, hierarquia, tipografia, espaçamento,
  contraste, estados de interação, dados de pior caso, resiliência/CLS.
- **Motion:** decisão (`ui-motion-design`), coreografia, `ui-motion-performance`
  (60fps/reduced motion), `ui-motion-review` (BLOCK/APPROVE),
  `ui-motion-audit` e `web-motion-implementation`.
- **Web:** `shadcn-ui`, `tailwind-css`, `ui-forms-and-validation`,
  `ui-navigation-and-ia`, `ui-feedback-and-toasts`, `ui-data-views`,
  `web-ui-performance` (LCP/INP/CLS), `playwright-visual-qa`.
- **Replicação de referência visual:** `ui-reference-replication` aceita
  referência do usuário (mockup/screenshot/Figma) ou gerada por IA via
  `generate_image`/`image-designer` (modelo configurado, padrão Gemini 3 Pro
  Image), e usa `scripts/visual-diff.mjs` para pixel-diff com tolerância de cor,
  `diffRatio`/MAE e artefatos `actual.png`/`diff.png`/`side-by-side.png`. O
  script usa Playwright/`playwright-core` local do projeto se instalado e **não
  instala navegadores/pacotes**; sem Playwright, reporta a necessidade.
- **QA:** matriz responsiva + Playwright para web; simulador/emulador/dispositivo
  para nativo; teclado/foco, leitores de tela (VoiceOver/TalkBack), Dynamic
  Type/font scale, reduced motion, light/dark e erros de console/network.
- **Segurança:** sem HTML não confiável, sem segredos em código cliente,
  validação de URLs/input, sanitização de conteúdo do usuário e sem copiar
  assets/marcas sem direitos.

Lista completa das 30 skills, matriz de QA e exemplos em
[`docs/FRONTEND.md`](docs/FRONTEND.md).

## VPS de produção

O agente **`vps-engineer`** (modelo `pro`, shell/SSH com aprovação), o comando
**`/vps`** e **5 skills originais OCM** (visíveis no `core`) cobrem auditoria,
hardening, provisionamento, reverse proxy/TLS, processos/containers e
operações/backup/monitoramento em VPS Linux autorizados (Ubuntu 22.04/24.04 e
Debian 12 primários; notas para RHEL/Rocky/Alma).

- **Autorização/ownership:** confirme host, usuário/chave SSH, propriedade e
  autorização escrita, escopo e o que não pode ser interrompido; shell/SSH pede
  aprovação (`ask`) e cada comando é explicado.
- **Anti-lockout:** mantenha uma segunda sessão SSH aberta antes de alterar
  `sshd`/firewall e só feche após uma terceira conexão nova autenticar; backup
  com timestamp, rollback registrado, `sshd -t`/`nginx -t`/`docker compose
  config`/`systemctl daemon-reload` antes de recarregar.
- **Cobertura:** inventário read-only, usuário de deploy, SSH por chave,
  UFW/NFTables/firewalld, fail2ban, sysctl, time sync, swap, auditd/AIDE,
  unattended upgrades; Nginx/Traefik v3/Caddy, Let's Encrypt/certbot, HSTS/TLS;
  Docker Engine/Compose, PM2, unidades systemd hardened; backups 3-2-1,
  restic/borg/rsync, offsite criptografado, restore drills, monitoramento de
  uptime/TLS/disco e runbooks.
- **Segredos:** nunca imprimir/ecoe `.env`, chaves ou tokens; use `chmod 600`
  do usuário de deploy ou `ocm secrets`.
- **Limitações:** sem execução remota autônoma sem aprovação; não cria VPS/DNS/
  security groups no provedor; painéis específicos (cPanel/Plesk), Kubernetes
  gerenciado e Windows Server ficam fora do escopo.

Detalhes, regras e exemplos em [`docs/VPS.md`](docs/VPS.md).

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
ocm mcp add elevenlabs                # ElevenLabs MCP remoto (OAuth): voz, transcrição/captions, música/SFX, dublagem

# Projetos/pesquisa:
ocm mcp add jira,linear,notion        # Jira/Confluence (env), Linear (OAuth remoto) e Notion (NOTION_TOKEN)
ocm mcp add firecrawl,exa             # pesquisa web profunda (FIRECRAWL_API_KEY / EXA_API_KEY)

# Engenharia reversa (alvos autorizados; requires Ghidra+Java, Frida, JADX+Java etc.):
ocm mcp add ghidra-mcp,frida-mcp,jadx-mcp,mitmproxy-mcp
```

Catálogo completo (22 presets, incluindo os 4 de RE) em
[`docs/MCP.md`](docs/MCP.md). O preset `playwright` é opcional para QA visual
do frontend (`docs/FRONTEND.md`) e `mitmproxy-mcp` é opcional para captura TLS
completa em audits MultiDive (`docs/MULTIDIVE-SECURITY.md`).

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
- **`/media` / `media-editor`:** edita vídeo/imagens/áudio com `ffmpeg`,
  `ffprobe`, ImageMagick (`magick`), `sharp`/Pillow e opcionalmente `ffmpeg-media`
  (`ffmpeg-skill`); para produção profissional cobre legendas/captions
  (transcrição, ajuste de timing, estilo, burn ou soft-mux), voz/música/SFX via
  **ElevenLabs MCP** (`ocm mcp add elevenlabs`, remoto OAuth), mixagem com
  ducking e normalização de loudness. Preserva originais, valida metadata/áudio
  e faz QA visual com `read`/contact sheet. Para gerar arte nova com IA, use `/image`.
- **Configs de exemplo:** `examples/opencode.mcp-automation-media.jsonc`.

## Variáveis de ambiente

| Variável | Efeito |
| --- | --- |
| `OCM_SECURITY_ALLOWLIST` | Hosts permitidos para ferramentas de rede (`host,*.dominio.com`) |
| `MULTIDIVE_DATA_DIR` / `OCM_SECURITY_DATA_DIR` | Diretório de dados do MultiDive Security engine (padrão `<projeto>/multidive-data/security`) |
| `OCM_SECURITY_ENGINE` | Caminho alternativo para `security-engine/index.mjs` usado pelo plugin `multidive-security` |
| `OCM_RE_ROOT` | Diretório raiz alternativo dos workspaces isolados do `ocm_re_workspace` (padrão `.ocm/re`) |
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
| `OCM_UPDATE_CHECK=0` | Desliga a checagem automática de nova versão do OCM no plugin `ocm` |
| `OCM_UPDATE_CHECK_TTL_MS` | Validade do cache da checagem de atualização (padrão 6 horas) |
| `OCM_POWERSHELL` | Executável PowerShell alternativo no Windows |
| `NO_COLOR` | Desliga cores na CLI |

## CLI `ocm`

```text
ocm install [opções]      Instala agentes, comandos, skills, plugins e config
ocm uninstall [--dry-run] Remove apenas o que o OCM instalou (restaura config)
ocm doctor [--json]       Verifica instalação, config, MCP, env e ferramentas
ocm mcp <list|add|remove> Gerencia servidores MCP do catálogo
ocm rules <list|add|remove> Gerencia rules packs opcionais no AGENTS.md
ocm skills <list|profile|enable|disable> Controla visibilidade/contexto das skills
ocm memory <save|search|list|show|remove> Vault local de memórias
ocm sessions <save|list|show|resume|remove|inspect|stats> Checkpoints + inspeção/estatísticas do DB do OpenCode
ocm instincts <add|list|status|suggest|reinforce|promote|remove|export|import|evolve> Instintos aprendidos
ocm secrets <backend|list|show|reveal|add|update|remove|exec> Cofre de credenciais do SO
ocm worktree <status|create|remove|plan|cleanup> Worktrees git nativos + orquestração de workers
ocm canvas <plan|ui> ...  Plan/UI Canvas locais no navegador
ocm agentshield [path] [--json] Auditoria AgentShield de configs/agentes do OpenCode
ocm security <operations|call> ... MultiDive Security engine local (operações humanas/agente via CLI)
ocm tools [--json]        Detecta ferramentas externas (segurança/engenharia reversa/computer-use/core)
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
  leituras em paralelo, escritores em arquivos disjuntos/worktrees (senão
  serializa por conjunto), revisão em contexto novo, evidência real de comandos
  e parada após duas falhas iguais.

## Estrutura do repositório

```text
opencode-master/
├─ .opencode/
│  ├─ agents/              # 92 agentes em Markdown
│  ├─ commands/            # 123 comandos
│  ├─ skills/              # 386 skills com arquivos de apoio
│  └─ plugins/
│     ├─ ocm/              # plugin base: ocm_git_summary + ocm_command + lembrete OCM
│     ├─ ocm-security/     # 7 ferramentas de segurança/pentest + AgentShield
│     ├─ ocm-desktop/      # 12 ferramentas de desktop (computer-use fallback)
│     ├─ ocm-re/           # 3 ferramentas de engenharia reversa (triage/workspace/tools)
│     ├─ ocm-hooks/        # guardrails pré-ferramenta (minimal/standard/strict)
│     └─ multidive-security/ # plugin do engine MultiDive (ocm_security_call)
├─ security-engine/        # MultiDive Security engine local (Node ESM, sem deps externas)
├─ multidive-data/         # sample versionado de config do engine (runtime não versionado)
├─ rules/                  # 22 rules packs opcionais (common, typescript...)
├─ bin/ocm.mjs             # entrada da CLI (bins: ocm, ocm-memory-mcp, ocm-plan-canvas, ocm-ui-canvas)
├─ scripts/                # Plan Canvas / UI Canvas (servidores locais + UI)
├─ src/                    # CLI, instalador, doctor, presets, config, MCP, tools, vaults, secrets, opencode-db, worktrees, security
├─ examples/               # configs de exemplo (provedores, MCPs e imagem)
├─ docs/                   # ARCHITECTURE, PROVIDERS, COMPUTER-USE, SECURITY, MULTIDIVE-SECURITY, FRONTEND, VPS, MCP, IMAGE-GENERATION, REVERSE-ENGINEERING, HOSTS, CREDENTIALS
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

## Licença e créditos

MIT — veja [LICENSE](LICENSE), [NOTICE](NOTICE) e
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). OpenCode Master (OCM) é um
projeto independente para OpenCode 2; créditos de inspiração/adaptação de
terceiros e licenças aplicáveis estão documentados nesses arquivos e nos
próprios skills (`LICENSE`/`SOURCE.md` locais).
