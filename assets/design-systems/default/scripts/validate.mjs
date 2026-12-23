import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { root, css, bridge, paths, resolve } from "./theme.mjs";
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const json = (p) => JSON.parse(read(p));
const file = (p) => {
  const f = path.resolve(root, p);
  assert(f.startsWith(root) && fs.statSync(f).isFile(), p);
};
const manifest = json("manifest.json");
assert.equal(manifest.schemaVersion, "1.0.0");
assert.equal(manifest.version, json("showcase/package.json").version);
const { assets, theme } = manifest;
for (const p of [
  ...Object.values(assets),
  theme.source,
  theme.adapter,
  theme.target,
  theme.generator,
  manifest.dependencies.lockfile,
  manifest.componentLibrary.config,
  ...Object.values(manifest.validation),
])
  file(p);
for (const group of Object.values(manifest.load))
  for (const k of group) assert(k in assets, k);
assert.equal(read(theme.source), css, "Theme drift. Run npm run theme.");
assert.equal(read(theme.adapter), bridge, "Adapter drift. Run npm run theme.");
for (const p of [theme.source, theme.adapter])
  assert(read(theme.target).includes(p), p);
const unique = (xs) =>
  assert.equal(new Set(xs).size, xs.length, "Duplicate identifiers");
function luminance(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const pairs = [
  ["foreground", "background"],
  ["foreground", "surface"],
  ["muted-foreground", "background"],
  ["muted-foreground", "surface"],
  ["primary-foreground", "primary"],
  ["destructive-foreground", "destructive"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  ["highlight-foreground", "highlight"],
  ["success", "success-soft"],
  ["warning", "warning-soft"],
  ["info", "info-soft"],
];
let min = Infinity;
for (const mode of ["semantic", "dark"])
  for (const pair of pairs) {
    const [a, b] = pair.map((k) => luminance(resolve(mode + ".color." + k)));
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert(ratio >= 4.5, mode + " " + pair + " " + ratio);
    min = Math.min(min, ratio);
  }
const registry = json(assets.components).components;
unique(registry.map((c) => c.id));
const sources = ["ui", "common"].flatMap((k) =>
  fs
    .readdirSync(root + "showcase/src/components/" + k)
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => "showcase/src/components/" + k + "/" + f),
);
assert.deepEqual(sources.sort(), registry.map((c) => c.path).sort());
for (const c of registry) {
  assert.equal(c.path, c.import.replace("@/", "showcase/src/") + ".tsx");
  assert.equal(c.status, "installed");
  const exports = read(c.path)
    .match(/export\s+(?:function\s+\w+|\{[^}]*\})/g)
    ?.join(" ");
  assert(
    exports && new RegExp("\\b" + c.name + "\\b").test(exports),
    "Missing export " + c.name,
  );
  if (c.source === "library")
    assert(c.upstream.startsWith("https://ui.shadcn.com/"));
}
for (const p of [
  ...sources.filter((p) => p.includes("/common/")),
  ...fs
    .readdirSync(root + "showcase/src")
    .filter((p) => /\.(tsx|ts|css)$/.test(p))
    .map((p) => "showcase/src/" + p),
]) {
  assert(!/#[a-f0-9]{3,8}\b/i.test(read(p)), p + " contains raw color");
}
const rules = json(assets.review).rules;
unique(rules.map((r) => r.id));
for (const r of rules) {
  file(r.reference);
  assert(
    ["error", "warning"].includes(r.severity) &&
      r.procedure &&
      r.requirement &&
      r.category,
  );
  assert(
    [
      "source-analysis",
      "browser-dom",
      "browser-interaction",
      "semantic-review",
      "visual-review",
    ].includes(r.method),
  );
}
for (const p of Object.values(assets).filter((a) => a.endsWith(".md"))) {
  for (const link of read(p).matchAll(/\]\(([^)]+)\)/g)) {
    if (!/^(?:https?:|#)/.test(link[1]))
      file(path.join(path.dirname(p), link[1].split("#")[0]));
  }
}
const obs = json(assets.observations);
assert.equal(obs.observations.length, manifest.source.referenceCount);
assert.equal(obs.originalsDistributed, false);
for (const p of obs.renders) {
  file(p);
  assert.equal(
    fs
      .readFileSync(root + p)
      .subarray(1, 4)
      .toString(),
    "PNG",
  );
}
for (const x of obs.observations)
  assert(obs.renders.includes("references/screenshots/" + x.example));
console.log(
  "PASS · " +
    paths.length +
    " tokens · " +
    registry.length +
    " components · " +
    rules.length +
    " rules · " +
    obs.renders.length +
    " renders · " +
    pairs.length * 2 +
    " contrast pairs (min " +
    min.toFixed(2) +
    ":1)",
);
