# iOS Reference Checklist

Authorized analysis only. Work on copies inside `ocm_re_workspace`. Record the
IPA SHA-256 before extraction. Static-first; no host execution. Run external
binaries via the shell tool (the agent's `shell: ask` permission);
`ocm_command` only lists/queues registered slash commands and never runs shell.

## 1. Triage

- Container: `.ipa` is a ZIP; list with `unzip -l Payload/App.ipa`.
- Unpack into a case dir: `unzip -q App.ipa -d case/`.
- `ocm_re_triage` for format/entropy strings; `ocm_re_tools` for `otool`,
  `lipo`, `class-dump`, `swift-demangle`, `plutil`, `codesign`, `frida`.
- Only work with apps you own, are authorized to test, or permitted research
  samples. Never analyze others' IPAs without permission.

## 2. Static structure

```bash
plutil -p <workspace>/Payload/App.app/Info.plist           # on a copy
otool -hv <workspace>/Payload/App.app/App                  # Mach-O header
lipo -info <workspace>/Payload/App.app/App                 # architectures
otool -L <workspace>/Payload/App.app/App                   # linked libraries
class-dump -H <workspace>/Payload/App.app/App -o <workspace>/headers/  # ObjC headers (if installed)
nm -U <workspace>/Payload/App.app/App | head               # defined symbols
swift-demangle < <workspace>/symbols.txt                   # Swift names
codesign -d --entitlements :- <workspace>/Path.app         # entitlements (copy)
```

- Inventory: `Info.plist` keys (`CFBundleIdentifier`, URL schemes,
  `NSAppTransportSecurity`, background modes, associated domains),
  `embedded.mobileprovision` (profile, entitlements, team, expiry),
  `Frameworks/`, extensions, Watch app, app clips, `.dylib`/`.xcframework`.
- ATS: note arbitrary loads, exception domains, and pinning libraries.
- Resources: `Assets.car`, `*.plist`, `*.json`, localized strings, SQLite,
  embedded configs. Extract on a copy and search for endpoints.
- Frameworks: React Native (`main.jsbundle`), Flutter (`Flutter.framework`,
  `flutter_assets`), Unity (`UnityFramework`, `Data/`), Cordova.
- Native code: analyze Mach-O in Ghidra/rizin on a copy; note ObjC class names
  and Swift symbols. Cross-reference `managed-and-bytecode-re` for JS/bytecode.

## 3. Dynamic (owned/jailbroken device or approved VM only)

- Use a dedicated owned device/emulator snapshot with no personal iCloud or
  Apple account; isolate network to the test backend.
- Frida: only the scoped process; log `seen` outputs as untrusted data.
- Inspect logs/URL schemes/Keychain only for your own app or authorized test
  target. Never access another app's sandbox or user data.
- Traffic capture only for endpoints you are authorized to inspect.

## 4. Safety reminders

- Never print provisioning passwords, tokens, PII, or keychain contents.
- Do not bypass App Store protections, DRM, or third-party licensing.
- Do not test against Apple services or third-party production endpoints.
- Evidence at `file:line`, symbol, or Mach-O offset granularity, with
  `seen`/`inferred`/`unknown`.
- Record device model/OS, Frida version, and network isolation boundaries.
- Report tool gaps; ask before installing tools or touching devices.
