import { chromium } from "playwright-core";

const exe = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error" || msg.type() === "warning") errors.push(`[${msg.type()}] ${msg.text()}`); });
page.on("pageerror", (err) => errors.push(`[pageerror] ${err.message}`));

for (const path of ["/", "/game/blackjack", "/play/blackjack", "/play/poker", "/play/rummy", "/room/new?game=blackjack", "/room/NOTVALID"]) {
  await page.goto("http://localhost:3000" + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const links = await page.locator("a").evaluateAll((els) => els.map((e) => ({ text: (e.innerText || "").trim().slice(0, 50), href: e.getAttribute("href") })).filter((x) => x.text || x.href));
  const buttons = await page.locator("button").evaluateAll((els) => els.map((e) => ({ text: (e.innerText || "").trim().slice(0, 40), disabled: e.disabled })));
  console.log("==== " + path);
  console.log("LINKS: " + JSON.stringify(links));
  console.log("BUTTONS: " + JSON.stringify(buttons));
}
console.log("ERRORS: " + JSON.stringify(errors, null, 2));
await browser.close();
