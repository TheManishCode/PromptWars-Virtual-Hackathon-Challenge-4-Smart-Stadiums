/* End-to-end smoke drive of StadiumSense at localhost:3000 with puppeteer-core. */
import puppeteer from "puppeteer-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--window-size=1400,1000"],
  defaultViewport: { width: 1400, height: 1000 },
});
const page = await browser.newPage();
const consoleErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));

try {
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".hero-headline", { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 4000));

  // 1. Core layout mounted
  check("hero headline renders", !!(await page.$(".hero-headline")));
  check("three.js hero canvas", !!(await page.$(".hero-scene canvas")));

  // 2. 3D bowl (WebGL via swiftshader) or SVG fallback
  const bowl3d = await page.$(".bowl3d canvas");
  const bowlSvg = await page.$(".bowl-frame svg");
  check("bowl renders (3D or SVG fallback)", !!(bowl3d || bowlSvg), bowl3d ? "3D" : "SVG fallback");

  // 3. Leaflet map + route summary bar
  await page.evaluate(() => document.querySelector("#pulse")?.scrollIntoView());
  await new Promise((r) => setTimeout(r, 2500));
  check("leaflet map container", !!(await page.$(".leaflet-container")));
  const tip = await page.$eval(".map-route-summary", (el) => el.textContent).catch(() => "");
  check("map route summary bar", /Navigate here|→/.test(tip || ""), (tip || "").slice(0, 60));

  // 4. History ambient video
  const videoState = await page.$eval(".history-video", (v) => ({ src: v.currentSrc || v.src, ready: v.readyState })).catch(() => null);
  check("history video mounted", !!videoState, videoState ? `readyState=${videoState.ready}` : "missing");

  // 5. Route finder drives the shared store + map
  await page.evaluate(() => document.querySelector("#route-panel")?.scrollIntoView());
  await page.select("#route-from", "gate-a");
  await page.select("#route-to", "section-130s");
  await page.click("#route-panel button[type=submit]");
  await new Promise((r) => setTimeout(r, 1500));
  const steps = await page.$$eval("#route-panel ol li", (els) => els.length);
  check("route finder returns steps", steps > 0, `${steps} steps`);
  const summary = await page.$eval(".map-route-summary", (el) => el.textContent).catch(() => "");
  check("map shows live route stats", /m ·/.test(summary || ""), (summary || "").slice(0, 80));

  // 6. Language switch — static dictionary applies instantly offline
  await page.select("#lang-select", "Spanish");
  await new Promise((r) => setTimeout(r, 1200));
  const heroCopy = await page.$eval(".hero-copy", (el) => el.textContent);
  check("Spanish static translation applied", /llega a Meridian Field/.test(heroCopy || ""), (heroCopy || "").slice(0, 60));
  await page.select("#lang-select", "English");
  await new Promise((r) => setTimeout(r, 800));
  const heroCopyEn = await page.$eval(".hero-copy", (el) => el.textContent);
  check("English restore works", /comes to Meridian Field/.test(heroCopyEn || ""));

  // 7. Incident quick-report chip → triage (AI or offline fallback)
  await page.evaluate(() => document.querySelector("#ops")?.scrollIntoView());
  const lostChildChip = await page.evaluateHandle(() =>
    [...document.querySelectorAll(".chip")].find((c) => c.textContent.trim() === "🧒 Lost child")
  );
  if (lostChildChip.asElement()) {
    await lostChildChip.asElement().click();
    const val = await page.$eval("#incident-text", (el) => el.value);
    check("lost-child template prefills intake", /Lost child/.test(val));
    await page.click("#incident-text ~ * , form button.wine-btn").catch(() => {});
  } else {
    check("lost-child template prefills intake", false, "chip not found");
  }

  // 8. Console errors
  const realErrors = consoleErrors.filter(
    (e) => !/favicon|404|Failed to load resource.*40[34]|net::ERR_ABORTED/.test(e)
  );
  check("no console errors", realErrors.length === 0, realErrors.slice(0, 3).join(" | ").slice(0, 200));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
