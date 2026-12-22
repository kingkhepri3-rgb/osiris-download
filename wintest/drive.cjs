// Works the real OSIRIS window and photographs the whole Windows screen.
const pp = require("../tools/node_modules/puppeteer-core"), fs = require("fs"), { execFileSync } = require("child_process");
const nap = (n) => new Promise((r) => setTimeout(r, n)), mode = process.argv[2]; let p, bad = 0; const errs = [];
const shot = (n) => { execFileSync("pwsh", ["-File", "wintest/shot.ps1", `${process.cwd()}\\shots\\${n}.png`]); };
const step = async (name, f) => { try { const r = await f(); console.log("PASS", name, r === undefined ? "" : JSON.stringify(r)); } catch (e) { bad++; console.log("FAIL", name, e.message.split("\n")[0]); try { shot("fail-" + name.replace(/\W+/g, "-")); } catch {} } };
const must = (ok, why) => { if (!ok) throw new Error(why); };
const win = async (secs) => { for (const end = Date.now() + secs * 1000; Date.now() < end; await nap(500)) try { const b = await pp.connect({ browserURL: "http://127.0.0.1:9222", defaultViewport: null }); const q = (await b.pages()).find((x) => x.url().includes("127.0.0.1:476")); if (q) { p = q; p.on("pageerror", (e) => errs.push(e.message)); return; } b.disconnect(); } catch {} throw new Error("the OSIRIS window did not open"); };
const say = async (t, secs = 240) => { const n = await p.evaluate(() => D().chat.length); await p.evaluate(() => { document.querySelector("#say").value = ""; }); await p.type("#say", t); await p.keyboard.press("Enter"); await p.waitForFunction((n) => !waiting && D().chat.length >= n + 2, { timeout: secs * 1000 }, n); return p.evaluate(() => msgText(D().chat.at(-1)).slice(0, 300)); };
const sheetOpen = (k) => p.evaluate((k) => openSheet(k), k), close = () => p.evaluate(() => { if (sheet.open) sheet.close(); });
const titles = () => p.evaluate(() => ({ memory: S.memory?.map((x) => x.title), skills: S.skills?.map((x) => x.title), family: S.family?.map((x) => x.title) }));
(async () => {
  if (mode === "first") {
    const t = Date.now();
    await step("window opens by itself after install", async () => { await win(90); await p.waitForSelector("form.wizard .code", { timeout: 30000 }); return { seconds: Math.round((Date.now() - t) / 1000) }; });
    if (bad) { try { console.log(execFileSync("tasklist", ["/fi", "imagename eq OSIRIS.exe"]).toString()); shot("no-window"); } catch {} process.exit(1); }
    fs.writeFileSync("code.txt", await p.$eval("form.wizard .code", (x) => (x.value || x.textContent).match(/([A-Z2-7]{4}-){3}[A-Z2-7]{4}/)[0]));
    await nap(1500); shot("01-after-install"); process.exit(0);
  }
  if (mode === "main") {
    const box = fs.openSync("tools/mail.log", "a"); require("child_process").spawn("node", ["wintest/mail.cjs"], { stdio: ["ignore", box, box] }); await nap(2000);
    await win(20); const key = fs.readFileSync("key.txt", "utf8").trim();
    await step("key opens the full dashboard", async () => { await p.type("form.wizard input", key); await p.click("button.main"); await p.waitForSelector("main .node", { timeout: 20000 }); await nap(5000); shot("02-dashboard-first"); return p.evaluate(() => staff().map((x) => x.key).join(" ")); });
    await step("no Maxa or Quantum", async () => must(!/maxa|quantum/i.test(await p.evaluate(() => document.body.innerText)), "found"));
    await step("save memory, skill, family", async () => { await p.evaluate(async () => { await act("settings", { business: "Sam", language: "en", currency: "$" }); await act("shelf", { kind: "memory", do: "add", title: "Likes tea", text: "Two sugars" }); await act("shelf", { kind: "skills", do: "add", title: "My recipe style", text: "Short steps" }); await act("shelf", { kind: "family", do: "add", title: "Ma", text: "Birthday 3 May" }); }); const r = await titles(); must(r.memory.includes("Likes tea") && r.skills.includes("My recipe style") && r.skills.includes("3D video style"), JSON.stringify(r)); return r; });
    for (const [k, n] of [["skills", "03-skills"], ["memory", "04-memory"]]) await step(k + " room", async () => { await sheetOpen(k); await nap(900); shot(n); await close(); });
    await step("email shows Skip and Delete", async () => { await sheetOpen("email"); await p.type("dialog [name=address]", "sam@osiris-demo.test"); await p.type("dialog [name=password]", "demo-only"); await p.click("dialog form button.main"); await p.waitForSelector("dialog .letter", { timeout: 30000 }); await nap(600); shot("05-email"); return p.$$eval("dialog .letter button", (b) => b.map((x) => x.textContent)); });
    const press = (w) => p.evaluate((w) => [...document.querySelectorAll("dialog .letter button")].find((x) => x.textContent === w).click(), w), left = (n) => p.waitForFunction((n) => document.querySelectorAll("dialog .letter").length === n, { timeout: 20000 }, n);
    await step("Skip works", async () => { await press("Skip"); await left(2); });
    await step("Delete works", async () => { p.once("dialog", (d) => d.accept()); await press("Delete"); await left(1); shot("06-email-after"); });
    await close();
    await step("motion maker", async () => { const a = await say("make a bar chart of my week: Mon 12, Tue 19, Wed 7", 60); await sheetOpen("motion"); await nap(2500); shot("07-motion"); await close(); return a; });
    await step("reel studio opens", async () => { await sheetOpen("reels"); await nap(1200); shot("08-reel-studio"); await close(); });
    await nap(600); shot("09-dashboard-numbers");
    await step("Tut downloads", async () => { const t = Date.now(); let s; do { await nap(5000); s = await p.evaluate(() => S.install); must(s.phase !== "error", JSON.stringify(s)); must(Date.now() - t < 20 * 60000, "too slow " + JSON.stringify(s)); } while (s.phase !== "ready"); return { minutes: +((Date.now() - t) / 60000).toFixed(1) }; });
    await step("Tut answers", async () => { const a = await say("What do I like to drink?"); shot("10-tut-answers"); must(/tea/i.test(a), a); return a; });
    await step("Tut writes a reel", async () => { const a = await say("make a reel about my garden", 420); await p.waitForFunction(() => (D().reel?.scenes || []).length > 0 && D().reel.state !== "writing", { timeout: 480000, polling: 2000 }); await sheetOpen("reels"); await nap(2500); shot("11-reel"); const n = await p.evaluate(() => (D().reel?.scenes || []).length); await close(); must(n > 0, a); return { scenes: n, a }; });
    await nap(600); shot("12-dashboard-ready");
  }
  if (mode === "again") {
    await step("closes", async () => { await win(20); await p.evaluate(() => { api("quit", {}).catch(() => {}); }); await nap(9000); must(!/OSIRIS\.exe/.test(execFileSync("tasklist").toString()), "still running"); });
    await step("opens itself from the Windows sign-in list, saved things still there", async () => { const cmd = execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run", "/v", "OSIRIS"]).toString().match(/"([^"]+OSIRIS\.exe)"/)[1]; require("child_process").spawn(cmd, [], { detached: true, stdio: "ignore" }).unref(); await nap(4000); await win(60); await p.waitForSelector("main .node", { timeout: 20000 }); await nap(6000); shot("13-after-restart"); const r = await titles(); must(r.memory.includes("Likes tea") && r.skills.includes("My recipe style"), JSON.stringify(r)); return r; });
  }
  console.log("page errors:", JSON.stringify(errs)); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error("FAILED", e.message); process.exit(1); });
