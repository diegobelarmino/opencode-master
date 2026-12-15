# Segurança, Pentest e Remediação

O OCM inclui um kit de segurança local (plugin `ocm-security`, sem dependências
externas) e integrações opcionais com scanners/MCPs de segurança.

> **Uso autorizado apenas.** Teste somente sistemas que você possui ou tem
> autorização escrita explícita para avaliar. Nunca use em sistemas de terceiros
> ou fora do escopo confirmado.

## Ferramentas embutidas (`ocm_security_*` / `ocm_pentest_*`)

| Ferramenta | O que faz | Rede? |
| --- | --- | --- |
| `ocm_security_audit` | Varredura de segredos + auditoria de dependências + resumo de ferramentas instaladas | Só `npm audit` (se houver lockfile) |
| `ocm_security_secrets` | Detecta API keys, tokens, chaves privadas, credenciais hardcoded; reporta apenas `file:line:kind` (valores redigidos) | Não |
| `ocm_security_deps` | `npm audit --json` quando existe lockfile; orienta `pip-audit`, `govulncheck`, `cargo audit` | Sim (npm) |
| `ocm_security_headers` | Analisa headers HTTP (HSTS, CSP, XCTO, clickjacking, referrer, permissions policy), flags de cookies e banners | Sim (hosts autorizados) |
| `ocm_pentest_recon` | DNS (A/AAAA, MX, NS, TXT), headers HTTP, certificado TLS, `robots.txt`, `security.txt` | Sim (hosts autorizados) |
| `ocm_security_tools` | Detecta CLIs de segurança e computer-use instalados | Não |

### Escopo de rede (allowlist)

- Sem `OCM_SECURITY_ALLOWLIST`, apenas `localhost`, `127.0.0.1` e `::1` são
  permitidos.
- Para hosts de laboratório/homologação autorizados, defina no ambiente do
  servidor OpenCode:

```powershell
$env:OCM_SECURITY_ALLOWLIST = "localhost,127.0.0.1,staging.example.com,*.lab.example.com"
```

- Entradas aceitas: host exato (`staging.example.com`), curinga de subdomínio
  (`*.lab.example.com`) ou sufixo (`.example.com`). `*` sozinho é ignorado.
- Endpoints de metadata de nuvem (`169.254.169.254`, `metadata.google.internal`,
  `fd00:ec2::254`) são sempre bloqueados.
- Redirects são revalidados contra a allowlist a cada salto.

## Ferramentas externas opcionais

Rode `ocm tools` para ver o que está instalado e as dicas de instalação:
`semgrep`, `gitleaks`, `trufflehog`, `trivy`, `osv-scanner`, `nmap`, `nuclei`,
`ffuf`, `sqlmap`, `nikto`, `docker`, `gh`, `python`, `uvx`.

O agente `pentester` só executa comandos de shell com aprovação do usuário
(`shell: ask`) e nunca edita arquivos. Ele classifica achados por severidade,
propõe a correção e um checklist de reteste; as correções são feitas por
`implementer`/`build-error-resolver` e revisadas por `security-reviewer`.

## MCPs de segurança

```bash
ocm mcp add pentest-method     # metodologia offline, ATT&CK/OWASP, análise de resposta
ocm mcp add pentest-anything   # Semgrep + Trivy + SQLMap + Nuclei com escopo no código
```

- **pentest-anything**: escaneamentos locais passivos funcionam direto. Para
  alvos ativos, um **humano** precisa registrar o host no terminal:
  `npx -y pentest-anything@2.6.0 scope add`. O agente não pode adicionar escopo
  (`PTA_ALLOW_AGENT_SCOPE=0`).
- **pentest-method**: servidor offline de metodologia e análise de respostas
  HTTP; não faz varredura de rede própria.

## Fluxo recomendado

```text
/pentest <escopo autorizado>
```

1. Contrato de autorização: alvos, autorização, janela, permitido/proibido.
2. Baseline local/passivo: `ocm_security_audit`, `ocm_security_secrets`,
   `ocm_security_deps`, `ocm_security_tools`.
3. Recon allowlisted: `ocm_security_headers`, `ocm_pentest_recon`.
4. Validação com PoC mínima e não destrutiva; evidências redigidas.
5. Relatório por severidade + plano de remediação + reteste.
6. Correção via `implementer` e revisão via `security-reviewer`.

## Limites e ética

- Proibido: DoS/stress, força bruta, payloads destrutivos, exfiltração,
  persistência, movimento lateral, engenharia social, testes em terceiros.
- Segredos encontrados: reporte só local e tipo; recomende rotação imediata e
  limpeza do histórico git (ex.: `git filter-repo`).
- Ferramentas de segurança podem gerar falsos positivos; valide antes de
  reportar como criticidade alta.
- A skill `pentest-workflow` documenta o ciclo completo e o template de
  relatório.
