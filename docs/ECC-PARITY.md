# Auditoria de Paridade: OCM × ECC

Auditoria feita em **2026-12-15** comparando o catálogo do
[affaan-m/ECC](https://github.com/affaan-m/ECC) (`main`, árvore do GitHub) com o
**OpenCode Master 0.3.0**.

## Resposta curta

**Não — o OCM não tem "tudo" do ECC.** Ele é um **núcleo curado e melhorado**
para OpenCode 2 + DeepSeek, e não um fork completo do ECC. O que existe foi
reescrito para a API nativa do OpenCode 2 e ganhou recursos que o ECC não tinha
no adapter OpenCode (orquestração com permissões isoladas, Computer Use do
DeepSeek V4.1-Flash-1214, kit de segurança/pentest com allowlist, catálogo de
MCPs com CLI, geração de imagens orientada ao projeto).

| Catálogo | ECC | OCM 0.3.0 | Observação |
| --- | ---: | ---: | --- |
| Agentes (canônicos) | 72 | 15 | 8 nomes adaptados do ECC + 7 novos do OCM |
| Skills | 328 | 10 | 5 conceitos adaptados do ECC + 5 novas do OCM |
| Comandos (raiz `commands/`) | 99 | 13 | 5 nomes iguais aos do ECC + 4 vindos do adapter OpenCode do ECC + 4 novos |
| Plugins OpenCode V2 | 1 adapter (parcial V1/V2) | 3 (base + segurança + desktop) | OCM usa `Plugin.define` do `@opencode/plugin` 2.x |
| MCPs curados com CLI | mcp-configs/catálogo | 9 presets | `ocm mcp list/add/remove` com merge seguro de JSONC |
| Runtime extra (hooks, memória, instintos, AgentShield...) | Sim | Parcial (ver lacunas) | OCM não porta o runtime completo do ECC |

## O que veio do ECC (adaptado)

### Agentes com nome/conceito do ECC (8)

`planner`, `architect`, `tdd-guide`, `code-reviewer`, `security-reviewer`,
`build-error-resolver`, `refactor-cleaner`, `doc-updater`.

Todos foram reescritos em frontmatter V2 (`description`, `mode`, `model`,
`permissions`), com permissões explícitas (revisores read-only, escritores sem
subagentes) e prompts enxutos voltados a DeepSeek V4.1.

### Agentes novos do OCM (7)

- `orchestrator` — tech lead primário, sem edição direta, só dispara os
  especialistas OCM permitidos.
- `explorer` — exploração read-only (substitui o conceito do `code-explorer` do
  ECC com nome e permissões próprios).
- `implementer` — implementação delimitada com diff mínimo (ECC tinha `build`
  como agente principal, não um implementador subagente).
- `test-runner` — roda checks e reporta evidência sem editar código.
- `pentester` — avaliação de segurança autorizada, read-only, shell com
  aprovação; usa o kit `ocm_security_*`/`ocm_pentest_recon`.
- `computer-use` — operador de desktop com Computer Use do DeepSeek
  V4.1-Flash-1214 (`dsh-cua` MCP) ou fallback `ocm_desktop_*`.
- `image-designer` — analisa o projeto, gera imagens com `generate_image`
  (Gemini 3 Pro Image por padrão ou qualquer modelo de imagem conectado),
  inspeciona com visão, otimiza, coloca no caminho certo e integra nas
  referências do código.

### Skills adaptadas do ECC (5)

`tdd-workflow`, `verification-loop`, `coding-standards`, `security-review`,
`context-budget` — conceitos do ECC reescritos e encurtados para OpenCode 2.

### Skills novas do OCM (5)

`deepseek-playbook`, `multi-agent-orchestration`, `pentest-workflow`,
`computer-use`, `image-generation`.

### Comandos

- **Nomes iguais aos de `commands/` do ECC (5):** `plan`, `code-review`,
  `build-fix`, `refactor-clean`, `update-docs`.
- **Vindos de `.opencode/commands/` do ECC (4):** `orchestrate`, `tdd`,
  `security`, `verify`.
- **Novos do OCM (4):** `implement`, `pentest`, `computer`, `image`.

## O que foi melhorado em relação ao ECC

1. **OpenCode 2 nativo:** agentes em Markdown V2 com `permissions` ordenadas,
   comandos com `subagent`, skills em `.opencode/skills/`, plugins com
   `Plugin.define`, `ctx.tool.transform` e `ctx.session.hook("context")`
   compatíveis com OpenCode 2.4.4 (o adapter OpenCode do ECC ainda usa boa parte
   do formato V1).
2. **Isolamento do orquestrador:** `orchestrator` não edita arquivos e só pode
   chamar os especialistas OCM listados; revisores não editam; escritores não
   criam subagentes; `pentester` pede aprovação para shell.
3. **DeepSeek V4.1:** roteamento flash/pro, variantes de sampling, disciplina de
   execução para modelos de raciocínio e suporte a Computer Use
   (V4.1-Flash-1214).
4. **Computer Use:** presets `dsh-cua` (MCP oficial do DeepSeek Harness,
   `dsh --profile cua-mcp`), `open-computer-use`, `playwright` e
   `chrome-devtools`, mais o plugin `ocm-desktop` com 12 ferramentas de fallback.
5. **Segurança/pentest embutidos:** 6 ferramentas sem dependências
   (`ocm_security_audit`, `ocm_security_secrets` com valores redigidos,
   `ocm_security_deps`, `ocm_security_headers`, `ocm_pentest_recon`,
   `ocm_security_tools`), allowlist de rede `OCM_SECURITY_ALLOWLIST` (padrão
   localhost), bloqueio de metadata de nuvem e revalidação de redirects.
6. **MCPs com CLI e restauração:** `ocm mcp list/add/remove`,
   `ocm install --mcp`, merge JSONC preservando comentários e backup do estado
   anterior no manifesto (restaurado por remove/uninstall).
7. **Geração de imagens:** `experimental.image_generate.model` com Gemini 3 Pro
   Image por padrão, override por `--image-model`/por tarefa, agente
   `image-designer`, comando `/image` e skill `image-generation` para analisar o
   projeto, escolher destino/dimensões/formato, gerar, inspecionar com visão,
   otimizar e integrar.
8. **Instalador e diagnóstico:** manifesto com hashes, `--dry-run`, conflitos só
   sobrescritos com `--force`, `ocm uninstall` que restaura config, `ocm doctor`
   (modelos, MCP, `dsh`, allowlist, controle de desktop, imagem) e `ocm tools`
   (detecta CLIs instalados).
9. **Qualidade:** testes (Node test + `tsx`), typecheck dos plugins, CI no
   GitHub, docs em português e exemplos JSONC; dependência de runtime apenas
   `jsonc-parser`.

## O que o ECC tem e o OCM NÃO tem (lacunas reais)

### Agentes do ECC não portados (64 de 72)

- **Revisores/resolvedores por linguagem/stack:** Go, Java, Kotlin, C++, C#,
  Rust, Ruby, PHP, Python, TypeScript, Swift, Dart/Flutter, React, Vue,
  Django, FastAPI, F#, GDScript, HarmonyOS, PyTorch, Kotlin, etc.
- **Especialistas de qualidade/análise:** `e2e-runner`, `database-reviewer`,
  `docs-lookup`, `performance-optimizer`, `silent-failure-hunter`,
  `comment-analyzer`, `type-design-analyzer`, `pr-test-analyzer`,
  `code-simplifier`, `code-architect`, `commit-reviewer`, `spec-miner`,
  `harness-optimizer`, `loop-operator`, `agent-evaluator`, `gan-*`,
  `rag-pipeline-reviewer`, `mle-reviewer`.
- **Domínio/negócio/ops:** `chief-of-staff`, `marketing-agent`, `seo-specialist`,
  `network-*`, `homelab-architect`, `healthcare-reviewer`,
  `opensource-forker`, `opensource-packager`, `opensource-sanitizer`,
  `a11y-architect`, `bengali-reviewer`.
- `code-explorer` do ECC foi substituído por `explorer` (conceito semelhante),
  contado acima como novo do OCM.

### Skills do ECC não portadas (323 de 328)

O ECC tem um catálogo enorme de skills de domínio (padrões de frameworks,
testes por stack, arquitetura, pesquisa, automação, conteúdo/marketing, dados,
ML, segurança ofensiva/defensiva, vídeo/Remotion/Manim, etc.). O OCM mantém
apenas o conjunto curado de 10. O ECC também tem `fal-ai-media` (geração de
mídia via fal.ai); o OCM não portou essa skill — tem o fluxo próprio
`image-generation` com o `generate_image` nativo do OpenCode.

### Comandos do ECC não portados (86 de 99 nomes de `commands/`)

Ex.: `e2e`/`prp-*`, `orch-*`, `epic-*`, `learn`/`evolve`/`instinct-*`/`promote`,
`sessions`/`save-session`/`resume-session`, `security-scan`, `checkpoint`,
`eval`, `quality-gate`, `cost-report`, `model-route`, `multi-*` (CCG),
`plan-canvas`/`ui-canvas`, `skill-create`/`skill-health`, `update-codemaps`,
`test-coverage`, `issue-review`, `jira`, `pm2`, workflows de linguagem, etc.

### Recursos de runtime/harness do ECC ausentes ou parciais

- **Hooks de enforcement do ECC:** perfis `ECC_HOOK_PROFILE`/`ECC_DISABLED_HOOKS`,
  guards de shell pré/pós-ferramenta completos, automações de stop assíncronas
  (o OCM tem apenas plugin de contexto/lembrete e ferramentas, sem paridade de
  hooks do Claude/Codex).
- **Aprendizado contínuo e instintos:** `/learn`, `/evolve`, `/instinct-*`,
  `/promote`, promovação de padrões.
- **Memória e sessões:** memory vault (`ecc memory`), `/save-session`,
  `/resume-session`, compaction estratégica equivalente.
- **AgentShield:** scanner de prompts/hooks/MCP/permissões/segredos do ECC.
- **Orquestração avançada:** loops autônomos, `dmux-workflows`/worktrees em
  escala, GAN planner/generator/evaluator, Plan Canvas, comandos `multi-*`
  (dependem do runtime externo `ccg-workflow`).
- **Pacotes de regras por linguagem** (`rules/common`, `rules/typescript`,
  `rules/golang`, etc.) e adapters nativos para Claude Code, Codex, Cursor,
  Qoder, Kimi Code, Gemini, Zed, Copilot, Antigravity, Qwen, etc.
- **Catálogo massivo de 72 agentes / 328 skills / 99 comandos** comunitários.

## Recomendação

Se o objetivo é **paridade total com o ECC**, o caminho é um plano em fases:

1. **Fase 1 (núcleo de engenharia):** portar revisores por stack mais usados
   (TypeScript, Python, React, Go, SQL), `e2e-runner`, `docs-lookup`,
   `performance-optimizer`, `silent-failure-hunter` e skills de padrões
   (backend/frontend/api-design).
2. **Fase 2 (harness):** memória/instintos, saved sessions, checkpoint/learn,
   hooks de enforcement, AgentShield e pacotes de regras.
3. **Fase 3 (opcional):** skills de domínio sob demanda (mídia/vídeo, pesquisa,
   dados/ML, marketing etc.) para não inflar o contexto padrão.

Hoje o OCM entrega um **subconjunto pequeno, focado e mais seguro/nativo para
OpenCode 2 + DeepSeek**, com recursos que o ECC não oferece no OpenCode
(orquestração com permissões isoladas, Computer Use V4.1-Flash-1214, kit de
segurança/pentest com allowlist, MCPs gerenciados e geração de imagens
orientada ao projeto).
