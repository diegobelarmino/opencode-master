---
name: "shadcn-ui"
description: "Wire and extend shadcn/ui in existing projects: inspect components.json and Tailwind setup, init or add components safely with the shadcn CLI, theme with CSS variables and project tokens, compose accessible Radix/Base primitives, support dark mode, and verify with build and Playwright checks."
---

# shadcn/ui Integration

Use when a project uses shadcn/ui already or should adopt it for accessible,
themeable components. shadcn/ui copies component source into the repository
(it is not a runtime component package), so every add is a code change that has
to fit the project's aliases, Tailwind version, tokens, and conventions.

## When to Use

- Adding a component (Button, Dialog, Sheet, Dropdown Menu, Form, Table, Tabs,
  Command, Combobox, Sonner/Toast, Sidebar, etc.) to a shadcn/ui project.
- Setting up shadcn/ui in an existing React, Next.js, Vite, or Astro project.
- Theming shadcn/ui with design tokens, dark mode, or multiple themes.
- Troubleshooting generated components, alias resolution, Radix/Base UI
  composition, or Tailwind class merging.
- Reviewing a PR that touches `components.json`, `src/components/ui/*`, or
  theme variables.

## Non-Negotiable Rules

1. **Inspect before init or add.** Read `package.json`, the lockfile, framework
   config, CSS entry, `components.json`, `tsconfig.json` paths, and existing
   `components/ui` files first.
2. **Never blindly overwrite.** The CLI can overwrite existing component files;
   inspect diffs and only use `--overwrite` when the user explicitly approves.
3. **Never run network installs blindly.** Detect the package manager
   (`pnpm`/`npm`/`yarn`/`bun`) and whether dependency installs and network
   access are allowed. If the CLI needs to install packages or the registry is
   unreachable, report the exact command and wait for approval.
4. **Prefer project tokens.** Map semantic tokens (`background`, `foreground`,
   `primary`, `muted`, `border`, `ring`, `destructive`) to existing design
   variables; do not introduce a second palette.
5. **Match the actual stack.** Check Tailwind version (v3 vs v4), React
   version, server/client boundaries, and whether the project uses Radix UI or
   Base UI primitives.
6. **Verify with real commands and rendered UI checks.** Run the project's
   build/typecheck/lint/tests and inspect states plus dark mode with
   `playwright-visual-qa`.

## 1. Detect the Existing Setup

Inspect before running any CLI command:

- `components.json`: `style`, `rsc`, `tsx`, `tailwind` (`config`, `css`,
  `baseColor`, `cssVariables`, `prefix`), `aliases` (`components`, `utils`,
  `ui`, `lib`, `hooks`), `iconLibrary`, `registries`.
- Framework and router (Next.js App/Pages Router, Vite, Astro, etc.),
  TypeScript path aliases, `src/` layout, and package manager.
- CSS entry (`globals.css` / `app.css`): Tailwind import style, CSS variables,
  theme block or config reference.
- Existing `components/ui/*` files, `lib/utils.ts` (`cn`), and any local
  wrappers or variant helpers (`class-variance-authority`).
- If `components.json` is missing, the project is not initialized yet; check
  whether it already has its own component library before layering shadcn/ui.

If the project has a `shadcn` binary installed locally, prefer the project
version over `npx shadcn@latest`. Do not run the CLI if network is restricted
without confirming.

## 2. Initialize Only When Missing

If and only if the project has no shadcn/ui setup and the user wants it:

```bash
npx shadcn@latest init
```

- Prefer the interactive prompts so base color, CSS variables, and aliases are
  explicit; do not pass defaults blindly.
- Confirm flags against the installed CLI version (`npx shadcn@latest init --help`)
  before scripting options.
- Init edits the CSS entry, creates `components.json` and `lib/utils`, and may
  install dependencies. Ask before running when network/dependency changes are
  involved, then inspect the diff.
- If the project already has custom primitives that overlap shadcn/ui, pause
  and propose how to coexist instead of layering duplicate systems.

## 3. Add Components Safely

- Browse before adding when unsure:
  `npx shadcn@latest search`, `npx shadcn@latest view <component>`, or
  `npx shadcn@latest docs <component>`.
- Add one component at a time, starting with the smallest set needed:

```bash
npx shadcn@latest add button
npx shadcn@latest add dialog
```

- Check which files will be created/updated; if any existing file would be
  overwritten, stop and ask. Use `--overwrite` only with explicit approval.
- Read every generated file after the add. Confirm imports use the configured
  aliases, remove unused imports, and adapt classes/variants to project tokens.
- Registries and themes: default `@shadcn` components are safe to add; custom
  registries configured in `components.json` or URLs should only be used when
  trusted and approved. Never fetch and paste untrusted registry code.

## 4. Theme with CSS Variables and Tokens

Standard semantic variables covered by generated components:

- `--background`, `--foreground`, `--card`, `--card-foreground`, `--popover`,
  `--popover-foreground`, `--primary`, `--primary-foreground`, `--secondary`,
  `--secondary-foreground`, `--muted`, `--muted-foreground`, `--accent`,
  `--accent-foreground`, `--destructive`, `--destructive-foreground`,
  `--border`, `--input`, `--ring`, `--radius`, plus `--chart-*` and
  `--sidebar-*` when used.

- **Tailwind v3**: map tokens in `tailwind.config.*` (`theme.extend.colors`
  with `hsl(var(--...))`, `borderRadius` from `--radius`) and define variables
  in `:root` and `.dark` (or the project's theme selector).
- **Tailwind v4**: define variables in `:root`/`.dark` and map them with
  `@theme inline { --color-background: var(--background); ... }`; keep the
  project's dark variant consistent.
- Preserve existing tokens; update both light and dark values together. Use a
  consistent color space (the project's existing hsl/oklch convention). Verify
  contrast to WCAG AA.
- For multiple themes, scope variable overrides to the theme attribute/class
  rather than generating parallel components.
- Never hardcode raw hex values inside components when a semantic token exists.

## 5. Compose Accessible Components

- Build on the provided Radix/Base UI primitives; do not reimplement focus
  management, escape handling, or positioning manually.
- Use `cn()` (`clsx` + `tailwind-merge`) for conditional/overridden classes;
  forward refs and props; keep `asChild`/`render` composition intentional so
  semantics and keyboard handlers survive.
- Forms: connect `<label>`/`FormLabel`, `aria-describedby` errors,
  `aria-invalid`, required markers, disabled/loading states, and submit
  feedback; use the project's form stack (`react-hook-form` + `zod` when it
  already exists).
- Overlays (Dialog, AlertDialog, Sheet, Popover, Dropdown): ensure titles are
  present (or visually hidden for icon-only headers), focus is trapped and
  restored, Escape/outside-click closes as expected, and portals/z-index are
  coherent with app layout.
- Add `"use client"` only in the files that truly need client state/events in
  Next.js App Router; keep server components server-side when possible.
- Motion: preserve data-state animations where appropriate, respect reduced
  motion, prefer transform/opacity. For non-trivial motion, load `animate`,
  `gestures`, or `review-animations`.
- Never render untrusted HTML inside components; pass text through framework
  escaping and validate link targets.

Example composition:

```tsx
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function SaveActions({ busy, className }: { busy: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button variant="ghost" type="button" disabled={busy}>Cancel</Button>
      <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
    </div>
  )
}
```

## 6. Verify

- Run project scripts: typecheck, lint, unit tests, and build.
- Inspect rendered states in the browser: default, hover, active, focus-visible,
  disabled, loading, empty, error, and success; light and dark mode.
- Use `playwright-visual-qa`: mobile/tablet/desktop viewports, keyboard Tab and
  Escape behavior, focus return after dialogs, console/network errors, and
  screenshots. Check accessibility snapshots/axe if available.
- Report files added/changed, tokens introduced, CLI commands run, checks with
  results, and any unresolved issue.

## Troubleshooting

| Symptom | Likely cause | Action |
| --- | --- | --- |
| TS alias cannot resolve `@/components/ui/*` | `tsconfig.json` paths and `components.json` aliases disagree | Align aliases; restart TS server |
| Tailwind classes have no effect | Wrong CSS entry, missing import, or content source not scanned | Check Tailwind version and CSS/config |
| Local component changes disappeared | `add` overwrote an edited file | Restore from git; reapply deliberately; ask before future overwrites |
| Conflicting styles | Duplicate utilities or specificity fights | Use `cn()`/`tailwind-merge`; remove conflicts |
| Dialog renders behind content | Portal/z-index mismatch | Verify portal target and z-index tokens |
| Dark mode incomplete | Missing variable overrides in `.dark` | Define all semantic vars; re-check contrast |
| Server Component error | Client hook/event used in a server file | Split a `"use client"` component |
| CLI install/network failure | Offline or blocked registry | Do not retry blindly; report command and ask |

## Attribution and Guardrails

- shadcn/ui is MIT-licensed; its components build on Radix UI/Base UI. Preserve
  license notices and do not copy proprietary brand assets.
- Never print secrets or commit `.env` values; do not modify unrelated backend
  code or commit unless asked.
- Reply in the user's language.
