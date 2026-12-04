import { chromium } from "playwright-core";

const exe = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const base = "http://localhost:3000";
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const problems = [];
page.on("console", (msg) => { if (msg.type() === "error") problems.push(`console.error: ${msg.text()} @ ${msg.location()?.url ?? ""}`); });
page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
page.on("response", (res) => { if (res.status() >= 400 && !res.url().includes("ZZZZZZ") && !res.url().includes("NOTVALID")) problems.push(`HTTP ${res.status()} ${res.url()}`); });
const body = async (p = page) => (await p.locator("body").innerText()).replace(/\s+/g, " ");
const goto = async (p, path) => { await p.goto(base + path, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(350); };

// ---------- Navigation ----------
console.log("\n### NAVIGATION");
await goto(page, "/");
for (const slug of ["blackjack", "poker", "rummy"]) {
  const card = page.locator(`a[href="/game/${slug}"]`).filter({ hasText: "players" }).first();
  await card.click();
  await page.waitForURL(`**/game/${slug}`);
  console.log(`home card ${slug} -> ${new URL(page.url()).pathname}`);
  console.log(`  mode links: ${await page.locator(`a[href="/play/${slug}"]`).count()} computer, ${await page.locator(`a[href="/room/new?game=${slug}"]`).count()} friends`);
  await page.locator(`a[href="/play/${slug}"]`).click();
  await page.waitForURL(`**/play/${slug}`);
  console.log(`  vs computer -> ${new URL(page.url()).pathname}`);
  await page.getByRole("link", { name: /Change mode/ }).click();
  await page.waitForURL(`**/game/${slug}`);
  await page.locator(`a[href="/room/new?game=${slug}"]`).click();
  await page.waitForURL(`**/room/new?game=${slug}`);
  console.log(`  vs friends -> ${new URL(page.url()).pathname}`);
  await page.getByRole("link", { name: /Back to/ }).click();
  await page.waitForURL(`**/game/${slug}`);
  console.log(`  back -> ${new URL(page.url()).pathname}`);
  await goto(page, "/");
}
await page.locator("header a[href='/']").first().click();
await page.waitForURL(base + "/");
console.log("logo home -> " + new URL(page.url()).pathname);

// ---------- Blackjack ----------
console.log("\n### BLACKJACK");
await goto(page, "/play/blackjack");
await page.getByRole("button", { name: /^Bet / }).click();
await page.getByRole("button", { name: "Deal cards" }).click();
await page.waitForTimeout(300);
console.log("after deal: " + (await body()).slice(0, 220));
let steps = 0;
while (steps++ < 8) {
  const hit = page.getByRole("button", { name: "Hit", exact: true });
  if (!(await hit.count()) || !(await hit.isEnabled())) break;
  await hit.click();
  await page.waitForTimeout(180);
}
console.log("after hits: " + (await body()).slice(0, 300));
await page.waitForTimeout(2600);
const reveal = page.getByRole("button", { name: "Reveal dealer hand" });
console.log("revealButton=" + await reveal.count());
if (await reveal.count()) { await reveal.click(); await page.waitForTimeout(250); }
console.log("settled: " + (await body()).slice(0, 500));
const next = page.getByRole("button", { name: /Next round/ });
console.log("nextRoundButton=" + await next.count());
if (await next.count()) { await next.click(); await page.waitForTimeout(250); console.log("after next round: " + (await body()).slice(0, 170)); }

// ---------- Poker ----------
console.log("\n### POKER");
await goto(page, "/play/poker");
await page.getByRole("button", { name: "Deal the first hand" }).click();
let pokerDone = false;
for (let i = 0; i < 45; i++) {
  await page.waitForTimeout(320);
  const text = await body();
  if (/wins|Hand complete/i.test(text)) { pokerDone = true; break; }
  for (const name of [/^Call/, /^Check$/, /^Fold$/]) {
    const button = page.getByRole("button", { name });
    if (await button.count() && await button.isEnabled()) { await button.click().catch(() => {}); break; }
  }
}
console.log("poker done=" + pokerDone + " community cards=" + await page.locator('[aria-label$="♠"],[aria-label$="♥"],[aria-label$="♦"],[aria-label$="♣"]').count());
console.log("poker final: " + (await body()).slice(0, 650));

// ---------- Rummy ----------
console.log("\n### RUMMY");
await goto(page, "/play/rummy");
await page.getByRole("button", { name: "Deal 13 cards" }).click();
await page.waitForTimeout(250);
console.log("dealt: " + (await body()).slice(0, 220));
await page.locator("button").filter({ hasText: "DRAW" }).click();
await page.waitForTimeout(200);
console.log("after draw: " + (await body()).slice(0, 200));
const handCards = page.locator('div[role="button"][aria-label]');
console.log("clickable cards=" + await handCards.count());
if (await handCards.count()) await handCards.first().click();
const discard = page.getByRole("button", { name: /^Discard/ });
console.log("discardEnabled=" + (await discard.count() ? await discard.isEnabled() : "missing"));
if (await discard.count() && await discard.isEnabled()) { await discard.click(); await page.waitForTimeout(250); }
console.log("after discard: " + (await body()).slice(0, 240));
await page.getByRole("button", { name: /^Sort/ }).click();

// ---------- Multiplayer ----------
console.log("\n### MULTIPLAYER");
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const ctxB = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const a = await ctxA.newPage(); const b = await ctxB.newPage();
await goto(a, "/room/new?game=blackjack");
await a.locator("#player-name").fill("Host");
await a.getByRole("button", { name: "Create room" }).click();
await a.waitForURL(/\/room\/[A-Z0-9]{6}$/, { timeout: 15000 });
const code = new URL(a.url()).pathname.split("/").pop();
console.log("room=" + code + " shareUrl=" + a.url());
await goto(b, "/room/" + code);
await b.locator("input[placeholder='Your name']").fill("Friend");
await b.getByRole("button", { name: "Join room" }).click();
await b.waitForTimeout(500);
console.log("A sees Friend=" + (await body(a)).includes("Friend") + " | B sees Host=" + (await body(b)).includes("Host"));
const setup = a.getByRole("button", { name: "Set up table" });
if (await setup.count()) { await setup.click(); await a.waitForTimeout(500); }
console.log("B sees table=" + (await body(b)).includes("Place your bet"));
await a.getByRole("button", { name: /^Bet / }).click();
await a.waitForTimeout(800);
console.log("B sees host bet=" + (await body(b)).match(/Bet\s*\d+/)?.[0] + " | hidden card-backs=" + await b.locator(".card-back").count());
await b.reload({ waitUntil: "domcontentloaded" });
await b.waitForTimeout(400);
console.log("B after reload: " + (await body(b)).slice(0, 170));
console.log("transport=" + (await body(b)).match(/Supabase Realtime|Local room sync/)?.[0]);
const c = await ctxB.newPage();
await goto(c, "/room/ZZZZZZ");
console.log("invalid code UI: " + (await body(c)).slice(0, 160));

console.log("\n### PROBLEMS (" + problems.length + ")");
for (const p of [...new Set(problems)].slice(0, 50)) console.log("- " + p);
await browser.close();
