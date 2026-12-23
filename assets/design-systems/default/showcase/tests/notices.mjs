import fs from "node:fs";
const files = [
  "LICENSE-shadcn.txt",
  "LICENSE-Inter.txt",
  "dist/THIRD-PARTY.md",
];
const notices = files
  .map((p) => fs.readFileSync(p, "utf8"))
  .join("\n\n")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;");
const p = "dist/index.html";
fs.writeFileSync(
  p,
  fs
    .readFileSync(p, "utf8")
    .replace(
      "</body>",
      () =>
        '<template id="license-notices"><pre>' +
        notices +
        "</pre></template></body>",
    ),
);
