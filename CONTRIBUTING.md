# Contribuindo

Obrigado pelo interesse! Issues e PRs são bem-vindos.

## Desenvolvimento

```bash
npm install
npm run check     # typecheck do plugin + testes
```

Requisitos: Node.js 18.17+ e, opcionalmente, OpenCode 2.x para validar
manualmente os agentes.

## Regras para mudanças

- **Agentes** (`.opencode/agents/*.md`): use apenas campos V2 no frontmatter
  (`description`, `mode`, `model`, `permissions`). Não use `tools`,
  `permission`, `prompt`, `temperature` ou `maxSteps` (V1/deprecated).
- **Comandos** (`.opencode/commands/*.md`): use `subagent: true|false` em vez de
  `subtask`. Sempre referencie um agente existente.
- **Skills** (`.opencode/skills/<id>/SKILL.md`): `description` claro e objetivo;
  o ID vem do diretório.
- **Permissões:** agentes de revisão/leitura devem manter `edit deny`;
  `orchestrator` não deve editar arquivos.
- **Prompt language:** prompts em inglês; documentação para o usuário em
  português e inglês (`README.md` + `README.en.md`, `docs/` + `docs/en/`).
- **Config:** quebras de compatibilidade em `opencode.jsonc` devem ser
  refletidas em testes e docs.

## Testes

- `test/repo.test.mjs` valida estrutura dos assets e formato V2.
- `test/presets.test.mjs` valida presets e geração de provider custom.
- `test/install.test.mjs` valida instalação/remoção/idempotência/config JSONC/CLI.

Antes de abrir um PR, rode `npm run check` e, se possível, teste a instalação em
um projeto temporário com `node bin/ocm.mjs install --scope project --dir <tmp>`
e abra o OpenCode nesse diretório.
