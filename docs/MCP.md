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
| `ocm-memory` | memory | `node bin/ocm-memory-mcp.mjs` | Expõe o vault local do OCM (`memory_save/search/list/read`); `OCM_MEMORY_SCOPE=project` por padrão |
| `firecrawl` | research | `npx -y firecrawl-mcp@3.43.1` | Web scraping/crawl/search; requer `FIRECRAWL_API_KEY` no ambiente |
| `exa` | research | `npx -y exa-mcp-server@3.5.2` | Busca neural web/código/empresas; requer `EXA_API_KEY` no ambiente |
| `n8n-mcp` | automation | `npx -y n8n-mcp@2.107.0` | Workflows n8n: docs/validação de nós, templates e (com `N8N_API_URL`/`N8N_API_KEY` no ambiente) gestão e debug de execuções. Requer Node 22.23.4+/24.22.1+ |
| `ffmpeg-media` | media | `npx -y ffmpeg-skill@4.40.16 mcp` | MCP local de FFmpeg (cut/concat/convert/image-to-video/remove-silence); requer `ffmpeg`/`ffprobe` + Python 3.9+; `FFMPEG_SKILL_ROOTS` restringe diretórios |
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
- `n8n-mcp`: sem credenciais expõe documentação/validação/templates; exporte
  `N8N_API_URL` e `N8N_API_KEY` no ambiente do servidor OpenCode para habilitar
  as ferramentas de gestão; `N8N_MCP_ACCESS_TOKEN` (opcional, n8n 2.34+) ativa
  recursos do MCP nativo. Nunca coloque chaves no repositório.
- `ffmpeg-media`: configure `FFMPEG_SKILL_ROOTS` (ex.: pasta de mídia do
  projeto) para limitar leitura/escrita; preserve originais e valide com
  `ffprobe`/visão (skill `media-editing`).
- Exemplos de config em `examples/opencode.mcp-computer-use.jsonc`,
  `examples/opencode.mcp-security.jsonc` e
  `examples/opencode.mcp-automation-media.jsonc`.
