import { chromium } from "playwright-core";
const exe = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const base = "http://localhost:3000";
const out = "C:\\Users\\RAVI\\AppData\\Local\\Temp\\opencode";
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
for (const width of [360, 768, 1280]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  for (const [name, path, marker] of [
    ["home", "/", "Choose your game"],
    ["bj", "/play/blackjack", "Place your bet"],
    ["poker", "/play/poker", "Deal the first hand"],
    ["rummy", "/play/rummy", "Deal 13 cards"],
  ]) {
    await page.goto(base + path, { waitUntil: "domcontentloaded" });
    await page.getByText(marker, { exact: false }).first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}\\sx_${width}_${name}.png` });
    console.log(`${width} ${name} ok`);
  }
  await ctx.close();
}
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(base + "/room/ZZZZZZ", { waitUntil: "domcontentloaded" });
await page.getByText("Room unavailable").waitFor({ timeout: 15000 }).catch(() => console.log("no room unavailable state"));
console.log("invalid: " + (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));
await browser.close();
