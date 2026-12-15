# Paridade ECC × OCM

Atualizado em **2026-12-15** para o **OpenCode Master 0.4.0**. O catálogo foi
comparado com a árvore `main` do [affaan-m/ECC](https://github.com/affaan-m/ECC)
(`agents/`, `skills/`, `commands/`).

## Resumo

**Catálogo canônico do ECC: 100% presente no OCM.** Todos os 72 agentes, todas
as 328 skills e todos os 99 comandos de `commands/` do ECC foram portados ou
substituídos por versões OCM aprimoradas quando o ID já existia. Além disso, o
OCM adicionou agentes, skills, comandos, plugins, MCPs e recursos próprios.

| Catálogo | ECC (canônico) | OCM 0.4.0 | Composição do OCM |
| --- | ---: | ---: | --- |
| Agentes | 72 | **79** | 8 IDs do ECC com versão OCM aprimorada + 64 agentes ECC portados + 7 agentes novos OCM |
| Skills | 328 | **333** | 5 IDs do ECC com versão OCM aprimorada + 323 skills ECC portadas + 5 skills novas OCM |
| Comandos (`commands/`) | 99 | **107** | 5 IDs do ECC com versão OCM aprimorada + 94 comandos ECC portados + 8 comandos OCM extras/adaptados do adapter OpenCode do ECC |
| Plugins OpenCode V2 | adapter parcial | **3** | `ocm` (git summary/lembrete), `ocm-security` (6 ferramentas), `ocm-desktop` (12 ferramentas) |
| Presets MCP com CLI | catálogo/configs | **9** | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `pentest-anything`, `pentest-method` |

### Nomes com versão OCM aprimorada (mantidos em vez do arquivo ECC)

- **Agentes (8):** `planner`, `architect`, `tdd-guide`, `code-reviewer`,
  `security-reviewer`, `build-error-resolver`, `refactor-cleaner`,
  `doc-updater`.
- **Skills (5):** `coding-standards`, `context-budget`, `security-review`,
  `tdd-workflow`, `verification-loop`.
- **Comandos (5):** `plan`, `code-review`, `build-fix`, `refactor-clean`,
  `update-docs`.

### Coisas a mais do OCM

- **7 agentes novos:** `orchestrator`, `explorer`, `implementer`, `test-runner`,
  `pentester`, `computer-use`, `image-designer`.
- **5 skills novas:** `deepseek-playbook`, `multi-agent-orchestration`,
  `pentest-workflow`, `computer-use`, `image-generation`.
- **8 comandos extras:** `orchestrate`, `implement`, `tdd`, `security`,
  `verify`, `pentest`, `computer`, `image` (os quatro primeiros adaptados do
  adapter `.opencode/commands` do ECC; os quatro últimos novos).
- **Plugins, CLI, MCPs e docs** descritos no README: instalador com manifesto e
  restauração, `ocm doctor`/`tools`/`mcp`, kit de segurança/pentest, fallback de
  desktop com Computer Use do DeepSeek V4.1-Flash-1214, geração de imagens com
  Gemini 3 Pro Image por padrão e suporte a qualquer modelo de imagem conectado.

## Como a portabilidade foi feita

### Agentes (64 portados do ECC + 15 OCM)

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
- O `orchestrator` recebeu permissão `subagent: allow` para todos os 78
  especialistas (núcleo OCM + 64 portados).
- Onde o ID já existia no OCM, a versão OCM aprimorada foi mantida.

### Skills (323 portadas do ECC + 10 OCM)

- Frontmatter normalizado para o formato aceito pelo OpenCode (`name` e
  `description`, incluindo descrições YAML `>-` dobradas dos 6 casos do ECC).
- Arquivos de apoio das skills (`scripts/`, `references/`, exemplos etc.) foram
  copiados integralmente (671 arquivos do ECC → mais de 600 arquivos no total
  com as skills OCM).
- Skills de ID coincidente mantêm a versão OCM enxuta e focada em DeepSeek.

### Comandos (94 portados do ECC + 13 OCM)

- Frontmatter convertido para o formato V2 de comandos do OpenCode:
  `description`, `agent` (quando existia; `ecc:security-reviewer` →
  `security-reviewer`) e `subagent` (`subtask: true` → `subagent: true`).
- Campos legados/indesejados removidos: `argument-hint` (incorporado à
  descrição), `name`, `command`, `allowed-tools`, `disable-model-invocation`,
  `model`.
- Referências a comandos `\/ecc:<nome>` normalizadas para `/<nome>`.
- Comandos com ID coincidente mantêm a versão OCM.

## O que ainda não tem paridade total (runtime/harness do ECC)

O **catálogo** está completo, mas estes recursos de runtime do ECC ainda não
foram portados integralmente para o OpenCode:

- **Hooks de enforcement do ECC:** perfis `ECC_HOOK_PROFILE` /
  `ECC_DISABLED_HOOKS`, guards de shell pré/pós-ferramenta completos, automações
  assíncronas de stop. O OCM tem plugins próprios e um lembrete de contexto, mas
  não a paridade dos hooks do ECC.
- **Aprendizado contínuo e instintos:** `/learn`, `/evolve`, `/instinct-*`,
  `/promote` foram portados como comandos/prompts, mas dependem do runtime de
  instintos/arquivos do ECC (não há engine própria no OCM).
- **Memória e sessões:** memory vault (`ecc memory`), `/save-session`,
  `/resume-session` e `/sessions` não têm equivalente de runtime no OCM.
- **AgentShield:** scanner de prompts/hooks/MCP/permissões/segredos.
- **Orquestração avançada:** loops autônomos, `dmux-workflows`/worktrees em
  escala, GAN planner/generator/evaluator como pipeline executável.
- **Dependências externas de alguns comandos/agentes portados:**
  - comandos `multi-*` dependem do runtime externo `ccg-workflow`
    (`codeagent-wrapper`, `~/.claude/.ccg/prompts`);
  - `astra-review` depende do Codex CLI autenticado;
  - `docs-lookup` depende do MCP `context7` (`ocm mcp add context7`);
  - `e2e-runner` no ECC usa ferramentas MCP do Playwright
    (`ocm mcp add playwright`);
  - comandos/skills que referenciam scripts ou caminhos `~/.claude/...`/
    `.claude/...` podem precisar de ajuste manual de caminho;
  - `plan-canvas`/`ui-canvas` dependem de ferramentas/artefatos do ECC.
- **Adapters nativos do ECC** para Claude Code, Codex, Cursor, Qoder, Kimi
  Code, Gemini, Zed, Copilot, Antigravity, Qwen etc. (o OCM é focado em
  OpenCode 2).

Esses itens continuam no roadmap caso queira paridade também de runtime. Para o
uso em OpenCode 2 + DeepSeek, o OCM já cobre todos os agentes, skills e comandos
do ECC, com permissões isoladas, Computer Use, segurança/pentest, geração de
imagens e MCPs gerenciados.
