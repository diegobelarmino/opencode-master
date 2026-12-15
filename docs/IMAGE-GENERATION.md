# Geração de Imagens (Gemini 3 e outras APIs)

O OCM usa a ferramenta nativa **`generate_image`** do OpenCode 2 (experimental,
disponível quando algum provedor conectado expõe um modelo de imagem) e adiciona
um fluxo completo para o agente **analisar o projeto, gerar a imagem no lugar
certo e integrá-la ao código**.

## Configuração

O instalador escreve o modelo padrão em `opencode.jsonc`:

```jsonc
{
  "experimental": {
    "image_generate": {
      "model": "google/gemini-3-pro-image"
    }
  }
}
```

```bash
# padrão (Gemini 3 Pro Image / Nano Banana Pro)
ocm install

# escolher outro modelo
ocm install --image-model google/gemini-3.1-flash-image
ocm install --image-model openai/gpt-image-2

# não configurar modelo de imagem
ocm install --no-image-model
```

O `generate_image` aceita `prompt`, `images` (edição/referência), `model`
(override por tarefa) e `path` (onde salvar), roda em background e avisa a
sessão com o caminho salvo. Ele exige que o provedor do modelo esteja
conectado: use `/connect` no OpenCode ou variáveis de ambiente no processo do
servidor (`GEMINI_API_KEY`/`GOOGLE_API_KEY`, `OPENAI_API_KEY`, `XAI_API_KEY`).

O `ocm doctor` mostra o modelo de imagem configurado e avisa se a API key do
provedor não estiver no ambiente.

## Modelos suportados (catálogo atual)

| Referência | Nome | Quando usar |
| --- | --- | --- |
| `google/gemini-3-pro-image` | Gemini 3 Pro Image (Nano Banana Pro) | **Padrão** — alta qualidade, ilustrações, hero art, edição com referência |
| `google/gemini-3.1-flash-image` | Gemini 3.1 Flash Image (Nano Banana 2) | Rascunhos rápidos, ícones, assets pequenos |
| `google/gemini-3.1-flash-lite-image` | Nano Banana 2 Lite | Iterações rápidas/mais baratas |
| `openai/gpt-image-2` | OpenAI GPT Image 2 | Contas OpenAI/ChatGPT |
| `xai/grok-imagine-image-2.0` | xAI Grok Imagine 2.0 | Contas xAI/SuperGrok |
| `provedor/modelo` | Qualquer modelo de imagem exposto | Providers adicionais configurados no OpenCode |

Veja `examples/opencode.image-models.jsonc`. Rode `ocm models` para ver os
presets e exemplos de modelos de imagem.

## Fluxo do agente (`image-designer`, `/image`, skill `image-generation`)

```text
/image Gerar uma ilustração hero para a landing page do projeto
/pentest ...  (não relacionado)
```

O comando `/image` dispara o subagente `image-designer` (o `orchestrator`
também delega pedidos de imagem para ele). O fluxo é:

1. **Analisar o projeto:** framework e diretórios de assets (`public/`,
   `src/assets/`, `static/`...), imagens existentes e padrão de nomes, design
   tokens (CSS variables, Tailwind/theme), componente/área onde a imagem será
   usada, tamanho/aspect ratio renderizado, tema claro/escuro, regras do
   `AGENTS.md`.
2. **Definir a especificação:** caminho e nome do arquivo, dimensões, formato
   (PNG/WebP/JPG/SVG), variantes responsivas, paleta exata do projeto,
   composição/foco, espaço negativo, o que evitar e o texto `alt`.
   Textos, botões, logos e UI devem ficar em HTML/CSS/SVG — a imagem gerada é o
   fundo/ilustração.
3. **Gerar** com `generate_image` (`prompt` estruturado: Subject, Composition,
   Style, Palette, Lighting, Background, Quality, Avoid; `path` definitivo;
   `model` opcional; `images` como referência para consistência ou edição).
   O agente aguarda o caminho salvo — nunca inventa arquivo.
4. **Inspecionar com visão:** abre o PNG/WebP com a ferramenta `read`, confere
   aderência ao briefing, encaixe no slot, paleta, ausência de texto/artefatos
   e refina/regenera (2–3 tentativas no máximo) ou edita via `images`.
5. **Otimizar e colocar:** verifica caminho, dimensões, tamanho; converte/
   comprime com ferramentas disponíveis sem adicionar dependências ao projeto;
   gera variantes (`@2x`, tamanhos responsivos, dark/light) quando o projeto
   usa; salva no caminho final.
6. **Integrar no projeto:** atualiza imports/referências (componentes, CSS,
   HTML, metadata OG/favicon), adiciona `alt` significativo, dimensões/aspect
   ratio, lazy loading (e prioridade só para hero/LCP), usa `next/image`,
   `astro:assets` ou `<img decoding="async" loading="lazy">` conforme o stack.
7. **Verificar e reportar:** arquivo válido no caminho, referências corretas,
   typecheck/lint/build relevantes, e relatório com caminho, dimensões, modelo,
   prompt resumido, alt, arquivos alterados, checks e próximos passos.

## Tamanhos comuns

| Uso | Tamanho / proporção |
| --- | --- |
| Hero / banner | 1920×1080 ou 2400×1200 |
| Open Graph / social | 1200×630 |
| Capa de card/blog | 1200×675 ou 800×600 |
| Ícone de app / favicon | 1024×1024 (1:1) |
| Ilustração de UI / empty state | 800×600 ou 1024×768 |
| Textura / padrão | 1920×1080 ou tile 512×512 |

## Fallback e segurança

- Se `generate_image` não estiver disponível, o agente informa exatamente o
  que falta (`experimental.image_generate.model` + provedor conectado/API key)
  em vez de fabricar arquivo; só cria placeholder SVG/CSS se o usuário aceitar.
- Não gere conteúdo sexual, de ódio ou assédio; não use pessoas reais,
  personagens/obras protegidas ou marcas registradas sem propriedade e
  autorização; não envie segredos ou dados confidenciais em prompts/imagens de
  referência para APIs externas.
- Não sobrescreva assets de marca existentes sem aprovação.

## Exemplo de prompt

```text
Subject: abstract isometric dashboard illustration with floating analytics cards
Composition: centered, generous negative space on the left for a headline, 16:9
Style: modern editorial 3D, soft gradients, subtle glass depth, clean edges
Palette: deep navy #0f172a background, electric cyan #22d3ee, warm orange #f97316 accent
Lighting: soft studio rim light from the top-right
Background: dark navy gradient matching the app theme
Quality: crisp, high detail, cohesive with a developer SaaS landing page
Avoid: text, letters, logos, watermarks, signatures, borders, people, clutter
```
