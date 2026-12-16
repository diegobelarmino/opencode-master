# Android Reference Checklist

Authorized analysis only. Work on copies in your `ocm_re_workspace` case dir.
Record SHA-256 of the original before extraction. Run external binaries via
the shell tool (the agent's `shell: ask` permission); `ocm_command` only
lists/queues registered slash commands and never runs shell.

## 1. Triage

- Container: `.apk` / `.apks` (ZIP) or `.aab` (bundle). List `unzip -l <file>`.
- `ocm_re_triage` for magic, entropy, and embedded formats.
- `ocm_re_tools` to confirm `jadx`, `apktool`, `aapt2`, `apkanalyzer`, `frida`,
  `objection`, and `mobsf` availability. Missing tools are reported.
- Refuse to run the APK on the host; no `adb install` on personal devices.

## 2. Static

```bash
aapt2 dump badging <workspace>/app.apk                  # package, version, SDK, permissions
aapt2 dump xmltree <workspace>/app.apk --file AndroidManifest.xml
apktool d -f -o <workspace>/app_apktool <workspace>/app.apk   # smali + resources
jadx -d <workspace>/app_jadx <workspace>/app.apk              # Java/Kotlin source
jadx-gui <workspace>/app.apk                            # interactive (authorized workstation)
```

- Inventory: exported activities/services/receivers/providers, permissions
  (dangerous + custom), `android:debuggable`, `allowBackup`, `usesCleartextTraffic`,
  task/launch modes, deep links, `networkSecurityConfig`.
- Resources: `res/xml/*.xml`, `res/values*/`, raw assets, files with configs.
- Keystore/cert: `apksigner verify --print-certs app.apk` (do not exfiltrate).
- Native: `unzip -l app.apk | grep 'lib/'`; inspect `.so` with `readelf -h`,
  `readelf -d`, `nm -D --defined-only`, strings; identify JNI `Java_*` symbols.
- Smali: use `app_apktool/smali*/` to trace logic jadx misses.

## 3. Framework checks

- **React Native:** `assets/index.android.bundle`; check magic for Hermes
  bytecode vs plain JS; prettify JS on a copy; search for API endpoints/config.
- **Flutter:** `lib/*/libapp.so`; `flutter_assets/`; `blutter` only where
  installed and on a copy. Note Dart snapshot strings.
- **Unity:** `lib/*/libil2cpp.so` + `global-metadata.dat`; Il2CppDumper in an
  isolated dir; note Unity version from `globalgamemanagers`/`data.unity3d`.
- **Hybrid:** Cordova/Ionic `assets/www`, Capacitor, embedded webviews.
- **Protectors:** detect `libjiagu.so`, `libDexHelper.so`, `libSecShell.so`,
  `libmobisec`, etc.; report presence, do not bypass.

## 4. Dynamic (approved emulator/device only)

- Prefer an isolated Android emulator snapshot with no personal accounts,
  host-only or controlled network, and a separate test identity.
- Frida: attach only to the scoped package; keep scripts in the workspace;
  log outputs as untrusted data.
- objection: unpinning/root-bypass checks only for apps you own or are
  explicitly authorized to test; otherwise document the control observed.
- Capture network with test proxy/VPN, then redact headers, tokens, and PII.

## 5. Safety reminders

- No unauthorized apps, no third-party endpoints, no production data.
- Never print keystore passwords, API keys, bearer tokens, or user PII.
- Don't execute extracted `.so`/DEX on host. Emulate/disassemble statically.
- Report at `file:line`/symbol granularity with `seen`/`inferred`/`unknown`.
- Record emulator/device image version, Frida version, and network isolation.
