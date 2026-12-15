# MCPs curados

Gerencie servidores MCP com `ocm mcp` — o merge é feito no `mcp.servers` do
`opencode.jsonc` preservando comentários e outros servidores. O backup do valor
anterior fica no manifesto, então `ocm mcp remove` e `ocm uninstall` restauram a
config original.

```bash
ocm mcp list                          # catálogo + status (installed/not installed)
ocm mcp add dsh-cua,playwright        # adiciona e registra no manifesto
ocm mcp add memory --disabled         # adiciona desabilitado (habilite editando ou --force)
ocm mcp remove playwright             # restaura/remove só o que o OCM gerencia
ocm install --mcp pentest-method      # instala o OCM e adiciona MCPs de uma vez
```

## Catálogo

| ID | Categoria | Pacote / comando | Observações |
| --- | --- | --- | --- |
| `dsh-cua` | computer | `dsh --profile cua-mcp` (Windows: `cmd /c dsh ...`) | MCP oficial de Computer Use do DeepSeek Harness; `DSH_CUA_CONSENT=elicit` por padrão |
| `open-computer-use` | computer | `npx -y open-computer-use@1.1.7 mcp` | Alternativa cross-platform quando não há DSH |
| `playwright` | browser | `npx -y @playwright/mcp@0.0.87` | Automação de navegador, snapshots e screenshots |
| `chrome-devtools` | browser | `npx -y chrome-devtools-mcp@1.16.0` | Console, network, performance e DOM |
| `context7` | docs | remoto `https://mcp.context7.com/mcp` | Documentação atualizada de bibliotecas |
| `sequential-thinking` | reasoning | `npx -y @modelcontextprotocol/server-sequential-thinking@2.2.1` | Raciocínio estruturado |
| `memory` | memory | `npx -y @modelcontextprotocol/server-memory@2.2.3` | Grafo de conhecimento local entre sessões |
| `pentest-anything` | security | `npx -y pentest-anything@2.6.0 mcp` | Semgrep/Trivy/SQLMap/Nuclei com escopo no código; `PTA_ALLOW_AGENT_SCOPE=0` |
| `pentest-method` | security | `npx -y @cyanheads/pentest-mcp-server@0.4.0` | Metodologia offline de pentest e análise de respostas |

Versões fixadas para reprodutibilidade; para atualizar, edite o catálogo em
`src/mcp-catalog.mjs` e rode os testes.

## Detalhes e segurança

- Servidores `npx` baixam o pacote na primeira execução — revise versões antes
  de usar em ambientes sensíveis.
- `dsh-cua` exige o comando `dsh` instalado (app DeepSeek Harness). O `ocm
  doctor` avisa quando o MCP está configurado sem o binário e exibe
  `DSH_CUA_CONSENT=elicit` como padrão.
- `pentest-anything`: escopo ativo só é adicionado por humano no terminal
  (`npx -y pentest-anything@2.6.0 scope add`).
- Permissões MCP no OpenCode: cada servidor expõe ferramentas como
  `<servidor>_<tool>`; você pode negar ferramentas por `permissions` no
  `opencode.jsonc` (ex.: `{ "action": "pentest_anything_*", "resource": "*", "effect": "deny" }`).
- Depois de `ocm mcp add`, recarregue/reinicie o OpenCode e confira `/mcps`.
- Exemplos de config em `examples/opencode.mcp-computer-use.jsonc` e
  `examples/opencode.mcp-security.jsonc`.
