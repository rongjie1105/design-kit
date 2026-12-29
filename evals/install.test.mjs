import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const installer = fileURLToPath(new URL("../install.sh", import.meta.url));

test("installer pins a release and verifies bytes before extraction", {
  skip: process.platform === "win32",
}, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dk-install-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const env = {
    ...process.env,
    HOME: root,
    CLAUDE_CONFIG_DIR: path.join(root, "claude config"),
    TMPDIR: root,
    PATH: root + path.delimiter + process.env.PATH,
  };
  // The fixtures never access the network or a real Skill directory.
  function stub(name, body) {
    fs.writeFileSync(path.join(root, name), "#!/bin/sh\nset -eu\n" + body, { mode: 0o755 });
  }
  stub("curl", `
    touch "$HOME/downloaded"
    while [ "$1" != "-o" ]; do shift; done
    [ "$3" = "https://github.com/rongjie1105/design-kit/releases/download/v1.2.3/design-kit.zip" ]
    printf fixture > "$2"
  `);
  stub("unzip", `
    touch "$HOME/extracted"
    mkdir -p "$4/design-kit/scripts" "$4/design-kit/references" "$4/design-kit/assets"
    printf test > "$4/design-kit/SKILL.md"
    printf 1.2.3 > "$4/design-kit/VERSION"
  `);
  function run(code, ...args) {
    const r = spawnSync("sh", [installer, "both", ...args], { env, encoding: "utf8" });
    assert.equal(r.status, code, r.stderr + r.stdout);
    return r.stdout + r.stderr;
  }
  const pinned = ["--version", "v1.2.3"];
  const digest = createHash("sha256").update("fixture").digest("hex");
  assert.match(run(1, "--sha256", digest), /--version/);
  assert.match(run(1, ...pinned), /--sha256/);
  run(1, ...pinned, "--sha256", "z".repeat(64));
  assert.match(run(0, ...pinned, "--dry-run"), /download\/v1\.2\.3\/design-kit.zip/);
  assert.ok(!fs.existsSync(path.join(root, "downloaded")));
  assert.match(run(1, ...pinned, "--sha256", "0".repeat(64)), /SHA-256/);
  assert.ok(!fs.existsSync(path.join(root, "extracted")));
  assert.ok(!fs.existsSync(path.join(root, ".agents")));
  run(0, ...pinned, "--sha256", digest.toUpperCase());
  for (const dir of [".agents", "claude config"]) {
    assert.equal(fs.readFileSync(path.join(root, dir, "skills/design-kit/SKILL.md"), "utf8"), "test");
  }
  fs.unlinkSync(path.join(root, "downloaded"));
  run(1, ...pinned, "--sha256", digest);
  assert.ok(!fs.existsSync(path.join(root, "downloaded")));
  assert.ok(!fs.readdirSync(root).some((name) => name.startsWith("design-kit.")));
});
