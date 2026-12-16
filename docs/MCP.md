# MCPs curados

English: [`en/MCP.md`](en/MCP.md)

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
ocm mcp add ghidra-mcp,frida-mcp      # presets opcionais de engenharia reversa
```

## Catálogo (22 presets)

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
| `jira` | project-management | `npx -y mcp-atlassian@2.1.0` | Jira/Confluence: issues, boards, sprints, páginas e comentários; requer `ATLASSIAN_BASE_URL`, `ATLASSIAN_EMAIL` e `ATLASSIAN_API_TOKEN` no ambiente |
| `linear` | project-management | remoto `https://mcp.linear.app/mcp` | MCP remoto oficial do Linear (issues, projetos, ciclos, comentários); autenticação OAuth pela sua conta Linear no OpenCode |
| `notion` | project-management | `npx -y @notionhq/notion-mcp-server@2.6.2` | Servidor oficial do Notion: busca/leitura/edição de páginas e databases; requer `NOTION_TOKEN` no ambiente e páginas compartilhadas com a integração |
| `n8n-mcp` | automation | `npx -y n8n-mcp@2.107.0` | Workflows n8n: docs/validação de nós, templates e (com `N8N_API_URL`/`N8N_API_KEY` no ambiente) gestão e debug de execuções. Requer Node 22.23.4+/24.22.1+ |
| `ffmpeg-media` | media | `npx -y ffmpeg-skill@4.40.16 mcp` | MCP local de FFmpeg (cut/concat/convert/image-to-video/remove-silence); requer `ffmpeg`/`ffprobe` + Python 3.9+; `FFMPEG_SKILL_ROOTS` restringe diretórios |
| `elevenlabs` | media | remoto `https://api.elevenlabs.io/v1/mcp` | MCP oficial hospedado via OAuth (sem instalação local/API key): voz/TTS, transcrição/captions, efeitos sonoros, música, isolamento de voz e dublagem; consome créditos do workspace; requer aprovação para uploads/gerações pagas |
| `pentest-anything` | security | `npx -y pentest-anything@2.6.0 mcp` | Semgrep/Trivy/SQLMap/Nuclei com escopo no código; `PTA_ALLOW_AGENT_SCOPE=0` |
| `pentest-method` | security | `npx -y @cyanheads/pentest-mcp-server@0.4.0` | Metodologia offline de pentest e análise de respostas |
| `ghidra-mcp` | reverse | `npx -y @ghidra-mcp/cli@2.4.0` | Decompilação/análise headless do Ghidra em binários autorizados; requer Ghidra + Java (`GHIDRA_INSTALL_DIR`/support no PATH); servidor de terceiros |
| `frida-mcp` | reverse | `npx -y frida-mcp@1.0.0` | Instrumentação dinâmica Frida (processos, módulos, hooks) em apps/dispositivos autorizados; requer runtime Frida e emulador/dispositivo de teste |
| `jadx-mcp` | reverse | `npx -y jadx-mcp@1.4.1` | Decompilação/inspeção de DEX/APK/JAR Android autorizados (classes, métodos, manifest, recursos); requer JADX + Java |
| `mitmproxy-mcp` | reverse | `npx -y mitmproxy-mcp-rs@0.2.0` | Inspeção/replay de tráfego HTTP(S) em alvos autorizados (flows, filtros, exportação); wrapper de terceiros que baixa binário na primeira execução |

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
- Para credenciais, use o cofre do SO: `ocm secrets add <id> --env FIRECRAWL_API_KEY ...`
  e inicie o OpenCode com `ocm secrets exec --all -- opencode` para que as
  referências `{env:...}` do `opencode.jsonc` sejam resolvidas sem chave literal.
  Veja [`CREDENTIALS.md`](CREDENTIALS.md).
- Depois de `ocm mcp add`, recarregue/reinicie o OpenCode e confira `/mcps`.
- `n8n-mcp`: sem credenciais expõe documentação/validação/templates; exporte
  `N8N_API_URL` e `N8N_API_KEY` no ambiente do servidor OpenCode para habilitar
  as ferramentas de gestão; `N8N_MCP_ACCESS_TOKEN` (opcional, n8n 2.34+) ativa
  recursos do MCP nativo. Nunca coloque chaves no repositório.
- `ffmpeg-media`: configure `FFMPEG_SKILL_ROOTS` (ex.: pasta de mídia do
  projeto) para limitar leitura/escrita; preserve originais e valide com
  `ffprobe`/visão (skill `media-editing`).
- `elevenlabs`: após `ocm mcp add elevenlabs`, reinicie o OpenCode e conclua o
  login OAuth no navegador; o servidor hospedado fica em
  `https://api.elevenlabs.io/v1/mcp` (residência de dados pode usar endpoint
  regional, ex.: `https://api.us.elevenlabs.io/v1/mcp`). Não precisa de Homebrew,
  CLI local ou API key no config. Gerações consomem créditos do workspace e
  uploads saem da máquina: confirme aprovação/custos antes de gerar ou enviar
  mídia privada. Descubra as ferramentas `creative_*` atuais na sessão e faça
  cortes/legendas/mix localmente com ffmpeg (skill `media-editing`).
- Notion/Jira/Linear: guarde `NOTION_TOKEN`, `ATLASSIAN_EMAIL`/`ATLASSIAN_API_TOKEN` ou outras chaves no cofre do SO (`ocm secrets add ... --env VAR`) e inicie com `ocm secrets exec --all -- opencode`; o `linear` usa OAuth remoto do Linear. Nunca escreva tokens no `opencode.jsonc`.
- Presets `reverse` (`ghidra-mcp`, `frida-mcp`, `jadx-mcp`, `mitmproxy-mcp`): servidores de terceiros fixados por versão; use somente em alvos próprios ou com autorização escrita e em cópias isoladas (`ocm_re_workspace`). Feche o escopo de instrumentação/tráfego (nunca intercepte tráfego de terceiros sem permissão), verifique periodicamente o pin e prefira as ferramentas estáticas (`ocm_re_triage`/`ocm_re_tools`) antes da análise dinâmica. Veja [`REVERSE-ENGINEERING.md`](REVERSE-ENGINEERING.md).
- `playwright` (opcional) também é usado no QA visual do frontend
  (`playwright-visual-qa` e captura para `ui-reference-replication`/
  `scripts/visual-diff.mjs`); o script de diff resolve `playwright`/
  `playwright-core` local do projeto e não instala navegadores. Veja
  [`FRONTEND.md`](FRONTEND.md).
- `mitmproxy-mcp` (opcional) é a via para captura HTTPS completa em audits
  MultiDive autorizados; o proxy local embutido registra `CONNECT` apenas como
  metadado e não faz interceptação TLS. Veja
  [`MULTIDIVE-SECURITY.md`](MULTIDIVE-SECURITY.md). O catálogo tem 22 presets.
- Exemplos de config em `examples/opencode.mcp-computer-use.jsonc`,
  `examples/opencode.mcp-security.jsonc` e
  `examples/opencode.mcp-automation-media.jsonc`.
