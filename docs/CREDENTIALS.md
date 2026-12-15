# Cofre de credenciais (`ocm secrets`)

English: [`en/CREDENTIALS.md`](en/CREDENTIALS.md)

O OCM agora tem um cofre de credenciais apoiado no **cofre do sistema
operacional** — sem texto puro em arquivos, código ou metadata.

| Plataforma | Backend | Onde fica o valor |
| --- | --- | --- |
| Windows | DPAPI (`CurrentUser`) | `secrets.dpapi.json` com ciphertext (vinculado ao usuário/máquina Windows) |
| macOS | Keychain (`security`) | Keychain do usuário |
| Linux | Secret Service / libsecret (`secret-tool`) | Keyring da sessão/usuário |

A **metadata** fica em `.ocm/secrets.json` (escopo `project`, padrão) ou
`~/.config/opencode/ocm/secrets.json` (escopo `global`) e contém apenas:

- `id`, `label`, `provider`
- `env` — nome da variável injetada em ferramentas/MCPs
- `purpose` — para que serve (obrigatório)
- `source` — de onde veio (obrigatório)
- `owner`, `notes`, `backend`, `createdAt`, `updatedAt`, `lastUsedAt`

**Nenhum valor de segredo é gravado na metadata nem aparece em `list`/`show`.**
Se o backend do SO não estiver disponível, o comando **falha** — não existe
fallback em texto puro.

## Comandos

```bash
ocm secrets backend
ocm secrets list [--json]
ocm secrets show <id> [--json] [--reveal]
ocm secrets reveal <id>
ocm secrets update <id> [--label/--purpose/--source/--provider/--env/--owner/--notes/--value...]

# Adicionar (evite --value; prefira stdin/arquivo):
printf "%s" "$N8N_API_KEY" | ocm secrets add n8n-api \
  --env N8N_API_KEY \
  --label "n8n Public API" \
  --provider n8n \
  --purpose "Gerenciar workflows e execuções n8n via /api/v1" \
  --source "n8n UI > Instance settings > n8n API" \
  --value-stdin

ocm secrets add openai-key --env OPENAI_API_KEY --label "OpenAI" \
  --purpose "Image generation (gpt-image-2)" \
  --source "platform.openai.com > API keys" --value-file ./key.txt

ocm secrets remove n8n-api

# Usar sem imprimir o segredo (injeta a env no processo filho):
ocm secrets exec n8n-api -- npm run deploy
ocm secrets exec n8n-api,openai-key -- <comando...>
```

Flags de valor: `--value-stdin` (recomendado), `--value-file <path>` ou
`--value <secret>` (evite: pode aparecer no histórico/lista de processos).
`--force` em `add` substitui uma credencial existente; `update` é preferível.

## Injeção nos MCPs (`{env:...}`)

Presets como `firecrawl`, `exa` e `n8n-mcp` usam referências `{env:VAR}` no
`opencode.jsonc`. O OpenCode resolve isso do ambiente do próprio processo.
Para injetar as credenciais do cofre no OpenCode:

```bash
ocm secrets exec --all -- opencode
```

Ou só as necessárias:

```bash
ocm secrets exec n8n-api,firecrawl -- opencode
```

Assim `{env:N8N_API_KEY}`, `{env:FIRECRAWL_API_KEY}` etc. funcionam sem chave
literal no config. Nunca coloque o valor direto no `opencode.jsonc`.

## Escopos

- Padrão: `project` → `.ocm/secrets.json` + backend sob o projeto/cwd.
- `--scope global` → `~/.config/opencode/ocm/secrets.json`.
- `--dir <path>` escolhe outro projeto.

## Regras de segurança

- `.ocm/secrets*.json` está no `.gitignore`; metadata e ciphertext não devem
  ser commitados.
- `list`/`show` mascaram o valor (`********`). Só `reveal`/`--reveal` imprime o
  valor — use apenas quando necessário e nunca ecoe em respostas/logs.
- Hooks do OCM bloqueiam escrita direta em `.ocm/secrets*.json` via edit/write
  (use a CLI) e continuam bloqueando segredos hardcoded em código/shell.
- Prefira chaves com escopo mínimo; rotacione se houver vazamento.
- Em macOS o backend usa o CLI `security`; em Linux requer
  `libsecret-tools`/`secret-tool`; no Windows requer PowerShell (DPAPI).
- `ocm_security_secrets` segue reportando apenas `file:line:kind` (sem valor).
