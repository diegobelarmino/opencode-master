import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  MAX_IMAGE_BYTES,
  parseCliArgs,
  parseViewport,
  validateImageFile,
  validateOutputPlan,
  validateUrlForCapture,
} from "../.opencode/skills/ui-reference-replication/scripts/visual-diff.mjs";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const script = path.join(
  root,
  ".opencode",
  "skills",
  "ui-reference-replication",
  "scripts",
  "visual-diff.mjs",
);

function tempDir(t, prefix = "ocm-visual-diff-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("visual-diff script passes node --check and --help without launching", () => {
  const check = spawnSync(process.execPath, ["--check", script], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(check.status, 0, check.stderr);

  const help = spawnSync(process.execPath, [script, "--help"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--allow-local/);
  assert.match(help.stdout, /--force/);
  assert.match(help.stdout, /25 MiB/);
});

test("parseCliArgs accepts valid options and defaults", () => {
  const opts = parseCliArgs([
    "--reference",
    "ref.png",
    "--actual",
    "actual.png",
    "--viewport=1440x900",
    "--wait-ms",
    "0",
    "--color-tolerance",
    "12",
    "--max-diff-ratio",
    "0.02",
    "--allow-local",
    "--force",
  ]);
  assert.equal(opts.reference, "ref.png");
  assert.equal(opts.actual, "actual.png");
  assert.equal(opts.url, null);
  assert.deepEqual(parseViewport(opts.viewport), { width: 1440, height: 900 });
  assert.equal(opts.waitMs, 0);
  assert.equal(opts.colorTolerance, 12);
  assert.equal(opts.maxDiffRatio, 0.02);
  assert.equal(opts.allowLocal, true);
  assert.equal(opts.force, true);
  assert.equal(opts.help, false);

  const help = parseCliArgs(["--help"]);
  assert.equal(help.help, true);

  const urlOpts = parseCliArgs([
    "--reference",
    "ref.png",
    "--url",
    "http://localhost:3000",
    "--allow-local",
  ]);
  assert.equal(urlOpts.url, "http://localhost:3000");
  assert.equal(urlOpts.allowLocal, true);
});

test("parseCliArgs rejects invalid viewport, numeric values, missing/empty values and unknown flags", () => {
  const base = ["--reference", "ref.png", "--actual", "actual.png"];
  const badCases = [
    [...base, "--viewport", "0x100"],
    [...base, "--viewport", "1440x0"],
    [...base, "--viewport", "16385x100"],
    [...base, "--viewport", "1440X900"],
    [...base, "--viewport", "abc"],
    [...base, "--viewport", "--out", "x"],
    [...base, "--viewport", "--out=x"],
    [...base, "--viewport="],
    [...base, "--wait-ms", "-1"],
    [...base, "--wait-ms", "NaN"],
    [...base, "--wait-ms", "Infinity"],
    [...base, "--wait-ms="],
    [...base, "--wait-ms"],
    [...base, "--wait-ms", "--force"],
    [...base, "--color-tolerance", "256"],
    [...base, "--color-tolerance", "-1"],
    [...base, "--max-diff-ratio", "1.5"],
    [...base, "--max-diff-ratio", "abc"],
    [...base, "--out"],
    [...base, "--out", "--force"],
    [...base, "--out="],
    [...base, "--unknown", "x"],
    [...base, "--unknown-flag"],
    [...base, "positional"],
    ["--reference", "ref.png"],
    ["--reference", "ref.png", "--actual", "a.png", "--url", "https://example.com"],
    ["--reference", "ref.png", "--url", "not a url"],
    ["--reference", "ref.png", "--url", "file:///etc/passwd"],
    ["--reference", "ref.png", "--url", "http://localhost:3000"],
  ];
  for (const argv of badCases) {
    assert.throws(() => parseCliArgs(argv), Error, `expected rejection for: ${JSON.stringify(argv)}`);
  }
});

test("validateUrlForCapture blocks private/loopback without --allow-local and allows explicitly", () => {
  assert.equal(validateUrlForCapture("https://example.com/app").kind, "public");

  const localTargets = [
    "http://localhost:3000",
    "http://app.localhost:3000",
    "http://127.0.0.1:8080",
    "http://127.5.5.5",
    "http://[::1]:3000",
    "http://10.0.0.5",
    "http://172.16.0.1",
    "http://172.31.255.254",
    "http://192.168.1.10",
    "http://[fc00::1]",
  ];
  for (const target of localTargets) {
    assert.throws(() => validateUrlForCapture(target), /allow-local|local\/private/i, target);
    const allowed = validateUrlForCapture(target, { allowLocal: true });
    assert.ok(allowed.href.startsWith("http://"), target);
  }
});

test("validateUrlForCapture always blocks metadata, link-local, CGNAT and reserved targets", () => {
  const blockedAlways = [
    "http://169.254.169.254/latest/meta-data",
    "http://169.254.0.1",
    "http://metadata.google.internal/computeMetadata/v1/",
    "http://metadata.goog/",
    "http://[fe80::1]",
    "http://[fd00:ec2::254]/latest/meta-data",
    "http://100.100.100.200/latest/meta-data",
    "http://100.64.0.1",
    "http://0.0.0.0",
    "http://192.0.2.1",
    "http://198.18.0.1",
    "http://224.0.0.1",
    "http://255.255.255.255",
    "http://[2001:db8::1]",
    "http://[::ffff:169.254.169.254]",
  ];
  for (const target of blockedAlways) {
    assert.throws(() => validateUrlForCapture(target, { allowLocal: true }), Error, target);
    assert.throws(() => validateUrlForCapture(target, { allowLocal: false }), Error, target);
  }
});

test("validateUrlForCapture rejects credentials, non-http schemes and invalid hosts", () => {
  for (const target of [
    "https://user:pass@example.com/",
    "https://user@example.com/",
    "file:///tmp/index.html",
    "ftp://example.com/",
    "javascript:alert(1)",
    "http://999.1.1.1/",
    "http://exa mple.com/",
    "http:///no-host",
    "http://singlelabel/",
  ]) {
    assert.throws(() => validateUrlForCapture(target), Error, target);
  }
});

test("validateImageFile rejects directories, missing files, bad extensions and oversized files", (t) => {
  const dir = tempDir(t);
  const image = path.join(dir, "ref.png");
  fs.writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

  const ok = validateImageFile(image, "reference");
  assert.equal(ok.mime, "image/png");
  assert.equal(ok.size, 8);
  assert.equal(MAX_IMAGE_BYTES, 25 * 1024 * 1024);

  assert.throws(() => validateImageFile(dir, "reference"), /directory/i);
  assert.throws(() => validateImageFile(path.join(dir, "missing.png"), "reference"), /not found/i);

  const badExt = path.join(dir, "ref.txt");
  fs.writeFileSync(badExt, "hello");
  assert.throws(() => validateImageFile(badExt, "reference"), /unsupported extension/i);

  const empty = path.join(dir, "empty.png");
  fs.writeFileSync(empty, "");
  assert.throws(() => validateImageFile(empty, "reference"), /empty/i);

  assert.throws(
    () => validateImageFile(image, "reference", { maxBytes: 4 }),
    /too large/i,
  );
});

test("validateOutputPlan refuses overwrite without --force and allows with --force", (t) => {
  const dir = tempDir(t);
  const out = path.join(dir, "out");
  const plan = validateOutputPlan(out, { url: true });
  assert.equal(plan.files.actualPath, path.join(out, "actual.png"));
  assert.equal(plan.files.diffPath, path.join(out, "diff.png"));
  assert.equal(plan.files.sidePath, path.join(out, "side-by-side.png"));
  assert.equal(fs.existsSync(out), false, "validateOutputPlan must not create directories");

  const actualOnly = validateOutputPlan(out, { url: false });
  assert.equal(actualOnly.files.actualPath, null);

  fs.mkdirSync(out);
  fs.writeFileSync(plan.files.diffPath, "existing");
  assert.throws(() => validateOutputPlan(out, { url: true }), /refusing to overwrite/i);
  assert.ok(validateOutputPlan(out, { url: true, force: true }));

  fs.writeFileSync(plan.files.actualPath, "existing");
  assert.throws(
    () => validateOutputPlan(out, { url: true, force: false }),
    /refusing to overwrite/i,
  );

  const fileAsOut = path.join(dir, "not-a-dir");
  fs.writeFileSync(fileAsOut, "x");
  assert.throws(() => validateOutputPlan(fileAsOut), /not a directory/i);
});

test("CLI validation errors happen before browser launch", (t) => {
  const dir = tempDir(t);
  const missingRef = spawnSync(
    process.execPath,
    [script, "--reference", path.join(dir, "missing.png"), "--actual", path.join(dir, "actual.png")],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(missingRef.status, 1);
  assert.match(missingRef.stderr, /reference image not found/i);

  const blockedUrl = spawnSync(
    process.execPath,
    [
      script,
      "--reference",
      path.join(dir, "missing.png"),
      "--url",
      "http://169.254.169.254/latest/meta-data",
    ],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(blockedUrl.status, 1);
  assert.match(blockedUrl.stderr, /blocked|metadata/i);

  const localWithoutFlag = spawnSync(
    process.execPath,
    [
      script,
      "--reference",
      path.join(dir, "missing.png"),
      "--url",
      "http://localhost:3000",
    ],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(localWithoutFlag.status, 1);
  assert.match(localWithoutFlag.stderr, /allow-local/i);
});
