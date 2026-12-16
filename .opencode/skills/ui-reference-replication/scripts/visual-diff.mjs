#!/usr/bin/env node
/**
 * visual-diff.mjs — standalone pixel-diff verification for UI reference replication.
 *
 * Compares a reference image against an existing screenshot or a fresh Playwright
 * screenshot of a local/authorized URL. Produces diff.png and side-by-side.png and
 * prints an indented JSON summary. Uses only Node builtins plus an optional local
 * `playwright` / `playwright-core` package (never installs anything).
 *
 * Safety hardening:
 * - URL capture only allows http:/https:, rejects embedded credentials and
 *   unknown hostnames, and blocks metadata/link-local/CGNAT/reserved targets
 *   always. Loopback/private targets (localhost, 127/8, ::1, 10/8, 172.16/12,
 *   192.168/16, fc00::/7, .local/.internal/.lan/.home.arpa) require --allow-local.
 * - Image inputs are regular files capped at 25 MiB; directories are rejected.
 * - Output files (actual.png/diff.png/side-by-side.png) are not overwritten
 *   unless --force is passed.
 * - Validation happens before launching a browser; errors never call
 *   process.exit() while a browser/context is open.
 *
 * Exit codes: 0 ok, 1 error, 2 diff threshold exceeded.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIEWPORT_DIMENSION = 16384;

export const HELP = `visual-diff.mjs — pixel-diff verification for UI reference replication

Usage:
  node visual-diff.mjs --reference <image> --actual <image> [options]
  node visual-diff.mjs --reference <image> --url <http(s)://...> [options]

Options:
  --reference <path>       Reference image (required, max 25 MiB). Never modified.
  --actual <path>          Existing screenshot image (do not pass with --url).
  --url <http(s)://...>    Capture a fresh screenshot with Playwright Chromium.
                           Non-public/loopback/private hosts require --allow-local.
                           Metadata, link-local, CGNAT and reserved targets are blocked.
  --allow-local            Allow loopback/private hosts (localhost, 127/8, ::1,
                           10/8, 172.16/12, 192.168/16, fc00::/7, local TLDs).
                           Metadata/link-local endpoints stay blocked.
  --viewport <WxH>         Browser viewport for --url (default: 1440x900; 1..16384 each).
  --full-page              Capture the full page height for --url.
  --wait-ms <n>            Extra settle delay after load/fonts (default: 250).
  --out <dir>              Output directory (default: visual-diff). Output files
                           (actual.png, diff.png, side-by-side.png) are never
                           overwritten unless --force is passed.
  --force                  Allow overwriting existing output files in --out.
  --color-tolerance <0-255> Per-pixel channel tolerance (default: 12).
  --max-diff-ratio <0-1>   Exit 2 when diffRatio exceeds this value.
  --help                   Show this help.

Outputs (in --out): actual.png (with --url), diff.png, side-by-side.png.
Metrics are computed over the overlapping (min width x min height) region.
Playwright is resolved from the project's package.json (cwd) or normal module
resolution; if missing, the script prints a setup hint and never auto-installs.
`;

const IMAGE_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function parseViewportStrict(value) {
  if (typeof value !== "string" || !/^\d+x\d+$/.test(value)) {
    throw new Error("--viewport must look like 1440x900");
  }
  const [widthText, heightText] = value.split("x");
  const width = Number.parseInt(widthText, 10);
  const height = Number.parseInt(heightText, 10);
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_VIEWPORT_DIMENSION ||
    height > MAX_VIEWPORT_DIMENSION
  ) {
    throw new Error(
      `--viewport dimensions must be integers between 1 and ${MAX_VIEWPORT_DIMENSION}`,
    );
  }
  return { width, height };
}

export function parseViewport(value) {
  return parseViewportStrict(value);
}

function parseFiniteNumber(key, value) {
  if (value.trim() === "") throw new Error(`empty value for --${key}`);
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`--${key} must be a finite number`);
  return number;
}

// ---------------------------------------------------------------------------
// URL safety
// ---------------------------------------------------------------------------

function ipv4ToInt(host) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  const parts = host.split(".").map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function intToIpv4(value) {
  return [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join(".");
}

function ipv4InRange(value, base, prefix) {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  if (prefix === 0) return true;
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return ((value & mask) >>> 0) === ((baseInt & mask) >>> 0);
}

function parseIPv6ToBytes(input) {
  let addr = String(input).toLowerCase();
  if (!addr.includes(":") || addr.includes("%")) return null;
  if (addr.includes(".")) {
    const lastColon = addr.lastIndexOf(":");
    if (lastColon === -1) return null;
    const v4 = ipv4ToInt(addr.slice(lastColon + 1));
    if (v4 === null) return null;
    const hi = ((v4 >>> 16) & 0xffff).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    addr = `${addr.slice(0, lastColon + 1)}${hi}:${lo}`;
  }
  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const parseGroups = (text) => {
    if (!text) return [];
    return text.split(":").map((group) => {
      if (!/^[0-9a-f]{1,4}$/.test(group)) return Number.NaN;
      return Number.parseInt(group, 16);
    });
  };
  let groups;
  if (halves.length === 2) {
    const left = parseGroups(halves[0]);
    const right = parseGroups(halves[1]);
    if ([...left, ...right].some(Number.isNaN)) return null;
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...Array(missing).fill(0), ...right];
  } else {
    groups = parseGroups(addr);
    if (groups.length !== 8 || groups.some(Number.isNaN)) return null;
  }
  const bytes = [];
  for (const group of groups) {
    bytes.push((group >>> 8) & 0xff, group & 0xff);
  }
  return bytes;
}

function bytesToIpv4(bytes, offset) {
  return bytes[offset] * 16777216 + bytes[offset + 1] * 65536 + bytes[offset + 2] * 256 + bytes[offset + 3];
}

function classifyIpv4(value) {
  if (ipv4InRange(value, "169.254.0.0", 16)) return { kind: "link-local", reason: "link-local/metadata range 169.254.0.0/16" };
  if (value === ipv4ToInt("100.100.100.200")) {
    return { kind: "metadata", reason: "cloud metadata address 100.100.100.200" };
  }
  if (ipv4InRange(value, "100.64.0.0", 10)) return { kind: "reserved", reason: "CGNAT range 100.64.0.0/10" };
  if (ipv4InRange(value, "127.0.0.0", 8)) return { kind: "loopback", reason: "loopback range 127.0.0.0/8" };
  if (ipv4InRange(value, "10.0.0.0", 8)) return { kind: "private", reason: "private range 10.0.0.0/8" };
  if (ipv4InRange(value, "172.16.0.0", 12)) return { kind: "private", reason: "private range 172.16.0.0/12" };
  if (ipv4InRange(value, "192.168.0.0", 16)) return { kind: "private", reason: "private range 192.168.0.0/16" };
  if (ipv4InRange(value, "0.0.0.0", 8)) return { kind: "reserved", reason: "unspecified/this-network range 0.0.0.0/8" };
  if (ipv4InRange(value, "192.0.0.0", 24)) return { kind: "reserved", reason: "reserved range 192.0.0.0/24" };
  if (ipv4InRange(value, "192.0.2.0", 24)) return { kind: "reserved", reason: "documentation range 192.0.2.0/24" };
  if (ipv4InRange(value, "198.18.0.0", 15)) return { kind: "reserved", reason: "benchmarking range 198.18.0.0/15" };
  if (ipv4InRange(value, "198.51.100.0", 24)) return { kind: "reserved", reason: "documentation range 198.51.100.0/24" };
  if (ipv4InRange(value, "203.0.113.0", 24)) return { kind: "reserved", reason: "documentation range 203.0.113.0/24" };
  if (ipv4InRange(value, "224.0.0.0", 4)) return { kind: "reserved", reason: "multicast range 224.0.0.0/4" };
  if (ipv4InRange(value, "240.0.0.0", 4)) return { kind: "reserved", reason: "reserved/broadcast range 240.0.0.0/4" };
  return { kind: "public", reason: "public IPv4 address" };
}

const METADATA_IPV6_BYTES = parseIPv6ToBytes("fd00:ec2::254");

function bytesEqual(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
}

function classifyIpv6(bytes) {
  if (bytesEqual(bytes, METADATA_IPV6_BYTES)) {
    return { kind: "metadata", reason: "cloud metadata address fd00:ec2::254" };
  }
  const allZeroExceptLast = bytes.slice(0, 15).every((b) => b === 0);
  if (allZeroExceptLast && bytes[15] === 0) {
    return { kind: "reserved", reason: "unspecified address ::" };
  }
  if (allZeroExceptLast && bytes[15] === 1) {
    return { kind: "loopback", reason: "loopback address ::1" };
  }
  const firstTenZero = bytes.slice(0, 10).every((b) => b === 0);
  if (firstTenZero && bytes[10] === 0xff && bytes[11] === 0xff) {
    const v4 = bytesToIpv4(bytes, 12);
    return classifyIpv4(v4);
  }
  if (firstTenZero) {
    // IPv4-compatible/deprecated form ::a.b.c.d
    const v4 = bytesToIpv4(bytes, 12);
    return classifyIpv4(v4);
  }
  if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) {
    return { kind: "link-local", reason: "IPv6 link-local range fe80::/10" };
  }
  if (bytes[0] === 0xfc || bytes[0] === 0xfd) {
    return { kind: "private", reason: "IPv6 unique-local range fc00::/7" };
  }
  if (bytes[0] === 0xff) {
    return { kind: "reserved", reason: "IPv6 multicast range ff00::/8" };
  }
  const isDocumentation =
    bytes[0] === 0x20 && bytes[1] === 0x01 && bytes[2] === 0x0d && bytes[3] === 0xb8;
  if (isDocumentation) {
    return { kind: "reserved", reason: "IPv6 documentation range 2001:db8::/32" };
  }
  if ((bytes[0] & 0xe0) === 0x20) {
    return { kind: "public", reason: "public IPv6 address" };
  }
  return { kind: "reserved", reason: "non-public IPv6 range" };
}

const METADATA_HOSTNAMES = new Set([
  "metadata",
  "instance-data",
  "instance-data.ec2.internal",
  "metadata.google.internal",
  "metadata.goog",
  "metadata.azure.com",
  "metadata.aws.internal",
]);

const LOCAL_HOSTNAME_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa"];

function normalizeHostname(hostname) {
  let host = String(hostname || "").trim().toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  while (host.endsWith(".")) host = host.slice(0, -1);
  return host;
}

function isValidDnsName(host) {
  if (!host || host.length > 253) return false;
  const labels = host.split(".");
  for (const label of labels) {
    if (!label || label.length > 63) return false;
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) return false;
  }
  return true;
}

function classifyHost(host) {
  if (METADATA_HOSTNAMES.has(host)) {
    return { kind: "metadata", reason: `cloud metadata hostname ${host}` };
  }
  if (host.includes(":")) {
    const bytes = parseIPv6ToBytes(host);
    if (!bytes) return { kind: "invalid", reason: "invalid IPv6 literal" };
    return classifyIpv6(bytes);
  }
  if (/^\d+(?:\.\d+)*$/.test(host)) {
    const value = ipv4ToInt(host);
    if (value === null) return { kind: "invalid", reason: "invalid IPv4 literal" };
    return classifyIpv4(value);
  }
  if (!isValidDnsName(host)) {
    return { kind: "invalid", reason: "invalid hostname" };
  }
  if (host === "localhost" || LOCAL_HOSTNAME_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return { kind: "loopback", reason: `local hostname ${host}` };
  }
  if (!host.includes(".")) {
    return {
      kind: "reserved",
      reason: `single-label hostname ${host} is not a public DNS name`,
    };
  }
  return { kind: "public", reason: "public DNS hostname" };
}

/**
 * Validate a capture URL before any browser launch.
 * Returns { href, hostname, kind, reason } or throws a descriptive Error.
 */
export function validateUrlForCapture(rawUrl, { allowLocal = false } = {}) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Error("--url is required");
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`invalid --url: ${rawUrl}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`--url must use http: or https: (got ${parsed.protocol})`);
  }
  if (parsed.username || parsed.password) {
    throw new Error("--url must not contain embedded credentials (user:pass@host)");
  }
  if (!parsed.hostname) {
    throw new Error("--url must include a hostname");
  }
  const hostname = normalizeHostname(parsed.hostname);
  if (!hostname) throw new Error("--url must include a hostname");
  const { kind, reason } = classifyHost(hostname);

  if (kind === "metadata" || kind === "link-local") {
    throw new Error(
      `--url host ${hostname} is blocked (${reason}); metadata/link-local targets are always denied, even with --allow-local`,
    );
  }
  if (kind === "invalid") {
    throw new Error(`--url host ${hostname} is not allowed (${reason})`);
  }
  if (kind === "reserved") {
    throw new Error(`--url host ${hostname} is blocked (${reason})`);
  }
  if ((kind === "loopback" || kind === "private") && !allowLocal) {
    throw new Error(
      `--url host ${hostname} is a local/private target (${reason}); pass --allow-local to capture local QA pages`,
    );
  }
  return {
    href: parsed.toString(),
    hostname,
    kind,
    reason,
  };
}

// ---------------------------------------------------------------------------
// CLI options
// ---------------------------------------------------------------------------

export function parseCliArgs(argv = []) {
  if (!Array.isArray(argv)) throw new Error("argv must be an array");
  const opts = {
    reference: null,
    actual: null,
    url: null,
    viewport: "1440x900",
    fullPage: false,
    waitMs: 250,
    out: "visual-diff",
    colorTolerance: 12,
    maxDiffRatio: null,
    allowLocal: false,
    force: false,
    help: false,
  };
  const takesValue = new Set([
    "reference",
    "actual",
    "url",
    "viewport",
    "wait-ms",
    "out",
    "color-tolerance",
    "max-diff-ratio",
  ]);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (typeof arg !== "string") throw new Error("invalid argument");
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
      continue;
    }
    if (arg === "--full-page") {
      opts.fullPage = true;
      continue;
    }
    if (arg === "--allow-local") {
      opts.allowLocal = true;
      continue;
    }
    if (arg === "--force") {
      opts.force = true;
      continue;
    }
    if (!arg.startsWith("--")) {
      throw new Error(`unexpected argument: ${arg}`);
    }
    const eq = arg.indexOf("=");
    const key = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    if (!takesValue.has(key)) {
      throw new Error(`unknown option: --${key}`);
    }
    let value;
    if (eq !== -1) {
      value = arg.slice(eq + 1);
      if (value.trim() === "") throw new Error(`empty value for --${key}`);
    } else {
      const next = argv[i + 1];
      if (next === undefined || (typeof next === "string" && next.startsWith("--"))) {
        throw new Error(`missing value for --${key}`);
      }
      value = next;
      i++;
    }
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`empty value for --${key}`);
    }
    switch (key) {
      case "reference":
        opts.reference = value;
        break;
      case "actual":
        opts.actual = value;
        break;
      case "url":
        opts.url = value;
        break;
      case "viewport":
        opts.viewport = value;
        break;
      case "wait-ms":
        opts.waitMs = parseFiniteNumber(key, value);
        break;
      case "out":
        opts.out = value;
        break;
      case "color-tolerance":
        opts.colorTolerance = parseFiniteNumber(key, value);
        break;
      case "max-diff-ratio":
        opts.maxDiffRatio = parseFiniteNumber(key, value);
        break;
    }
  }

  if (opts.help) return opts;
  if (!opts.reference) throw new Error("--reference <image path> is required (see --help)");
  if (!opts.actual && !opts.url) {
    throw new Error("one of --actual <image> or --url <url> is required");
  }
  if (opts.actual && opts.url) throw new Error("pass either --actual or --url, not both");
  parseViewportStrict(opts.viewport);
  if (!Number.isFinite(opts.waitMs) || opts.waitMs < 0) {
    throw new Error("--wait-ms must be a non-negative finite number");
  }
  if (
    !Number.isFinite(opts.colorTolerance) ||
    opts.colorTolerance < 0 ||
    opts.colorTolerance > 255
  ) {
    throw new Error("--color-tolerance must be between 0 and 255");
  }
  if (
    opts.maxDiffRatio !== null &&
    (!Number.isFinite(opts.maxDiffRatio) || opts.maxDiffRatio < 0 || opts.maxDiffRatio > 1)
  ) {
    throw new Error("--max-diff-ratio must be between 0 and 1");
  }
  if (opts.url) {
    validateUrlForCapture(opts.url, { allowLocal: opts.allowLocal });
  }
  return opts;
}

// ---------------------------------------------------------------------------
// File and output validation
// ---------------------------------------------------------------------------

/**
 * Validate an image input path: regular file (not a directory), supported
 * extension, non-empty, and <= maxBytes (default 25 MiB).
 */
export function validateImageFile(filePath, label = "image", { maxBytes = MAX_IMAGE_BYTES } = {}) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new Error(`${label} path is required`);
  }
  const resolved = path.resolve(filePath);
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      throw new Error(`${label} image not found: ${filePath}`);
    }
    throw new Error(`cannot access ${label} image "${filePath}": ${errorMessage(error)}`);
  }
  if (stat.isDirectory()) {
    throw new Error(`${label} path is a directory, not an image file: ${filePath}`);
  }
  if (!stat.isFile()) {
    throw new Error(`${label} path is not a regular file: ${filePath}`);
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = IMAGE_MIME[ext];
  if (!mime) {
    throw new Error(
      `${label} image has unsupported extension "${ext || "(none)"}" (supported: ${Object.keys(IMAGE_MIME).join(", ")})`,
    );
  }
  if (stat.size === 0) throw new Error(`${label} image "${filePath}" is empty`);
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw new Error("maxBytes must be a positive finite number");
  }
  if (stat.size > maxBytes) {
    throw new Error(
      `${label} image "${filePath}" is too large (${stat.size} bytes > ${maxBytes} bytes limit)`,
    );
  }
  return { path: resolved, size: stat.size, mime };
}

/**
 * Plan output files and refuse overwrites unless force is true.
 * Does not create the directory; main creates it only after validation passes.
 */
export function validateOutputPlan(outDir, { force = false, url = false } = {}) {
  if (typeof outDir !== "string" || !outDir.trim()) {
    throw new Error("--out directory is required");
  }
  const resolved = path.resolve(outDir);
  let stat = null;
  try {
    stat = fs.statSync(resolved);
  } catch (error) {
    if (!error || error.code !== "ENOENT") {
      throw new Error(`cannot access --out directory "${outDir}": ${errorMessage(error)}`);
    }
  }
  if (stat && !stat.isDirectory()) {
    throw new Error(`--out path exists and is not a directory: ${outDir}`);
  }
  const actualPath = url ? path.join(resolved, "actual.png") : null;
  const diffPath = path.join(resolved, "diff.png");
  const sidePath = path.join(resolved, "side-by-side.png");
  const planned = [
    ["actual", actualPath],
    ["diff", diffPath],
    ["side", sidePath],
  ].filter(([, file]) => Boolean(file));
  const conflicts = [];
  for (const [, file] of planned) {
    if (fs.existsSync(file)) conflicts.push(file);
  }
  if (conflicts.length > 0 && !force) {
    throw new Error(
      `refusing to overwrite existing output file(s) without --force: ${conflicts.join(", ")}`,
    );
  }
  return {
    outDir: resolved,
    files: { actualPath, diffPath, sidePath },
    force: Boolean(force),
  };
}

// ---------------------------------------------------------------------------
// Browser work
// ---------------------------------------------------------------------------

function readImageAsDataUrl(filePath, label) {
  const info = validateImageFile(filePath, label);
  let bytes;
  try {
    bytes = fs.readFileSync(info.path);
  } catch (error) {
    throw new Error(`cannot read ${label} image "${filePath}": ${errorMessage(error)}`);
  }
  if (bytes.length === 0) throw new Error(`${label} image "${filePath}" is empty`);
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new Error(`${label} image "${filePath}" is too large (${bytes.length} bytes > ${MAX_IMAGE_BYTES} bytes limit)`);
  }
  return `data:${info.mime};base64,${bytes.toString("base64")}`;
}

function savePngDataUrl(outPath, dataUrl, { force = false } = {}) {
  const prefix = "data:image/png;base64,";
  if (typeof dataUrl !== "string" || !dataUrl.startsWith(prefix)) {
    throw new Error("browser returned an unexpected canvas payload");
  }
  const buffer = Buffer.from(dataUrl.slice(prefix.length), "base64");
  try {
    fs.writeFileSync(outPath, buffer, { flag: force ? "w" : "wx" });
  } catch (error) {
    if (error && error.code === "EEXIST") {
      throw new Error(`refusing to overwrite existing output file without --force: ${outPath}`);
    }
    throw new Error(`cannot write output "${outPath}": ${errorMessage(error)}`);
  }
}

async function loadPlaywright() {
  const cwdRequire = createRequire(path.join(process.cwd(), "package.json"));
  const names = ["playwright", "playwright-core"];
  for (const name of names) {
    try {
      const resolved = cwdRequire.resolve(name);
      const mod = await import(pathToFileURL(resolved).href);
      const chromium = mod.chromium ?? mod.default?.chromium;
      if (chromium) return chromium;
    } catch {
      // try next candidate
    }
  }
  for (const name of names) {
    try {
      const mod = await import(name);
      const chromium = mod.chromium ?? mod.default?.chromium;
      if (chromium) return chromium;
    } catch {
      // try next candidate
    }
  }
  throw new Error(
    "Playwright is not installed in this project (tried `playwright` and `playwright-core` from cwd package.json and module resolution). " +
      "Install it with approval (e.g. `npm i -D playwright` + `npx playwright install chromium`) " +
      "or fall back to manual side-by-side vision comparison. Run this script with cwd set to the project that has Playwright installed (including when invoking an installed global skill copy).",
  );
}

async function compareInBrowser(page, refUrl, actUrl, tolerance) {
  return page.evaluate(
    async ({ refUrl, actUrl, tolerance }) => {
      const loadImage = (src) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("image decode failed"));
          img.src = src;
        });

      const [refImg, actImg] = await Promise.all([loadImage(refUrl), loadImage(actUrl)]);
      const rw = refImg.naturalWidth;
      const rh = refImg.naturalHeight;
      const aw = actImg.naturalWidth;
      const ah = actImg.naturalHeight;
      if (!rw || !rh || !aw || !ah) throw new Error("image has zero dimensions");

      const pixels = (img, w, h) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, w, h).data;
      };
      const refData = pixels(refImg, rw, rh);
      const actData = pixels(actImg, aw, ah);

      const cw = Math.min(rw, aw);
      const ch = Math.min(rh, ah);
      const diffCanvas = document.createElement("canvas");
      diffCanvas.width = rw;
      diffCanvas.height = rh;
      const diffCtx = diffCanvas.getContext("2d");
      const diffImg = diffCtx.createImageData(rw, rh);
      const out = diffImg.data;

      let diffPixels = 0;
      let absSum = 0;
      let maxChannelDiff = 0;

      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const ri = (y * rw + x) * 4;
          const lum = 0.299 * refData[ri] + 0.587 * refData[ri + 1] + 0.114 * refData[ri + 2];
          const base = Math.round(0.3 * lum + 0.7 * 255);
          let r = base;
          let g = base;
          let b = base;
          if (x < cw && y < ch) {
            const ai = (y * aw + x) * 4;
            const dr = Math.abs(refData[ri] - actData[ai]);
            const dg = Math.abs(refData[ri + 1] - actData[ai + 1]);
            const db = Math.abs(refData[ri + 2] - actData[ai + 2]);
            const da = Math.abs(refData[ri + 3] - actData[ai + 3]);
            const mag = Math.max(dr, dg, db, da);
            if (mag > maxChannelDiff) maxChannelDiff = mag;
            absSum += (dr + dg + db + da) / 4;
            if (mag > tolerance) {
              diffPixels++;
              const alpha = Math.min(1, 0.3 + (mag / 255) * 0.7);
              r = Math.round(255 * alpha + base * (1 - alpha));
              g = Math.round(40 * alpha + base * (1 - alpha));
              b = Math.round(40 * alpha + base * (1 - alpha));
            }
          }
          out[ri] = r;
          out[ri + 1] = g;
          out[ri + 2] = b;
          out[ri + 3] = 255;
        }
      }
      diffCtx.putImageData(diffImg, 0, 0);

      const gap = 16;
      const sbsW = rw + gap + aw;
      const sbsH = Math.max(rh, ah);
      const sbsCanvas = document.createElement("canvas");
      sbsCanvas.width = sbsW;
      sbsCanvas.height = sbsH;
      const sbsCtx = sbsCanvas.getContext("2d");
      sbsCtx.fillStyle = "#888888";
      sbsCtx.fillRect(0, 0, sbsW, sbsH);
      sbsCtx.drawImage(refImg, 0, 0);
      sbsCtx.drawImage(actImg, rw + gap, 0);

      const compared = cw * ch;
      return {
        reference: { width: rw, height: rh },
        actual: { width: aw, height: ah },
        compared: { width: cw, height: ch },
        sizeMatch: rw === aw && rh === ah,
        diffPixels,
        diffRatio: compared > 0 ? diffPixels / compared : 0,
        meanAbsError: compared > 0 ? absSum / compared : 0,
        maxChannelDiff,
        diffPng: diffCanvas.toDataURL("image/png"),
        sidePng: sbsCanvas.toDataURL("image/png"),
      };
    },
    { refUrl, actUrl, tolerance },
  );
}

export async function runMain(argv = process.argv.slice(2), io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const opts = parseCliArgs(argv);
  if (opts.help) {
    stdout.write(HELP);
    return 0;
  }

  // Validate everything possible before launching a browser.
  const referenceInfo = validateImageFile(opts.reference, "reference");
  const actualInfo = opts.actual ? validateImageFile(opts.actual, "actual") : null;
  if (opts.url) validateUrlForCapture(opts.url, { allowLocal: opts.allowLocal });
  const outputPlan = validateOutputPlan(opts.out, {
    force: opts.force,
    url: Boolean(opts.url),
  });

  fs.mkdirSync(outputPlan.outDir, { recursive: true });

  const chromium = await loadPlaywright();
  let browser;
  try {
    try {
      browser = await chromium.launch({ headless: true });
    } catch (error) {
      throw new Error(
        `could not launch Playwright Chromium (browser binaries may be missing; run \`npx playwright install chromium\` with approval): ${errorMessage(error)}`,
      );
    }

    let actualPath;
    if (opts.url) {
      actualPath = outputPlan.files.actualPath;
      const viewport = parseViewportStrict(opts.viewport);
      const captureContext = await browser.newContext({ viewport, deviceScaleFactor: 1 });
      try {
        const page = await captureContext.newPage();
        let response;
        try {
          response = await page.goto(opts.url, { waitUntil: "networkidle", timeout: 60000 });
        } catch (error) {
          throw new Error(`navigation to ${opts.url} failed: ${errorMessage(error)}`);
        }
        if (response && !response.ok()) {
          stderr.write(`visual-diff: warning: ${opts.url} returned HTTP ${response.status()}\n`);
        }
        await page.evaluate(() => document.fonts?.ready ?? Promise.resolve());
        if (opts.waitMs > 0) await page.waitForTimeout(opts.waitMs);
        await page.screenshot({ path: actualPath, fullPage: opts.fullPage });
      } finally {
        await captureContext.close().catch(() => {});
      }
    } else {
      actualPath = actualInfo.path;
    }

    const refUrl = readImageAsDataUrl(referenceInfo.path, "reference");
    const actUrl = readImageAsDataUrl(actualPath, "actual");

    const compareContext = await browser.newContext();
    let result;
    try {
      const page = await compareContext.newPage();
      page.on("pageerror", () => {});
      result = await compareInBrowser(page, refUrl, actUrl, opts.colorTolerance);
    } finally {
      await compareContext.close().catch(() => {});
    }

    const diffPath = outputPlan.files.diffPath;
    const sidePath = outputPlan.files.sidePath;
    savePngDataUrl(diffPath, result.diffPng, { force: opts.force });
    savePngDataUrl(sidePath, result.sidePng, { force: opts.force });

    const diffRatio = Number(result.diffRatio.toFixed(6));
    const meanAbsError = Number(result.meanAbsError.toFixed(3));
    const pass = opts.maxDiffRatio === null ? null : diffRatio <= opts.maxDiffRatio;

    const summary = {
      reference: referenceInfo.path,
      actual: actualPath,
      diff: diffPath,
      sideBySide: sidePath,
      dimensions: {
        reference: result.reference,
        actual: result.actual,
        sizeMatch: result.sizeMatch,
      },
      compared: result.compared,
      metrics: {
        diffPixels: result.diffPixels,
        diffRatio,
        meanAbsError,
        maxChannelDiff: result.maxChannelDiff,
      },
      threshold: {
        colorTolerance: opts.colorTolerance,
        maxDiffRatio: opts.maxDiffRatio,
      },
      pass,
    };
    stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    return pass === false ? 2 : 0;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  runMain()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      process.stderr.write(`visual-diff: ${errorMessage(error)}\n`);
      process.exitCode = Number.isInteger(error?.exitCode) ? error.exitCode : 1;
    });
}
