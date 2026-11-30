import { chromium } from "playwright";

(async () => {
  let browser;
  try {
    try {
      browser = await chromium.launch({ channel: "chrome" });
    } catch {
      browser = await chromium.launch();
    }

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const consoleErrors = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";
    await page.goto(baseUrl, {
      timeout: 15000,
      waitUntil: "networkidle",
    });

    // Load Demo Sample on Intake -> Confirm -> verifies Screen 2 Bridge updates
    await page.getByRole("button", { name: /Demo: Tamil/i }).click();
    await page.getByRole("button", { name: /Confirm & Open Doctor Bridge/i }).click();
    await page.waitForSelector("text=Chief Complaint");

    const tabs = ["1. Intake", "2. Bridge", "3. Rx", "4. Home"];
    for (const label of tabs) {
      await page.getByRole("button", { name: label }).click();
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth
      );
      if (width > 390) {
        throw new Error(
          `Horizontal overflow on "${label}"! Width: ${width}px`
        );
      }
    }

    // Confirm Home Companion received the shared demo prescriptions & Tamil localization
    await page.getByRole("button", { name: "4. Home" }).click();
    await page.waitForSelector("text=உங்கள் மருந்துகள் (3)");
    await page.waitForSelector("text=அறிவுரைகளைக் கேட்க");

    // Verify Rx 7-combination grid & marker toggle sync (1-1-1 -> all 3 markers, toggle Green Leaf off -> 1-0-1)
    await page.getByRole("button", { name: "3. Rx" }).click();
    await page.getByRole("button", { name: /1-1-1/i }).click();
    const formSun = page.locator("form").getByRole("button", { name: "Yellow Sun" });
    const formLeaf = page.locator("form").getByRole("button", { name: "Green Leaf" });
    const formMoon = page.locator("form").getByRole("button", { name: "Blue Moon" });
    if (
      (await formSun.getAttribute("aria-pressed")) !== "true" ||
      (await formLeaf.getAttribute("aria-pressed")) !== "true" ||
      (await formMoon.getAttribute("aria-pressed")) !== "true"
    ) {
      throw new Error("1-1-1 schedule did not select all 3 markers!");
    }
    await formLeaf.click();
    const grid101 = page.getByRole("button", { name: /1-0-1/i });
    if ((await grid101.getAttribute("aria-pressed")) !== "true") {
      throw new Error("Toggling Green Leaf off from 1-1-1 did not sync schedule back to 1-0-1!");
    }

    // Verify Printable Sticker Sheet Preview (A4 & 58mm Thermal) + Download export
    await page.getByRole("button", { name: /58mm Thermal Roll/i }).click();
    await page.getByRole("button", { name: /Preview Sticker Sheet/i }).click();
    await page.waitForSelector("text=1-0-0 · உணவுக்குப் பின்");
    await page.getByRole("button", { name: /A4 Sticker Sheet/i }).click();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Download Sheet/i }).click();
    const download = await downloadPromise;
    if (!download.suggestedFilename().endsWith("-a4.html")) {
      throw new Error(`Unexpected sticker download filename: ${download.suggestedFilename()}`);
    }

    // Verify strict session & prescription reset when loading a second patient on Intake
    await page.getByRole("button", { name: "1. Intake" }).click();
    await page.getByRole("button", { name: /Demo: Hinglish/i }).click();
    await page.getByRole("button", { name: /Confirm & Open Doctor Bridge/i }).click();
    await page.getByRole("button", { name: "4. Home" }).click();
    await page.waitForSelector("text=नमस्ते, Ramesh Verma");
    await page.waitForSelector("text=आपकी सक्रिय दवाइयाँ (2)");

    // Toggle dark mode and verify zero overflow + .dark class applied
    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    const hasDarkClass = await page.evaluate(() =>
      document.documentElement.classList.contains("dark")
    );
    if (!hasDarkClass) {
      throw new Error("Dark mode toggle did not apply .dark class!");
    }
    const darkWidth = await page.evaluate(
      () => document.documentElement.scrollWidth
    );
    if (darkWidth > 390) {
      throw new Error(`Horizontal overflow in dark mode! Width: ${darkWidth}px`);
    }

    // Confirm no tel:000 exists
    const tel000Count = await page.locator('a[href="tel:000"]').count();
    if (tel000Count > 0) {
      throw new Error("Unsafe tel:000 link still present in DOM!");
    }

    if (consoleErrors.length > 0) {
      throw new Error(`Uncaught page errors: ${consoleErrors.join("; ")}`);
    }

    console.log(
      "[PASS] All 4 screens + shared demo flow verified at 390x844. Zero overflow, zero tel:000, zero page errors."
    );
  } catch (err) {
    console.log(
      "[FAIL] QA script failed:",
      err instanceof Error ? err.message : String(err)
    );
    process.exitCode = 1;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
})();
