import { monthlyEquivalent } from "./domain/billing.mjs";
import { daysUntilDate } from "./domain/dates.mjs";
import { loadSubscriptions, saveSubscriptions } from "./storage/subscriptions.mjs";
import { getDirection, getIntlLocale, resolveLocale, translate } from "./i18n/messages.mjs";
import { SERVICE_SUGGESTIONS, searchServiceSuggestions } from "./domain/services.mjs";

const $ = (id) => document.getElementById(id);
const LOCALE_KEY = "lopyra.locale.v1";
let locale = "en";
let items = [];
let storageReadError = false;
let editing = null;
let selectedServiceId = null;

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
  try {
    return new Intl.NumberFormat(getIntlLocale(locale), { style: "currency", currency }).format(amount);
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
  $("nameLabel").textContent = translate("serviceName", locale);
  $("suggestionsLabel").textContent = translate("serviceSuggestions", locale);
  $("serviceSearch").placeholder = translate("serviceSearchPlaceholder", locale);
  $("serviceSearch").setAttribute("aria-label", translate("serviceSearchLabel", locale));
  $("serviceOptions").setAttribute("aria-label", translate("serviceSuggestions", locale));
  renderServiceSuggestions($("serviceSearch").value);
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
  $("language").value = locale;
  $("language").setAttribute("aria-label", translate("languageLabel", locale));
  render();
}

function showNotice(message) {
  const notice = $("notice");
  notice.textContent = message;
  notice.hidden = !message;
}

function renderServiceSuggestions(query = "") {
  const matches = searchServiceSuggestions(query);
  const cards = matches.map((service) => {
    const selected = selectedServiceId === service.id;
    const iconColor = service.iconColor || "#ffffff";
    return '<button class="service-option' + (selected ? ' selected' : '') +
      '" type="button" data-service-id="' + escapeHtml(service.id) +
      '" aria-pressed="' + String(selected) + '">' +
      '<span class="service-icon" style="--service-color:' + service.color +
      ';--service-icon-color:' + iconColor + '" aria-hidden="true">' +
      escapeHtml(service.icon) + '</span><span class="service-name">' +
      escapeHtml(service.name) + '</span></button>';
  }).join("");
  const noResults = query.trim() && matches.length === 0
    ? '<p class="service-empty">' + escapeHtml(translate("serviceNoResults", locale)) + '</p>'
    : '';
  const customSelected = selectedServiceId === "custom";
  const custom = '<button class="service-option custom-option' +
    (customSelected ? ' selected' : '') +
    '" type="button" data-service-custom aria-pressed="' + String(customSelected) + '">' +
    '<span class="service-icon custom-icon" aria-hidden="true">＋</span>' +
    '<span class="service-name">' + escapeHtml(translate("serviceCustom", locale)) +
    '</span></button>';
  $("serviceOptions").innerHTML = cards + noResults + custom;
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
    ? dateOnly(sorted[0].date).toLocaleDateString(getIntlLocale(locale), { month: "short", day: "numeric" })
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
        const serviceIcon = SERVICE_SUGGESTIONS.find((service) =>
          service.name.toLocaleLowerCase("en") === item.name.toLocaleLowerCase("en")
        );
        const avatarStyle = serviceIcon
          ? ' style="--service-color:' + serviceIcon.color + ';--service-icon-color:' + (serviceIcon.iconColor || "#ffffff") + '"'
          : '';
        return '<button class="item" data-id="' + escapeHtml(item.id) + '"><span class="avatar"' + avatarStyle + '>' +
          escapeHtml(serviceIcon ? serviceIcon.icon : item.name.trim().charAt(0).toUpperCase()) +
          '</span><span class="details"><b>' + escapeHtml(item.name) + '</b><small>' +
          escapeHtml(money(item.price, item.currency)) + ' / ' + escapeHtml(cycleText) +
          '</small></span><span class="due ' + (remaining <= 3 ? "soon" : "") + '">' +
          escapeHtml(dueText) + '<small>' +
          escapeHtml(dateOnly(item.date).toLocaleDateString(getIntlLocale(locale))) +
          '</small></span></button>';
      }).join("")
    : '<p class="empty">' + escapeHtml(translate("empty", locale)) + "</p>";

  if (storageReadError) {
    showNotice(translate("storageError", locale));
    $("add").disabled = true;
  }
}

function openEditor(item) {
  editing = item?.id || null;
  selectedServiceId = null;
  $("servicePicker").hidden = Boolean(item);
  $("serviceSearch").value = "";
  renderServiceSuggestions("");
  $("formTitle").textContent = translate(editing ? "editTitle" : "addTitle", locale);
  $("name").value = item?.name || "";
  $("price").value = item?.price ?? "";
  $("currency").value = item?.currency || "USD";
  $("cycle").value = item?.cycle || "month";
  $("date").value = item?.date || localDateValue();
  $("editor").showModal();
}

$("add").addEventListener("click", () => openEditor());

$("serviceSearch").addEventListener("input", () => {
  renderServiceSuggestions($("serviceSearch").value);
});

$("serviceOptions").addEventListener("click", (event) => {
  const option = event.target.closest(".service-option");
  if (!option) return;

  if (option.hasAttribute("data-service-custom")) {
    selectedServiceId = "custom";
    $("name").value = "";
    $("serviceSearch").value = "";
    renderServiceSuggestions("");
    $("name").focus();
    return;
  }

  const service = SERVICE_SUGGESTIONS.find((candidate) => candidate.id === option.dataset.serviceId);
  if (!service) return;
  selectedServiceId = service.id;
  $("name").value = service.name;
  renderServiceSuggestions($("serviceSearch").value);
  $("name").focus();
});

$("name").addEventListener("input", () => {
  if (!selectedServiceId || selectedServiceId === "custom") return;
  const selected = SERVICE_SUGGESTIONS.find((service) => service.id === selectedServiceId);
  if (selected && $("name").value !== selected.name) {
    selectedServiceId = null;
    renderServiceSuggestions($("serviceSearch").value);
  }
});
$("language").addEventListener("change", () => {
  locale = resolveLocale($("language").value);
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

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

applyLanguage();
