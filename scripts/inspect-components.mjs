#!/usr/bin/env node
// Static hints only. Never import an application's modules or execute its config.
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { exists, within } from "./design-system.mjs";

const slash = p => p.split(path.sep).join("/");
const excluded = new Set(["design-system", "design-systems", "showcase", "node_modules", "dist", "build", "coverage"]);

// Preserve line breaks so multiline comments cannot join unrelated declarations.
function sanitize(source, keepStrings = false) {
  return source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    token => keepStrings && !token.startsWith("/") ? token : token.replace(/[^\n]/g, " "));
}

function exported(source) {
  const names = new Set();
  const code = sanitize(source);
  for (const [, name] of code.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|class|var)\s+([\w$]+)/g)) {
    names.add(name);
  }
  if (/\bexport\s+default\b/.test(code)) names.add("default");
  for (const [, group] of code.matchAll(/\bexport\s*\{([^}]*)\}/g)) {
    for (const token of group.split(",")) {
      const match = token.trim().match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
      if (match) names.add(match[2] ?? match[1]);
    }
  }
  return [...names].sort();
}

function inspect(root) {
  const warnings = [];
  const aliases = [];
  const components = [];
  const roots = new Set(["src/components", "components", "app/components", "src/app/components"]);
  const relative = file => slash(path.relative(root, file));
  for (const config of ["tsconfig.app.json", "tsconfig.json", "jsconfig.json", "components.json"]) {
    const file = path.join(root, config);
    if (!exists(file)) continue;
    try {
      if (!within(root, realpathSync(file)) || !statSync(file).isFile()) throw Error();
      const text = sanitize(readFileSync(file, "utf8"), true);
      const data = JSON.parse(text.replace(/,\s*([}\]])/g, "$1"));
      if (data.extends) warnings.push(`${config}: inherited aliases require manual verification`);
      const opts = data.compilerOptions ?? {};
      for (const [name, values] of Object.entries(opts.paths ?? {})) {
        if (!name.endsWith("/*") || !Array.isArray(values)) continue;
        for (const value of values) {
          if (typeof value !== "string" || !value.endsWith("/*")) continue;
          const base = path.resolve(root, opts.baseUrl ?? ".", value.slice(0,-2));
          if (!within(root, base)) continue;
          const dir = relative(base);
          aliases.push({ config, prefix: name.slice(0,-1), dir });
          if (dir) roots.add(path.join(dir, "components"));
          if (name.endsWith("components/*") || name.endsWith("ui/*")) roots.add(dir);
        }
      }
      if (config === "components.json") {
        for (const key of ["components", "ui"]) {
          const spec = data.aliases?.[key];
          if (typeof spec !== "string") continue;
          for (const { prefix, dir } of aliases) {
            if (spec.startsWith(prefix)) roots.add(path.join(dir, spec.slice(prefix.length)));
          }
        }
      }
    } catch {
      warnings.push(`${config}: cannot read local config; check aliases manually`);
    }
  }

  const seen = new Set();
  function walk(dir) {
    if (!within(root,dir) || seen.has(dir) || !exists(dir) ||
        relative(dir).split("/").some(p => p.startsWith(".") || excluded.has(p))) return;
    if (realpathSync(dir) !== dir || !statSync(dir).isDirectory()) return;
    seen.add(dir);
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name);
      if (item.isDirectory()) walk(file);
      if (!item.isFile() || !/\.[jt]sx?$/.test(file) || /\.(test|spec|stories|d)\.[jt]sx?$/.test(file)) continue;
      const source = readFileSync(file, "utf8");
      const names = exported(source);
      if (!names.length) continue;
      const imports = new Set();
      for (const {prefix, dir: alias} of aliases) {
        const base = path.resolve(root,alias);
        if (within(base,file)) imports.add(prefix + slash(path.relative(base,file)).replace(/\.[jt]sx?$/, ""));
      }
      components.push({ path: relative(file), exports: names, imports: [...imports] });
    }
  }
  for (const dir of roots) if (dir) walk(path.resolve(root, dir));
  return { application: root, aliases, components: components.sort((a,b) => a.path.localeCompare(b.path)), warnings };
}

export function inspectComponents(application) {
  const root = realpathSync(application);
  if (!statSync(root).isDirectory() || root.split(path.sep).some(dir => excluded.has(dir))) {
    throw Error("Expected a business application directory");
  }
  return inspect(root);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw Error("Usage: node inspect-components.mjs APPLICATION");
    console.log(JSON.stringify(inspectComponents(process.argv[2]), null, 2));
  } catch (error) {
    console.log(JSON.stringify({ error: error.message }));
    process.exitCode = 1;
  }
}
