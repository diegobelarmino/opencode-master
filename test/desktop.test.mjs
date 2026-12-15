import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  getDesktopInfo,
  listWindows,
  normalizeScrollDelta,
  parseKeyCombo,
  takeScreenshot,
  validateButton,
  validateCoord,
  validateOpenTarget,
} from "../.opencode/plugins/ocm-desktop/lib.ts"

test("desktop validators reject bad coordinates, buttons and scroll values", () => {
  assert.equal(validateCoord(10, "x"), 10)
  assert.equal(validateCoord(0, "y"), 0)
  assert.throws(() => validateCoord(-1, "x"), /between/)
  assert.throws(() => validateCoord(100001, "x"), /between/)
  assert.throws(() => validateCoord(1.5, "x"), /integer/)
  assert.throws(() => validateCoord("abc", "x"), /integer/)

  assert.equal(validateButton(undefined), "left")
  assert.equal(validateButton("right"), "right")
  assert.equal(validateButton("middle"), "middle")
  assert.throws(() => validateButton("extra"), /Unsupported button/)

  assert.equal(normalizeScrollDelta(120), 120)
  assert.equal(normalizeScrollDelta(130), 120)
  assert.equal(normalizeScrollDelta(-50), -120)
  assert.equal(normalizeScrollDelta(0), 120)
  assert.throws(() => normalizeScrollDelta("x"), /number/)
  assert.throws(() => normalizeScrollDelta(999999), /too large/)
})

test("key combo parser converts to SendKeys safely", () => {
  assert.equal(parseKeyCombo("enter").sendKeys, "{ENTER}")
  assert.equal(parseKeyCombo("ctrl+c").sendKeys, "^c")
  assert.equal(parseKeyCombo("ctrl+shift+s").sendKeys, "^+s")
  assert.equal(parseKeyCombo("alt+tab").sendKeys, "%{TAB}")
  assert.equal(parseKeyCombo("shift+up").sendKeys, "+{UP}")
  assert.equal(parseKeyCombo("f5").sendKeys, "{F5}")
  assert.deepEqual(parseKeyCombo("ctrl+alt+delete").keys, ["ctrl", "alt", "delete"])
  assert.throws(() => parseKeyCombo(""), /empty/)
  assert.throws(() => parseKeyCombo("win+r"), /not supported/i)
  assert.throws(() => parseKeyCombo("hyper+c"), /Unknown modifier/)
  assert.throws(() => parseKeyCombo("ctrl+notakey"), /Unsupported key/)
})

test("open target validation restricts schemes", () => {
  assert.equal(validateOpenTarget("https://example.com").ok, true)
  assert.equal(validateOpenTarget("http://localhost:3000").ok, true)
  assert.equal(validateOpenTarget("mailto:user@example.com").ok, true)
  assert.equal(validateOpenTarget("notepad").ok, true)
  assert.equal(validateOpenTarget("file:///C:/Windows/System32/cmd.exe").ok, false)
  assert.equal(validateOpenTarget("javascript:alert(1)").ok, false)
  assert.equal(validateOpenTarget("cmd /c del *").ok, false)
  assert.equal(validateOpenTarget("").ok, false)
})

test(
  "Windows desktop info, windows and screenshot work",
  { skip: process.platform !== "win32" },
  async (t) => {
    const info = await getDesktopInfo()
    assert.equal(info.platform, "win32")
    assert.ok(Array.isArray(info.screens))
    assert.ok(info.screens.length >= 1, "expected at least one screen")
    assert.ok(info.screens[0].width > 0 && info.screens[0].height > 0)

    const windows = await listWindows()
    assert.ok(Array.isArray(windows))

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ocm-desktop-"))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const target = path.join(dir, "shot.png")
    const shot = await takeScreenshot(target)
    assert.equal(shot.path, path.resolve(target))
    assert.ok(shot.width > 0 && shot.height > 0)
    assert.ok(shot.bytes > 100)
    const header = fs.readFileSync(target).subarray(0, 8)
    assert.deepEqual([...header.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47])
  },
)
