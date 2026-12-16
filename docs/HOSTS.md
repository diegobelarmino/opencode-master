# Hospedagens suportadas (OpenCode, Cursor, Codex, Antigravity)

English: [`en/HOSTS.md`](en/HOSTS.md)

O OCM nasceu nativo para **OpenCode 2**, onde todos os recursos funcionam:
agentes, comandos, skills, plugins/hooks, ferramentas de segurança/desktop,
provider/modelos e `generate_image`. Para os outros três hosts existe um
**adaptador de instalação nativo** via `ocm install --host <nome>` (alias
`--target`), com conversão de formatos e manifesto gerenciado para reinstalar e
desinstalar sem destruir o que já existe.

## Matriz de suporte

| Recurso | OpenCode | Cursor | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| Instalação | `ocm install` | `ocm install --host cursor` | `ocm install --host codex` | `ocm install --host antigravity` |
| Escopo global | `~/.config/opencode` | `~/.cursor` | `~/.codex` + `~/.agents/skills` | `~/.gemini/config` |
| Escopo projeto | `.opencode/` + `opencode.jsonc` | `.cursor/` | `.codex/` + `.agents/skills/` + `AGENTS.md` | `.agents/` |
| Agentes | 92 (`agents/*.md` V2) | 92 (`.cursor/agents/*.md`, `name`/`description`/`model`/`readonly`) | 92 (`.codex/agents/*.toml`, `name`/`description`/`developer_instructions`) | 92 (`.agents/agents/*.md`, `model: pro/flash`, `subagent`) |
| Skills | 386 (perfil `core` oculta via metadata) | só as visíveis do perfil (`core`=37, `minimal`=4, `full`=386) | idem Cursor | idem Cursor |
| Comandos/slash | 122 em `.opencode/commands` | 122 em `.cursor/commands/*.md` | 122 como skills manuais `ocm-cmd-<id>` em `.agents/skills/` | 122 workflows em `.agents/workflows/*.md` |
| Regras/instruções | `AGENTS.md` gerenciado + `opencode.jsonc` | `.cursor/rules/ocm.mdc` (`alwaysApply`) | `AGENTS.md` (projeto) / `~/.codex/AGENTS.md` (global) | `.agents/rules/ocm.md` (`trigger: always_on`) |
| MCPs (`--mcp`) | `mcp.servers` no `opencode.jsonc` | `.cursor/mcp.json` (`mcpServers`) | `.codex/config.toml` (`[mcp_servers.*]`) | `.agents/mcp_config.json` (`mcpServers`) |
| Plugins/hooks OCM (6 plugins: 23 hooks, `ocm_command`, `ocm_security_call`, ferramentas `ocm_security_*`/`ocm_desktop_*`/`ocm_re_*`, engine MultiDive) | ✅ completo | ❌ não portado | ❌ não portado | ❌ não portado |
| CLI `ocm` (secrets, memory, rules, mcp, tools, canvas, security...) | ✅ | ✅ (terminal) | ✅ (terminal) | ✅ (terminal) |
| Modelos/provider/`generate_image` | ✅ configurados pelo `ocm install` | configure no Cursor | configure no Codex | configure no Antigravity |

## Instalação rápida

```bash
# OpenCode (padrão, projeto ou global)
npx opencode-master install
npx opencode-master install --scope project --host opencode

# Cursor
npx opencode-master install --scope project --host cursor
npx opencode-master install --scope global --host cursor --mcp playwright,context7

# Codex
npx opencode-master install --scope project --host codex
npx opencode-master install --scope global --host codex --mcp n8n-mcp

# Antigravity
npx opencode-master install --scope project --host antigravity
npx opencode-master install --scope global --host antigravity --mcp n8n-mcp,ffmpeg-media
```

Opções comuns entre hosts:

- `--skills-profile minimal|core|full` (padrão `core`: instala só as 37 skills
  OCM-origem visíveis nos hosts não-OpenCode; `full` instala as 386).
- `--mcp id1,id2` — converte os presets do catálogo para o formato de MCP do
  host. Referências `{env:VAR}` não são escritas em texto puro; o servidor
  herda a variável do processo (Codex usa `env_vars = ["VAR"]`). Inicie o host
  com o cofre: `ocm secrets exec --all -- cursor` (ou `codex`/antigravity).
- `--dry-run` mostra o plano; `--force` sobrescreve conflitos.
- `ocm uninstall --host <host> --scope ...` restaura/remove só o que o OCM
  criou, preservando regras/arquivos e entradas MCP do usuário.

## Verificação

```bash
ocm doctor                       # OpenCode
ocm doctor --host cursor --scope project
ocm doctor --host codex --scope global
ocm doctor --host antigravity --scope project
```

O doctor do host confere manifesto, arquivos intactos/modificados e mostra as
limitações específicas (plugins/hooks OpenCode-only etc.).

## Limitações e diferenças importantes

- **Plugins/hooks e ferramentas nativas OpenCode não são portados** para
  Cursor/Codex/Antigravity: `ocm-hooks` (23 guardas), `ocm_security_*`,
  `ocm_desktop_*`, `ocm_re_*`, `ocm_command`, `ocm_security_call`, o plugin
  `multidive-security`/engine copiado pelo instalador e o `generate_image`
  integrado continuam exclusivos do OpenCode. Nesses hosts, use o CLI `ocm`
  (inclusive `ocm security operations|call`, com principal humano) e as MCPs do
  catálogo (`--mcp`) para ferramentas externas; os agentes
  `security-planner`/workers/validator/judge, `reverse-engineer`/`malware-analyst`,
  `frontend-designer` e `vps-engineer`, os comandos `/security-audit`/`/reverse`/
  `re-*`/`/frontend`/`/vps` e as skills correspondentes são instalados como
  arquivos convertidos, mas sem as ferramentas de plugin do OpenCode
  (`ocm_re_*`, `ocm_security_call`). QA de navegador/SSH e aprovações nesses
  agentes dependem das ferramentas/permissões do host (por exemplo, shell ask
  não tem o mesmo gate do OpenCode).
- **MultiDive Security nos outros hosts:** o storage local
  (`multidive-data/security`), o CLI `ocm security` e o engine são usados no
  terminal com principal humano; a integração de agentes via
  `ocm_security_call`, o gate humano fail-closed do plugin e o tool de scripts
  ficam no OpenCode. Para auditorias MultiDive completas com agentes, use
  OpenCode.
- **Codex:** agentes são TOML em `.codex/agents`; a restrição read-only é
  instrução no prompt (o Codex não tem flag por agente equivalente). Comandos
  viram skills `ocm-cmd-<id>` em `.agents/skills`. MCP de projeto em
  `.codex/config.toml` exige projeto confiável.
- **Cursor:** agentes usam `readonly: true` para os papéis read-only; comandos
  ficam em `.cursor/commands`; regras em `.cursor/rules/ocm.mdc`.
- **Antigravity:** comandos viram workflows em `.agents/workflows` (formato
  ainda suportado, com limite de 12k caracteres; comandos longos são
  truncados com aviso — use o comando completo no OpenCode se precisar).
  Agentes usam `model: pro` para papéis deep e `flash` para os demais.
- **Skills nos hosts não-OpenCode:** o frontmatter é normalizado (`name` igual
  ao ID da pasta, `description` preservada, metadata `opencode/autoinvoke`
  removida) para obedecer ao padrão Agent Skills lido por Cursor, Codex e
  Antigravity.
- **Modelos/LLM:** o `ocm install` configura modelos apenas no OpenCode
  (`opencode.jsonc`). Em Cursor/Codex/Antigravity o modelo é escolhido pelo
  próprio host; a seleção `model` dos agentes é `inherit`/`pro`/`flash`
  conforme o formato aceito.
