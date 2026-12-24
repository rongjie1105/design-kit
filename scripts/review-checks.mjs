import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

export function scanColors(project) {
  const sources = [],
    matches = [];
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      const name = relative(project, file).replaceAll("\\", "/");
      if (entry.isDirectory()) {
        if (
          !["node_modules", "dist", "design-system"].includes(entry.name) &&
          name !== "src/components/ui"
        )
          walk(file);
      } else if (entry.isFile() && /\.(?:css|s[ac]ss|less|[jt]sx?|vue|svelte|html)$/i.test(name)) {
        sources.push(name);
        const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, (m) =>
          m.replace(/[^\n]/g, " "),
        );
        code.split("\n").forEach((line, i) => {
          if (line.trimStart().startsWith("//")) return;
          for (const found of line.matchAll(
            /#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{4}|[a-f\d]{3})\b/gi,
          )) {
            if (/(?:href\s*=|url\()\s*['"]?\s*$/i.test(line.slice(0, found.index))) continue;
            matches.push({ file: name, line: i + 1, column: found.index + 1, value: found[0] });
          }
        });
      }
    }
  }
  walk(join(project, "src"));
  return {
    status: !sources.length ? "not_verified" : matches.length ? "failed" : "passed",
    actual: { sources, matches },
    recommendation: "核对源码命中位置与语义变量，排除选择器等误报。",
  };
}

export function layoutResult(measurements) {
  const overflow = measurements.filter((m) => m.scrollWidth > m.clientWidth + 1);
  return {
    status: !measurements.length ? "not_verified" : overflow.length ? "failed" : "passed",
    actual: { measurements, overflow },
    recommendation: "核实是否为预期滚动，检查最小宽度、换行和窄屏列布局。",
  };
}

// Runs in the Playwright page, without host dependencies.
export function measure() {
  return [
    ...document.querySelectorAll(
      "html,main,[role=main],dialog[open],[role=dialog],[role=alertdialog],[data-slot=table-container]",
    ),
  ]
    .filter((el) => el.clientWidth > 0)
    .map((el, i) => ({
      element: el.id ? "#" + el.id : el.localName + "[" + i + "]",
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
}

export function focusResult({ rejected, closed, restored }) {
  return {
    status: rejected && closed && restored ? "passed" : "failed",
    actual: { rejected, closed, restored },
    recommendation: "拒绝空白输入，Esc 关闭后主动将焦点还给创建按钮。",
  };
}

export function verdict(checks) {
  if (checks.some((c) => c.status === "failed" && c.severity === "error")) return "failed";
  if (!checks.length || checks.some((c) => c.status === "not_verified")) return "not_verified";
  return "passed";
}

export function compare(checks, previous) {
  return previous.checks
    .filter((c) => c.status === "failed")
    .map((c) => {
      const { ruleId, viewport, theme, scenario } = c;
      const current = checks.find(
        (item) =>
          item.ruleId === ruleId &&
          item.viewport === viewport &&
          item.theme === theme &&
          (item.scenario ?? undefined) === scenario,
      );
      return {
        ruleId,
        ...(scenario !== undefined ? { scenario } : {}),
        viewport,
        theme,
        before: c.status,
        after: current?.status ?? "not_verified",
      };
    });
}
