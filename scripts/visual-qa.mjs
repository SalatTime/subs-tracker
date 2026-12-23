// Chromium/CDP visual QA harness for the shipped Lopyra PWA.
// It serves www/, drives headless Chromium over the DevTools protocol, captures
// screenshots per destination/width/locale and measures the things a static audit
// cannot: rendered text contrast, horizontal overflow, bottom-dock hit targets and
// dock/keyboard clearance. Everything stays local and offline.
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const www = path.join(root, "www");
const outDir = path.join(root, process.env.QA_OUT || "docs/design/evidence/customer-simple");
const label = process.env.QA_LABEL || "after";
const chromiumBin = process.env.CHROMIUM_BIN || "chromium";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2"
};
async function startServer() {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      const relative = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
      const file = path.join(www, relative);
      if (!file.startsWith(www)) {
        response.writeHead(403).end("forbidden");
        return;
      }
      const body = await readFile(file);
      response.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end("not found");
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, port: server.address().port };
}

class Cdp {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
        return;
      }
      if (!message.method) return;
      for (const listener of this.listeners.get(message.method) || []) listener(message.params, message.sessionId);
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", () => reject(new Error("cdp socket error")), { once: true });
    });
    return new Cdp(socket);
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.socket.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  once(method, sessionId) {
    return new Promise((resolve) => {
      const listener = (params, eventSession) => {
        if (sessionId && eventSession !== sessionId) return;
        const list = this.listeners.get(method) || [];
        this.listeners.set(method, list.filter((entry) => entry !== listener));
        resolve(params);
      };
      this.listeners.set(method, [...(this.listeners.get(method) || []), listener]);
    });
  }
}

async function waitForDevtools(port, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch("http://127.0.0.1:" + port + "/json/version");
      if (response.ok) return response.json();
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error("Chromium DevTools endpoint did not start");
}

function seedScript(locale, empty = false) {
  const pad = (value) => String(value).padStart(2, "0");
  const day = (offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  };
  const subscriptions = [
    { id: "s-netflix", name: "Netflix", price: 12.99, currency: "EUR", cycle: "month", category: "entertainment", date: day(2), trialEndDate: null, channel: "provider-website", manageUrl: null, cancelUrl: null },
    { id: "s-spotify", name: "Spotify", price: 10.99, currency: "EUR", cycle: "month", category: "entertainment", date: day(6), trialEndDate: null, channel: "google-play", manageUrl: null, cancelUrl: null },
    { id: "s-icloud", name: "iCloud+", price: 2.99, currency: "EUR", cycle: "month", category: "cloud", date: day(12), trialEndDate: null, channel: "apple-app-store", manageUrl: null, cancelUrl: null },
    { id: "s-m365", name: "Microsoft 365", price: 69.99, currency: "EUR", cycle: "year", category: "productivity", date: day(19), trialEndDate: null, channel: "provider-website", manageUrl: null, cancelUrl: null },
    { id: "s-ps", name: "PlayStation Plus", price: 8.99, currency: "EUR", cycle: "month", category: "gaming", date: day(27), trialEndDate: day(4), channel: "provider-website", manageUrl: null, cancelUrl: null },
    { id: "s-gym", name: "Neighbourhood gym", price: 25, currency: "EUR", cycle: "month", category: "health", date: day(9), trialEndDate: null, channel: "unknown", manageUrl: null, cancelUrl: null }
  ];
  const budget = { amount: 60, currency: "EUR" };
  return `
    try {
      localStorage.setItem("lopyra.subscriptions.v1", ${JSON.stringify(JSON.stringify(empty ? [] : subscriptions))});
      localStorage.setItem("lopyra.budget.v1", ${JSON.stringify(JSON.stringify(budget))});
      localStorage.setItem("lopyra.locale.v1", ${JSON.stringify(locale)});
      localStorage.setItem("lopyra.welcome.completed.v1", "1");
    } catch {}
  `;
}

const VIEW_LABELS = {
  home: { view: "overview", selector: "#overviewView" },
  subscriptions: { view: "subscriptions", selector: "#subscriptionsView" },
  calendar: { view: "calendar", selector: "#calendarView" },
  activity: { view: "insights", selector: "#insightsView" },
  settings: { view: "settings", selector: "#settingsView" }
};

// Runs in the page. Returns measurements for one destination.
const MEASURE = String.raw`
(() => {
  const parse = (value) => {
    const match = String(value).match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const lin = (channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const lum = (color) => 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
  const ratio = (a, b) => {
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1
  });
  const background = (element) => {
    let node = element;
    let stack = [];
    while (node && node !== document.documentElement.parentNode) {
      const style = getComputedStyle(node);
      const color = parse(style.backgroundColor);
      if (color && color.a > 0) {
        stack.push(color);
        if (color.a >= 1) break;
      }
      node = node.parentElement;
    }
    let result = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i -= 1) result = over(stack[i], result);
    return result;
  };
  const visible = (element) => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") return false;
      if (Number(style.opacity) === 0) return false;
    }
    return true;
  };
  const describe = (element) => {
    const id = element.id ? "#" + element.id : "";
    const cls = element.classList.length ? "." + [...element.classList].slice(0, 3).join(".") : "";
    return element.tagName.toLowerCase() + id + cls;
  };
  const failures = [];
  const checked = [];
  for (const element of document.querySelectorAll("body *")) {
    if (element.closest("[aria-hidden=true]")) continue;
    if (element.tagName === "SCRIPT" || element.tagName === "STYLE" || element.tagName === "svg") continue;
    let ownText = "";
    for (const node of element.childNodes) {
      if (node.nodeType === 3) ownText += node.nodeValue;
    }
    if (!ownText.trim()) continue;
    if (!visible(element)) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const style = getComputedStyle(element);
    const color = parse(style.color);
    if (!color) continue;
    const bg = background(element);
    const fg = color.a < 1 ? over(color, bg) : color;
    const value = ratio(fg, bg);
    const size = parseFloat(style.fontSize);
    const weight = Number(style.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const required = large ? 3 : 4.5;
    const entry = { element: describe(element), text: ownText.trim().slice(0, 42), ratio: Number(value.toFixed(2)), size, required, color: style.color, background: "rgb(" + Math.round(bg.r) + ", " + Math.round(bg.g) + ", " + Math.round(bg.b) + ")" };
    if (value + 0.005 < required) failures.push(entry);
    checked.push(entry);
  }
  const tabs = [...document.querySelectorAll("#bottomNav [data-view]")].map((tab) => {
    const rect = tab.getBoundingClientRect();
    return {
      label: tab.textContent.trim(),
      view: tab.dataset.view,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      current: tab.getAttribute("aria-current") || null
    };
  });
  const settings = document.getElementById("settingsOpen");
  const settingsRect = settings ? settings.getBoundingClientRect() : null;
  const nav = document.getElementById("bottomNav");
  const navRect = nav ? nav.getBoundingClientRect() : null;
  const navPosition = nav ? getComputedStyle(nav).position : "none";
  const overflow = [];
  const viewportWidth = document.documentElement.clientWidth;
  for (const element of document.querySelectorAll("body *")) {
    if (!visible(element)) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0) continue;
    if (rect.right > viewportWidth + 0.6 || rect.left < -0.6) {
      overflow.push({ element: describe(element), left: Math.round(rect.left), right: Math.round(rect.right) });
    }
  }
  const scroller = document.scrollingElement || document.documentElement;
  const rectOf = (selector) => {
    const element = document.querySelector(selector);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), height: Math.round(rect.height) };
  };
  const layout = {
    innerWidth: window.innerWidth,
    masthead: rectOf(".masthead"),
    mastheadInner: rectOf(".masthead-inner"),
    brand: rectOf(".brand"),
    settings: rectOf("#settingsOpen"),
    main: rectOf("main")
  };
  return {
    layout,
    viewportWidth,
    scrollWidth: scroller.scrollWidth,
    clientWidth: scroller.clientWidth,
    horizontalOverflow: scroller.scrollWidth > scroller.clientWidth + 1,
    overflowOffenders: overflow.slice(0, 8),
    tabs,
    settingsButton: settingsRect ? { width: Math.round(settingsRect.width), height: Math.round(settingsRect.height), top: Math.round(settingsRect.top) } : null,
    nav: navRect ? { top: Math.round(navRect.top), bottom: Math.round(navRect.bottom), height: Math.round(navRect.height), position: navPosition } : null,
    contrastChecked: checked.length,
    contrastCheckedTexts: checked.map((entry) => entry.text),
    contrastFailures: failures
  };
})()
`;

async function evaluate(client, sessionId, expression) {
  const result = await client.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + " " + JSON.stringify(result.exceptionDetails.exception?.description || ""));
  return result.result.value;
}

async function run() {
  await mkdir(outDir, { recursive: true });
  const { server, port } = await startServer();
  const profile = await mkdtemp(path.join(tmpdir(), "lopyra-qa-"));
  const debugPort = 9400 + Math.floor(Math.random() * 300);
  const browser = spawn(chromiumBin, [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + profile,
    "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let browserStderr = "";
  browser.stderr.on("data", (chunk) => { browserStderr += chunk.toString(); });

  const report = { label, generatedAt: new Date().toISOString(), scenarios: [], screenshots: [] };
  try {
    await waitForDevtools(debugPort);
    const version = await (await fetch("http://127.0.0.1:" + debugPort + "/json/version")).json();
    const client = await Cdp.connect(version.webSocketDebuggerUrl);

    const scenarios = [];
    const onlyLocales = (process.env.QA_LOCALES || "en,ar").split(",");
    const onlyWidths = (process.env.QA_WIDTHS || "360,390").split(",").map(Number);
    const onlyViews = (process.env.QA_VIEWS || Object.keys(VIEW_LABELS).join(",")).split(",");
    for (const locale of onlyLocales) {
      for (const width of onlyWidths) {
        for (const name of onlyViews) scenarios.push({ locale, width, height: width === 360 ? 800 : 844, destination: name });
      }
    }
    scenarios.push({ locale: "en", width: 390, height: 844, destination: "home", dark: true });
    scenarios.push({ locale: "en", width: 390, height: 844, destination: "home", open: "#homeMoreSummary" });
    scenarios.push({ locale: "ar", width: 360, height: 800, destination: "home", open: "#homeMoreSummary" });
    scenarios.push({ locale: "en", width: 390, height: 844, destination: "activity", open: "#insightsBudgetPanel > summary" });
    scenarios.push({ locale: "en", width: 390, height: 844, destination: "calendar", open: "#calendarMonthSummary" });
    scenarios.push({ locale: "en", width: 390, height: 844, destination: "home", empty: true });
    scenarios.push({ locale: "ar", width: 360, height: 800, destination: "home", empty: true });
    scenarios.push({ locale: "en", width: 390, height: 844, destination: "editor" });
    scenarios.push({ locale: "ar", width: 360, height: 800, destination: "editor" });

    for (const scenario of scenarios) {
      const target = await client.send("Target.createTarget", { url: "about:blank" });
      const attached = await client.send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
      const sessionId = attached.sessionId;
      await client.send("Page.enable", {}, sessionId);
      await client.send("Runtime.enable", {}, sessionId);
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: scenario.width,
        height: scenario.height,
        deviceScaleFactor: 2,
        mobile: true,
        screenWidth: scenario.width,
        screenHeight: scenario.height
      }, sessionId);
      await client.send("Emulation.setEmulatedMedia", {
        features: [
          { name: "prefers-color-scheme", value: scenario.dark ? "dark" : "light" },
          { name: "prefers-reduced-motion", value: "reduce" }
        ]
      }, sessionId);

      const url = "http://127.0.0.1:" + port + "/index.html";
      const loaded = client.once("Page.loadEventFired", sessionId);
      await client.send("Page.navigate", { url }, sessionId);
      await loaded;
      await evaluate(client, sessionId, 'try { localStorage.clear(); } catch (e) {}');
      const seeded = client.once("Page.loadEventFired", sessionId);
      await evaluate(client, sessionId, seedScript(scenario.locale, Boolean(scenario.empty)));
      await client.send("Page.reload", {}, sessionId);
      await seeded;
      await new Promise((resolve) => setTimeout(resolve, 350));

      if (scenario.destination === "editor") {
        await evaluate(client, sessionId, 'document.getElementById("add").click()');
        await new Promise((resolve) => setTimeout(resolve, 250));
      } else {
        const view = VIEW_LABELS[scenario.destination].view;
        await evaluate(client, sessionId, 'document.querySelector(' + JSON.stringify('[data-view="' + view + '"]') + ').click()');
        await new Promise((resolve) => setTimeout(resolve, 250));
      }

      if (scenario.open) {
        await evaluate(client, sessionId, 'document.querySelector(' + JSON.stringify(scenario.open) + ').click()');
        await new Promise((resolve) => setTimeout(resolve, 200));
        await evaluate(client, sessionId, 'document.querySelector(' + JSON.stringify(scenario.open) + ').scrollIntoView({ block: "start" }); window.scrollBy(0, -70)');
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      const measurements = await evaluate(client, sessionId, MEASURE);
      const name = [label, scenario.destination + (scenario.empty ? "-empty" : "") + (scenario.open ? "-open" : ""), scenario.locale, scenario.width, scenario.dark ? "dark" : "light"].join("-");
      const screenshot = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
      const file = path.join(outDir, name + ".png");
      await writeFile(file, Buffer.from(screenshot.data, "base64"));
      if (scenario.empty) {
        measurements.flow = await evaluate(client, sessionId, `(function () {
          document.getElementById("homeEmptyAdd").click();
          const dialog = document.getElementById("editor");
          const opened = dialog.open;
          const customEntryFirst = document.querySelector("#serviceOptions .service-option")?.hasAttribute("data-service-custom") || false;
          const tier = document.querySelector('#serviceOptions [data-service-id="netflix"]') || document.querySelector("#serviceOptions [data-service-id]");
          if (tier) tier.click();
          const filled = document.getElementById("name").value;
          dialog.close();
          return { dialogOpened: opened, customEntryFirst: customEntryFirst, pickedFilledName: filled };
        })()`);
      }
      report.screenshots.push(path.relative(root, file));
      report.scenarios.push({ ...scenario, screenshot: path.relative(root, file), measurements });
      await client.send("Target.closeTarget", { targetId: target.targetId });
    }

    // Focused-field keyboard clearance inside the editor dialog.
    const target = await client.send("Target.createTarget", { url: "about:blank" });
    const attached = await client.send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
    const sessionId = attached.sessionId;
    await client.send("Page.enable", {}, sessionId);
    await client.send("Runtime.enable", {}, sessionId);
    await client.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
    const loaded = client.once("Page.loadEventFired", sessionId);
    await client.send("Page.navigate", { url: "http://127.0.0.1:" + port + "/index.html" }, sessionId);
    await loaded;
    await evaluate(client, sessionId, seedScript("en"));
    const reloaded = client.once("Page.loadEventFired", sessionId);
    await client.send("Page.reload", {}, sessionId);
    await reloaded;
    await new Promise((resolve) => setTimeout(resolve, 300));
    await evaluate(client, sessionId, 'document.getElementById("add").click()');
    await new Promise((resolve) => setTimeout(resolve, 250));
    await evaluate(client, sessionId, 'document.getElementById("price").focus()');
    // A 390x844 phone with the soft keyboard open has roughly 500px of visual viewport.
    await client.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 500, deviceScaleFactor: 2, mobile: true }, sessionId);
    await new Promise((resolve) => setTimeout(resolve, 200));
    report.keyboard = await evaluate(client, sessionId, `(() => {
      const field = document.getElementById("price");
      field.scrollIntoView({ block: "center" });
      const rect = field.getBoundingClientRect();
      const dialog = document.getElementById("editor").getBoundingClientRect();
      return {
        fieldTop: Math.round(rect.top),
        fieldBottom: Math.round(rect.bottom),
        dialogTop: Math.round(dialog.top),
        dialogBottom: Math.round(dialog.bottom),
        visualHeight: window.innerHeight,
        fieldVisible: rect.top >= 0 && rect.bottom <= window.innerHeight,
        dialogFits: dialog.top >= -1 && dialog.bottom <= window.innerHeight + 1
      };
    })()`);
    await client.send("Target.closeTarget", { targetId: target.targetId });
  } finally {
    browser.kill("SIGKILL");
    server.close();
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }

  report.summary = summarize(report);
  const reportFile = path.join(outDir, label + "-qa-report.json");
  await writeFile(reportFile, JSON.stringify(report, null, 2));
  printReport(report, path.relative(root, reportFile));
  return report.summary;
}

function summarize(report) {
  const problems = [];
  for (const scenario of report.scenarios) {
    const m = scenario.measurements;
    const where = scenario.destination + (scenario.empty ? "-empty" : "") + (scenario.open ? "-open" : "") + "/" + scenario.locale + "/" + scenario.width + (scenario.dark ? "/dark" : "/light");
    if (m.horizontalOverflow) problems.push(where + ": horizontal overflow " + m.scrollWidth + ">" + m.clientWidth);
    for (const offender of m.overflowOffenders) problems.push(where + ": element past viewport " + offender.element + " right=" + offender.right);
    for (const failure of m.contrastFailures) problems.push(where + ": contrast " + failure.ratio + ":1 < " + failure.required + " on " + failure.element + " (“" + failure.text + "”) " + failure.color + " on " + failure.background);
    if (scenario.destination !== "editor") {
      if (m.tabs.length !== 3) problems.push(where + ": bottom nav has " + m.tabs.length + " destinations (expected 3)");
      for (const tab of m.tabs) {
        if (tab.width < 44 || tab.height < 44) problems.push(where + ": tab “" + tab.label + "” hit target " + tab.width + "x" + tab.height);
      }
      if (!m.settingsButton || m.settingsButton.width < 44 || m.settingsButton.height < 44) {
        problems.push(where + ": settings affordance is not a 44px target");
      }
    }
  }
  if (report.keyboard) {
    if (!report.keyboard.fieldVisible) problems.push("keyboard: focused field leaves the visual viewport");
    if (!report.keyboard.dialogFits) problems.push("keyboard: editor dialog is taller than the visual viewport");
  }
  return { problemCount: problems.length, problems, screenshotCount: report.screenshots.length };
}

function printReport(report, reportFile) {
  console.log("Lopyra visual QA (" + report.label + ")");
  console.log("Screenshots: " + report.screenshots.length + " → " + path.dirname(reportFile));
  for (const scenario of report.scenarios) {
    const m = scenario.measurements;
    const where = (scenario.destination + (scenario.empty ? "-empty" : "") + (scenario.open ? "-open" : "")).padEnd(20) + " " + scenario.locale + " " + scenario.width + (scenario.dark ? " dark " : "      ");
    console.log(
      "  " + where +
      " overflow=" + (m.horizontalOverflow ? "YES" : "no") +
      " tabs=" + m.tabs.length +
      " textChecked=" + m.contrastChecked +
      " contrastFailures=" + m.contrastFailures.length
    );
  }
  if (report.keyboard) console.log("  keyboard: " + JSON.stringify(report.keyboard));
  console.log("\nProblems (" + report.summary.problemCount + "):");
  for (const problem of report.summary.problems) console.log("  - " + problem);
  console.log("\nReport: " + reportFile);
}

run()
  .then((summary) => {
    if (process.env.QA_ALLOW_PROBLEMS !== "1" && summary.problemCount > 0) process.exitCode = 1;
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
