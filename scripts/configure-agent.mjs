import fs from "node:fs";
import path from "node:path";

const begin = "<!-- design-kit:start -->";
const end = "<!-- design-kit:end -->";
const block = [
  begin,
  "## Design Kit",
  "",
  "For UI work use the design-kit skill when available. Start from `design-system/manifest.json`.",
  "Read the always group (design entry and project overrides), then only the current design, build or review group.",
  "Reuse application components. The bundled Showcase is reference code, not the application.",
  "Prefer Playwright for rendered UI checks. Report missing evidence as unverified.",
  end,
];

export function planInstructions(root, agent) {
  const names = { codex: ["AGENTS.md"], claude: ["CLAUDE.md"], both: ["AGENTS.md", "CLAUDE.md"] };
  if (!Object.hasOwn(names, agent)) throw new Error("Expected --agent codex|claude|both");
  return names[agent].map((name) => {
    const file = path.join(root, name);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink > 1))
      throw new Error("Unsafe instruction file: " + file);
    const before = stat ? fs.readFileSync(file) : null;
    const text = before?.toString("utf8") ?? "";
    if (before && (!before.equals(Buffer.from(text)) || text.includes("\0")))
      throw new Error("Expected UTF-8: " + file);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const markers = [...text.matchAll(/<!--\s*design-kit\b/gi)];
    const first = text.indexOf(begin);
    const last = text.indexOf(end);
    const body = block.join(eol);
    let next;
    if (markers.length) {
      if (
        markers.length !== 2 ||
        first < 0 ||
        last <= first ||
        !/(?:^\uFEFF?|\n)$/.test(text.slice(0, first)) ||
        !/^(?:\r?\n|$)/.test(text.slice(last + end.length))
      ) {
        throw new Error("Malformed or duplicate Design Kit block: " + file);
      }
      next = text.slice(0, first) + body + text.slice(last + end.length);
    } else {
      const gap = !text ? "" : text.endsWith("\n") ? eol : eol + eol;
      next = text + gap + body + eol;
    }
    return {
      name,
      file,
      before,
      next,
      mode: stat?.mode,
      action: !stat ? "create" : next === text ? "unchanged" : "update",
    };
  });
}
