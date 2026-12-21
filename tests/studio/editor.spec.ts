import { test, expect, type Page, type FrameLocator } from "@playwright/test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
const errors = new WeakMap<Page, string[]>();
const studio = (page: Page) =>
  page.frameLocator('iframe[title="Roc Candy Mockup Studio"]');
async function ready(page: Page, url = "/") {
  await page.goto(url);
  await studio(page).locator(".layer .nm").first().click();
  await expect(studio(page).getByLabel("Layer text")).toBeVisible();
  await expect(studio(page).locator("#canonical svg path")).not.toHaveCount(0);
}
async function range(ui: FrameLocator, selector: string, value: string) {
  await ui.locator(selector).evaluate((e, v) => {
    (e as HTMLInputElement).value = v;
    e.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}
async function apply(page: Page) {
  await studio(page).locator("#useOrder").click();
  await expect(page.getByTestId("applied")).not.toBeEmpty();
  return JSON.parse((await page.getByTestId("applied").textContent())!);
}
async function label(page: Page, width = 800, height = 240) {
  const bytes = await sharp({
    create: { width, height, channels: 4, background: "#e63946" },
  })
    .png()
    .toBuffer();
  await studio(page).locator("#fileIn").setInputFiles({
    name: "Native label.png",
    mimeType: "image/png",
    buffer: bytes,
  });
  await expect(studio(page).locator(".layer .nm").first()).toContainText(
    "Native label",
  );
  return bytes;
}
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on("pageerror", (e) => list.push(e.message));
  await ready(page);
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

test("matches supplied tool rail, stage, collapsible settings and inline layers", async ({
  page,
}) => {
  const ui = studio(page);
  await expect(ui.getByRole("navigation", { name: "Tools" })).toBeVisible();
  for (const tool of [
    "Move",
    "Box select",
    "Lasso",
    "Remove colour",
    "Eyedropper",
    "Paint brush",
    "Recolour image",
    "Eraser",
    "Magic select",
    "Text",
    "Curve top",
    "Curve bottom",
    "Heart",
    "Images",
  ])
    await expect(
      ui.locator(".rail").getByRole("button", { name: tool, exact: true }),
    ).toBeVisible();
  await expect(ui.locator(".side h2")).toHaveText([
    "Whole design Reset",
    "Export",
    "Jacket ",
    "Colours",
    "Layers Duplicate",
    "Production & proofs",
  ]);
  const rail = (await ui.locator(".rail").boundingBox())!,
    stage = (await ui.locator(".stage").boundingBox())!,
    side = (await ui.locator(".side").boundingBox())!;
  expect(rail.width).toBeLessThan(90);
  expect(rail.x + rail.width).toBeLessThanOrEqual(stage.x);
  expect(side.x).toBeGreaterThan(stage.x + stage.width - 1);
  await expect(ui.locator(".layer.on .props")).toBeVisible();
  await expect(ui.getByText("Selected layer", { exact: true })).toHaveCount(1); // colour target, never a duplicate editor panel
  await ui.getByRole("button", { name: "Export", exact: true }).click();
  await expect(ui.locator("#expFmt")).toBeHidden();
  await ui.getByRole("button", { name: "Export", exact: true }).click();
  await page.screenshot({
    path: "test-results/studio-admin-experience.png",
    fullPage: true,
  });
});
test("saves complete lettering, curved layers, complex jackets and their colour specifications", async ({
  page,
}) => {
  const ui = studio(page);
  await ui.getByLabel("Layer text").fill("THANK YOU KARRI");
  await ui.locator("#jStyle").selectOption("segmented");
  await ui.locator("#jSeg").selectOption("12");
  await range(ui, "#jRing", ".25");

  await ui.locator("#jCols").selectOption("3");
  await ui.locator("[data-add=arctop]").click();
  await ui.getByLabel("Layer text").fill("TOP NAME");
  await ui.getByLabel("Font", { exact: true }).selectOption("Montserrat");
  const saved = await apply(page);
  expect(saved.layers[0].text).toBe("THANK YOU KARRI");
  expect(saved.layers[1]).toMatchObject({
    text: "TOP NAME",
    font: "montserrat",
    curve: "up",
  });
  expect(saved.jacket.advanced).toMatchObject({
    segments: 12,
    ring: 0.25,
  });
  expect(saved.jacket.colours).toHaveLength(3);
  await expect(ui.locator("#productionSpec")).toContainText(
    "clockwise from 12",
  );
  await expect(
    ui.locator("#canonical [data-advanced-jacket]:has(> :not(defs))").first(),
  ).toHaveAttribute("data-advanced-jacket", "12");
});
test("colour targets, custom swatches, background, design size and presentation are integrated", async ({
  page,
}) => {
  const ui = studio(page);
  await ui.getByRole("button", { name: "Background", exact: true }).click();
  await ui.getByRole("textbox", { name: "Hex colour code" }).fill("#aabbcc");
  await ui.locator("#addSwatch").click();
  await range(ui, "#zoom", "80");
  await range(ui, "#boxsize", "70");
  await ui.locator("#present").click();
  await expect(ui.locator(".rail")).toBeHidden();
  await expect(ui.locator(".side")).toBeHidden();
  await expect(ui.locator("#presentCap")).toHaveText("Studio fixture");
  await ui.locator("#present").click();
  const saved = await apply(page);
  expect(saved.presentation).toMatchObject({
    background: "#aabbcc",
    designScale: 0.8,
  });
  await expect(ui.locator("[data-studio-scene]")).toHaveAttribute(
    "transform",
    /scale\(0.8\)/,
  );
});
test("edits image pixels on the stage with selections, splits, eraser and undo", async ({
  page,
}) => {
  const ui = studio(page);
  await label(page);
  await ui.locator("[data-tool=magic]").click();
  const box = (await ui.locator("#ov").boundingBox())!;
  // Image is centred on the face, at (545,660) in the application's scene.
  await ui.locator("#ov").click({
    position: { x: (545 / 1772) * box.width, y: (660 / 1300) * box.height },
  });
  await expect(ui.locator("#maskActs")).toBeVisible();
  await ui.locator("#maskCopy").click();
  await expect(ui.locator(".layer")).toHaveCount(5);
  await ui.locator("#undo").click();
  await expect(ui.locator(".layer")).toHaveCount(4);
  await ui.locator("[data-tool=erase]").click();
  await ui.locator("#ov").click({
    position: { x: (545 / 1772) * box.width, y: (660 / 1300) * box.height },
  });
  const saved = await apply(page);
  expect(saved.layers).toHaveLength(2);
  expect(saved.layers[1].image).toMatch(/^candy-asset:/);
  await expect(
    page.getByRole("dialog", { name: "Edit artwork pixels" }),
  ).toHaveCount(0);
});
test("paints the actual shared jacket, exports it, and can undo the stroke", async ({
  page,
}) => {
  const ui = studio(page);
  await ui.locator("[data-tool=brush]").click();
  const box = (await ui.locator("#ov").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.51, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45, {
    steps: 5,
  });
  await page.mouse.up();
  await expect(ui.locator(".layer")).toHaveCount(4);
  const saved = await apply(page);
  expect(saved.layers[0]).toMatchObject({ surface: "jacket", frame: "scene" });
  expect(saved.layers[0].image).toMatch(/^candy-asset:/);
  const download = page.waitForEvent("download");
  await ui.locator("#export").click();
  const file = await download;
  expect((await readFile((await file.path())!)).length).toBeGreaterThan(1000);
  await ui.locator("#undo").click();
  await expect(ui.locator(".layer")).toHaveCount(3);
});
test("native uploads, blank-label editing and cropped JPEG/project round trips preserve resolution", async ({
  page,
}) => {
  const ui = studio(page);
  await label(page, 3000, 1000);
  await ui.locator("#jEye").click();
  await expect(
    ui.locator("#canonical [data-advanced-jacket]:has(> :not(defs))"),
  ).toHaveCount(0);
  await ui.locator("#expCrop").check();
  await ui.locator("#expFmt").selectOption("jpeg");
  const download = page.waitForEvent("download");
  await ui.locator("#export").click();
  const file = await download;
  const metadata = await sharp(await readFile((await file.path())!)).metadata();
  expect(metadata).toMatchObject({ format: "jpeg", width: 3000, height: 1000 });
  const projectDownload = page.waitForEvent("download");
  await ui.locator("#saveProj").click();
  const project = await readFile((await (await projectDownload).path())!);
  const parsed = JSON.parse(project.toString());
  expect(parsed.design.presentation.hideCandy).toBe(true);
  expect(Object.keys(parsed.assets)).toHaveLength(1);
  await ui.locator("#projIn").setInputFiles({
    name: "portable.json",
    mimeType: "application/json",
    buffer: project,
  });
  await expect(ui.locator(".layer")).toHaveCount(4);
  const saved = await apply(page);
  expect(saved.layers[1]).toMatchObject({
    imageWidth: 3000,
    imageHeight: 1000,
  });
});
test("library save cannot silently discard unapplied artwork and recovery survives closing", async ({
  page,
}) => {
  await ready(page, "/?embedded&scope=order-a");
  const ui = studio(page);
  await ui.getByLabel("Layer text").fill("KEEP THIS ARTWORK");
  await ui.locator("#saveLibrary").click();
  await expect(ui.locator("#integrationStatus")).toContainText(
    "Saved to library",
  );
  expect((await ui.locator(".stage").boundingBox())!.height).toBeGreaterThan(
    300,
  );
  await ui.locator("#closeStudio").click();
  await expect(
    page.getByRole("group", { name: "Unapplied artwork" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Keep recovery draft & close" })
    .click();
  await page.getByRole("button", { name: "Reopen Studio" }).click();
  await studio(page)
    .getByRole("button", { name: "Recovered work", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Restore draft", exact: true })
    .click();
  await studio(page)
    .getByRole("button", { name: "KEEP THIS ARTWORK", exact: true })
    .click();
  await expect(studio(page).getByLabel("Layer text")).toHaveValue(
    "KEEP THIS ARTWORK",
  );
});
test("scopes recovery by order and preserves original documents when opened", async ({
  page,
}) => {
  const ui = studio(page);
  await expect(ui.locator("#integrationStatus")).toHaveText("");
  await ready(page, "/?scope=order-a");
  await studio(page).getByLabel("Layer text").fill("ORDER A");
  await page.waitForTimeout(900);
  await ready(page, "/?scope=order-b");
  await expect(page.getByRole("button", { name: "Restore draft" })).toHaveCount(
    0,
  );
  await ready(page, "/?scope=order-a");
  await studio(page)
    .getByRole("button", { name: "Recovered work", exact: true })
    .click();
  await page.getByRole("button", { name: "Restore draft" }).click();
  await studio(page)
    .getByRole("button", { name: "ORDER A", exact: true })
    .click();
  await expect(studio(page).getByLabel("Layer text")).toHaveValue("ORDER A");
});
test("retains legacy geometry and supports a narrow workspace", async ({
  page,
}) => {
  await ready(page, "/?legacy");
  await expect(studio(page).locator("#jStyle")).toHaveValue("legacy");
  await expect(
    studio(page).locator("#canonical [data-advanced-jacket]:has(> :not(defs))"),
  ).toHaveCount(0);
  const saved = await apply(page);
  expect(saved.schemaVersion).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(studio(page).locator("[data-add=text]")).toBeVisible();
  await studio(page).locator("[data-add=text]").click();
  await expect(studio(page).getByLabel("Layer text")).toHaveValue("NAME");
  await page.screenshot({
    path: "test-results/studio-admin-mobile.png",
    fullPage: true,
  });
});
test("shows lettering service failures inside the canvas instead of concealing the warning", async ({
  page,
}) => {
  await page.route("**/api/admin/design/text", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Lettering service temporarily unavailable",
      }),
    }),
  );
  await studio(page).getByLabel("Layer text").fill("VISIBLE SERVICE FAILURE");
  await expect(studio(page).getByRole("alert")).toBeVisible();
  await expect(studio(page).getByRole("alert")).toContainText(
    "Lettering service temporarily unavailable",
  );
});

test("library loads on demand, searches and pages without disturbing artwork", async ({
  page,
}) => {
  const requests: URL[] = [];
  await page.route("**/api/admin/design/library?*", (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        designs: [
          {
            id: "77777777-7777-4777-8777-777777777777",
            name: url.searchParams.get("q") ? "Label match" : "Saved template",
            revision: 2,
            updatedAt: "2026-11-10T00:00:00Z",
            design: null,
          },
        ],
        count: 25,
        page: Number(url.searchParams.get("page")),
        revisions: [],
      }),
    });
  });
  expect(requests).toHaveLength(0);
  const ui = studio(page);
  await ui.getByLabel("Layer text").fill("KEEP MY CURRENT DESIGN");
  const originalHeight = (await page.locator("iframe").boundingBox())!.height;
  await ui.getByRole("button", { name: "Library", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Design library" });
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByRole("link", { name: /Saved template/ }),
  ).toBeVisible();
  await drawer
    .getByRole("textbox", { name: "Search design library" })
    .fill("Label");
  await drawer.getByRole("button", { name: "Search", exact: true }).click();
  await expect(drawer.getByRole("link", { name: /Label match/ })).toBeVisible();
  await drawer.getByRole("button", { name: "Next", exact: true }).click();
  await expect(drawer.getByText("Page 2 of 2")).toBeVisible();
  expect(requests.at(-1)?.searchParams.get("q")).toBe("Label");
  expect(requests.at(-1)?.searchParams.get("page")).toBe("1");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(ui.getByLabel("Layer text")).toHaveValue(
    "KEEP MY CURRENT DESIGN",
  );
  expect((await page.locator("iframe").boundingBox())!.height).toBe(
    originalHeight,
  );
  await page.screenshot({
    path: "test-results/studio-compact-workspace.png",
    fullPage: true,
  });
});

test("opens data-only prototype projects into the shared renderer", async ({
  page,
}) => {
  const ui = studio(page);
  const project = {
    v: 1,
    caption: "Imported prototype",
    jacket: {
      style: "pin",
      segments: 6,
      cols: 3,
      ring: 0.2,
      gap: 0.15,
      colorA: "#ff0000",
      colorB: "#00ff00",
      colorC: "#0000ff",
      face: "#ffffff",
      pin: "#ffffff",
    },
    layers: [
      {
        id: 1,
        type: "arc",
        name: "Top",
        text: "THANK YOU KARRI",
        font: "Montserrat",
        size: 45,
        x: 462,
        y: 470,
        radiusF: 0.72,
        side: "top",
        visible: true,
        opacity: 1,
        clip: true,
      },
    ],
  };
  await ui.locator("#projIn").setInputFiles({
    name: "original.rcmock.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await ui
    .getByRole("button", { name: "THANK YOU KARRI", exact: true })
    .click();
  await expect(ui.getByLabel("Layer text")).toHaveValue("THANK YOU KARRI");
  const saved = await apply(page);
  expect(saved.jacket.advanced.segments).toBe(6);
  expect(saved.layers[0].curve).toBe("up");
});

test("persists multiline spacing and creates a local font artwork copy", async ({
  page,
}) => {
  const ui = studio(page);
  await ui.getByLabel("Layer text").fill("THANK\nYOU");
  await range(ui, '[data-k="lineHeight"]', "0.95");
  await ui
    .locator("[data-local-font]")
    .setInputFiles("public/design-fonts/RobotoSlab.ttf");
  await expect(
    ui.getByText("RobotoSlab lettering", { exact: true }),
  ).toBeVisible();
  const saved = await apply(page);
  expect(saved.layers[0]).toMatchObject({
    lineHeight: 0.95,
    visible: false,
    font: "site",
  });
  expect(saved.layers[1].image).toMatch(/^candy-asset:/);
});

test("dragging layers changes stacking, supports undo and saves the panel order", async ({ page }) => {
  const ui = studio(page);
  const rows = ui.locator("#layers .layer");
  const grips = rows.locator(".grip");
  await ui.getByLabel("Layer text").fill("FRONT");
  const scene = ui.locator("#canonical [data-studio-scene]").first();
  await expect(scene).toContainText("FRONT");
  await expect(rows.last().locator(".nm")).toHaveText("Jacket");
  await grips.first().dragTo(grips.last());
  await expect(rows.last().getByLabel("Layer text")).toHaveValue("FRONT");
  await expect.poll(() => scene.evaluate((el) =>
    Boolean(el.querySelector("text")!.compareDocumentPosition(el.querySelector("[data-jacket-ring]")!) & Node.DOCUMENT_POSITION_FOLLOWING),
  )).toBe(true);
  await ui.locator("#undo").click();
  await expect(rows.first().getByLabel("Layer text")).toHaveValue("FRONT");
  await ui.locator("#redo").click();
  await expect(rows.last().getByLabel("Layer text")).toHaveValue("FRONT");
  await rows.first().locator(".nm").dragTo(grips.nth(1));
  await expect(rows.first().locator(".nm")).toHaveText("Jacket");
  const saved = await apply(page);
  expect(saved.presentation.studioLayerOrder).toEqual([
    saved.layers[0].id, "__inner_circle__", "__jacket__",
  ]);
});

test("legacy layers keep their stacking after applying, reopening and restoring the default", async ({ page }) => {
  await ready(page, "/?embedded&legacy");
  const ui = studio(page);
  const grips = ui.locator("#layers .grip");
  await ui.getByLabel("Layer text").fill("NAME");
  await grips.first().dragTo(grips.last());
  const scene = ui.locator("#canonical [data-studio-scene]").first();
  await expect(scene.locator(":scope > g:first-child")).toContainText("NAME");
  await apply(page);
  await page.getByRole("button", { name: "Reopen Studio" }).click();
  await expect(ui.locator(".layer").last().getByLabel("Layer text")).toHaveValue("NAME");
  await grips.last().dragTo(grips.first());
  await expect(ui.locator(".layer").last().locator(".nm")).toHaveText("Jacket");
  await ui.locator("#useOrder").click();
  await expect(page.getByRole("button", { name: "Reopen Studio" })).toBeVisible();
  await page.getByRole("button", { name: "Reopen Studio" }).click();
  await expect(ui.locator(".layer").last().locator(".nm")).toHaveText("Jacket");
});

test("cancelling a panel drag leaves the selected text and order alone", async ({ page }) => {
  const ui = studio(page);
  const rows = ui.locator("#layers .layer");
  await rows.last().scrollIntoViewIfNeeded();
  const start = (await rows.last().locator(".grip").boundingBox())!;
  const end = (await rows.nth(1).locator(".grip").boundingBox())!;
  await page.mouse.move(start.x + 6, start.y + 10);
  await page.mouse.down();
  await page.mouse.move(end.x + 6, end.y + 10, { steps: 5 });
  await expect(rows.nth(1)).toHaveClass(/drop-before/);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(ui.locator(".dragging, .drop-before, .drop-after")).toHaveCount(0);
  await expect(rows.last().locator(".nm")).toHaveText("Jacket");
  await expect(rows.first().getByLabel("Layer text")).toBeVisible();
});

test("the whole editable layer field supports vertical dragging and horizontal selection", async ({ page }) => {
  const ui = studio(page);
  const field = ui.getByLabel("Layer text");
  const rows = ui.locator("#layers .layer");
  await field.fill("STUDIO TEXT\nLINE TWO");
  await field.click();
  await expect(field).toBeFocused();
  await field.press("End");
  await field.press("!");
  const value = await field.inputValue();
  expect(value).toContain("!");
  await field.evaluate((el) => el.scrollIntoView({block: "center", behavior: "instant"}));
  await field.hover();
  const box = (await field.boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + 29);
  await page.mouse.down();
  await page.mouse.move(box.x + 52, box.y + 29, { steps: 6 });
  await page.mouse.up();
  expect(await field.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)).toBeGreaterThan(0);
  await field.dragTo(rows.last().locator(".nm"), {
    sourcePosition: { x: 16, y: 29 },
  });
  await expect(rows.last().getByLabel("Layer text")).toHaveValue(value);
  await field.dragTo(rows.first().locator(".nm"), {
    sourcePosition: { x: box.width - 8, y: box.height - 8 },
  });
  await expect(rows.first().getByLabel("Layer text")).toHaveValue(value);
});
