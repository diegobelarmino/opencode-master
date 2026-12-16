# Frontend design e UI

O OCM inclui um fluxo dedicado de **design e engenharia de frontend** para
Web e responsive/adaptive, iOS nativo, Android nativo, React Native/Expo e
Flutter: um agente (`frontend-designer`), o comando `/frontend` e **30 skills
OCM-origem** de UI, design e motion.

> **Conteúdo original OCM.** As 30 skills de UI/frontend deste repositório foram
> escritas do zero para o OCM (clean-room): não são adaptações de skills de
> terceiros e não exigem créditos de adaptação. Bibliotecas de terceiros citadas
> (shadcn/ui, Tailwind CSS, Playwright, etc.) seguem suas próprias licenças e
> documentação; o OCM não reproduz documentação nem assets de terceiros.

## Agente e comando

| Item | Descrição |
| --- | --- |
| `frontend-designer` | Subagente de design/engenharia de frontend (modelo `pro`/deep). Analisa o projeto, define direção e tokens, implementa com diffs escopados, aplica responsividade obrigatória, motion com propósito, acessibilidade e QA visual. Não chama subagentes; encaminha trabalho não-frontend ao orquestrador. |
| `/frontend <pedido>` | Comando com `subagent: true`, agente `frontend-designer`. Cobre Web, responsive/adaptive, iOS, Android, React Native/Expo e Flutter. |
| Skills | 30 skills originais; o perfil `core` anuncia 3 skills de entrada do frontend e mantém as outras 27 ocultas, carregáveis via `@skill-id` (ou todas visíveis no perfil `full`). Rode `ocm skills list` para ver o perfil instalado. |

O agente respeita o design system e as convenções existentes, mantém o diff
mínimo e não mexe em backend, infraestrutura ou código não relacionado. Rotas
para outros especialistas (via orquestrador): backend/API/BD → `implementer`/
`architect`; auth/pagamentos/uploads/segredos → `security-reviewer`; assets
novos com IA → `image-designer`; processamento de mídia → `media-editor`.

## As 30 skills

### Núcleo de UI, craft e motion (10)

| Skill | Escopo |
| --- | --- |
| `ui-visual-craft` | Hierarquia, tipografia, ritmo de espaçamento, contraste, profundidade, estados de interação e overlays ancorados |
| `ui-design-terminology` | Glossário que traduz descrições vagas de UI/motion em termos precisos e acionáveis |
| `ui-resilience-and-stability` | Dados de pior caso, prevenção de layout shift/CLS, overflow, quebra de texto e estados de carregamento/erro/parcial |
| `ui-motion-design` | Decisão de animar ou não, propósito, propriedades, duração/easing, assimetria enter/exit, interrupção e reduced motion |
| `ui-motion-choreography` | Lead/follow, stagger, sobreposição, transições/morphing, reflow de listas e trocas de estado |
| `ui-motion-performance` | Orçamento de 60fps, propriedades de compositor, will-change, CSS vs WAAPI vs JS e diagnóstico de jank |
| `ui-motion-review` | Revisão rigorosa de motion com veredito BLOCK/APPROVE (easing, duração, interrupção, reduced motion, foco/teclado) |
| `ui-motion-audit` | Auditoria read-only do motion existente: inventário, remoção de ruído e oportunidades de alto valor |
| `ui-gestures-and-mobile` | Drag, swipe, sheets, snap points, tracking 1:1, velocidade/momentum, rubber-band, safe areas, viewport dinâmico e toque |
| `ui-prototyping-and-library-choice` | Protótipos rápidos com variantes/switcher e escolha de primitivas/bibliotecas por restrições do projeto |

### Web, acessibilidade e ferramentas (12)

| Skill | Escopo |
| --- | --- |
| `frontend-design-engineering` | Skill guarda-chuva do fluxo: análise do projeto, direção/tokens, craft, motion, responsividade, QA e handoff |
| `responsive-and-adaptive-design` | **Obrigatória** em todo trabalho de UI: mobile-first, breakpoints/container queries, tipografia fluida, grids, overflow, imagens responsivas, safe areas, folding/tablets e matriz de testes |
| `shadcn-ui` | Inspeção de `components.json`/Tailwind, init/add seguro, tokens semânticos, composição Radix/Base UI e dark mode |
| `tailwind-css` | Tailwind v4 CSS-first ou v3 config, `@theme`, utilitários semânticos, responsivo mobile-first e performance |
| `playwright-visual-qa` | QA visual/funcional com Playwright MCP ou CLI: estados, viewports, pior caso, teclado, reduced motion, console/network e snapshots |
| `ui-reference-replication` | Replicação fiel de referência visual (usuário ou IA) com loop de pixel-diff e relatório de desvios |
| `ui-forms-and-validation` | Labels, tipos/autocomplete, validação cliente/servidor, erros, estados pendentes, formulários multi-etapas e segurança |
| `ui-navigation-and-ia` | Shell do app, sidebar, top bar, tabs, bottom nav, breadcrumbs, drawers responsivos, command palette e foco |
| `ui-feedback-and-toasts` | Alertas inline, banners, toasts e notificações; severidade, timing, undo, live regions e fadiga de notificação |
| `ui-data-views` | Tabelas, listas, dashboards, cards e gráficos; densidade, sorting/filtro/paginação, virtualização, estados vazios/erro e charts acessíveis |
| `web-motion-implementation` | Receitas de motion web: CSS transitions/keyframes, WAAPI e bibliotecas; propriedades compostas, stagger, interrupção, reduced motion e verificação no Playwright |
| `web-ui-performance` | Core Web Vitals (LCP/INP/CLS): fontes, imagens, splitting de JS, hidratação, render, animação fora da main thread e budgets |

### Plataformas nativas e mobile (8)

| Skill | Plataforma | Escopo |
| --- | --- | --- |
| `ios-interface-craft` | iOS | SwiftUI/UIKit: clareza/hierarquia, safe areas/Dynamic Island, navigation/tab bars, sheets, Dynamic Type, cores semânticas, haptics, VoiceOver, estados e QA em simulador/dispositivo |
| `ios-motion-and-transitions` | iOS | SwiftUI/UIKit: springs, phases/keyframes, matched geometry, transições custom, interruptibilidade, gestos, Reduce Motion e performance |
| `swift-ui-patterns` | iOS | Swift/SwiftUI moderno: `State`/`Binding`/`Observable`, decomposição de views, async/MainActor, navegação, previews, acessibilidade e testes |
| `android-interface-craft` | Android | Jetpack Compose/Material 3: dynamic color, edge-to-edge/WindowInsets, Navigation Compose, layouts adaptativos, ripple, `LazyColumn` keys, TalkBack e estados |
| `android-motion-and-transitions` | Android | Compose: `animateAsState`, `AnimatedContent`/`Visibility`, `updateTransition`, shared elements, predictive back, duração/escala e performance |
| `kotlin-compose-patterns` | Android | Kotlin/Compose: pureza de composables, efeitos e lifecycle, ViewModel/UDF, estado imutável, Flow, modularização, estabilidade e testes |
| `react-native-expo-ui` | React Native/Expo | Expo Router, stacks/tabs/sheets, insets, Reanimated/Gesture Handler instalados, FlashList/FlatList, teclado, diferenças iOS/Android, font scaling, Hermes, config/EAS e acessibilidade |
| `flutter-ui-craft` | Flutter | Material 3/Cupertino, `ThemeData`/`ColorScheme`, `LayoutBuilder`/`MediaQuery`/`SafeArea`, navegação adaptativa, slivers/listas, animações/Hero, `Semantics`, performance e widget/golden tests |

> **Regra de responsividade:** `responsive-and-adaptive-design` é obrigatória em
> todo trabalho de UI, salvo quando o usuário fixa explicitamente um único
> dispositivo/superfície — nesse caso o pressuposto é documentado e a superfície
> alvo ainda é verificada.

## Fluxo recomendado

```text
/frontend Criar a tela de checkout responsiva (mobile + desktop) com estados de loading, erro e vazio
/frontend Revisar motion do drawer e garantir reduced motion
/frontend Replicar docs/design/reference-hero.png com fidelidade visual e relatório de diff
/frontend Ajustar a tela de perfil do app Flutter para Material 3 e text scaling
```

Passos do comando/agente:

1. **Analisar o projeto:** framework, stack de estilo/design system, biblioteca
   de componentes, telas relacionadas, navegação, tooling de motion/testes e
   regras do `AGENTS.md`.
2. **Carregar skills:** `frontend-design-engineering` e
   `responsive-and-adaptive-design` sempre; mais as skills da plataforma
   (Web/iOS/Android/React Native-Expo/Flutter), craft/motion e ferramentas.
3. **Direção de design:** propósito, hierarquia, tipografia, espaçamento,
   tokens, light/dark, estados (loading/empty/error/disabled/partial), matriz
   responsiva/adaptativa e decisões de motion. Reutilizar tokens/componentes
   existentes; evitar padrões genéricos de "AI slop".
4. **Implementar** com diffs mínimos e convenções do projeto. Motion: decidir
   se anima, propósito, propriedades, duração/curva, interrupção e reduced
   motion; remover motion desnecessário.
5. **Verificar com QA real:** build/typecheck/lint/testes (reportar só o que
   rodou), matriz responsiva, fluxos de teclado/foco, formulários, erros de
   console/network, reduced motion, screenshots no Playwright e QA em
   simulador/emulador/dispositivo para nativo quando o projeto permitir.
6. **Relatar:** escopo de plataforma, decisões de design/motion, arquivos
   alterados, comandos/resultados, matriz de viewports/dispositivos, evidências,
   riscos restantes e rotas de handoff.

### Matriz de verificação

| Superfície | Verificações mínimas |
| --- | --- |
| Web | Viewports 320/375, 768, 1024, 1440 + zoom 200%; sem overflow horizontal; light/dark; teclado/foco; forms; reduced motion; console/network; Core Web Vitals awareness; Playwright |
| Responsive/adaptive | Largura estreita → tablet/medium → desktop/expanded; orientação; teclado virtual; safe areas; toque vs hover; navegação adaptativa; tabelas/forms em telas pequenas; textos longos |
| iOS | Simulador/dispositivo; safe areas/Dynamic Island; Dynamic Type; VoiceOver; Reduce Motion; back/gestos nativos; dark mode; telas compactas/grandes |
| Android | Emulador/dispositivo; edge-to-edge/insets; TalkBack; font scale; Material 3 dark; back/predictive back; rotação/Janela adaptativa |
| React Native/Expo | iOS e Android; insets; teclado; listas; font scaling; leitores de tela; ferramentas de teste instaladas no projeto |
| Flutter | Material 3/Cupertino; `SafeArea`; text scaling; `Semantics`; slivers/listas; widget/golden tests; dispositivo |

Se uma ferramenta/emulador não estiver disponível, reporte o bloqueio exato;
não instale pacotes, navegadores ou imagens de emulador sem plano e aprovação.
Automação não substitui acessibilidade real: confira semântica, rótulos,
teclado/foco, contrastes e leitor de tela.

## Replicação de referência visual

A skill `ui-reference-replication` cobre dois caminhos:

1. **Referência fornecida pelo usuário:** screenshot, mockup ou export do Figma.
   Copie para `docs/design/` (se existir) ou `.ocm/design/` sem alterar o
   original; leia com visão e registre caminho/dimensões.
2. **Referência gerada por IA:** use `generate_image` (ou delegue a
   `image-designer`/`image-generation`) com o modelo configurado em
   `experimental.image_generate.model` (padrão **Gemini 3 Pro Image**; qualquer
   modelo de imagem conectado funciona). Descreva viewport/aspect, layout,
   paleta, tipografia, espaçamento e estados; gere 2–3 opções quando a direção
   for exploratória, inspecione com visão e salve em `.ocm/design/` ou
   `docs/design/`. Se `generate_image` não estiver disponível, reporte a
   configuração necessária — não invente arquivos de imagem.

### `scripts/visual-diff.mjs`

A skill traz `scripts/visual-diff.mjs`, um script Node ESM standalone (usa só
builtins do Node 22). Ele:

- compara uma referência com um screenshot existente (`--actual`) ou captura
  uma URL `http:`/`https:` com Playwright (`--url` + `--viewport`);
- valida a URL antes de abrir o navegador: só `http:`/`https:`, sem
  credenciais embutidas (`user:pass@host`) e hosts inválidos/desconhecidos
  rejeitados; metadata/link-local/CGNAT/reservados (ex.: `169.254.169.254`,
  `metadata.google.internal`, `fd00:ec2::254`, `100.100.100.200`, `100.64/10`,
  `fe80::/10`) são sempre bloqueados, mesmo com `--allow-local`; loopback/
  privados (`localhost`, `127/8`, `::1`, `10/8`, `172.16/12`, `192.168/16`,
  `fc00::/7`, TLDs locais) exigem `--allow-local`;
- aceita imagens regulares com extensão suportada e no máximo 25 MiB cada
  (diretórios rejeitados); valida viewport (inteiros 1..16384), números,
  valores vazios/ausentes e flags desconhecidas antes do browser;
- resolve `playwright` ou `playwright-core` a partir do `package.json` do
  projeto em `process.cwd()` (fallback de resolução de módulos); se nenhum
  estiver instalado, imprime dica clara e sai com código 1 — **não instala
  Playwright nem navegadores**. Para skill instalada globalmente, rode pelo
  caminho resolvido da skill a partir do diretório do projeto (ou copie o
  script) para que o `process.cwd()` encontre o Playwright do projeto;
- gera em `--out` os artefatos `actual.png` (com `--url`), `diff.png` e
  `side-by-side.png`; nunca modifica a referência nem o screenshot original;
  cria os arquivos apenas após validação e **recusa sobrescrever** arquivos
  existentes em `--out` sem `--force` (use um novo diretório ou `--force`);
- calcula sobre a região sobreposta (`min width x min height`) as métricas
  `sizeMatch`, `diffPixels`, `diffRatio`, `meanAbsError`, `maxChannelDiff`,
  com tolerância por canal (`--color-tolerance`, padrão 12);
- sai com código 2 quando `--max-diff-ratio` é excedido (limpa browser/contexto
  e ainda imprime o JSON completo); erros após abrir o browser também limpa
  recursos e saem com código 1 sem `process.exit()` no meio do fluxo.

Exemplos (ajuste o caminho da skill para a instalação local, projeto ou
global; execute com cwd no projeto):

```bash
# Comparar referência com screenshot já capturado
node .opencode/skills/ui-reference-replication/scripts/visual-diff.mjs \
  --reference docs/design/reference-hero.png \
  --actual .ocm/visual/actual.png \
  --out .ocm/visual/diff \
  --color-tolerance 12 \
  --max-diff-ratio 0.02

# Capturar direto de uma URL local e comparar (local exige --allow-local)
node .opencode/skills/ui-reference-replication/scripts/visual-diff.mjs \
  --reference docs/design/reference-hero.png \
  --url http://localhost:3000 \
  --allow-local \
  --viewport 1440x900 \
  --out .ocm/visual/diff \
  --max-diff-ratio 0.02
```

Flags: `--reference`, `--actual` **ou** `--url`, `--viewport WxH`
(1..16384 cada, padrão `1440x900`), `--full-page`, `--wait-ms`, `--out`,
`--allow-local`, `--force`, `--color-tolerance`, `--max-diff-ratio`, `--help`.

Fluxo: capture no viewport exato da referência com
`deviceScaleFactor: 1`, mesmo tema/dados, fontes/imagens carregadas e animações
assentadas (`animations: "disabled"`/reduced motion); rode o diff; inspecione
`diff.png` e `side-by-side.png` com visão; corrija e repita. Meta usual: ≤1–2%
de diferença para referência do usuário no viewport exato. Referências geradas
por IA são estilizadas/inexatas — trate como guia e explique o resíduo em vez de
perseguir igualdade de pixels em artefatos incoerentes. Nunca declare match
exato quando dimensões, fontes ou assets diferem; liste os desvios intencionais
e restantes (copy adaptada, asset ausente, acessibilidade, artefato de IA).

## Segurança e acessibilidade

- **Sem HTML não confiável:** não use `dangerouslySetInnerHTML`, `innerHTML`,
  `v-html` ou `eval` com conteúdo do usuário; dependa do escape do framework,
  sanitize markdown/HTML com sanitizador confiável e valide URLs/labels
  (`javascript:` bloqueado).
- **Segredos:** nunca embutir tokens/chaves em código cliente, configs,
  screenshots ou fixtures; nunca imprimir `.env`/segredos.
- **Dependências:** verifique o que já está instalado antes de adicionar
  shadcn/ui, Radix/Base UI, bibliotecas de motion, Tailwind, toasts ou
  Playwright; não instale pacotes/browsers sem plano e aprovação.
- **Assets:** não copie logos, fontes, ilustrações ou imagens proprietárias sem
  direitos; substitua por placeholders neutros e registre o desvio.
- **Acessibilidade:** semântica nativa/ARIA correta, rótulos/descrições,
  operação por teclado, foco visível e gerenciamento de foco em modais/rotas,
  contraste, `alt`, `prefers-reduced-motion`, Dynamic Type/font scale,
  VoiceOver/TalkBack. Automação sozinha não prova acessibilidade.
- **Motion:** sem animação que prejudique usabilidade; respeite reduced motion;
  interrompa animações; evite layout shift e uso de propriedades custosas.
- **Escopo:** trabalhe apenas no repositório autorizado, leia `AGENTS.md`,
  mantenha diffs escopados e não faça commit/push sem pedido explícito.

## Documentos relacionados

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — agente, permissões e orquestração.
- [`IMAGE-GENERATION.md`](IMAGE-GENERATION.md) — geração de referências/assets
  com `image-designer`/`generate_image`.
- [`MCP.md`](MCP.md) — preset opcional `playwright` para QA visual (não é
  obrigatório instalar).
- [`SECURITY.md`](SECURITY.md) — revisão de segurança de UI e código.
- [`MULTIDIVE-SECURITY.md`](MULTIDIVE-SECURITY.md) e [`VPS.md`](VPS.md) — outros
  fluxos OCM.
