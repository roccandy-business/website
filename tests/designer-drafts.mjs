// Run against a local Next server with: PORT=3000 node --test tests/designer-drafts.mjs
import { test } from "node:test";
import { chromium, expect } from "@playwright/test";

const origin = "http://127.0.0.1:" + (process.env.PORT || "3000");

async function designer(t, width) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height: 850 } });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  return page;
}

const short = origin + "/design?type=text&variant=short";
const long = origin + "/design?type=text&variant=long";
const ready = (page) => page.locator('[aria-busy=false]:has(nav[aria-label="Switch candy designer"])').waitFor();
async function switchTo(page, name) {
  const menu = page.getByRole("navigation", { name: "Switch candy designer" });
  await Promise.all([page.waitForEvent("load"), menu.getByRole("link", { name }).click()]);
  await ready(page);
}

for (const width of [390, 1440]) {
  test("designer memory at " + width + "px", async (t) => {
    const page = await designer(t, width);
    const text = page.getByPlaceholder("Your text");
    const reset = page.getByRole("button", { name: "Start over" });
    await page.goto(long);
    await ready(page);
    await text.fill("HAPPY DAY");
    await switchTo(page, "Branded");
    await page.locator("#logo-upload").setInputFiles("public/quote/subtypes/branded.jpg");
    await expect(page.getByText("Change file (2mb max)")).toBeVisible();
    await switchTo(page, "Weddings");
    await page.getByRole("button", { name: "Both Names" }).click();
    await page.getByPlaceholder("Romeo").fill("SAM");
    await switchTo(page, "Text");
    await expect(page).toHaveURL(long);
    await expect(text).toHaveValue("HAPPY DAY");

    await page.goto(short);
    await ready(page);
    await expect(text).toHaveValue("");
    await page.getByRole("link", { name: /Resume saved design/ }).click();
    await expect(text).toHaveValue("HAPPY DAY");
    await page.evaluate(() => localStorage.setItem("roccandy-cart-v1", JSON.stringify([{
      id: "sample", type: "custom", categoryId: "custom-7-14", title: "CART", quantity: 50,
    }])));
    await page.goto(long + "&edit=sample");
    await expect(text).toHaveValue("CART");
    await text.fill("CART ONLY");
    await expect(reset).toHaveCount(0);
    await page.goto(long);
    await expect(text).toHaveValue("HAPPY DAY");
    page.once("dialog", (dialog) => dialog.accept());
    await Promise.all([page.waitForEvent("load"), reset.click()]);
    await ready(page);
    await expect(text).toHaveValue("");
    await switchTo(page, "Branded");
    await expect(page.getByText("Change file (2mb max)")).toBeVisible();
    await switchTo(page, "Weddings");
    await expect(page.getByPlaceholder("Romeo")).toHaveValue("SAM");

    const now = Date.now();
    await page.clock.setFixedTime(new Date(now + 23 * 3600000));
    await page.reload();
    await expect(page.getByPlaceholder("Romeo")).toHaveValue("SAM");
    await page.clock.setFixedTime(new Date(now + 25 * 3600000));
    await page.reload();
    await ready(page);
    await expect(page.getByPlaceholder("Romeo")).toHaveValue("");
    await expect(reset).toHaveCount(0);
  });
}

test("blocked IndexedDB leaves the form usable", async (t) => {
  const page = await designer(t, 390);
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await page.goto(short);
  await ready(page);
  await expect(page.getByText(/browser could not save/)).toBeVisible();
  await page.getByPlaceholder("Your text").fill("HAPPY");
  await expect(page.getByPlaceholder("Your text")).toHaveValue("HAPPY");
});
