import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const tab = await browser.newPage({ viewport, acceptDownloads: true });
    const errors = [];
    tab.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => tab.getByRole("button", { name, exact: true });
    const link = (name) => tab.getByRole("link", { name, exact: true });
    await tab.goto(
      process.env.SITE_URL ||
        "https://chronos-raft-lab.divinejelly32768.chatgpt.site/",
    );
    await button("Crash leader").waitFor();
    await button("Open playground").click();
    await button("End").click();
    await button("Previous event").click();
    assert.equal(
      await tab.getByRole("spinbutton", { name: "Go to event" }).inputValue(),
      "449",
    );
    await tab
      .getByRole("combobox", { name: "Scenario" })
      .selectOption({ label: "03 · Duplicate debit" });
    await tab
      .getByText("Bug · retry", { exact: true })
      .waitFor({ state: "attached" });
    await link("Verification").click();
    await button("Minimize failure").click();
    await tab.getByText("Verified replay").waitFor();
    await button("Compare corrected").click();
    await tab.getByText("0 violations · passed").waitFor();
    await button("Save").click();
    await button("Save locally").click();
    await tab.getByText(/Saved locally/).waitFor();
    await tab.reload();
    await link("Projects").click();
    await button("Saved").click();
    await tab.getByRole("button", { name: /01 Corrected/ }).waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS web", viewport);
    await tab.close();
  }
} finally {
  await browser.close();
}
