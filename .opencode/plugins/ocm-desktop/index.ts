/**
 * OCM desktop plugin — lightweight computer-use fallback for OpenCode.
 *
 * Read-only tools (info, windows, screenshot) work out of the box.
 * Tools that affect the desktop (open, clipboard, click, move, scroll, type,
 * key, focus) require `OCM_DESKTOP_CONTROL=1` in the OpenCode server
 * environment or plugin option `{ allowControl: true }`.
 *
 * For DeepSeek V4.1-Flash-1214 native Computer Use, also configure the official
 * DeepSeek Harness MCP: `ocm mcp add dsh-cua`.
 */
import path from "node:path"
import { Plugin } from "@opencode/plugin"
import {
  click,
  focusWindow,
  getClipboard,
  getDesktopInfo,
  listWindows,
  move,
  normalizeScrollDelta,
  openTarget,
  pressKey,
  scroll,
  setClipboard,
  takeScreenshot,
  typeText,
  validateButton,
  validateCoord,
} from "./lib.ts"

export default Plugin.define({
  id: "ocm.desktop",
  async setup(ctx) {
    const cwd = ctx.location.directory
    const controlEnabled = ctx.options?.allowControl === true || process.env.OCM_DESKTOP_CONTROL === "1"
    const requireControl = () => {
      if (!controlEnabled) {
        throw new Error(
          "Desktop control is disabled for safety. Start OpenCode with OCM_DESKTOP_CONTROL=1 or configure the plugin option { allowControl: true } to enable click/type/key/clipboard/open actions.",
        )
      }
    }

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "ocm_desktop_info",
        description: "Read-only: desktop platform, screen geometry, foreground window title and session notes.",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          const info = await getDesktopInfo()
          return { content: JSON.stringify(info, null, 2) }
        },
      })

      editor.add({
        name: "ocm_desktop_windows",
        description: "Read-only: list visible top-level windows with process name/id and title.",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          const windows = await listWindows()
          if (windows.length === 0) return { content: "No visible windows found (or window enumeration is unavailable on this platform)." }
          return {
            content: windows.map((w, i) => `${i + 1}. ${w.process ? `[${w.process}] ` : ""}${w.title}${w.id ? ` (id ${w.id})` : ""}`).join("\n"),
          }
        },
      })

      editor.add({
        name: "ocm_desktop_screenshot",
        description:
          "Read-only: capture the screen to a PNG file and return its path. Use the read tool on the saved path to view the image (vision).",
        input: {
          type: "object",
          properties: {
            path: { type: "string", description: "Optional output PNG path relative to the project (default .ocm/screenshots/latest.png)." },
          },
          additionalProperties: false,
        },
        async execute(input) {
          const requested = (input as { path?: string } | undefined)?.path
          const defaultPath = path.join(cwd, ".ocm", "screenshots", "latest.png")
          let target = defaultPath
          if (requested) {
            const candidate = path.resolve(cwd, requested)
            const rel = path.relative(path.resolve(cwd), candidate)
            if (rel.startsWith("..") || path.isAbsolute(rel)) {
              return { content: "Screenshot path must stay inside the project directory." }
            }
            target = candidate.endsWith(".png") ? candidate : `${candidate}.png`
          }
          try {
            const shot = await takeScreenshot(target)
            return {
              content: `Screenshot saved: ${shot.path}\nSize: ${shot.width}x${shot.height} (${shot.bytes} bytes)\nNext: use the read tool on this path to view the image before deciding the next action.`,
            }
          } catch (error) {
            return { content: `Screenshot failed: ${(error as Error).message}` }
          }
        },
      })

      editor.add({
        name: "ocm_desktop_open",
        description: "Control: open a URL, mailto link, existing file/folder path, or simple application name on the desktop.",
        input: {
          type: "object",
          properties: { target: { type: "string", description: "http(s)/mailto URL, existing path, or app name (e.g. notepad)." } },
          required: ["target"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const target = (input as { target?: string } | undefined)?.target
          if (!target) return { content: "Missing required `target` argument." }
          return { content: await openTarget(target) }
        },
      })

      editor.add({
        name: "ocm_desktop_clipboard_get",
        description: "Control: read the desktop clipboard (up to 16000 characters). May contain sensitive data — do not echo secrets.",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          requireControl()
          const text = await getClipboard()
          return { content: text.length ? text : "(clipboard is empty)" }
        },
      })

      editor.add({
        name: "ocm_desktop_clipboard_set",
        description: "Control: replace the desktop clipboard with the given text (up to 16000 characters).",
        input: {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const text = (input as { text?: string } | undefined)?.text ?? ""
          const length = await setClipboard(text)
          return { content: `Clipboard updated (${length} characters).` }
        },
      })

      editor.add({
        name: "ocm_desktop_click",
        description: "Control: click at screen coordinates (pixels). button: left (default), right or middle; double: true for double-click.",
        input: {
          type: "object",
          properties: {
            x: { type: "integer", minimum: 0, maximum: 100000 },
            y: { type: "integer", minimum: 0, maximum: 100000 },
            button: { type: "string", enum: ["left", "right", "middle"] },
            double: { type: "boolean" },
          },
          required: ["x", "y"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const args = input as { x: number; y: number; button?: string; double?: boolean }
          await click(validateCoord(args.x, "x"), validateCoord(args.y, "y"), validateButton(args.button), Boolean(args.double))
          return { content: `Clicked ${args.button || "left"} at (${args.x}, ${args.y})${args.double ? " (double)" : ""}.` }
        },
      })

      editor.add({
        name: "ocm_desktop_move",
        description: "Control: move the mouse pointer to screen coordinates (pixels).",
        input: {
          type: "object",
          properties: {
            x: { type: "integer", minimum: 0, maximum: 100000 },
            y: { type: "integer", minimum: 0, maximum: 100000 },
          },
          required: ["x", "y"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const args = input as { x: number; y: number }
          await move(validateCoord(args.x, "x"), validateCoord(args.y, "y"))
          return { content: `Moved pointer to (${args.x}, ${args.y}).` }
        },
      })

      editor.add({
        name: "ocm_desktop_scroll",
        description: "Control: scroll at the optional (x, y) position. deltaY > 0 scrolls down, < 0 scrolls up (rounded to 120-unit notches).",
        input: {
          type: "object",
          properties: {
            deltaY: { type: "number" },
            x: { type: "integer", minimum: 0, maximum: 100000 },
            y: { type: "integer", minimum: 0, maximum: 100000 },
          },
          required: ["deltaY"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const args = input as { deltaY: number; x?: number; y?: number }
          const delta = normalizeScrollDelta(args.deltaY)
          await scroll(delta, args.x, args.y)
          return { content: `Scrolled ${delta > 0 ? "down" : "up"} (${delta}).` }
        },
      })

      editor.add({
        name: "ocm_desktop_type",
        description:
          "Control: type/paste text into the currently focused field (uses clipboard paste on Windows/macOS, xdotool on Linux; max 16000 chars).",
        input: {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const text = (input as { text?: string } | undefined)?.text ?? ""
          const res = await typeText(text)
          return { content: `Typed ${res.length} characters. ${res.note}` }
        },
      })

      editor.add({
        name: "ocm_desktop_key",
        description: "Control: press a key or combo, e.g. enter, tab, esc, ctrl+c, alt+tab, ctrl+shift+s, f5. (Windows/meta key combos need dsh-cua MCP).",
        input: {
          type: "object",
          properties: { combo: { type: "string" } },
          required: ["combo"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const combo = (input as { combo?: string } | undefined)?.combo
          if (!combo) return { content: "Missing required `combo` argument." }
          try {
            const res = await pressKey(combo)
            return { content: `Pressed ${combo} (${res.sendKeys}).` }
          } catch (error) {
            return { content: `Key press failed: ${(error as Error).message}` }
          }
        },
      })

      editor.add({
        name: "ocm_desktop_focus",
        description: "Control: bring the first window whose title contains the given text to the foreground.",
        input: {
          type: "object",
          properties: { title: { type: "string", description: "Substring of the window title or app name." } },
          required: ["title"],
          additionalProperties: false,
        },
        async execute(input) {
          requireControl()
          const title = (input as { title?: string } | undefined)?.title
          if (!title) return { content: "Missing required `title` argument." }
          try {
            return { content: await focusWindow(title) }
          } catch (error) {
            return { content: `Focus failed: ${(error as Error).message}` }
          }
        },
      })
    })
  },
})
