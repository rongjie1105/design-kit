import { realpathSync, statSync } from "node:fs";
import path from "node:path";
import { exists, readObject, within } from "./design-system.mjs";

export const has = (dir, file) => exists(path.join(dir, file));
export const markers = ["package.json", "index.html", "components.json"];
const workspace = ["pnpm-workspace.yaml", "lerna.json", "nx.json", "turbo.json"];

export function parents(dir) {
  const result = [];
  for (;;) {
    result.push(dir);
    if (has(dir, ".git")) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return result;
}

function boundary(dirs) {
  if (has(dirs.at(-1), ".git")) return dirs.at(-1);
  // Outside Git, do not use the filesystem root as a search scope.
  const group = dirs.find(
    (dir) =>
      workspace.some((f) => has(dir, f)) ||
      (has(dir, "package.json") && !!packageInfo(dir).workspaces),
  );
  return (
    group ??
    dirs.find(
      (dir) =>
        markers.some((f) => has(dir, f)) || has(dir, "design-system") || has(dir, "DESIGN.md"),
    ) ??
    dirs[0]
  );
}

export function packageInfo(dir) {
  const file = path.join(dir, "package.json");
  if (!exists(file)) return {};
  if (!within(dir, realpathSync(file)) || !statSync(file).isFile()) {
    throw new Error(`Invalid package file: ${file}`);
  }
  try {
    return readObject(file);
  } catch {
    throw new Error(`Cannot parse ${file}`);
  }
}

// Keep discovery and read-only asset checks inside the same project boundary.
export function projectScope(dirs, root = boundary(dirs)) {
  const end = dirs.indexOf(root);
  if (end < 0) throw new Error("Application is outside the project boundary");
  return dirs.slice(0, end + 1);
}
