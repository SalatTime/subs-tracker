import { monthlyEquivalent } from "./domain/billing.mjs";
import { daysUntilDate } from "./domain/dates.mjs";
import { loadSubscriptions, parseBackupSubscriptions, saveSubscriptions } from "./storage/subscriptions.mjs";
import { getDirection, resolveLocale, translate } from "./i18n/messages.mjs";

const $ = (id) => document.getElementById(id);
const LOCALE_KEY = "lopyra.locale.v1";
let locale = "en";
let items = [];
let storageReadError = false;
let editing = null;

try {
  locale = resolveLocale(localStorage.getItem(LOCALE_KEY) || navigator.language);
} catch {
  locale = resolveLocale(navigator.language);
}

try {
  items = loadSubscriptions(localStorage);
} catch {
  storageReadError = true;
}

function money(amount, currency) {
  const language = locale === "ar" ? "ar-DZ" : "en";
  try {
    return new Intl.NumberFormat(language, { style: "currency", currency }).format(amount);
  } catch {
    return amount.toFixed(2) + " " + currency;
  }
}

function dateOnly(value) {
  return new Date(value + "T00:00:00");
}

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function daysUntil(value) {
  return daysUntilDate(value, localDateValue());
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function applyLanguage() {
  document.documentElement.lang = locale;
  document.documentElement.dir = getDirection(locale);
  $("tagline").textContent = translate("tagline", locale);
  $("summaryLabel").textContent = translate("monthlySpend", locale);
  $("activeLabel").textContent = translate("activeSubscriptions", locale);
  $("nextLabel").textContent = translate("nextRenewal", locale);
  $("listTitle").textContent = translate("subscriptions", locale);
  $("add").textContent = translate("add", locale);
  $("backup").textContent = translate("exportBackup", locale);
  $("restore").textContent = translate("importBackup", locale);
  $("nameLabel").textContent = translate("serviceName", locale);
  $("name").placeholder = translate("servicePlaceholder", locale);
  $("priceLabel").textContent = translate("price", locale);
  $("currencyLabel").textContent = translate("currency", locale);
  $("cycleLabel").textContent = translate("billingCycle", locale);
  $("dateLabel").textContent = translate("nextRenewalDate", locale);
  $("cycleMonth").textContent = translate("monthly", locale);
  $("cycleYear").textContent = translate("yearly", locale);
  $("cycleWeek").textContent = translate("weekly", locale);
  $("cancel").textContent = translate("cancel", locale);
  $("saveButton").textContent = translate("save", locale);
  $("language").textContent = translate("language", locale);
  render();
}

function showNotice(message) {
  const notice = $("notice");
  notice.textContent = message;
  notice.hidden = !message;
}

function render() {
  const totals = new Map();
  for (const item of items) {
    totals.set(item.currency, (totals.get(item.currency) || 0) + monthlyEquivalent(item.price, item.cycle));
  }
  $("monthly").textContent = totals.size
    ? [...totals.entries()].map(([currency, total]) => money(total, currency)).join(" · ")
    : money(0, "USD");
  $("count").textContent = String(items.length);

  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  $("next").textContent = sorted.length
    ? dateOnly(sorted[0].date).toLocaleDateString(locale === "ar" ? "ar-DZ" : "en", { month: "short", day: "numeric" })
    : "—";

  $("list").innerHTML = sorted.length
    ? sorted.map((item) => {
        const remaining = daysUntil(item.date);
        const dueText = remaining < 0
          ? translate("overdue", locale)
          : remaining === 0
            ? translate("today", locale)
            : remaining === 1
              ? translate("tomorrow", locale)
              : remaining + " " + translate("days", locale);
        const cycleText = translate(item.cycle === "week" ? "weekly" : item.cycle === "year" ? "yearly" : "monthly", locale);
        return '<button class="item" data-id="' + escapeHtml(item.id) + '"><span class="avatar">' +
          escapeHtml(item.name.trim().charAt(0).toUpperCase()) +
          '</span><span class="details"><b>' + escapeHtml(item.name) + '</b><small>' +
          escapeHtml(money(item.price, item.currency)) + ' / ' + escapeHtml(cycleText) +
          '</small></span><span class="due ' + (remaining <= 3 ? "soon" : "") + '">' +
          escapeHtml(dueText) + '<small>' +
          escapeHtml(dateOnly(item.date).toLocaleDateString(locale === "ar" ? "ar-DZ" : "en")) +
          '</small></span></button>';
      }).join("")
    : '<p class="empty">' + escapeHtml(translate("empty", locale)) + "</p>";

  if (storageReadError) {
    showNotice(translate("storageError", locale));
    $("add").disabled = true;
    $("backup").disabled = true;
  }
}

function openEditor(item) {
  editing = item?.id || null;
  $("formTitle").textContent = translate(editing ? "editTitle" : "addTitle", locale);
  $("name").value = item?.name || "";
  $("price").value = item?.price ?? "";
  $("currency").value = item?.currency || "USD";
  $("cycle").value = item?.cycle || "month";
  $("date").value = item?.date || localDateValue();
  $("editor").showModal();
}

$("add").addEventListener("click", () => openEditor());
$("language").addEventListener("click", () => {
  locale = locale === "ar" ? "en" : "ar";
  try { localStorage.setItem(LOCALE_KEY, locale); } catch {}
  applyLanguage();
});
$("cancel").addEventListener("click", () => $("editor").close());

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (storageReadError) return;

  const record = {
    id: editing || globalThis.crypto?.randomUUID?.() || String(Date.now()),
    name: $("name").value.trim(),
    price: Number($("price").value),
    currency: $("currency").value,
    cycle: $("cycle").value,
    date: $("date").value
  };

  const nextItems = editing
    ? items.map((item) => item.id === editing ? record : item)
    : [...items, record];

  try {
    items = saveSubscriptions(localStorage, nextItems);
    showNotice("");
    $("editor").close();
    render();
  } catch {
    showNotice(translate("saveError", locale));
  }
});

$("list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (!button) return;
  const item = items.find((candidate) => candidate.id === button.dataset.id);
  if (item && confirm(translate("editPrompt", locale))) openEditor(item);
});

$("backup").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "lopyra-backup.json";
  anchor.click();
  URL.revokeObjectURL(url);
});

$("restore").addEventListener("click", () => $("restoreFile").click());

$("restoreFile").addEventListener("change", async () => {
  const file = $("restoreFile").files?.[0];
  if (!file) return;

  try {
    if (file.size > 1024 * 1024) {
      throw new RangeError("Backup file is too large.");
    }

    const parsedBackup = parseBackupSubscriptions(await file.text());
    if (!confirm(translate("importConfirm", locale))) return;

    items = saveSubscriptions(localStorage, parsedBackup);
    storageReadError = false;
    $("add").disabled = false;
    $("backup").disabled = false;
    showNotice(translate("importSuccess", locale));
    render();
  } catch {
    showNotice(translate("importError", locale));
  } finally {
    $("restoreFile").value = "";
  }
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

applyLanguage();
