---
name: "tailwind-css"
description: "Configure and maintain Tailwind CSS in existing projects across v4 CSS-first setups and v3 config setups: define tokens with @theme, use semantic utilities, dark mode, mobile-first responsive and container queries, keep performance and accessibility high, and verify with build and visual checks."
---

# Tailwind CSS (v4 CSS-First and v3 Compatibility)

Use when editing or setting up Tailwind CSS in a project: adding design tokens,
fixing missing or conflicting utilities, implementing dark mode, responsive or
container-query layouts, or reviewing Tailwind-heavy changes. Always check the
installed major version first; Tailwind v4 and v3 have different setup and
configuration syntax.

## Non-Negotiable Rules

1. **Inspect before editing.** Read `package.json`, the CSS entry, PostCSS/Vite
   config, `tailwind.config.*` (if present), and existing design tokens.
2. **Do not upgrade Tailwind majors or add plugins without approval.** Treat a
   v3-to-v4 migration as a separate, planned task.
3. **Tokens first.** Map semantic CSS variables into the Tailwind theme; avoid
   scattering raw hex values and one-off arbitrary values.
4. **No conflicting or duplicate utilities.** Remove redundant chains and use
   `cn()`/`tailwind-merge` in React for conditional classes.
5. **Mobile-first and accessible.** Verify contrast, focus visibility, touch
   targets, and reduced motion.
6. **Verify with real checks.** Run dev build/build/typecheck and inspect the
   result with screenshots (see `playwright-visual-qa`).

## 1. Detect Version and Setup

| Setup | Clues | Notes |
| --- | --- | --- |
| Tailwind v4 | `"tailwindcss": "^4"` in `package.json`; `@import "tailwindcss";`; `@tailwindcss/vite` or `@tailwindcss/postcss`; optional `@theme` | CSS-first; JS config optional and loaded via `@config` |
| Tailwind v3 | `"tailwindcss": "^3"`; `@tailwind base; @tailwind components; @tailwind utilities;`; `tailwind.config.js/ts` with `content`; `postcss.config.*` | Config-file driven; plugins in `theme.extend`/`plugins` |
| Mixed/incomplete | Both directive styles or missing plugin/import | Report mismatch; do not mix syntaxes |

Also note monorepo/workspace boundaries, CSS entry locations per app, and any
component library (e.g. shadcn/ui) that maps tokens into Tailwind.

## 2. Tailwind v4 CSS-First Workflow

Typical CSS entry:

```css
@import "tailwindcss";

@theme {
  --color-brand-50: oklch(0.97 0.02 250);
  --color-brand-600: oklch(0.55 0.18 250);
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --radius-card: 0.75rem;
  --shadow-card: 0 1px 2px rgb(0 0 0 / 0.08);
  --breakpoint-xs: 30rem;
}
```

- `@theme` defines namespaced design tokens (`--color-*`, `--font-*`,
  `--text-*`, `--spacing-*`, `--radius-*`, `--shadow-*`, `--breakpoint-*`,
  `--container-*`, `--ease-*`, `--animate-*`) and generates matching
  utilities such as `bg-brand-600`, `font-sans`, `rounded-card`.
- Use `@theme inline { ... }` when token values reference other CSS variables
  (for example `--color-background: var(--background)` so theme switching
  works); plain `@theme` emits the resolved value as a CSS variable.
- Avoid clearing default namespaces (`--color-*: initial`) unless the project
  explicitly wants a fully custom scale.
- Dark mode with a class/attribute selector needs a custom variant, e.g.
  `@custom-variant dark (&:where(.dark, .dark *));`, matching the project's
  existing toggle mechanism. Do not mix class and media strategies by accident.
- Content detection is automatic and respects `.gitignore`; use `@source` for
  files outside the default scan or to add specific paths. Do not point
  `@source` at large unrelated trees.
- Prefer composing utilities in markup over heavy custom CSS. Use `@utility`
  for genuinely reusable custom utilities, and `@reference` in scoped style
  blocks (CSS modules/Vue/Svelte) when they need theme values.
- Container queries are built in: mark a parent `@container` and use `@sm:`,
  `@md:`, `@lg:` variants on children; this is ideal for reusable cards,
  sidebars, and dashboard panels.
- Responsive variants remain mobile-first: unprefixed base, then `sm:`,
  `md:`, `lg:`, `xl:`, `2xl:`. Use `max-sm:` or arbitrary range variants
  sparingly.

## 3. Tailwind v3 Compatibility

- Keep `tailwind.config.*` in sync with the project's TS/JS conventions:
  `content` globs must cover all templates/components; use `theme.extend` for
  tokens and `darkMode: ["class", "<selector>"]` or `"media"` to match the
  project.
- Map semantic colors in the config when using CSS variables:
  `colors: { background: "hsl(var(--background))", ... }`.
- Keep the CSS entry with `@tailwind base; @tailwind components; @tailwind
  utilities;` and plugin declarations in the config.
- Do not paste v4-only syntax (`@import "tailwindcss"`, `@theme`,
  `@custom-variant`, `@utility`, `@source`) into a v3 project unless the task
  is an approved migration. Use config/plugin equivalents instead.
- For container queries in v3, check whether the container-queries plugin is
  already installed; do not add it without approval.

## 4. Design System Alignment

- Read existing tokens (`DESIGN.md`, `design-tokens.json`, CSS variables,
  `@theme`, config) and consume them through semantic utilities such as
  `bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`,
  `ring-ring`.
- Use the project's typography scale, font stack, and spacing rhythm; use
  `text-balance` for headings, `text-pretty` for short body copy, and
  `tabular-nums` for counters, prices, and timers.
- Implement dark mode with paired tokens and verify borders, shadows, images,
  charts, and focus rings — not just backgrounds.
- Restrain arbitrary values: `w-[437px]`, `text-[#123456]`, `p-[13px]` are
  acceptable only for an exact measured fit or one-off token that belongs in
  the theme. Prefer tokens and the spacing scale.
- Eliminate conflicts between utilities and custom CSS; avoid `!important`
  escalation and `transition: all`.

## 5. Performance

- Keep templates composable and avoid runtime-generated class fragments
  (`` `bg-${color}-500` ``) that scanners cannot detect; map complete class
  strings instead or use a narrow `safelist` only when unavoidable.
- Prefer reusable component classes/React components over repeated long
  utility chains when duplication grows.
- Avoid extremely large arbitrary values and redundant custom CSS resets.
- Animate compositor-friendly properties (`transform`, `opacity`), avoid
  layout-property transitions, and add `motion-reduce:`/`motion-safe:` where
  motion is non-essential.
- If bundle size or duplicate CSS is a concern, inspect the built CSS and
  remove unused custom layers/plugins.

## 6. Accessibility

- Provide visible focus states (`focus-visible:ring-2 focus-visible:ring-ring
  focus-visible:ring-offset-2`); never remove outlines without a replacement.
- Check contrast of text, placeholders, icons, muted tokens, and borders
  against WCAG AA in both themes.
- Ensure touch targets are at least 40–44px on mobile; use `touch-manipulation`
  on dense controls when appropriate.
- Use `sr-only` for screen-reader text; keep semantic HTML first and use ARIA
  only when native semantics are insufficient. Combine with `frontend-a11y`.

## 7. Verify

- Run the project's dev build, production build, typecheck, lint, and tests.
- When utilities are missing or overridden, inspect computed styles in the
  browser (Playwright/devtools) and confirm generated CSS.
- Use `playwright-visual-qa` for screenshots at mobile/tablet/desktop in light
  and dark mode, plus component states and worst-case content.
- Report files changed, tokens added, commands run with results, and any
  visual regression screenshots.

## Troubleshooting

| Symptom | Likely cause | Action |
| --- | --- | --- |
| No Tailwind styles at all | Wrong CSS entry, missing v4 import, missing v3 directives, or plugin not wired | Confirm version and entry; check PostCSS/Vite setup |
| Classes missing only for some files | v4 source detection (ignored path) or v3 `content` globs | Add targeted `@source` (v4) or content glob (v3) |
| `dark:` has no effect | Variant mismatch (class vs media vs custom variant) | Align config/variant with the theme toggle |
| Dynamic class names not emitted | Template-literal classes are not statically detectable | Use complete class maps or a narrow safelist |
| Styles conflict or lose precedence | Import order, duplicate utilities, or specificity | Reorder layers, use `cn()`/merge, remove duplicates |
| Container query does nothing | Missing `@container` ancestor or v3 plugin not installed | Add parent marker; check plugin availability |
| Arbitrary value ignored | Invalid syntax (spaces need underscores) | Fix arbitrary syntax or define a token |
| Slow/snapshot-heavy build | Overly broad content scanning | Narrow content globs/`@source` paths |

## Attribution and Guardrails

- Tailwind CSS is MIT-licensed (Tailwind Labs). Preserve notices and do not
  copy proprietary brand assets.
- Keep changes scoped; do not modify unrelated backend code or install packages
  without approval. Reply in the user's language.
