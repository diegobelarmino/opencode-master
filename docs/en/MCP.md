# Curated MCP servers

Manage MCP servers with `ocm mcp` — merging is done in `mcp.servers` of
`opencode.jsonc` while preserving comments and other servers. The previous
value is backed up in the manifest, so `ocm mcp remove` and `ocm uninstall`
restore the original config.

```bash
ocm mcp list                          # catalog + status (installed/not installed)
ocm mcp add dsh-cua,playwright        # add and record in manifest
ocm mcp add memory --disabled         # add disabled (enable by editing or --force)
ocm mcp remove playwright             # restore/remove only what OCM manages
ocm install --mcp pentest-method      # install OCM and add MCPs in one go
ocm mcp add ghidra-mcp,frida-mcp      # optional reverse-engineering presets
```

## Catalog (22 presets)

| ID | Category | Package / command | Notes |
| --- | --- | --- | --- |
| `dsh-cua` | computer | `dsh --profile cua-mcp` (Windows: `cmd /c dsh ...`) | Official DeepSeek Harness Computer Use MCP; `DSH_CUA_CONSENT=elicit` by default |
| `open-computer-use` | computer | `npx -y open-computer-use@1.1.7 mcp` | Cross-platform fallback when DSH is not installed |
| `playwright` | browser | `npx -y @playwright/mcp@0.0.87` | Browser automation, snapshots and screenshots |
| `chrome-devtools` | browser | `npx -y chrome-devtools-mcp@1.16.0` | Console, network, performance and DOM |
| `context7` | docs | remote `https://mcp.context7.com/mcp` | Up-to-date library documentation |
| `sequential-thinking` | reasoning | `npx -y @modelcontextprotocol/server-sequential-thinking@2.2.1` | Structured step-by-step reasoning |
| `memory` | memory | `npx -y @modelcontextprotocol/server-memory@2.2.3` | Local knowledge graph across sessions |
| `ocm-memory` | memory | `node bin/ocm-memory-mcp.mjs` | Exposes the local OCM memory vault (`memory_save/search/list/read`); `OCM_MEMORY_SCOPE=project` by default |
| `firecrawl` | research | `npx -y firecrawl-mcp@3.43.1` | Web scrape/crawl/search; requires `FIRECRAWL_API_KEY` in the env |
| `exa` | research | `npx -y exa-mcp-server@3.5.2` | Neural web/code/company search; requires `EXA_API_KEY` in the env |
| `n8n-mcp` | automation | `npx -y n8n-mcp@2.107.0` | n8n workflows: node docs/validation, templates and (with `N8N_API_URL`/`N8N_API_KEY`) management + execution debugging. Requires Node 22.23.4+/24.22.1+ |
| `ffmpeg-media` | media | `npx -y ffmpeg-skill@4.40.16 mcp` | Local FFmpeg MCP (cut/concat/convert/image-to-video/remove-silence); requires `ffmpeg`/`ffprobe` + Python 3.9+; `FFMPEG_SKILL_ROOTS` restricts directories |
| `elevenlabs` | media | remote OAuth `https://api.elevenlabs.io/v1/mcp` | Official hosted MCP (no local install/API key): speech/TTS, transcription/captions, sound effects, music, voice isolation and dubbing; spends workspace credits; requires approval for uploads/paid generations |
| `jira` | project-management | `npx -y mcp-atlassian@2.1.0` | Jira/Confluence issues, boards, sprints, pages; requires `ATLASSIAN_BASE_URL`, `ATLASSIAN_EMAIL`, `ATLASSIAN_API_TOKEN` |
| `linear` | project-management | remote OAuth `https://mcp.linear.app/mcp` | Linear issues/projects |
| `notion` | project-management | `npx -y @notionhq/notion-mcp-server@2.6.2` | Notion pages/databases; requires `NOTION_TOKEN` and shared pages |
| `pentest-anything` | security | `npx -y pentest-anything@2.6.0 mcp` | Semgrep/Trivy/SQLMap/Nuclei with code-enforced scope; `PTA_ALLOW_AGENT_SCOPE=0` |
| `pentest-method` | security | `npx -y @cyanheads/pentest-mcp-server@0.4.0` | Offline pentest methodology and response analysis |
| `ghidra-mcp` | reverse | `npx -y @ghidra-mcp/cli@2.4.0` | Ghidra headless decompilation/analysis of authorized binaries; requires Ghidra + Java (`GHIDRA_INSTALL_DIR`/support on PATH); third-party server |
| `frida-mcp` | reverse | `npx -y frida-mcp@1.0.0` | Frida dynamic instrumentation (processes, modules, hooks) of authorized apps/devices; requires Frida runtime and an emulator/test device |
| `jadx-mcp` | reverse | `npx -y jadx-mcp@1.4.1` | Decompile/inspect authorized Android DEX/APK/JAR artifacts (classes, methods, manifest, resources); requires JADX + Java |
| `mitmproxy-mcp` | reverse | `npx -y mitmproxy-mcp-rs@0.2.0` | Inspect/replay HTTP(S) traffic on authorized targets (flows, filters, export); third-party wrapper that downloads a platform binary on first run |

Versions are pinned for reproducibility; to update, edit the catalog in
`src/mcp-catalog.mjs` and run the tests.

## Details and security

- `npx` servers download the package on first run — review versions before
  using them in sensitive environments.
- `dsh-cua` requires the `dsh` command (DeepSeek Harness app). `ocm doctor`
  warns when the MCP is configured without the binary and shows
  `DSH_CUA_CONSENT=elicit` by default.
- `pentest-anything`: active scope can only be added by a human in a terminal
  (`npx -y pentest-anything@2.6.0 scope add`).
- `reverse` presets (`ghidra-mcp`, `frida-mcp`, `jadx-mcp`, `mitmproxy-mcp`):
  third-party servers pinned by version; use only on targets you own or have
  written authorization to analyze and on isolated copies (`ocm_re_workspace`).
  Keep instrumentation/traffic scope tight (never intercept third-party
  traffic without permission), re-verify the pin periodically, and prefer
  static tools (`ocm_re_triage`/`ocm_re_tools`) before dynamic analysis. See
  [`REVERSE-ENGINEERING.md`](../REVERSE-ENGINEERING.md) (PT).
- `playwright` (optional) is also used for frontend visual QA
  (`playwright-visual-qa` and capture for `ui-reference-replication`/
  `scripts/visual-diff.mjs`); the diff script resolves local project
  `playwright`/`playwright-core` and never installs browsers. See
  [`FRONTEND.md`](../FRONTEND.md) (PT).
- `mitmproxy-mcp` (optional) is the path for full HTTPS capture in authorized
  MultiDive audits; the built-in local proxy records `CONNECT` metadata only
  and performs no TLS interception. See
  [`MULTIDIVE-SECURITY.md`](../MULTIDIVE-SECURITY.md) (PT). The catalog has 22
  presets.
- For credentials, use the OS vault: `ocm secrets add <id> --env VAR ...` and
  start OpenCode with `ocm secrets exec --all -- opencode` so `{env:...}`
  references resolve without literal keys. See [`CREDENTIALS.md`](CREDENTIALS.md).
- MCP permissions in OpenCode: each server exposes tools as
  `<server>_<tool>`; deny tools via `permissions` in `opencode.jsonc` (e.g.
  `{ "action": "pentest_anything_*", "resource": "*", "effect": "deny" }`).
- `elevenlabs`: after `ocm mcp add elevenlabs`, restart OpenCode and complete the
  browser OAuth sign-in; the hosted server is at
  `https://api.elevenlabs.io/v1/mcp` (data-residency regions can use a regional
  endpoint, e.g. `https://api.us.elevenlabs.io/v1/mcp`). No Homebrew, local CLI
  or API key in config is required. Generations spend workspace credits and
  uploads leave your machine: confirm approval/cost before generating or
  uploading private media. Discover the current `creative_*` session tools and
  do local cuts/subtitle burn/mux/mix with ffmpeg (skill `media-editing`).
- After `ocm mcp add`, reload/restart OpenCode and check `/mcps`.
- Example configs: `examples/opencode.mcp-computer-use.jsonc`,
  `examples/opencode.mcp-security.jsonc`, `examples/opencode.mcp-automation-media.jsonc`.
