import { chromium } from "playwright-core";
const exe = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const base = "http://localhost:3000";
const out = "C:\\Users\\RAVI\\AppData\\Local\\Temp\\opencode";
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
const logs = [];
const paths = ["/", "/game/blackjack", "/play/blackjack", "/play/poker", "/play/rummy", "/room/new?game=blackjack"];

for (const width of [360, 768, 1280]) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") logs.push(`${width} [${m.type()}] ${m.text()} @ ${m.location()?.url ?? ""}`); });
  page.on("pageerror", (e) => logs.push(`${width} [pageerror] ${e.message}`));
  for (const path of paths) {
    await page.goto(base + path, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      tinyText: [...document.querySelectorAll("p,span,li,button,a")].filter((e) => { const s = parseFloat(getComputedStyle(e).fontSize); return s > 0 && s < 10; }).length,
      buttons: [...document.querySelectorAll("button")].filter((e) => e.offsetParent !== null).length,
    }));
    console.log(`${width} ${path} scroll=${metrics.scrollWidth}/${metrics.clientWidth} overflow=${metrics.scrollWidth > metrics.clientWidth} tinyText=${metrics.tinyText}`);
    if (width === 360 || width === 1280) {
      const name = path.replace(/[^a-z]/gi, "_") || "home";
      await page.screenshot({ path: `${out}\\shufflex_${width}_${name}.png`, fullPage: false });
    }
  }
  await ctx.close();
}

// Multiplayer detail
const ctxA = await browser.newContext(); const ctxB = await browser.newContext();
const a = await ctxA.newPage(); const b = await ctxB.newPage();
for (const p of [a, b]) p.on("console", (m) => { if (["error","warning"].includes(m.type())) logs.push(`room [${m.type()}] ${m.text()}`); });
await a.goto(base + "/room/new?game=blackjack", { waitUntil: "domcontentloaded" });
await a.waitForTimeout(700);
await a.locator("#player-name").fill("Host");
await a.getByRole("button", { name: "Create room" }).click();
await a.waitForURL(/\/room\/[A-Z0-9]{6}$/);
const code = a.url().split("/").pop();
await b.goto(base + "/room/" + code, { waitUntil: "domcontentloaded" });
await b.locator("input[placeholder='Your name']").fill("Friend");
await b.getByRole("button", { name: "Join room" }).click();
await a.waitForTimeout(600);
const setup = a.getByRole("button", { name: "Set up table" });
console.log("room setup button=" + await setup.count());
if (await setup.count()) await setup.click();
await a.waitForTimeout(900);
console.log("A body: " + (await a.locator("body").innerText()).replace(/\s+/g," ").slice(0,400));
console.log("B body: " + (await b.locator("body").innerText()).replace(/\s+/g," ").slice(0,500));
await a.getByRole("button", { name: /^Bet / }).click().catch(() => console.log("A bet button missing"));
await a.waitForTimeout(900);
console.log("B after A bet: " + (await b.locator("body").innerText()).replace(/\s+/g," ").slice(0,400));
const c = await ctxB.newPage();
await c.goto(base + "/room/ZZZZZZ", { waitUntil: "domcontentloaded" });
await c.waitForTimeout(300);
console.log("invalid code: " + (await c.locator("body").innerText()).replace(/\s+/g," ").slice(0,250));
console.log("\nLOGS:");
for (const l of [...new Set(logs)].slice(0, 40)) console.log("- " + l);
await browser.close();
