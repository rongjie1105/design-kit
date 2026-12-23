import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = new URL("../dist/index.html", import.meta.url).href;
const engines = { chromium, firefox, webkit };
const folder = process.env.DK_CAPTURE
  ? "../references/screenshots/"
  : "test-results/";
fs.mkdirSync(folder, { recursive: true });
for (const name of (process.env.DK_BROWSERS || "chromium").split(",")) {
  const browser = await engines[name].launch(),
    failures = [],
    external = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 1470, height: 835 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(4500);
    page.on("pageerror", (e) => failures.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) external.push(r.url());
    });
    const role = (r, name) => page.getByRole(r, { name, exact: true });
    const btn = (n) => role("button", n);
    const click = (n) => btn(n).click();
    const shot = async (n) => {
      if (name === "chromium") {
        await page.mouse.move(1, 1);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({
          path: folder + n + ".png",
          animations: "disabled",
        });
      }
    };
    const visit = async () => {
      await page.goto(base);
      await page.locator(".pattern").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
    };
    async function fit(label) {
      const overflow = await page.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll(
            "main,.panel,.reading,.galleryGrid,.wide,.detail,.bench,.mail,[role=dialog],[role=alertdialog],[data-slot=table-container]",
          ),
        ]
          .filter((n) => n.scrollWidth > n.clientWidth + 1)
          .map((n) => [n.className, n.clientWidth, n.scrollWidth]),
      );
      assert.deepEqual(overflow, [], label + " " + JSON.stringify(overflow));
    }
    await visit();
    console.log(name, browser.version());
    assert.equal(await page.locator(".pattern").count(), 6);
    assert.deepEqual(
      await page.evaluate(() =>
        [".rail", ".side", ".top", ".gallery"].map(
          (s, i) =>
            document.querySelector(s).getBoundingClientRect()[
              i === 2 ? "height" : "width"
            ],
        ),
      ),
      [48, 244, 44, 752],
    );
    await shot("01-patterns");
    await btn("Dark theme").hover();
    await page.getByRole("tooltip").waitFor();
    await page.mouse.move(310, 540, {steps: 12});
    await page.getByRole("tooltip").waitFor({ state: "hidden" });
    await click("Data");
    assert.equal(await page.locator(".pattern").count(), 2);
    await page.getByLabel("Find a pattern").fill("zzzz");
    await click("Clear filters");
    await click("Layout");
    await role("menuitemradio", "List").click();
    await page.locator(".galleryGrid.List").waitFor();
    await role("tab", "Interactions").click();
    await page.getByText("Insert a block", { exact: true }).waitFor();
    await click("Projects");
    await shot("02-projects");
    await role("combobox", "Filter status").click();
    await role("option", "Completed").click();
    assert.equal(await page.locator("tbody tr").count(), 2);
    await page.getByLabel("Search projects").fill("absent");
    await click("Clear filters");
    await click("New project");
    await role("dialog", "New project").waitFor();
    await shot("03-create");
    await page.waitForFunction(() => document.activeElement?.id === "new-name");
    await page.keyboard.press("Shift+Tab");
    assert(
      await page.evaluate(
        () => !!document.activeElement?.closest("[role=dialog]"),
      ),
    );
    await page.getByLabel("Project name").fill("   ");
    await click("Create project");
    await page.getByRole("alert").waitFor();
    await page.keyboard.press("Escape");
    await page.locator("[role=dialog]").waitFor({ state: "hidden" });
    await page.waitForFunction(
      () =>
        document.activeElement?.textContent?.trim() === "New project" &&
        document.activeElement.tagName === "BUTTON",
    );
    await click("New project");
    await page.getByLabel("Project name").fill("Preview record");
    await click("Create project");
    await role("heading", "Preview record").waitFor();
    await page.getByLabel("Description").fill("Check this example");
    await click("Save changes");
    await page.getByText("Saved for this session").waitFor();
    await click("Delete project");
    await page.getByRole("alertdialog").waitFor();
    await page.waitForFunction(
      () => document.activeElement?.textContent?.trim() === "Cancel",
    );
    await click("Cancel");
    await role("heading", "Preview record").waitFor();
    await click("Delete project");
    await click("Delete");
    await page.locator("table").waitFor();
    assert.equal(await page.locator("tbody tr").count(), 7);
    await click("Navigation refresh");
    await shot("04-detail");
    await click("Document");
    const editor = page.getByLabel("Document text");
    await editor.fill("/");
    await page.getByRole("listbox").waitFor();
    await shot("05-document");
    await editor.press("ArrowDown");
    await editor.press("Enter");
    assert.equal(await editor.inputValue(), "## ");
    await click("Inbox");
    await page.getByText("Choose a theme", { exact: false }).first().click();
    await role("heading", "Choose a theme").waitFor();
    await shot("06-inbox");
    await click("Workbench");
    await shot("07-workbench");
    await click("Close reference");
    assert.equal(await page.locator(".bench article").count(), 0);
    await page.getByLabel("Session note", { exact: true }).fill("Draft idea");
    await click("Add note");
    await page.getByText("Draft idea").waitFor();
    await click("Toggle reference");
    await page.locator(".bench article").waitFor();
    await page.keyboard.press("Control+k");
    await page.getByLabel("Search workspace").fill("project");
    assert.equal(await page.locator(".result").count(), 7);
    await shot("08-search");
    await click("Components");
    await click("Reset search");
    await page.keyboard.press("Escape");
    await page.locator(".bench").waitFor();
    await click("Components");
    await shot("09-components");
    await role("checkbox", "Include notes").click();
    await role("switch", "Preview updates").click();
    const state = role("combobox", "Preview state");
    for (const option of ["Loading", "Empty", "Error"]) {
      await state.click();
      await role("option", option).click();
      if (option === "Loading")
        await page.locator("[data-slot=skeleton]").first().waitFor();
      if (option === "Empty") await click("Reset");
      if (option === "Error") await click("Retry");
    }
    await click("Foundations");
    await shot("10-foundations");
    await click("Dark theme");
    await page.locator("html.dark").waitFor();
    await click("Patterns");
    await shot("11-dark");
    await fit("dark");
    await click("Quick create");
    await page
      .getByLabel("Project name")
      .fill("跨语言测试 · " + "W".repeat(70));
    await click("Create project");
    await page.getByRole("heading", { name: /跨语言测试/ }).waitFor();
    await fit("long title");
    await click("Delete project");
    await page.getByRole("alertdialog").waitFor();
    await fit("long confirmation");
    await click("Delete");
    await click("Settings");
    await role("switch", "Compact project rows").click();
    await click("Projects");
    assert.equal(
      await page
        .locator("tbody td")
        .first()
        .evaluate((el) => Math.round(el.getBoundingClientRect().height)),
      44,
    );
    await click("Toggle sidebar");
    await page.locator(".app>.side").waitFor({ state: "detached" });
    await click("Toggle sidebar");
    for (const width of [1280, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 800 });
      await visit();
      await fit("gallery " + width);
      if (width === 390) await shot("12-mobile");
      for (const key of [
        "Projects",
        "Components",
        "Document",
        "Inbox",
        "Workbench",
        "Foundations",
        "Settings",
        "Patterns",
      ]) {
        if (width <= 980) await click("Open navigation");
        await click(key);
        await page.locator(".top").getByText(key, { exact: true }).waitFor();
        await fit(key + " " + width);
        if (key === "Projects") {
          await click("New project");
          await page.getByRole("dialog").waitFor();
          await fit("create " + width);
          await click("Cancel");
          await click("Navigation refresh");
          await fit("detail " + width);
        }
      }
      await page.locator(".pattern").last().click();
      await page.getByLabel("Search workspace").waitFor();
      await fit("search " + width);
    }
    assert.deepEqual(failures, []);
    assert.deepEqual(external, []);
    console.log(
      "PASS · offline, shell metrics, gallery, filter, modal, create, edit, cancel/delete, editor, inbox, split view, search, states, theme, density, overflow. No page errors or external HTTP requests.",
    );
  } finally {
    await browser.close();
  }
}
