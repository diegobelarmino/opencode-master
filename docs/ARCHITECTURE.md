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
        │ leitura (lotes paralelos)│ escrita (arquivos         │ verificação
        │                          │ disjuntos/worktrees;      │
        │                          │ senão serializa)          │
        ▼                          ▼                           ▼
  explorer / planner        implementer / tdd-guide      test-runner
  architect                 build-error-resolver          code-reviewer
  security planner/workers  refactor-cleaner              security-reviewer
  frontend-designer         doc-updater                   security-validator
  vps-engineer                                          security-judge
```

Cada subagente roda em uma **sessão filha com contexto próprio** (comportamento
nativo do OpenCode 2) e devolve um relatório estruturado ao orquestrador. O
orquestrador nunca edita arquivos diretamente — isso força a separação entre
quem planeja, quem executa e quem revisa.

### Lotes paralelos e filas

- **Leitura/revisão:** o orquestrador dispara lotes paralelos de subagentes
  read-only independentes e faz fan-in dos relatórios antes de decidir.
- **Escrita:** especialistas de escrita rodam em paralelo somente em conjuntos
  de arquivos disjuntos ou worktrees separadas; quando compartilham arquivos,
  serializam por conjunto e passam por integração/verificação após o fan-in.
- **Filas:** a fila de intents do MultiDive (`intents.jsonl`) é por papel de
  worker (`recon`/`code`/`web`/`validation`) com claim/lease; o plano de
  worktrees (`ocm worktree plan`) materializa `task.md`/`handoff.md`/`status.md`
  por worker em `.ocm/orchestration/<session>/`. Workers de segurança fazem
  claim apenas das intents da própria role; o orquestrador não faz claim por
  eles.

## Por que OpenCode 2 nativo

- Agentes em `.opencode/agents/<id>.md` com frontmatter V2 (`description`,
  `mode`, `model`, `permissions`).
- Comandos em `.opencode/commands/<id>.md` com `subagent: true`.
- Skills em `.opencode/skills/<id>/SKILL.md` descobertas automaticamente.
- Plugins em `.opencode/plugins/<id>/index.ts` (6 plugins: `ocm`,
  `ocm-security`, `ocm-desktop`, `ocm-re`, `ocm-hooks`, `multidive-security`)
  usando `Plugin.define` do pacote `@opencode/plugin` 2.x.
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
| `pentester`, `reverse-engineer`, `malware-analyst` | `deny` | `ask` (aprovação do usuário) | `deny` |
| `security-planner`, `security-judge` | `deny` | `deny` | `deny` |
| `security-recon-worker`, `security-code-worker`, `security-web-worker`, `security-validator` | `deny` | `ask` (aprovação do usuário) | `deny` |
| `frontend-designer` | permitido (escopo do projeto) | permitido | `deny` |
| `vps-engineer` | permitido (artefatos locais escopados) | `ask` (SSH/comandos) | `deny` |
| `implementer`, `tdd-guide`, `build-error-resolver`, `refactor-cleaner`, `doc-updater` | permitido | permitido | `deny` |

Regras globais no `opencode.jsonc` (escopo do projeto/global) pedem aprovação
para `git push`, `git reset --hard`, `git clean` e diretórios externos.

Agentes de segurança MultiDive são read-only e **nunca auto-aprovam**; a
aprovação de ações sensíveis é humana (`security.approveAction` via CLI/UI;
`security.updateConfig` também é human-only). O engine aplica escopo, guards,
budgets e vínculo de evidência independentemente do prompt.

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

## Plugins

Todos os plugins usam a API Promise do `@opencode/plugin` (OpenCode 2.x) e são
copiados pelo instalador para `<root>/plugins/<id>/index.ts` (+ `lib.ts`).

### `ocm` (`ocm.opencode-master`)

- `ctx.tool.transform(...)` adiciona `ocm_git_summary` (git via `execFile`, sem
  shell, timeout e limite de linhas) e `ocm_command`, que lista todos os
  comandos `/` do OpenCode (sem `command`) ou enfileira um comando na sessão
  atual (`command` + `arguments`, via `ctx.session.command`, delivery `queue`).
  O `orchestrator` (primary) pode listar e acionar qualquer comando `/`
  registrado; subagentes read-only só podem acionar comandos cujo alvo é o
  próprio agente (ex.: `reverse-engineer` → `/reverse`, `/re-static`). A
  ferramenta só enfileira comandos registrados e nunca executa shell; comandos
  shell exigem aprovação via shell tool (`shell: ask`).
- `ctx.session.hook("context", ...)` adiciona um lembrete curto de disciplina
  OCM (desligável via opção `injectGuidance: false`).

### `ocm-security` (`ocm.security`)

- Funções puras em `lib.ts` (testadas com `tsx`): varredura de segredos com
  redação, allowlist de hosts (`OCM_SECURITY_ALLOWLIST`; padrão localhost;
  metadata de nuvem sempre bloqueado), análise de headers/cookies, `safeFetch`
  com revalidação de redirects, TLS, recon, auditoria de dependências.
- Ferramentas: `ocm_security_audit`, `ocm_security_secrets`,
  `ocm_security_deps`, `ocm_security_headers`, `ocm_pentest_recon`,
  `ocm_security_tools`.

### `ocm-desktop` (`ocm.desktop`)

- Fallback de computer-use: PowerShell/.NET no Windows, `osascript`/`screencapture`
  no macOS, `xdotool`/`scrot`/`grim`/`xclip` no Linux.
- Leitura liberada: `ocm_desktop_info`, `ocm_desktop_windows`,
  `ocm_desktop_screenshot` (salva PNG para ser lido com a ferramenta `read`).
- Controle bloqueado por padrão; exige `OCM_DESKTOP_CONTROL=1` ou opção de
  plugin `{ allowControl: true }`.
- Para Computer Use nativo do DeepSeek V4.1-Flash-1214, o agente `computer-use`
  prefere o MCP oficial `dsh-cua` (`dsh --profile cua-mcp`).

### `ocm-re` (`ocm.re`)

- Ferramentas de engenharia reversa autorizada, com lógica pura em `lib.ts` e
  testes em `test/reverse.test.mjs`:
  - `ocm_re_triage`: triagem estática read-only (hash, formato, arquitetura,
    seções PE/ELF/Mach-O, imports, entropia/marcadores de packing e strings
    limitadas/redigidas); **nunca executa, carrega ou depura o alvo**.
  - `ocm_re_workspace`: valida que o alvo é um arquivo regular, copia byte a
    byte para `.ocm/re/<case>/` (ou sob `OCM_RE_ROOT`) e grava
    `manifest.json` com sha256/tamanho; o original nunca é modificado.
  - `ocm_re_tools`: detecta CLIs de RE instaladas/ausentes (Ghidra
    `analyzeHeadless`, rizin/radare2, objdump, readelf, strings, file, gdb,
    lldb, x64dbg, windbg, frida, jadx, apktool, binwalk, unblob, yara, capa,
    tshark, mitmproxy, qemu, upx, ilspycmd, dotnet, wasm2wat,
    malware-analysis-anything) com versão e dica de instalação.
- Segurança: apenas artefatos próprios ou com autorização escrita; análise
  estática primeiro e execução dinâmica somente em sandbox/VM/emulador
  aprovado; strings extraídas e saídas de ferramentas são dados não confiáveis.

### `multidive-security` (`multidive.security`)

- Implementação **original do OCM** em `security-engine/` (Node ESM sem
  dependências externas), inspirada em conceitos de arquitetura de auditoria;
  nenhum código ARTEX/AGPL foi copiado ou incorporado. Sem PostgreSQL, Docker ou
  backend separado; persistência local em JSON/JSONL.
- Registra o tool `ocm_security_call` `{ operation?, input? }`: omitir
  `operation` lista operações e o subconjunto permitido a agentes. Chamadas de
  agente rodam como principal de agente; `security.approveAction` e
  `security.updateConfig` são human-only e recusados (fail-closed).
- O instalador copia `security-engine/` para a raiz instalada do OpenCode; o
  plugin resolve o módulo via `OCM_SECURITY_ENGINE`/raiz do repo/OpenCode e usa
  `<projeto>/multidive-data/security` por padrão (`MULTIDIVE_DATA_DIR` /
  `OCM_SECURITY_DATA_DIR` sobrescrevem).
- Estrutura do módulo: `index.mjs` (API pública), `store.mjs` (store atômico
  JSON/JSONL, `.bak`, schema, sanitização de IDs), `graph/` (asset graph e
  exploration graph), `orchestrator/` (engine, operations, arquivos),
  `planner/`, `execution/` (fila de intents e budgets), `permissions/` (escopo e
  guard de ações), `workers/` (registry de roles), `traffic/` (gravador,
  redação, blobs e proxy HTTP/CONNECT com escopo), `validation/` (evidência,
  findings, validação/reteste) e `reporting/`.
- CLI humano no bin `ocm`: `ocm security operations [--json]` e
  `ocm security call <operation> [--input <json|@file|@->] [--data <dir>] [--principal <id>] [--json]`
  com principal humano. O MultiDive desktop consome operações por essa
  superfície local.
- Guia completo: [`MULTIDIVE-SECURITY.md`](MULTIDIVE-SECURITY.md).

## Módulos de agentes e skills de produto

- **MultiDive Security:** 6 agentes (`security-planner`,
  `security-recon-worker`, `security-code-worker`, `security-web-worker`,
  `security-validator`, `security-judge`), 3 skills `core` e `/security-audit`.
- **Frontend/UI:** `frontend-designer`, `/frontend` e 30 skills originais OCM
  (Web, responsive/adaptive, iOS, Android, React Native/Expo, Flutter, motion,
  acessibilidade e visual QA com `visual-diff.mjs`). Detalhes em
  [`FRONTEND.md`](FRONTEND.md).
- **VPS:** `vps-engineer`, `/vps` e 5 skills originais OCM (hardening,
  provisionamento, reverse proxy/TLS, processos/containers, operações/backup/
  monitoramento). Detalhes em [`VPS.md`](VPS.md).

## MCPs curados

`src/mcp-catalog.mjs` define servidores com versões fixadas; `src/mcp.mjs` faz
merge em `mcp.servers` com backup no manifesto (`previousConfig`), permitindo
`ocm mcp remove` e `ocm uninstall` restaurarem a configuração anterior. São 21
presets, incluindo 4 opcionais de engenharia reversa (`ghidra-mcp`,
`frida-mcp`, `jadx-mcp`, `mitmproxy-mcp`) na categoria `reverse`. O preset
`playwright` é opcional para QA visual do frontend
([`FRONTEND.md`](FRONTEND.md)) e `mitmproxy-mcp` é opcional para captura TLS
completa em audits MultiDive ([`MULTIDIVE-SECURITY.md`](MULTIDIVE-SECURITY.md)).
