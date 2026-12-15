/**
 * OCM desktop toolkit — lightweight fallback desktop automation.
 *
 * Works without extra dependencies on Windows (PowerShell + .NET) and with
 * basic system tools on macOS/Linux. Read-only tools (info, windows,
 * screenshot) are enabled by default; actions that change the desktop require
 * OCM_DESKTOP_CONTROL=1 or plugin option { allowControl: true }.
 *
 * For the full DeepSeek Computer Use experience (app consent, accessibility
 * trees, background window input), prefer the official DeepSeek Harness MCP:
 *   ocm mcp add dsh-cua
 */
import { execFile, execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

const PS_PREFIX = "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; "

export async function runCommand(
  file: string,
  args: string[],
  opts: { env?: Record<string, string>; timeoutMs?: number } = {},
): Promise<{ stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(file, args, {
      env: { ...process.env, ...(opts.env || {}) },
      timeout: opts.timeoutMs ?? 15_000,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    })
    return { stdout: String(stdout), stderr: String(stderr) }
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string; killed?: boolean }
    if (err.code === "ENOENT") throw new Error(`Command not found: ${file}`)
    if (err.killed) throw new Error(`Command timed out: ${file}`)
    const detail = (err.stderr || err.stdout || err.message || "").toString().trim().slice(0, 400)
    throw new Error(`${file} failed: ${detail}`)
  }
}

export async function runPowerShell(script: string, env: Record<string, string> = {}, timeoutMs = 15_000): Promise<string> {
  const exe = process.env.OCM_POWERSHELL || (process.platform === "win32" ? "powershell.exe" : "pwsh")
  const res = await runCommand(exe, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", PS_PREFIX + script], {
    env,
    timeoutMs,
  })
  return res.stdout.trim()
}

// ---------------------------------------------------------------------------
// Pure validators / parsers (tested)
// ---------------------------------------------------------------------------

export function validateCoord(value: unknown, name: string): number {
  const n = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new Error(`${name} must be an integer`)
  if (n < 0 || n > 100_000) throw new Error(`${name} must be between 0 and 100000`)
  return n
}

export function normalizeScrollDelta(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(n)) throw new Error("deltaY must be a number")
  if (Math.abs(n) > 120_000) throw new Error("deltaY is too large")
  const rounded = Math.round(n / 120) * 120
  return rounded === 0 ? (n >= 0 ? 120 : -120) : rounded
}

export function validateButton(value: unknown): "left" | "right" | "middle" {
  const v = String(value ?? "left").toLowerCase()
  if (v === "left" || v === "right" || v === "middle") return v
  throw new Error(`Unsupported button "${value}". Use left, right or middle.`)
}

const NAMED_KEYS: Record<string, string> = {
  enter: "{ENTER}",
  return: "{ENTER}",
  tab: "{TAB}",
  esc: "{ESC}",
  escape: "{ESC}",
  space: " ",
  backspace: "{BACKSPACE}",
  delete: "{DELETE}",
  del: "{DELETE}",
  insert: "{INSERT}",
  ins: "{INSERT}",
  home: "{HOME}",
  end: "{END}",
  pageup: "{PGUP}",
  pgup: "{PGUP}",
  pagedown: "{PGDN}",
  pgdn: "{PGDN}",
  up: "{UP}",
  down: "{DOWN}",
  left: "{LEFT}",
  right: "{RIGHT}",
  printscreen: "{PRTSC}",
  pause: "{PAUSE}",
  capslock: "{CAPSLOCK}",
  f1: "{F1}",
  f2: "{F2}",
  f3: "{F3}",
  f4: "{F4}",
  f5: "{F5}",
  f6: "{F6}",
  f7: "{F7}",
  f8: "{F8}",
  f9: "{F9}",
  f10: "{F10}",
  f11: "{F11}",
  f12: "{F12}",
}

/**
 * Convert a combo like "ctrl+shift+s", "alt+tab", "enter" into a Windows
 * SendKeys sequence ("^+s", "%{TAB}", "{ENTER}"). Windows key combos are not
 * supported by SendKeys and are rejected.
 */
export function parseKeyCombo(combo: string): { sendKeys: string; keys: string[] } {
  const raw = combo.trim()
  if (!raw) throw new Error("Key combo is empty")
  const parts = raw.split("+").map((p) => p.trim().toLowerCase()).filter(Boolean)
  if (parts.length === 0) throw new Error("Key combo is empty")
  const main = parts.pop() as string
  if (parts.length > 3) throw new Error("Too many modifiers in key combo")
  let prefix = ""
  for (const mod of parts) {
    if (mod === "ctrl" || mod === "control") prefix += "^"
    else if (mod === "alt") prefix += "%"
    else if (mod === "shift") prefix += "+"
    else if (mod === "win" || mod === "meta" || mod === "cmd" || mod === "super") {
      throw new Error("Windows/meta key combos are not supported by the SendKeys fallback; use the dsh-cua MCP for OS-level shortcuts")
    } else {
      throw new Error(`Unknown modifier "${mod}". Use ctrl, alt or shift.`)
    }
  }
  let token: string
  if (/^[a-z0-9]$/.test(main)) token = main
  else if (main.length === 1 && "[;',./`-=\\]".includes(main)) token = main
  else if (NAMED_KEYS[main]) token = NAMED_KEYS[main]
  else throw new Error(`Unsupported key "${main}". Examples: enter, tab, esc, up, f5, ctrl+c, alt+tab.`)
  return { sendKeys: `${prefix}${token}`, keys: [...parts, main] }
}

export function validateOpenTarget(target: string): { ok: boolean; reason?: string } {
  const t = target.trim()
  if (!t) return { ok: false, reason: "Target is empty" }
  if (t.length > 2048) return { ok: false, reason: "Target is too long" }
  if (/^https?:\/\/[^\s]+$/i.test(t)) return { ok: true }
  if (/^mailto:[^\s]+$/i.test(t)) return { ok: true }
  if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[a-z]:[\\/]/i.test(t)) {
    return { ok: false, reason: "Only http(s), mailto, existing local paths or simple app names are allowed" }
  }
  if (fs.existsSync(t)) return { ok: true }
  if (/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,120}$/.test(t)) return { ok: true }
  return { ok: false, reason: "Target must be an http(s)/mailto URL, an existing path, or a simple application name" }
}

export function encodeB64(text: string): string {
  return Buffer.from(text, "utf8").toString("base64")
}

// ---------------------------------------------------------------------------
// Desktop operations
// ---------------------------------------------------------------------------

export interface DesktopInfo {
  platform: string
  arch: string
  release: string
  screens: Array<{ device?: string; width: number; height: number; primary?: boolean }>
  foregroundWindow: string | null
  notes: string[]
}

export async function getDesktopInfo(): Promise<DesktopInfo> {
  const base: DesktopInfo = {
    platform: process.platform,
    arch: process.arch,
    release: os.release(),
    screens: [],
    foregroundWindow: null,
    notes: [],
  }
  if (process.platform === "win32") {
    try {
      const script = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class OcmFg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  public static string Title() { var sb = new StringBuilder(512); GetWindowText(GetForegroundWindow(), sb, 512); return sb.ToString(); }
}
"@
$screens = @([System.Windows.Forms.Screen]::AllScreens | ForEach-Object { @{ device = $_.DeviceName; width = $_.Bounds.Width; height = $_.Bounds.Height; primary = $_.Primary } })
$fg = [OcmFg]::Title()
@{ screens = $screens; foregroundWindow = $fg; session = [Environment]::UserInteractive } | ConvertTo-Json -Depth 4 -Compress
`
      const out = await runPowerShell(script)
      const data = JSON.parse(out)
      base.screens = Array.isArray(data.screens) ? data.screens : data.screens ? [data.screens] : []
      base.foregroundWindow = data.foregroundWindow || null
      if (data.session === false) base.notes.push("No interactive desktop session detected.")
    } catch (error) {
      base.notes.push(`Windows desktop info failed: ${(error as Error).message}`)
    }
  } else if (process.platform === "darwin") {
    base.notes.push("macOS fallback needs Screen Recording/Accessibility permissions for screenshots and input.")
    try {
      const res = await runCommand("osascript", ["-e", 'tell application "System Events" to get name of first process whose frontmost is true'])
      base.foregroundWindow = res.stdout.trim() || null
    } catch {
      base.notes.push("Could not read the foreground app via osascript.")
    }
  } else {
    base.notes.push("Linux fallback uses xdotool/scrot/grim/xclip when installed; a running X11/Wayland session is required.")
    try {
      const geom = await runCommand("xdotool", ["getdisplaygeometry"])
      const [w, h] = geom.stdout.trim().split(/\s+/).map(Number)
      if (w && h) base.screens = [{ width: w, height: h, primary: true }]
    } catch {
      base.notes.push("xdotool not available for display geometry.")
    }
  }
  return base
}

export interface WindowInfo {
  id: number
  process: string
  title: string
}

export async function listWindows(): Promise<WindowInfo[]> {
  if (process.platform === "win32") {
    const script = `
$items = @(Get-Process | Where-Object { $_.MainWindowTitle } | Sort-Object ProcessName | ForEach-Object { @{ id = $_.Id; process = $_.ProcessName; title = $_.MainWindowTitle } })
ConvertTo-Json -InputObject $items -Depth 3 -Compress
`
    const out = await runPowerShell(script)
    if (!out) return []
    const parsed = JSON.parse(out)
    return (Array.isArray(parsed) ? parsed : [parsed]).map((w: any) => ({
      id: Number(w.id),
      process: String(w.process || ""),
      title: String(w.title || ""),
    }))
  }
  if (process.platform === "darwin") {
    const script = `tell application "System Events" to get {name, title of front window} of (every process whose visible is true)`
    try {
      const res = await runCommand("osascript", ["-e", script])
      return res.stdout
        .trim()
        .split(", ")
        .filter(Boolean)
        .map((title, index) => ({ id: index + 1, process: "", title }))
    } catch {
      return []
    }
  }
  try {
    const res = await runCommand("wmctrl", ["-l", "-p"])
    return res.stdout
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const parts = line.trim().split(/\s+/)
        const pid = Number(parts[2]) || 0
        const title = parts.slice(4).join(" ")
        return { id: pid || Number(parts[0]) || 0, process: "", title }
      })
  } catch {
    try {
      const res = await runCommand("xdotool", ["search", "--onlyvisible", "--name", ""])
      return res.stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .map((id) => ({ id: Number(id) || 0, process: "", title: "" }))
    } catch {
      return []
    }
  }
}

export interface ScreenshotResult {
  path: string
  width: number
  height: number
  bytes: number
}

export async function takeScreenshot(outputPath: string): Promise<ScreenshotResult> {
  const target = path.resolve(outputPath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  if (process.platform === "win32") {
    const script = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$b = [System.Windows.Forms.SystemInformation]::VirtualScreen
$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
$bmp.Save($env:OCM_SHOT_PATH, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output "OK"
`
    await runPowerShell(script, { OCM_SHOT_PATH: target }, 20_000)
  } else if (process.platform === "darwin") {
    await runCommand("screencapture", ["-x", target], { timeoutMs: 20_000 })
  } else {
    let done = false
    for (const attempt of [
      { file: "grim", args: [target] },
      { file: "scrot", args: ["-o", target] },
      { file: "import", args: ["-window", "root", target] },
    ]) {
      try {
        await runCommand(attempt.file, attempt.args, { timeoutMs: 20_000 })
        done = true
        break
      } catch (error) {
        const message = (error as Error).message
        if (!message.includes("not found")) continue
      }
    }
    if (!done) throw new Error("No screenshot tool found. Install grim, scrot or ImageMagick import.")
  }
  const buf = fs.readFileSync(target)
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") throw new Error("Screenshot file is not a valid PNG")
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  return { path: target, width, height, bytes: buf.length }
}

export async function openTarget(target: string): Promise<string> {
  const check = validateOpenTarget(target)
  if (!check.ok) throw new Error(check.reason || "Invalid target")
  if (process.platform === "win32") {
    await runPowerShell("Start-Process -FilePath $env:OCM_TARGET", { OCM_TARGET: target })
  } else if (process.platform === "darwin") {
    await runCommand("open", [target])
  } else {
    await runCommand("xdg-open", [target])
  }
  return `Opened: ${target}`
}

export async function getClipboard(): Promise<string> {
  let text = ""
  if (process.platform === "win32") {
    const out = await runPowerShell("[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-Clipboard -Raw")
    text = out
  } else if (process.platform === "darwin") {
    text = (await runCommand("pbpaste", [])).stdout
  } else {
    text = (await runCommand("xclip", ["-selection", "clipboard", "-o"])).stdout
  }
  return text.slice(0, 16_000)
}

export async function setClipboard(text: string): Promise<number> {
  if (text.length > 16_000) throw new Error("Clipboard text is limited to 16000 characters")
  if (process.platform === "win32") {
    const script = `$t = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:OCM_CLIP_B64)); Set-Clipboard -Value $t; Write-Output "OK"`
    await runPowerShell(script, { OCM_CLIP_B64: encodeB64(text) })
  } else if (process.platform === "darwin") {
    execFileSync("pbcopy", [], { input: text, encoding: "utf8" })
  } else {
    execFileSync("xclip", ["-selection", "clipboard", "-i"], { input: text, encoding: "utf8" })
  }
  return text.length
}

export async function click(
  x: number,
  y: number,
  button: "left" | "right" | "middle" = "left",
  double = false,
): Promise<void> {
  const cx = validateCoord(x, "x")
  const cy = validateCoord(y, "y")
  const btn = validateButton(button)
  if (process.platform === "win32") {
    const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class OcmMouse {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, UIntPtr dwExtraInfo);
}
"@
$down = 0x0002; $up = 0x0004
if ($env:OCM_BUTTON -eq 'right') { $down = 0x0008; $up = 0x0010 }
elseif ($env:OCM_BUTTON -eq 'middle') { $down = 0x0020; $up = 0x0040 }
[OcmMouse]::SetCursorPos([int]$env:OCM_X, [int]$env:OCM_Y) | Out-Null
Start-Sleep -Milliseconds 30
$clicks = if ($env:OCM_DOUBLE -eq '1') { 2 } else { 1 }
for ($i = 0; $i -lt $clicks; $i++) {
  [OcmMouse]::mouse_event($down, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 35
  [OcmMouse]::mouse_event($up, 0, 0, 0, [UIntPtr]::Zero)
  if ($i -lt ($clicks - 1)) { Start-Sleep -Milliseconds 70 }
}
`
    await runPowerShell(script, { OCM_X: String(cx), OCM_Y: String(cy), OCM_BUTTON: btn, OCM_DOUBLE: double ? "1" : "0" })
    return
  }
  if (process.platform === "darwin") {
    try {
      await runCommand("cliclick", [double ? `dc:${cx},${cy}` : `c:${cx},${cy}`])
      return
    } catch (error) {
      throw new Error(`macOS click requires cliclick (brew install cliclick): ${(error as Error).message}`)
    }
  }
  const args = ["mousemove", String(cx), String(cy), "click", "--repeat", double ? "2" : "1", btn === "left" ? "1" : btn === "right" ? "3" : "2"]
  await runCommand("xdotool", args)
}

export async function move(x: number, y: number): Promise<void> {
  const cx = validateCoord(x, "x")
  const cy = validateCoord(y, "y")
  if (process.platform === "win32") {
    const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class OcmMove { [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y); }
"@
[OcmMove]::SetCursorPos([int]$env:OCM_X, [int]$env:OCM_Y) | Out-Null
`
    await runPowerShell(script, { OCM_X: String(cx), OCM_Y: String(cy) })
  } else if (process.platform === "darwin") {
    await runCommand("cliclick", [`m:${cx},${cy}`])
  } else {
    await runCommand("xdotool", ["mousemove", String(cx), String(cy)])
  }
}

export async function scroll(deltaY: number, x?: number, y?: number): Promise<void> {
  const delta = normalizeScrollDelta(deltaY)
  if (process.platform === "win32") {
    const env: Record<string, string> = { OCM_DELTA: String(delta) }
    let movePrefix = ""
    if (x !== undefined || y !== undefined) {
      env.OCM_X = String(validateCoord(x ?? 0, "x"))
      env.OCM_Y = String(validateCoord(y ?? 0, "y"))
      movePrefix = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class OcmMove { [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y); }
"@
[OcmMove]::SetCursorPos([int]$env:OCM_X, [int]$env:OCM_Y) | Out-Null
`
    }
    const script = `${movePrefix}
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class OcmWheel { [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, UIntPtr dwExtraInfo); }
"@
[OcmWheel]::mouse_event(0x0800, 0, 0, [int]$env:OCM_DELTA, [UIntPtr]::Zero)
`
    await runPowerShell(script, env)
  } else if (process.platform === "darwin") {
    const clicks = Math.round(delta / 120)
    const args = ["-e", `tell application "System Events" to scroll ${clicks > 0 ? "down" : "up"} ${Math.abs(clicks)}`]
    await runCommand("osascript", args)
  } else {
    const button = delta > 0 ? "5" : "4"
    const times = Math.max(1, Math.round(Math.abs(delta) / 120))
    await runCommand("xdotool", ["click", "--repeat", String(times), "--delay", "40", button])
  }
}

export async function typeText(text: string): Promise<{ length: number; note: string }> {
  if (!text) throw new Error("Text is empty")
  if (text.length > 16_000) throw new Error("Text is limited to 16000 characters")
  if (process.platform === "win32") {
    const script = `
Add-Type -AssemblyName System.Windows.Forms
$t = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:OCM_TEXT_B64))
Set-Clipboard -Value $t
Start-Sleep -Milliseconds 120
[System.Windows.Forms.SendKeys]::SendWait('^v')
`
    await runPowerShell(script, { OCM_TEXT_B64: encodeB64(text) }, 20_000)
    return { length: text.length, note: "Pasted via clipboard (previous clipboard content was replaced)." }
  }
  if (process.platform === "darwin") {
    execFileSync("pbcopy", [], { input: text, encoding: "utf8" })
    await runCommand("osascript", ["-e", 'tell application "System Events" to keystroke "v" using command down'])
    return { length: text.length, note: "Pasted via clipboard (previous clipboard content was replaced)." }
  }
  await runCommand("xdotool", ["type", "--delay", "12", "--", text], { timeoutMs: 30_000 })
  return { length: text.length, note: "Typed with xdotool." }
}

export async function pressKey(combo: string): Promise<{ sendKeys: string }> {
  const parsed = parseKeyCombo(combo)
  if (process.platform === "win32") {
    const script = `
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.SendKeys]::SendWait($env:OCM_SENDKEYS)
`
    await runPowerShell(script, { OCM_SENDKEYS: parsed.sendKeys })
    return { sendKeys: parsed.sendKeys }
  }
  if (process.platform === "darwin") {
    const keys = parsed.keys
    const main = keys[keys.length - 1]
    const mods = keys.slice(0, -1)
    const using: string[] = []
    if (mods.includes("ctrl") || mods.includes("control")) using.push("control down")
    if (mods.includes("alt")) using.push("option down")
    if (mods.includes("shift")) using.push("shift down")
    const keyCode = main.length === 1 ? main : ({ enter: "return", tab: "tab", esc: "escape", space: "space" } as Record<string, string>)[main] || main
    const script = `tell application "System Events" to keystroke ${JSON.stringify(keyCode)} using {${using.join(", ")}}`
    await runCommand("osascript", ["-e", script])
    return { sendKeys: parsed.sendKeys }
  }
  const xdotoolKey = parsed.keys.map((k) => (k === "ctrl" || k === "control" ? "ctrl" : k === "alt" ? "alt" : k === "shift" ? "shift" : k === "esc" ? "Escape" : k === "enter" ? "Return" : k)).join("+")
  await runCommand("xdotool", ["key", "--clearmodifiers", xdotoolKey])
  return { sendKeys: parsed.sendKeys }
}

export async function focusWindow(title: string): Promise<string> {
  const t = title.trim()
  if (!t) throw new Error("Window title is empty")
  if (process.platform === "win32") {
    const script = `
$p = Get-Process | Where-Object { $_.MainWindowTitle -like ("*" + $env:OCM_TITLE + "*") } | Select-Object -First 1
if (-not $p) { Write-Output "NOT_FOUND"; exit 0 }
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class OcmWin {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
"@
[OcmWin]::ShowWindow($p.MainWindowHandle, 9) | Out-Null
[OcmWin]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
Write-Output ("FOCUSED " + $p.ProcessName + " | " + $p.MainWindowTitle)
`
    const out = await runPowerShell(script, { OCM_TITLE: t })
    if (out === "NOT_FOUND") throw new Error(`No window title matched "${t}"`)
    return out
  }
  if (process.platform === "darwin") {
    const script = `tell application ${JSON.stringify(t)} to activate`
    await runCommand("osascript", ["-e", script])
    return `FOCUSED ${t}`
  }
  await runCommand("wmctrl", ["-a", t])
  return `FOCUSED ${t}`
}
