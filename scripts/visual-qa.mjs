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
    if (!visible(element) || element.closest(".visually-hidden")) continue;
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
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    };
  };
  const layout = {
    innerWidth: window.innerWidth,
    masthead: rectOf(".masthead"),
    mastheadInner: rectOf(".masthead-inner"),
    brand: rectOf(".brand"),
    settings: rectOf("#settingsOpen"),
    main: rectOf("main")
  };
  const calendarPanel = document.getElementById("calendarPanel");
  const calendarGrid = document.getElementById("calendarGrid");
  const calendarWeekdays = document.getElementById("calendarWeekdays");
  const calendarOpen = Boolean(calendarPanel && calendarPanel.getClientRects().length);
  const calendar = calendarOpen ? {
    month: calendarPanel.dataset.calendarMonth || null,
    panel: rectOf("#calendarPanel"),
    grid: rectOf("#calendarGrid"),
    weekdays: [...(calendarWeekdays ? calendarWeekdays.querySelectorAll(".calendar-weekday") : [])].map((cell) => ({
      text: (cell.textContent || "").trim(),
      role: cell.getAttribute("role"),
      ariaLabel: cell.getAttribute("aria-label"),
      title: cell.getAttribute("title"),
      scrollWidth: cell.scrollWidth,
      clientWidth: cell.clientWidth
    }))
  } : null;
  return {
    layout,
    calendar,
    viewportWidth,
    viewportHeight: window.innerHeight,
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

const WEEKDAY_INTL = { en: "en-US", ar: "ar-DZ", fr: "fr-DZ", es: "es-ES", de: "de-DE", pt: "pt-PT" };

async function probeWeekdayAccessibility(client, sessionId, locale) {
  const dom = await evaluate(client, sessionId,
    '[...document.querySelectorAll("#calendarWeekdays .calendar-weekday")].map((cell) => ({' +
    ' text: cell.textContent.trim(), ariaLabel: cell.getAttribute("aria-label"),' +
    ' title: cell.getAttribute("title"), role: cell.getAttribute("role") }))');
  await client.send("Accessibility.enable", {}, sessionId);
  const tree = await client.send("Accessibility.getFullAXTree", {}, sessionId);
  const headers = tree.nodes
    .filter((node) => node.role && node.role.value === "columnheader")
    .map((node) => ({
      name: (node.name && node.name.value) || "",
      description: (node.description && node.description.value) || null,
      ignored: Boolean(node.ignored)
    }));
  const expected = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(WEEKDAY_INTL[locale] || "en-US", { weekday: "long", timeZone: "UTC" })
      .format(new Date(Date.UTC(2025, 5, 2 + index))));
  return { locale, dom, headers, expected };
}

async function probeCalendarNavigation(client, sessionId, scenario) {
  await evaluate(client, sessionId, 'document.getElementById("calendarPanel").scrollIntoView({ block: "center" })');
  await new Promise((resolve) => setTimeout(resolve, 200));
  const read = () => evaluate(client, sessionId, `(() => {
    const label = document.getElementById("calendarMonthLabel");
    const panel = document.getElementById("calendarPanel");
    const next = document.getElementById("calendarNext");
    const prev = document.getElementById("calendarPrev");
    const labelStyle = getComputedStyle(label);
    const labelRect = label.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const nextRect = next.getBoundingClientRect();
    const prevRect = prev.getBoundingClientRect();
    const hitAt = (rect, target) => {
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return { tag: hit ? hit.tagName : null, id: hit ? hit.id || null : null, inside: Boolean(hit && target.contains(hit)) };
    };
    const range = document.createRange();
    range.selectNodeContents(label);
    // Bidi text yields one client rect per directional run, so count distinct line tops.
    const lineCount = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    return {
      dataset: panel.dataset.calendarMonth,
      label: {
        id: label.id,
        text: label.textContent.trim(),
        position: labelStyle.position,
        pointerEvents: labelStyle.pointerEvents,
        fontSize: labelStyle.fontSize,
        lineCount: lineCount || 1
      },
      labelRect: { top: Math.round(labelRect.top), bottom: Math.round(labelRect.bottom), width: Math.round(labelRect.width), height: Math.round(labelRect.height), left: Math.round(labelRect.left), right: Math.round(labelRect.right) },
      panelRect: { top: Math.round(panelRect.top), bottom: Math.round(panelRect.bottom), width: Math.round(panelRect.width), height: Math.round(panelRect.height) },
      nextRect: { x: nextRect.left + nextRect.width / 2, y: nextRect.top + nextRect.height / 2 },
      prevRect: { x: prevRect.left + prevRect.width / 2, y: prevRect.top + prevRect.height / 2 },
      nextBox: { left: Math.round(nextRect.left), right: Math.round(nextRect.right) },
      prevBox: { left: Math.round(prevRect.left), right: Math.round(prevRect.right) },
      nextHit: hitAt(nextRect, next),
      prevHit: hitAt(prevRect, prev)
    };
  })()`);
  const clickAt = async (point) => {
    await client.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 }, sessionId);
    await client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 }, sessionId);
    await new Promise((resolve) => setTimeout(resolve, 250));
  };
  const before = await read();
  await clickAt(before.nextRect);
  const afterNext = await read();
  await clickAt(afterNext.prevRect);
  const afterPrev = await read();
  const [year, month] = scenario.month.split("-").map(Number);
  const nextDate = new Date(Date.UTC(year, month, 1));
  const nextMonth = nextDate.getUTCFullYear() + "-" + String(nextDate.getUTCMonth() + 1).padStart(2, "0");
  return {
    locale: scenario.locale,
    width: scenario.width,
    dark: scenario.dark,
    expectedMonth: scenario.month,
    expectedNext: nextMonth,
    before,
    afterNext,
    afterPrev
  };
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
    const primaryViews = ["home", "subscriptions", "calendar", "activity", "settings", "editor"];
    for (const locale of onlyLocales) {
      for (const width of onlyWidths) {
        for (const dark of [false, true]) {
          for (const destination of primaryViews) {
            scenarios.push({ locale, width, height: width === 360 ? 800 : 844, destination, dark });
          }
        }
      }
    }
    for (const locale of onlyLocales) {
      const width = locale === "ar" ? 360 : 390;
      const height = width === 360 ? 800 : 844;
      scenarios.push({ locale, width, height, destination: "home", open: "#homeMoreSummary" });
      scenarios.push({ locale, width, height, destination: "activity", open: "#insightsBudgetPanel > summary" });
      scenarios.push({ locale, width, height, destination: "home", empty: true });
      scenarios.push({ locale, width, height, destination: "editor", open: "#moreOptionsSummary" });
      scenarios.push({ locale, width, height, destination: "subscriptions", search: locale === "ar" ? "spo" : "net" });
      scenarios.push({ locale, width, height, destination: "edit", itemIndex: 0 });
    }
    // A fixed six-row month (December 2026 starts Tuesday) so geometry does not
    // depend on the machine clock. Both locales and both widths in light and dark.
    for (const locale of onlyLocales) {
      for (const width of onlyWidths) {
        for (const dark of [false, true]) {
          scenarios.push({ locale, width, height: width === 360 ? 800 : 844, destination: "calendar", open: "#calendarMonthSummary", month: "2026-12", dark });
        }
      }
    }


    if (process.env.QA_REGRESSIONS_ONLY !== "1") {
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
        await evaluate(client, sessionId, 'document.getElementById("homeAdd").click()');
        await new Promise((resolve) => setTimeout(resolve, 250));
      } else if (scenario.destination === "edit") {
        await evaluate(client, sessionId, 'document.querySelector(\'[data-view="subscriptions"]\').click()');
        await new Promise((resolve) => setTimeout(resolve, 250));
        await evaluate(client, sessionId, 'document.querySelectorAll("#list .item")[' + Number(scenario.itemIndex || 0) + '].click()');
        await new Promise((resolve) => setTimeout(resolve, 250));
      } else {
        const view = VIEW_LABELS[scenario.destination].view;
        await evaluate(client, sessionId, 'document.querySelector(' + JSON.stringify('[data-view="' + view + '"]') + ').click()');
        await new Promise((resolve) => setTimeout(resolve, 250));
      }

      if (scenario.search) {
        await evaluate(client, sessionId, `(() => {
          const input = document.getElementById("subscriptionSearch");
          input.value = ${JSON.stringify(scenario.search)};
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
        })()`);
        await new Promise((resolve) => setTimeout(resolve, 300));
      }

      if (scenario.open) {
        await evaluate(client, sessionId, 'document.querySelector(' + JSON.stringify(scenario.open) + ').click()');
        await new Promise((resolve) => setTimeout(resolve, 200));
        await evaluate(client, sessionId, 'document.querySelector(' + JSON.stringify(scenario.open) + ').scrollIntoView({ block: "start" }); window.scrollBy(0, -70)');
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      if (scenario.month) {
        await evaluate(client, sessionId, `(async () => {
          const target = ${JSON.stringify(scenario.month)};
          const [targetYear, targetMonth] = target.split("-").map(Number);
          const panel = document.getElementById("calendarPanel");
          for (let step = 0; step < 36 && panel.dataset.calendarMonth !== target; step += 1) {
            const [year, month] = (panel.dataset.calendarMonth || "2026-01").split("-").map(Number);
            const forward = year * 12 + month < targetYear * 12 + targetMonth;
            document.getElementById(forward ? "calendarNext" : "calendarPrev").click();
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          return panel.dataset.calendarMonth;
        })()`);
        await new Promise((resolve) => setTimeout(resolve, 100));
        report.calendarNav = report.calendarNav || [];
        report.calendarNav.push(await probeCalendarNavigation(client, sessionId, scenario));
        await evaluate(client, sessionId, 'document.getElementById("calendarPanel").scrollIntoView({ block: "center", behavior: "instant" })');
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      const measurements = await evaluate(client, sessionId, MEASURE);
      if (scenario.month && !scenario.dark) {
        report.weekdayAx = report.weekdayAx || {};
        if (!report.weekdayAx[scenario.locale]) {
          report.weekdayAx[scenario.locale] = await probeWeekdayAccessibility(client, sessionId, scenario.locale);
        }
      }
      const name = [label, scenario.destination + (scenario.empty ? "-empty" : "") + (scenario.search ? "-search" : "") + (scenario.open ? "-open" : ""), scenario.locale, scenario.width, scenario.dark ? "dark" : "light"].join("-");
      const screenshot = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
      const file = path.join(outDir, name + ".png");
      await writeFile(file, Buffer.from(screenshot.data, "base64"));
      if (scenario.empty) {
        measurements.flow = await evaluate(client, sessionId, `(async function () {
          const waitFor = async (predicate, timeout = 2500) => {
            const started = Date.now();
            while (!predicate()) {
              if (Date.now() - started > timeout) return false;
              await new Promise((resolve) => setTimeout(resolve, 50));
            }
            return true;
          };
          const editor = document.getElementById("editor");
          document.getElementById("homeEmptyAdd").click();
          const opened = await waitFor(() => editor.classList.contains("modal-in"));
          const customEntryFirst = document.querySelector("#serviceOptions .service-option")?.hasAttribute("data-service-custom") || false;
          const tier = document.querySelector('#serviceOptions [data-service-id="netflix"]') || document.querySelector("#serviceOptions [data-service-id]");
          if (tier) tier.click();
          const filled = document.getElementById("name").value;
          document.getElementById("cancel").click();
          const closed = await waitFor(() => !editor.classList.contains("modal-in"));
          return { dialogOpened: opened, sheetClosed: closed, customEntryFirst: customEntryFirst, pickedFilledName: filled };
        })()`);
      }
      report.screenshots.push(path.relative(root, file));
      report.scenarios.push({ ...scenario, screenshot: path.relative(root, file), measurements });
      await client.send("Target.closeTarget", { targetId: target.targetId });
    }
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
    await evaluate(client, sessionId, 'document.getElementById("add").focus(); document.getElementById("add").click()');
    await new Promise((resolve) => setTimeout(resolve, 250));
    report.cycleKeyboard = await evaluate(client, sessionId, `(() => {
      const group = document.getElementById("cycleSegmented");
      const fire = (key) => group.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      const state = () => ({
        focus: document.activeElement?.dataset?.cycle || null,
        value: document.getElementById("cycle").value,
        checked: [...group.querySelectorAll("[data-cycle]")].filter((button) => button.getAttribute("aria-checked") === "true").map((button) => button.dataset.cycle)
      });
      group.querySelector('[data-cycle="month"]').focus();
      fire("ArrowRight");
      const afterRight = state();
      fire("Home");
      const afterHome = state();
      fire("End");
      const afterEnd = state();
      return { afterRight, afterHome, afterEnd };
    })()`);
    report.focusTrap = await evaluate(client, sessionId, `(() => {
      const editor = document.getElementById("editor");
      editor.focus();
      editor.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
      const active = document.activeElement;
      return {
        rootFocused: active === editor,
        inside: editor.contains(active),
        activeTag: active ? active.tagName : null,
        activeId: active ? active.id || null : null,
        activeText: active ? (active.textContent || "").trim().slice(0, 30) : null
      };
    })()`);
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
    report.localeRefresh = await evaluate(client, sessionId, `(() => {
      const channel = document.getElementById("channel");
      channel.value = "provider-website";
      channel.dispatchEvent(new Event("change", { bubbles: true }));
      const note = document.getElementById("managementChannelNote");
      const before = note.textContent.trim();
      const select = document.getElementById("language");
      select.value = "fr";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      const after = note.textContent.trim();
      const lang = document.documentElement.lang;
      select.value = "en";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return { before, after, lang, restoredLang: document.documentElement.lang };
    })()`);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await client.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
    const runExternalClose = async (mode) => {
      const fresh = client.once("Page.loadEventFired", sessionId);
      await client.send("Page.reload", {}, sessionId);
      await fresh;
      await new Promise((resolve) => setTimeout(resolve, 450));
      await evaluate(client, sessionId, 'history.replaceState(null, "");');
      await evaluate(client, sessionId, `window.__focusLog = []; document.addEventListener("focusin", (event) => window.__focusLog.push(event.target.id || event.target.tagName));`);
      await evaluate(client, sessionId, 'document.getElementById("homeAdd").focus()');
      await new Promise((resolve) => setTimeout(resolve, 60));
      await evaluate(client, sessionId, 'document.getElementById("homeAdd").click()');
      await new Promise((resolve) => setTimeout(resolve, 700));
      if (mode === "escape") {
        await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }, sessionId);
        await client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }, sessionId);
      } else {
        await evaluate(client, sessionId, 'document.querySelector(".sheet-backdrop").click()');
      }
      await new Promise((resolve) => setTimeout(resolve, 800));
      return evaluate(client, sessionId, `(() => {
        const editor = document.getElementById("editor");
        return {
          open: editor.classList.contains("modal-in"),
          historyPushed: Boolean(history.state && history.state.lopyraEditor),
          focus: document.activeElement ? document.activeElement.id || null : null,
          focusLog: window.__focusLog.slice()
        };
      })()`);
    };
    report.externalClose = { escape: await runExternalClose("escape"), backdrop: await runExternalClose("backdrop") };

    const dialogState = () => evaluate(client, sessionId, `(() => {
      const dialog = document.querySelector(".dialog");
      const title = dialog ? dialog.querySelector(".dialog-title") : null;
      const text = dialog ? dialog.querySelector(".dialog-text") : null;
      const buttons = dialog ? [...dialog.querySelectorAll(".dialog-button")] : [];
      const active = document.activeElement;
      return {
        open: Boolean(dialog && dialog.classList.contains("modal-in")),
        role: dialog ? dialog.getAttribute("role") : null,
        ariaModal: dialog ? dialog.getAttribute("aria-modal") : null,
        labelledBy: dialog ? dialog.getAttribute("aria-labelledby") : null,
        describedBy: dialog ? dialog.getAttribute("aria-describedby") : null,
        titleId: title ? title.id : null,
        textId: text ? text.id : null,
        buttonCount: buttons.length,
        activeId: active ? active.id || null : null,
        activeText: active ? active.textContent.trim() : null,
        activeInside: dialog ? dialog.contains(active) : false,
        activeVisible: Boolean(active && active.getClientRects().length),
        activeInsideEditor: Boolean(active && document.getElementById("editor").contains(active)),
        editorOpen: document.getElementById("editor").classList.contains("modal-in"),
        historyPushed: Boolean(history.state && history.state.lopyraEditor)
      };
    })()`);
    const pressKey = async (key, code, keyCode, modifiers = 0) => {
      await client.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers }, sessionId);
      await client.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers }, sessionId);
    };
    const dom = await client.send("DOM.getDocument", { depth: -1 }, sessionId);
    const fileNode = await client.send("DOM.querySelector", { nodeId: dom.root.nodeId, selector: "#importBackupFile" }, sessionId);
    const importBackup = async (file, confirm) => {
      await evaluate(client, sessionId, 'document.querySelector(\'[data-view="settings"]\').click()');
      await new Promise((resolve) => setTimeout(resolve, 250));
      await evaluate(client, sessionId, 'document.getElementById("chooseBackup").focus()');
      await client.send("DOM.setFileInputFiles", { files: [file], nodeId: fileNode.nodeId }, sessionId);
      await new Promise((resolve) => setTimeout(resolve, 700));
      if (confirm) {
        await evaluate(client, sessionId, 'document.querySelector(".dialog-button:last-child").click()');
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
    };

    const payload = '<img src=x onerror="window.__xss=1">';
    const maliciousFile = path.join(outDir, label + "-import-xss-backup.json");
    await writeFile(maliciousFile, JSON.stringify([{ id: "qa-import-xss", name: payload, price: 4.5, currency: "EUR", cycle: "month", category: "other", date: "2027-01-15", trialEndDate: null, channel: "unknown", manageUrl: null, cancelUrl: null }]));
    await importBackup(maliciousFile, true);
    await evaluate(client, sessionId, 'document.querySelector(\'[data-view="subscriptions"]\').click()');
    await new Promise((resolve) => setTimeout(resolve, 250));
    await evaluate(client, sessionId, 'document.querySelector("#list .item").click()');
    await new Promise((resolve) => setTimeout(resolve, 250));
    await evaluate(client, sessionId, 'document.getElementById("deleteSubscription").click()');
    await new Promise((resolve) => setTimeout(resolve, 500));
    report.dialogXss = await evaluate(client, sessionId, `(() => {
      const text = document.querySelector(".dialog .dialog-text");
      return {
        rendered: Boolean(text),
        text: text ? text.textContent : null,
        html: text ? text.innerHTML : null,
        imgCount: text ? text.querySelectorAll("img").length : -1,
        xss: window.__xss || null,
        importedVia: "backup"
      };
    })()`);
    const xssShot = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
    const xssFile = path.join(outDir, label + "-delete-dialog-xss.png");
    await writeFile(xssFile, Buffer.from(xssShot.data, "base64"));
    report.screenshots.push(path.relative(root, xssFile));

    const deleteSemantics = await dialogState();
    await evaluate(client, sessionId, 'document.querySelectorAll(".dialog-button")[1].focus()');
    await pressKey("Tab", "Tab", 9);
    await new Promise((resolve) => setTimeout(resolve, 120));
    deleteSemantics.afterTab = await dialogState();
    await pressKey("Tab", "Tab", 9, 8);
    await new Promise((resolve) => setTimeout(resolve, 120));
    deleteSemantics.afterShiftTab = await dialogState();
    await pressKey("Escape", "Escape", 27);
    await new Promise((resolve) => setTimeout(resolve, 700));
    deleteSemantics.afterEscape = await dialogState();
    deleteSemantics.escapeFocus = await evaluate(client, sessionId, 'document.activeElement ? document.activeElement.id || null : null');
    report.dialogA11y = { delete: deleteSemantics };

    await evaluate(client, sessionId, 'document.getElementById("deleteSubscription").click()');
    await new Promise((resolve) => setTimeout(resolve, 450));
    await evaluate(client, sessionId, 'document.querySelector(".dialog-button:last-child").click()');
    await new Promise((resolve) => setTimeout(resolve, 900));
    deleteSemantics.afterConfirm = await dialogState();
    deleteSemantics.confirmFocus = await evaluate(client, sessionId, 'document.activeElement ? document.activeElement.id || null : null');
    report.liveRegion = {
      delete: await evaluate(client, sessionId, 'document.getElementById("liveStatus").textContent')
    };

    await evaluate(client, sessionId, 'document.querySelector(\'[data-view="settings"]\').click()');
    await new Promise((resolve) => setTimeout(resolve, 250));
    await evaluate(client, sessionId, 'document.getElementById("budgetAmount").value = "70"; document.getElementById("saveBudget").click()');
    await new Promise((resolve) => setTimeout(resolve, 350));
    report.liveRegion.budget = await evaluate(client, sessionId, 'document.getElementById("liveStatus").textContent');

    const importFile = path.join(outDir, label + "-import-backup.json");
    await writeFile(importFile, JSON.stringify([{ id: "qa-import", name: "Imported service", price: 4.5, currency: "EUR", cycle: "month", category: "other", date: "2027-01-15", trialEndDate: null, channel: "unknown", manageUrl: null, cancelUrl: null }]));
    await importBackup(importFile, false);
    const importSemantics = await dialogState();
    const importShot = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
    const importFileShot = path.join(outDir, label + "-import-dialog.png");
    await writeFile(importFileShot, Buffer.from(importShot.data, "base64"));
    report.screenshots.push(path.relative(root, importFileShot));
    await evaluate(client, sessionId, 'document.querySelector(".dialog-button").click()');
    await new Promise((resolve) => setTimeout(resolve, 700));
    importSemantics.afterCancelFocus = await evaluate(client, sessionId, 'document.activeElement ? document.activeElement.id || null : null');
    report.dialogA11y.import = importSemantics;

    await importBackup(importFile, true);
    importSemantics.afterConfirmFocus = await evaluate(client, sessionId, 'document.activeElement ? document.activeElement.id || null : null');
    report.liveRegion.import = await evaluate(client, sessionId, 'document.getElementById("liveStatus").textContent');

    await evaluate(client, sessionId, 'document.querySelector(\'[data-view="overview"]\').click()');
    await new Promise((resolve) => setTimeout(resolve, 250));
    await evaluate(client, sessionId, 'document.getElementById("homeAdd").click()');
    await new Promise((resolve) => setTimeout(resolve, 500));
    await evaluate(client, sessionId, 'document.getElementById("name").value = "QA save"; document.getElementById("price").value = "3"; document.getElementById("saveButton").click()');
    await new Promise((resolve) => setTimeout(resolve, 600));
    report.liveRegion.save = await evaluate(client, sessionId, 'document.getElementById("liveStatus").textContent');

    report.offline = await evaluate(client, sessionId, `Promise.race([
      navigator.serviceWorker.ready.then((registration) => ({
        installed: true,
        scope: registration.scope,
        state: registration.active ? registration.active.state : null
      })),
      new Promise((resolve) => setTimeout(() => resolve({ installed: false, reason: "timeout" }), 7000))
    ])`);
    const pageUrl = "http://127.0.0.1:" + port + "/index.html";
    await client.send("Page.navigate", { url: pageUrl }, sessionId);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    report.offline.controlled = await evaluate(client, sessionId, "Boolean(navigator.serviceWorker.controller)");
    await client.send("Network.enable", {}, sessionId);
    await client.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }, sessionId);
    await client.send("Page.navigate", { url: pageUrl }, sessionId);
    await new Promise((resolve) => setTimeout(resolve, 1400));
    report.offline.rendered = await evaluate(client, sessionId, `({
      title: document.title,
      readyState: document.readyState,
      hasApp: Boolean(document.getElementById("app")),
      homeVisible: Boolean(document.querySelector('[data-view="overview"]')),
      text: document.body.innerText.slice(0, 120)
    })`);
    const offlineShot = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
    const offlineFile = path.join(outDir, label + "-offline-home.png");
    await writeFile(offlineFile, Buffer.from(offlineShot.data, "base64"));
    report.screenshots.push(path.relative(root, offlineFile));
    await client.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId);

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
  let passCount = 0;
  let failCount = 0;
  for (const scenario of report.scenarios) {
    const before = problems.length;
    const m = scenario.measurements;
    const where = scenario.destination + (scenario.empty ? "-empty" : "") + (scenario.open ? "-open" : "") + "/" + scenario.locale + "/" + scenario.width + (scenario.dark ? "/dark" : "/light");
    if (m.horizontalOverflow) problems.push(where + ": horizontal overflow " + m.scrollWidth + ">" + m.clientWidth);
    if (m.flow && (!m.flow.dialogOpened || !m.flow.sheetClosed)) {
      problems.push(where + ": empty-state sheet flow did not open and close " + JSON.stringify(m.flow));
    }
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
    if (scenario.month) {
      const calendar = m.calendar;
      if (!calendar || !calendar.panel || !calendar.grid) {
        problems.push(where + ": calendar month view was not measurable");
      } else {
        if (calendar.month !== scenario.month) {
          problems.push(where + ": calendar month is " + JSON.stringify(calendar.month) + ", expected " + scenario.month);
        }
        if (typeof calendar.grid.bottom !== "number" || typeof calendar.panel.bottom !== "number") {
          problems.push(where + ": calendar rects were not measured " + JSON.stringify({ grid: calendar.grid, panel: calendar.panel }));
        } else if (calendar.grid.bottom > calendar.panel.bottom + 1) {
          problems.push(where + ": calendar grid bottom " + calendar.grid.bottom + " exceeds card bottom " + calendar.panel.bottom);
        }
        if (calendar.panel.top < 0 || calendar.panel.bottom > m.viewportHeight) {
          problems.push(where + ": calendar card is not fully inside the " + m.viewportHeight + "px viewport (" + calendar.panel.top + "–" + calendar.panel.bottom + ")");
        }
        if (calendar.weekdays.length !== 7) {
          problems.push(where + ": calendar has " + calendar.weekdays.length + " weekday headers (expected 7)");
        }
        for (const weekday of calendar.weekdays) {
          if (weekday.scrollWidth > weekday.clientWidth + 1) {
            problems.push(where + ": weekday header “" + weekday.text + "” overflows its cell " + weekday.scrollWidth + ">" + weekday.clientWidth);
          }
          if (weekday.role !== "columnheader" || !weekday.ariaLabel || weekday.ariaLabel === weekday.text) {
            problems.push(where + ": weekday header “" + weekday.text + "” is missing a full accessible name " + JSON.stringify(weekday));
          }
        }
      }
    }
    if (problems.length === before) passCount += 1;
    else failCount += 1;
  }
  if (!report.weekdayAx || !Object.keys(report.weekdayAx).length) {
    problems.push("calendar a11y: weekday accessibility tree was not inspected");
  } else {
    for (const [locale, probe] of Object.entries(report.weekdayAx)) {
      const names = probe.headers.filter((header) => !header.ignored).map((header) => header.name);
      if (names.length !== 7) problems.push("calendar a11y (" + locale + "): accessibility tree exposes " + names.length + " column headers (expected 7)");
      for (const expected of probe.expected) {
        if (!names.includes(expected)) problems.push("calendar a11y (" + locale + "): full weekday name “" + expected + "” missing from accessibility tree " + JSON.stringify(names));
      }
      if (probe.dom.length !== 7) problems.push("calendar a11y (" + locale + "): DOM has " + probe.dom.length + " weekday headers");
      for (const cell of probe.dom) {
        if (cell.role !== "columnheader" || cell.ariaLabel !== cell.title || !cell.ariaLabel) {
          problems.push("calendar a11y (" + locale + "): weekday DOM header lacks role/label/title " + JSON.stringify(cell));
        }
      }
    }
  }
  if (!report.calendarNav || report.calendarNav.length !== 8) {
    problems.push("calendar nav: expected 8 real-click probes, got " + (report.calendarNav ? report.calendarNav.length : 0));
  } else {
    for (const nav of report.calendarNav) {
      const where = "calendar nav " + nav.locale + " " + nav.width + (nav.dark ? " dark" : " light");
      if (nav.before.dataset !== nav.expectedMonth) problems.push(where + ": started on " + nav.before.dataset + " not " + nav.expectedMonth);
      if (nav.before.label.id !== "calendarMonthLabel") problems.push(where + ": month label id is " + nav.before.label.id);
      if (nav.before.label.position === "absolute") problems.push(where + ": month label is absolutely positioned");
      if (nav.before.labelRect.height >= nav.before.panelRect.height * 0.5) problems.push(where + ": month label covers " + nav.before.labelRect.height + "px of a " + nav.before.panelRect.height + "px card");
      if (nav.before.labelRect.width >= nav.before.panelRect.width) problems.push(where + ": month label spans the full card width " + nav.before.labelRect.width);
      if (nav.before.label.lineCount !== 1) problems.push(where + ": month label renders on " + nav.before.label.lineCount + " lines (" + nav.before.labelRect.width + "x" + nav.before.labelRect.height + "px at " + nav.before.label.fontSize + ")");
      if (nav.before.labelRect.height > 36) problems.push(where + ": month label is " + nav.before.labelRect.height + "px tall, expected one line (<= 36px) at " + nav.before.label.fontSize);
      // RTL mirrors the arrows, so test geometric intersection instead of fixed sides.
      const overlapsArrow = (box) => nav.before.labelRect.left < box.right - 1 && nav.before.labelRect.right > box.left + 1;
      if (overlapsArrow(nav.before.prevBox) || overlapsArrow(nav.before.nextBox)) {
        problems.push(where + ": month label overlaps the navigation arrows " + JSON.stringify({ label: nav.before.labelRect, prev: nav.before.prevBox, next: nav.before.nextBox }));
      }
      if (nav.before.nextHit.id !== "calendarNext" || nav.before.prevHit.id !== "calendarPrev") {
        problems.push(where + ": arrow hit targets are not independent " + JSON.stringify({ next: nav.before.nextHit, prev: nav.before.prevHit }));
      }
      if (!nav.before.nextHit.inside) problems.push(where + ": next arrow is intercepted by " + JSON.stringify(nav.before.nextHit));
      if (!nav.before.prevHit.inside) problems.push(where + ": previous arrow is intercepted by " + JSON.stringify(nav.before.prevHit));
      if (nav.afterNext.dataset !== nav.expectedNext) problems.push(where + ": real next click moved to " + nav.afterNext.dataset + " not " + nav.expectedNext);
      if (nav.afterNext.label.text === nav.before.label.text) problems.push(where + ": month text did not change after real next click");
      if (nav.afterPrev.dataset !== nav.expectedMonth) problems.push(where + ": real previous click moved to " + nav.afterPrev.dataset + " not " + nav.expectedMonth);
      if (nav.afterPrev.label.text !== nav.before.label.text) problems.push(where + ": month text did not restore after real previous click");
    }
  }
  if (report.keyboard) {
    if (!report.keyboard.fieldVisible) problems.push("keyboard: focused field leaves the visual viewport");
    if (!report.keyboard.dialogFits) problems.push("keyboard: editor dialog is taller than the visual viewport");
  }
  if (report.cycleKeyboard) {
    const { afterRight, afterHome, afterEnd } = report.cycleKeyboard;
    if (afterRight.value !== "year" || afterRight.focus !== "year" || afterRight.checked.join() !== "year") {
      problems.push("cycle keyboard: ArrowRight did not move selection to year " + JSON.stringify(afterRight));
    }
    if (afterHome.value !== "month" || afterHome.focus !== "month") {
      problems.push("cycle keyboard: Home did not move selection to month " + JSON.stringify(afterHome));
    }
    if (afterEnd.value !== "week" || afterEnd.focus !== "week") {
      problems.push("cycle keyboard: End did not move selection to week " + JSON.stringify(afterEnd));
    }
  }
  if (report.focusTrap) {
    if (report.focusTrap.rootFocused || !report.focusTrap.inside) {
      problems.push("focus trap: Shift+Tab from editor root escaped the sheet " + JSON.stringify(report.focusTrap));
    }
  }
  if (!report.localeRefresh || report.localeRefresh.lang !== "fr" || report.localeRefresh.after === report.localeRefresh.before) {
    problems.push("locale refresh: management links did not update while the sheet was open " + JSON.stringify(report.localeRefresh));
  }
  if (!report.externalClose) {
    problems.push("external close: Escape and backdrop paths were not inspected");
  } else {
    for (const [name, result] of Object.entries(report.externalClose)) {
      if (result.open) problems.push("external close (" + name + "): sheet stayed open");
      if (result.historyPushed) problems.push("external close (" + name + "): stale lopyraEditor history entry");
      if (result.focus !== "homeAdd") problems.push("external close (" + name + "): focus was not restored to #homeAdd (got " + result.focus + ")");
    }
  }
  if (!report.dialogXss) {
    problems.push("dialog xss: delete confirmation was not inspected");
  } else if (report.dialogXss.importedVia !== "backup" || report.dialogXss.imgCount !== 0 || report.dialogXss.xss !== null || !report.dialogXss.text.includes("<img src=x")) {
    problems.push("dialog xss: crafted imported name became markup " + JSON.stringify(report.dialogXss));
  }
  if (!report.dialogA11y) {
    problems.push("dialog a11y: delete and import confirmations were not inspected");
  } else {
    for (const [name, result] of Object.entries(report.dialogA11y)) {
      if (!result.open || result.role !== "alertdialog" || result.ariaModal !== "true" || result.labelledBy !== result.titleId || result.describedBy !== result.textId) {
        problems.push("dialog a11y (" + name + "): missing dialog semantics " + JSON.stringify(result));
      }
      if (result.activeId !== "lopyraDialogCancel" || !result.activeInside) {
        problems.push("dialog a11y (" + name + "): focus did not move to Cancel " + JSON.stringify(result));
      }
    }
    const del = report.dialogA11y.delete;
    if (del.afterTab.activeId !== "lopyraDialogCancel") problems.push("dialog a11y (delete): Tab did not wrap to Cancel " + JSON.stringify(del.afterTab));
    if (del.afterShiftTab.activeId !== "lopyraDialogOk") problems.push("dialog a11y (delete): Shift+Tab did not wrap to the primary action " + JSON.stringify(del.afterShiftTab));
    if (del.afterEscape.open || !del.afterEscape.editorOpen || !del.afterEscape.historyPushed || del.escapeFocus !== "deleteSubscription" || !del.afterEscape.activeVisible || !del.afterEscape.activeInsideEditor) {
      problems.push("dialog a11y (delete): Escape did not cancel inside the sheet " + JSON.stringify(del.afterEscape) + " focus=" + del.escapeFocus);
    }
    if (del.afterConfirm.open || del.afterConfirm.editorOpen || del.confirmFocus !== "navSubscriptionsTab" || !del.afterConfirm.activeVisible || del.afterConfirm.activeInsideEditor) {
      problems.push("dialog a11y (delete): focus after confirm did not land on the visible Subscriptions tab " + JSON.stringify(del.afterConfirm) + " focus=" + del.confirmFocus);
    }
    if (report.dialogA11y.import.afterCancelFocus !== "chooseBackup") {
      problems.push("dialog a11y (import): focus was not restored to #chooseBackup after Cancel (got " + report.dialogA11y.import.afterCancelFocus + ")");
    }
    if (report.dialogA11y.import.afterConfirmFocus !== "chooseBackup") {
      problems.push("dialog a11y (import): focus was not restored to #chooseBackup after confirm (got " + report.dialogA11y.import.afterConfirmFocus + ")");
    }
  }
  if (!report.offline) {
    problems.push("offline: service worker install and offline reload were not inspected");
  } else if (!report.offline.installed || !report.offline.controlled || !report.offline.rendered?.hasApp || !report.offline.rendered?.homeVisible) {
    problems.push("offline: " + JSON.stringify(report.offline));
  }
  if (!report.liveRegion) {
    problems.push("live region: save/delete/budget/import announcements were not inspected");
  } else {
    const expected = {
      delete: "Subscription deleted.",
      subscriptionSaved: "Subscription saved.",
      budget: "Budget saved.",
      import: "Backup restored successfully."
    };
    for (const [name, text] of Object.entries(expected)) {
      const key = name === "subscriptionSaved" ? "save" : name;
      if (report.liveRegion[key] !== text) problems.push("live region (" + name + "): got " + JSON.stringify(report.liveRegion[key]));
    }
  }
  return {
    scenarioCount: report.scenarios.length,
    passCount,
    failCount,
    screenshotCount: report.screenshots.length,
    problemCount: problems.length,
    passed: problems.length === 0,
    problems
  };
}

function printReport(report, reportFile) {
  console.log("Lopyra visual QA (" + report.label + ")");
  console.log("Screenshots: " + report.screenshots.length + " → " + path.dirname(reportFile));
  console.log("Scenarios: " + report.summary.passCount + " passed, " + report.summary.failCount + " failed, " + report.summary.problemCount + " problems");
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
  if (report.cycleKeyboard) console.log("  cycle keyboard: " + JSON.stringify(report.cycleKeyboard));
  if (report.focusTrap) console.log("  focus trap: " + JSON.stringify(report.focusTrap));
  if (report.dialogXss) console.log("  dialog xss: " + JSON.stringify(report.dialogXss));
  if (report.dialogA11y) console.log("  dialog a11y: " + JSON.stringify(report.dialogA11y));
  if (report.liveRegion) console.log("  live region: " + JSON.stringify(report.liveRegion));
  if (report.localeRefresh) console.log("  locale refresh: " + JSON.stringify(report.localeRefresh));
  if (report.externalClose) console.log("  external close: " + JSON.stringify(report.externalClose));
  if (report.weekdayAx) console.log("  weekday a11y: " + JSON.stringify(report.weekdayAx));
  if (report.calendarNav) console.log("  calendar nav: " + JSON.stringify(report.calendarNav.map((nav) => ({
    locale: nav.locale, width: nav.width, dark: nav.dark,
    before: nav.before.dataset, afterNext: nav.afterNext.dataset, afterPrev: nav.afterPrev.dataset,
    label: nav.before.label.position, labelSize: nav.before.labelRect.width + "x" + nav.before.labelRect.height,
    nextHit: nav.before.nextHit.inside, prevHit: nav.before.prevHit.inside
  }))));
  if (report.offline) console.log("  offline: " + JSON.stringify(report.offline));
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
