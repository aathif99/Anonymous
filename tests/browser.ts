import { chromium, firefox, webkit } from "playwright";
import { createApp } from "../server/app.ts";
import express from "express";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import path from "node:path";
const origin = "http://localhost:3637";
process.env.DEMO_PASSWORD = randomUUID();
const app = createApp(origin, true);
app.use(express.static("dist"));
app.get("/{*path}", (_, res) => res.sendFile(path.resolve("dist/index.html")));
const channel = process.env.BROWSER_CHANNEL || "msedge";
const browser = await (channel === "firefox"
  ? firefox.launch()
  : channel === "webkit"
    ? webkit.launch()
    : chromium.launch({ channel }));
const server = app.listen(3637, "127.0.0.1");
try {
  const page = await browser.newPage(),
    admin = await browser.newPage();
  const errors: string[] = [];
  for (const p of [page, admin]) {
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(15000);
  }
  await page.goto(origin);
  await page.locator("textarea").waitFor();
  await admin.goto(origin + "/admin/login");
  await admin.fill("[name=email]", "demo@example.test");
  await admin.fill("[name=password]", process.env.DEMO_PASSWORD);
  await admin.getByText("Login", { exact: true }).click();
  await admin.getByText("No messages here").waitFor();
  async function sizes() {
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1024, 768],
      [1920, 1080],
      [1440, 900],
    ]) {
      for (const p of [page, admin]) {
        await p.setViewportSize({ width, height });
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          p.url() + " " + width,
        );
      }
      if (
        !(await page.locator("html.dark").count()) &&
        (width === 1440 || width === 390)
      )
        await page.screenshot({
          path: "test-results/home" + width + ".png",
          fullPage: true,
        });
    }
  }
  await sizes();
  assert.equal(await page.getByText("Privacy info").count(), 0);
  await page.getByLabel("Use dark mode").click();
  await page.reload();
  await page.getByLabel("Use light mode").waitFor();
  await page.fill(
    "textarea",
    "Hello ආයුබෝවන් தமிழ் 😀\n<img src=x onerror=alert(1)> " + "word ".repeat(100),
  );
  await page.getByText("Send Anonymously").click();
  await page
    .getByText("Message Sent Successfully!")
    .waitFor()
    .catch(async (e) => {
      console.log(await page.locator("body").innerText(), errors);
      throw e;
    });
  await admin.getByText("Read Full Message").click();
  await admin.getByText("Read", { exact: true }).waitFor();
  assert.equal(await admin.locator("article img").count(), 0);
  await admin.getByTitle("Favourite", { exact: true }).click();
  await admin.getByTitle("Remove favourite").waitFor();
  await admin.getByTitle("Archive", { exact: true }).click();
  await admin.getByText("Archived Messages", { exact: true }).first().click();
  await admin.getByTitle("Restore").click();
  await admin.getByText("All Messages", { exact: true }).click();
  await admin.getByTitle("Archive", { exact: true }).waitFor();
  await page.getByText("Send Another Message").click();
  await sizes();
  await admin.getByLabel("Search messages").fill("missing");
  await admin.getByText("No messages here").waitFor();
  await admin.getByLabel("Search messages").fill("Hello");
  await admin.getByTitle("Delete", { exact: true }).click();
  await admin.getByRole("button", { name: "Delete permanently" }).click();
  await admin.getByText("No messages here").waitFor();
  await admin.setViewportSize({ width: 375, height: 812 });
  await admin.getByLabel("Menu", { exact: true }).click();
  await admin.getByText("Settings", { exact: true }).click();
  await admin.getByText("QR code").click();
  await admin.locator('svg[width="192"]').waitFor();
  await admin.getByLabel("Accept incoming messages").uncheck();
  await admin.getByText("Save settings").click();
  await admin.getByText("Settings saved.").waitFor();
  await page.reload();
  await page
    .getByText("Anonymous messages are temporarily unavailable.")
    .waitFor();
  await admin.getByLabel("Menu", { exact: true }).click();
  await admin.getByText("Logout", { exact: true }).click();
  await admin.waitForURL("**/admin/login");
  assert.deepEqual(errors, []);
  console.log("Browser workflows passed");
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
