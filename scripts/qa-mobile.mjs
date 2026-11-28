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

    await page.goto("http://localhost:3000", {
      timeout: 15000,
      waitUntil: "networkidle",
    });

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

    if (consoleErrors.length > 0) {
      throw new Error(`Uncaught page errors: ${consoleErrors.join("; ")}`);
    }

    console.log(
      "[PASS] All 4 screens strict at 390x844. Zero horizontal overflow and zero page errors."
    );
  } catch (err) {
    console.log(
      "[WARN] QA script failed:",
      err instanceof Error ? err.message : String(err)
    );
    process.exitCode = 1;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
})();
