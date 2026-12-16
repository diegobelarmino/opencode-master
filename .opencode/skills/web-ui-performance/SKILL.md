---
name: web-ui-performance
description: Web UI performance workflow focused on Core Web Vitals including LCP, INP, and CLS, with practical guidance for fonts, images, JavaScript splitting, hydration, rendering, animation off the main thread, caching, DevTools and Lighthouse measurement, and regression budgets.
---

# Web UI Performance

Use this skill when building or reviewing web pages that must feel fast, especially content-heavy pages, dashboards, marketing pages, and forms. Measure first, fix the largest
bottleneck, then verify with the same measurement.

## Core Web Vitals targets

- **LCP (Largest Contentful Paint):** aim for 2.5s or less at the 75th percentile. Usually the hero image, video poster, or large text block.
- **INP (Interaction to Next Paint):** aim for 200ms or less at the 75th percentile. Long tasks, heavy event handlers, and blocking renders are common causes.
- **CLS (Cumulative Layout Shift):** aim for 0.1 or less. Reserve space for media, ads, embeds, banners, and late-loading fonts.
- Treat lab scores as directional; use field data when available.

## Measuring

- Use Chrome DevTools Performance for long tasks, main-thread work, style and layout recalculation, and paint.
- Use Lighthouse in an isolated browser profile; run both mobile and desktop presets. Note that scores vary and are not a substitute for traces.
- Use the Performance panel and Web Vitals extension/API to inspect LCP element, layout shift sources, and slow interactions.
- For INP debugging, record interactions and check event handler time, React or framework render time, forced reflow, and network waterfall.
- Throttle CPU (for example 4x) and network to approximate mid-range mobile devices.
- Save evidence: trace summary, metric values before/after, and what changed.

## Images and media

- Serve modern formats when the pipeline supports them; provide fallbacks if needed for the project's browser baseline.
- Always provide intrinsic `width` and `height` or a CSS `aspect-ratio` so the browser reserves space before loading.
- Identify the LCP image and load it eagerly with high fetch priority. Do not lazy-load above-the-fold hero media.
- Lazy-load below-the-fold images and iframes (`loading="lazy"`), but avoid lazy-loading everything blindly.
- Use responsive `srcset`/`sizes`; do not download a 2000px image for a 360px slot.
- Use CSS backgrounds carefully: background images are less discoverable by the preload scanner. Use `<img>` or `<picture>` for meaningful content.
- For video: use `preload="none"` or `metadata` unless autoplay is essential, set dimensions/poster, and keep critical controls accessible.

## Fonts

- Prefer system fonts if the brand allows; otherwise self-host or use reliable delivery with caching.
- Use `font-display: swap` or `optional` based on brand tolerance; avoid invisible text during load.
- Preload only the critical regular/bold files actually used above the fold. Do not preload every weight and variant.
- Subset fonts to needed character sets when the build supports it; use variable fonts instead of many static weights.
- Match fallback metrics with `size-adjust`, `ascent-override`, and `descent-override` to reduce font-swap layout shift.
- Load only weights/styles used in the rendered page; remove unused imports.

## JavaScript and framework cost

- Inspect bundle output and network panels before optimizing blindly. Find the largest route chunks and third-party scripts.
- Route-split pages and lazy-load heavy widgets, charts, editors, and modals that are not needed on initial render. Use dynamic `import()` with a sensible loading state and error
  boundary.
- Avoid adding large libraries for small interactions; check existing project primitives first.
- Defer non-critical third-party scripts, load them after interactive content where possible, and audit tag managers/analytics for duplicates.
- Keep client components/client islands as small and leaf-level as the framework allows. Do not mark entire pages client-side without need.
- Avoid shipping data or server-only secrets to the client; trim oversized props and serialized payloads.

## Hydration and server rendering

- Hydrate minimal interactive boundaries; keep static content server-rendered where the framework supports it.
- Avoid mismatched server/client markup (timestamps, `Math.random()`, locale differences); mismatch can cause re-renders and layout shifts.
- Do not gate above-the-fold content behind client-only effects or loading spinners if it can be rendered initially.
- Watch for duplicate data fetching between server and client; pass initial data down and revalidate intentionally.

## Rendering, layout, and paint

- Avoid unnecessary client renders: split large components, memoize only measured hot spots, and avoid creating new objects/arrays in render props.
- Batch DOM reads and writes; avoid layout thrashing inside loops and event handlers.
- Use CSS containment (`contain: layout paint` or `content-visibility: auto`) for long lists/sections when profiling shows benefit; test side effects.
- Avoid deeply nested selectors and huge global stylesheets that slow style recalculation; scope component styles.
- Keep sticky headers and complex shadows/blur/backdrop filters limited; they can be expensive on scroll and paint.
- Virtualize very long lists/tables when DOM size is the bottleneck, while preserving accessibility and findability.

## Animations and interactions

- Prefer transform/opacity animations; CSS animations and WAAPI can run off the main thread when properties are composited.
- Avoid main-thread JavaScript animation loops for continuous effects; use CSS/WAAPI or a proven library.
- Never synchronously block input handlers with heavy work; break work into chunks, use `requestIdleCallback`/scheduler cautiously, and give immediate visual feedback.
- Keep drag/scroll interactions smooth: use pointer events with transforms and avoid synchronous layout reads in scroll handlers. Use passive listeners where appropriate.

## Data fetching and caching

- Cache static assets with hashed filenames and long cache lifetimes; set appropriate cache headers for HTML/API responses.
- Preconnect to critical third-party origins only when measured helpful.
- Avoid waterfalls: fetch independent data in parallel, prefetch likely next routes, and use streaming/suspense boundaries where supported.
- Show stable skeletons that match final layout to avoid shift; do not flash spinners for instant content.
- Compress text responses (Brotli/gzip) and enable image compression at build or CDN if project infrastructure allows.

## Budgets and regression checks

- Set pragmatic budgets with the project: for example initial JS per route, image weight, LCP metric, CLS, and font files.
- Add Lighthouse CI or a script if the project already has CI tooling and the task asks for it; do not add dependencies or workflow files without approval.
- Compare before/after on the same machine, viewport, and throttling settings.
- Keep an eye on bundle analyzer output when adding libraries.

## Checklist

- [ ] LCP element identified and loaded eagerly with dimensions and priority
- [ ] Images responsive, sized, modern where supported, lazy below the fold
- [ ] Fonts limited, displayed without blocking text, fallback metrics matched
- [ ] JS split/lazy-loaded for non-critical heavy UI; third parties audited
- [ ] Hydration/client boundaries minimal and mismatch-free
- [ ] Interactions fast, long tasks reduced, handlers not blocking main thread
- [ ] Animations composite-friendly and not running expensive JS loops
- [ ] Caching/data fetching avoid waterfalls and duplicate work
- [ ] CLS sources reserved or removed; skeletons match final layout
- [ ] Before/after measurements and commands recorded as evidence

