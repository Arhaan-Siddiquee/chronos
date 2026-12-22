import { randomUUID } from "node:crypto";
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
    if (process.env.SITE_URL !== "http://localhost:4100/")
      throw Error("Use isolated local test service");
    await tab.goto(process.env.SITE_URL);
    await tab.getByText(/TRACE REPLAY/).waitFor();
    assert.equal(await button("Crash leader").count(), 0);
    await button("Open lab").click();
    await button("Register").click();
    await tab.getByLabel("Email").fill(randomUUID() + "@example.test");
    await tab.getByLabel("Password", { exact: true }).fill(randomUUID());
    await button("Create account").click();
    await button("Continue to lab").click();
    await tab.getByRole("combobox", { name: "Scenario" }).waitFor();
    await button("End").click();
    await button("Previous event").click();
    assert.equal(
      await tab.getByRole("spinbutton", { name: "Go to event" }).inputValue(),
      "449",
    );
    await link("Projects").click();
    await button("Import project").click();
    await button("ZIP archive").click();
    await tab.getByLabel("Project source").setInputFiles("dist/checkout.zip");
    await button("Run tests").click();
    await tab.getByText(/2 passed · 1 failed/).waitFor();
    await button("Retry check").click();
    await button("Run retry check").click();
    await tab.getByText(/FAIL · State changed/).waitFor();
    await tab.getByLabel("Export name").fill("chargeOnce");
    await button("Run retry check").click();
    await tab.getByText(/PASS · State was unchanged/).waitFor();
    await button("New import").click();
    await button("Files").click();
    await tab
      .getByLabel("Project source")
      .setInputFiles(
        ["checkout.ts", "checkout.test.ts", "money.ts", "package.json"].map(
          (x) => "examples/checkout/" + x,
        ),
      );
    await button("Run tests").click();
    await tab.getByText(/2 passed · 1 failed/).waitFor();
    await button("New import").click();
    await button("Folder").click();
    await tab.getByLabel("Project source").setInputFiles("examples/checkout");
    await button("Run tests").click();
    await tab.getByText(/2 passed · 1 failed/).waitFor();
    await link("Projects").click();
    await tab
      .getByLabel("Scenario file")
      .setInputFiles("examples/duplicate-debit.chronos");
    await tab.getByRole("spinbutton", { name: "Go to event" }).waitFor();
    assert.equal(
      await tab.getByRole("spinbutton", { name: "Go to event" }).inputValue(),
      "145",
    );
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
    await link("Account").click();
    await button("Sign out").click();
    await button("Sign in to lab").waitFor();
    await tab.goto(process.env.SITE_URL + "#builder");
    await button("Sign in to lab").waitFor();
    assert.equal(await button("Run").count(), 0);
    assert.deepEqual(errors, []);
    console.log("PASS web", viewport);
    await tab.close();
  }
} finally {
  await browser.close();
}
