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
    await page.waitForSelector("text=உங்கள் மருந்துகள்");
    await page.waitForSelector("text=அறிவுரைகளைக் கேட்க");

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
