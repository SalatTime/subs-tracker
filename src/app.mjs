import { monthlyEquivalent } from "./domain/billing.mjs";
import { shouldShowWelcome } from "./domain/onboarding.mjs";
import { daysUntilDate } from "./domain/dates.mjs";
import {
  BUDGET_KEY, LOCALE_KEY, loadSubscriptions, saveSubscriptions, deleteSubscription,
  parseBackupDocument, applyBackupDocument
} from "./storage/subscriptions.mjs";
import { getDirection, getIntlLocale, resolveLocale, translate } from "./i18n/messages.mjs";
import { SERVICE_SUGGESTIONS, searchServiceSuggestions, serviceForName, effectiveCategory } from "./domain/services.mjs";
import { PURCHASE_CHANNELS, resolveManagementLinks, validateExternalUrl } from "./domain/service-links.mjs";
import { summarizeSpending, getBudgetStatus } from "./domain/finance.mjs";
import { buildSpendingSnapshotModel } from "./ui/spending-snapshot.mjs";
import { getCalendarGrid, getEventsForMonth } from "./domain/calendar.mjs";
import {
  areRemindersEnabled, checkExactAlarmPermission, disableReminders, enableReminders,
  getReminderSettings, isNativeReminderAvailable, requestExactAlarmPermission,
  saveReminderSettings as persistReminderSettings, sendTestNotification, synchronizeReminders
} from "./platform/notification-manager.mjs";
import {
  getGoogleProfile, isGoogleSignInConfigured, isGoogleSignInSupported, isGoogleSignInEnabled,
  createGoogleAuthDiagnosticReport, signInWithGoogle, signOutWithGoogle, abandonGoogleSignIn
} from "./platform/google-auth.mjs";

const $ = (id) => document.getElementById(id);
const WELCOME_KEY = "lopyra.welcome.completed.v1";
let googleSignInInFlight = false;
let googleSignInAbandoned = false;
let locale = "en";
let items = [];
let storageReadError = false;
let editing = null;
let selectedServiceId = null;
let calendarView = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = localDateValue();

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
    return Number(amount).toFixed(2) + " " + currency;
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

function formatDate(value, options = {}) {
  return dateOnly(value).toLocaleDateString(getIntlLocale(locale), options);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function categoryKey(category) {
  return "category" + category.charAt(0).toUpperCase() + category.slice(1);
}

function readBudget() {
  try {
    const value = JSON.parse(localStorage.getItem(BUDGET_KEY) || "null");
    if (!value || typeof value !== "object") return { amount: 0, currency: "DZD" };
    return {
      amount: Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 ? Number(value.amount) : 0,
      currency: ["DZD", "EUR", "USD", "GBP", "MAD", "TND", "CAD"].includes(value.currency) ? value.currency : "DZD"
    };
  } catch {
    return { amount: 0, currency: "DZD" };
  }
}

let budget = readBudget();
$("budgetAmount").value = budget.amount || "";
$("budgetCurrency").value = budget.currency;

function applyLanguage() {
  document.documentElement.lang = locale;
  document.documentElement.dir = getDirection(locale);
  const textFields = {
  "tagline": "tagline",
  "atlasKicker": "atlasKicker",
  "atlasSubtitle": "atlasSubtitle",
  "atlasPlateLabel": "atlasPlateLabel",
  "atlasScaleLabel": "atlasScaleLabel",
  "atlasCompassNorth": "atlasCompassNorth",
  "atlasAddHint": "atlasAddHint",
  "atlasNextHint": "atlasNextHint",
  "atlasSpendKicker": "atlasSpendKicker",
  "atlasRouteKicker": "atlasRouteKicker",
  "atlasRouteNote": "atlasRouteNote",
  "atlasReminderKicker": "atlasReminderKicker",
  "atlasListKicker": "atlasListKicker",
  "atlasListSubtitle": "atlasListSubtitle",
  "atlasCalendarKicker": "atlasCalendarKicker",
  "atlasCalendarSubtitle": "atlasCalendarSubtitle",
  "atlasInsightsKicker": "atlasInsightsKicker",
  "atlasInsightsSubtitle": "atlasInsightsSubtitle",
  "summaryLabel": "monthlySpend",
  "activeLabel": "activeSubscriptions",
  "nextLabel": "nextRenewal",
  "overviewTitle": "overviewTitle",
  "radarTitle": "renewalRadarTitle",
  "radarToday": "today",
  "overviewViewAll": "viewAll",
  "homeAdd": "add",
  "listTitle": "listTitle",
  "add": "add",
  "calendarPageTitle": "calendarPageTitle",
  "insightsPageTitle": "insightsPageTitle",
  "navHome": "navAtlas",
  "navSubscriptions": "subscriptions",
  "navCalendar": "calendarTitle",
  "navInsights": "analyticsTitle",
  "nameLabel": "serviceName",
  "suggestionsLabel": "serviceSuggestions",
  "priceLabel": "price",
  "currencyLabel": "currency",
  "cycleLabel": "billingCycle",
  "dateLabel": "nextRenewalDate",
  "cycleMonth": "monthly",
  "cycleYear": "yearly",
  "cycleWeek": "weekly",
  "categoryLabel": "categoryLabel",
  "trialEndLabel": "trialEndLabel",
  "trialHelper": "trialHelper",
  "channelLabel": "channelLabel",
  "channelHelper": "managementChannelUnknown",
  "managementTitle": "managementTitle",
  "managementLoginNote": "managementLoginNote",
  "customLinkSummary": "customLinkSummary",
  "manageUrlLabel": "manageUrlLabel",
  "cancelUrlLabel": "cancelUrlLabel",
  "analyticsTitle": "analyticsTitle",
  "budgetTitle": "budgetTitle",
  "budgetAmountLabel": "budgetAmount",
  "budgetCurrencyLabel": "budgetCurrency",
  "saveBudget": "budgetSave",
  "categoryBreakdown": "categoryBreakdown",
  "currencyNote": "currencyNote",
  "remindersTitle": "remindersTitle",
  "remindersDescription": "remindersDescription",
  "reminderTimeLabel": "reminderTime",
  "reminderFrequencyLabel": "reminderFrequency",
  "saveReminderSettings": "reminderSave",
  "testReminder": "reminderTest",
  "exactAlarmButton": "reminderPrecise",
  "googleAccountTitle": "googleAccountTitle",
  "googleAccountDescription": "googleAccountDescription",
  "googleSignIn": "googleSignIn",
  "googleSignOut": "googleSignOut",
  "googleCancelSignIn": "googleSignInCancel",
  "googleCopyDiagnosticReport": "googleCopyReport",
  "welcomeEyebrow": "welcomeEyebrow",
  "welcomeTitle": "welcomeTitle",
  "welcomeDescription": "welcomeDescription",
  "welcomePrivacy": "welcomePrivacy",
  "welcomeGoogleLabel": "googleSignIn",
  "welcomeContinueWithoutAccount": "welcomeSkip",
  "backupTitle": "backupTitle",
  "backupDescription": "backupDescription",
  "exportBackup": "backupExport",
  "chooseBackup": "backupImport",
  "cancel": "cancel",
  "saveButton": "save",
  "deleteSubscription": "deleteSubscription"
};
  for (const [id, key] of Object.entries(textFields)) {
    const element = $(id);
    if (element) element.textContent = translate(key, locale);
  }
  $("name").placeholder = translate("servicePlaceholder", locale);
  $("serviceSearch").placeholder = translate("serviceSearchPlaceholder", locale);
  $("serviceSearch").setAttribute("aria-label", translate("serviceSearchLabel", locale));
  $("serviceOptions").setAttribute("aria-label", translate("serviceSuggestions", locale));
  $("atlasMap").setAttribute("aria-label", translate("atlasMapLabel", locale));
  $("bottomNav").setAttribute("aria-label", translate("navigationLabel", locale));
  $("language").value = locale;
  $("language").setAttribute("aria-label", translate("languageLabel", locale));
  const frequencyLabels = {
    "1": "reminderOnce",
    "2": "reminderTwice",
    "3": "reminderThree",
    "4": "reminderFour"
  };
  for (const [value, key] of Object.entries(frequencyLabels)) {
    const option = $("reminderFrequency").querySelector('option[value="' + value + '"]');
    if (option) option.textContent = translate(key, locale);
  }
  const categories = ["entertainment", "productivity", "cloud", "gaming", "social", "education", "health", "other"];
  for (const category of categories) {
    const option = $("category").querySelector('option[value="' + category + '"]');
    if (option) option.textContent = translate(categoryKey(category), locale);
  }
  for (const channel of PURCHASE_CHANNELS) {
    const option = $("channel").querySelector('option[value="' + channel.id + '"]');
    if (option) option.textContent = translate(channel.labelKey, locale);
  }
  $("budgetAmount").setAttribute("aria-label", translate("budgetAmount", locale));
  $("budgetCurrency").setAttribute("aria-label", translate("budgetCurrency", locale));
  $("calendarPrev").setAttribute("aria-label", translate("calendarPrev", locale));
  $("calendarNext").setAttribute("aria-label", translate("calendarNext", locale));
  renderServiceSuggestions($("serviceSearch").value);
  if ($("editor").open) renderManagementLinks();
  render();
  renderReminderStatus();
  renderGoogleAccount();
}

function showNotice(message) {
  const notice = $("notice");
  notice.textContent = message;
  notice.hidden = !message;
}

function showFormNotice(message) {
  const notice = $("formNotice");
  notice.textContent = message;
  notice.hidden = !message;
}

function renderGoogleAccount(statusMessage = null) {
  const panel = $("googleAccountPanel");
  panel.hidden = !isGoogleSignInSupported();
  if (panel.hidden) return;
  const profile = getGoogleProfile(localStorage);
  const connected = Boolean(profile);
  $("googleProfile").hidden = !connected;
  $("googleSignIn").hidden = connected;
  $("googleSignOut").hidden = !connected;
  $("googleSignIn").disabled = !isGoogleSignInEnabled();
  $("googleAccountName").textContent = profile?.name || profile?.email || "";
  $("googleAccountEmail").textContent = profile?.email || "";
  const avatar = $("googleAccountAvatar");
  if (profile?.imageUrl) {
    avatar.src = profile.imageUrl;
    avatar.alt = profile.name || translate("googleAccountTitle", locale);
    avatar.hidden = false;
  } else {
    avatar.removeAttribute("src");
    avatar.alt = "";
    avatar.hidden = true;
  }
  $("googleAccountStatus").textContent = statusMessage || (
    connected ? translate("googleConnected", locale) :
    isGoogleSignInConfigured()
      ? (isGoogleSignInEnabled() ? "" : translate("googleSignInDisabled", locale))
      : translate("googleSetupRequired", locale)
  );
  const reportAvailable = Boolean(statusMessage) ||
    (isGoogleSignInConfigured() && !isGoogleSignInEnabled());
  $("googleCopyDiagnosticReport").hidden = !reportAvailable;
  const cancel = $("googleCancelSignIn");
  if (cancel) cancel.hidden = !googleSignInInFlight;
}

function completeFirstRunWelcome() {
  try { localStorage.setItem(WELCOME_KEY, "1"); } catch {}
}

function showFirstRunWelcome() {
  if (!isGoogleSignInSupported()) return;
  try {
    const completed = localStorage.getItem(WELCOME_KEY) === "1";
    const hasGoogleProfile = Boolean(getGoogleProfile(localStorage));

    if (hasGoogleProfile) completeFirstRunWelcome();

    // Show the new account choice once after this upgrade too; no saved data is changed.
    if (!shouldShowWelcome({
      native: true,
      completed,
      hasGoogleProfile
    })) return;

    const button = $("welcomeGoogleSignIn");
    button.disabled = !isGoogleSignInEnabled();
    if (button.disabled) {
      $("welcomeStatus").textContent = isGoogleSignInConfigured()
        ? translate("googleSignInDisabled", locale)
        : translate("googleSetupRequired", locale);
    }
    $("welcomeDialog").showModal();
  } catch {
    // A storage or dialog issue must never prevent access to the app.
  }
}

async function connectGoogleAccount(button, statusNode, fromWelcome = false) {
  if (!isGoogleSignInEnabled()) {
    statusNode.textContent = isGoogleSignInConfigured()
      ? translate("googleSignInDisabled", locale)
      : translate("googleSetupRequired", locale);
    return;
  }
  if (googleSignInInFlight) return;

  googleSignInAbandoned = false;
  googleSignInInFlight = true;
  $("googleCopyDiagnosticReport").hidden = true;
  button.disabled = true;
  // The user must always be able to leave onboarding. Continue without an account
  // abandons the JavaScript attempt; with the native patch it also rejects/cancels it.
  if (fromWelcome) $("welcomeContinueWithoutAccount").disabled = false;
  $("googleCancelSignIn").hidden = false;
  statusNode.textContent = translate("googleSigningIn", locale);

  try {
    // The native provider owns the ActivityResult callback and resolves this
    // promise with the selected account or a real Google authentication error.
    await signInWithGoogle(localStorage);
    if (googleSignInAbandoned) return;
    renderGoogleAccount(translate("googleConnected", locale));
    if (fromWelcome) {
      completeFirstRunWelcome();
      $("welcomeDialog").close();
    }
  } catch (error) {
    if (googleSignInAbandoned) {
      statusNode.textContent = translate("googleSignInAbandoned", locale);
      if (fromWelcome) {
        completeFirstRunWelcome();
        $("welcomeDialog").close();
      }
      return;
    }
    const reason = String(error?.code || error?.message || error);
    const message = translate(
      /cancel/i.test(reason) ? "googleSignInCancelled" : "googleSignInError",
      locale
    );
    statusNode.textContent = message;
    renderGoogleAccount(message);
    $("googleCopyDiagnosticReport").hidden = false;
  } finally {
    googleSignInInFlight = false;
    button.disabled = !isGoogleSignInEnabled();
    $("googleCancelSignIn").hidden = true;
    if (fromWelcome) $("welcomeContinueWithoutAccount").disabled = false;
  }
}

async function abandonInFlightGoogleSignIn() {
  if (!googleSignInInFlight) return { abandoned: false };
  googleSignInAbandoned = true;
  const result = await abandonGoogleSignIn();
  // Do not leave onboarding disabled while a native request is quarantined.
  googleSignInInFlight = false;
  $("googleCancelSignIn").hidden = true;
  $("googleSignIn").disabled = !isGoogleSignInEnabled();
  $("welcomeGoogleSignIn").disabled = !isGoogleSignInEnabled();
  $("welcomeContinueWithoutAccount").disabled = false;
  return result;
}

function renderServiceSuggestions(query = "") {
  const matches = searchServiceSuggestions(query);
  const cards = matches.map((service) => {
    const selected = selectedServiceId === service.id;
    const iconColor = service.iconColor || "#ffffff";
    return '<button class="service-option' + (selected ? " selected" : "") +
      '" type="button" data-service-id="' + escapeHtml(service.id) +
      '" aria-pressed="' + String(selected) + '">' +
      '<span class="service-icon" style="--service-color:' + service.color +
      ";--service-icon-color:" + iconColor + '" aria-hidden="true">' +
      escapeHtml(service.icon) + '</span><span class="service-name" dir="auto">' +
      escapeHtml(service.name) + "</span></button>";
  }).join("");
  const noResults = query.trim() && matches.length === 0
    ? '<p class="service-empty">' + escapeHtml(translate("serviceNoResults", locale)) + "</p>"
    : "";
  const customSelected = selectedServiceId === "custom";
  const custom = '<button class="service-option custom-option' +
    (customSelected ? " selected" : "") +
    '" type="button" data-service-custom aria-pressed="' + String(customSelected) + '">' +
    '<span class="service-icon custom-icon" aria-hidden="true">+</span>' +
    '<span class="service-name" dir="auto">' + escapeHtml(translate("serviceCustom", locale)) +
    "</span></button>";
  $("serviceOptions").innerHTML = cards + noResults + custom;
}

function renderSpendingInsights() {
  const summaries = summarizeSpending(items);
  const budgetStatus = getBudgetStatus(items, budget);
  const progress = $("budgetProgress");
  const fill = $("budgetProgressFill");

  if (!budgetStatus.configured) {
    $("budgetFeedback").textContent = translate("budgetNotSet", locale);
    progress.hidden = true;
    progress.setAttribute("aria-valuenow", "0");
    fill.style.width = "0%";
    fill.classList.remove("over");
  } else {
    const spentText = money(budgetStatus.spent, budgetStatus.currency);
    const totalText = money(budgetStatus.budget, budgetStatus.currency);
    const remainder = budgetStatus.overBudget
      ? translate("budgetExceeded", locale) + " · " + money(Math.abs(budgetStatus.remaining), budgetStatus.currency)
      : money(budgetStatus.remaining, budgetStatus.currency) + " " + translate("budgetAvailable", locale);
    $("budgetFeedback").textContent = translate("budgetSpent", locale) + ": " + spentText +
      " / " + totalText + " · " + remainder;
    progress.hidden = false;
    progress.setAttribute("aria-valuenow", Math.min(100, budgetStatus.percentage).toFixed(1));
    fill.style.width = Math.min(100, budgetStatus.percentage).toFixed(1) + "%";
    fill.classList.toggle("over", budgetStatus.overBudget);
  }

  $("categoryInsights").innerHTML = summaries.length
    ? summaries.map((group) => {
        const rows = group.categories.map((entry) =>
          '<div class="category-row"><div class="category-head"><strong>' +
          escapeHtml(translate(categoryKey(entry.category), locale)) +
          '</strong><span>' + escapeHtml(money(entry.amount, group.currency)) +
          '</span></div><div class="category-track"><div class="category-fill" style="width:' +
          (entry.share * 100).toFixed(1) + '%"></div></div></div>'
        ).join("");
        return '<div class="category-currency">' + escapeHtml(group.currency) +
          " · " + escapeHtml(money(group.total, group.currency)) + "</div>" + rows;
      }).join("")
    : '<p class="muted-copy">' + escapeHtml(translate("empty", locale)) + "</p>";
}


function renderSpendingSnapshot() {
  const model = buildSpendingSnapshotModel(summarizeSpending(items));
  $("snapshotTitle").textContent = translate("spendingSnapshotTitle", locale);
  $("snapshotDescription").textContent = translate("spendingSnapshotDescription", locale);
  $("snapshotBudgetLabel").textContent = translate("spendingSnapshotBudget", locale);

  $("snapshotContent").innerHTML = model.empty
    ? '<p class="snapshot-empty">' + escapeHtml(translate("spendingSnapshotEmpty", locale)) + "</p>"
    : model.groups.map((group) => {
        const categories = group.categories.map((entry) => {
          const percentage = Math.min(100, Math.max(0, entry.share * 100));
          return '<div class="snapshot-category" role="listitem">' +
            '<div class="snapshot-category-head"><strong>' +
            escapeHtml(translate(categoryKey(entry.category), locale)) +
            '</strong><span class="snapshot-category-amount">' +
            escapeHtml(money(entry.amount, group.currency)) +
            '</span></div><div class="snapshot-category-track" aria-hidden="true">' +
            '<span class="snapshot-fill" style="--snapshot-share:' + percentage.toFixed(1) + '%"></span>' +
            '</div></div>';
        }).join("");
        return '<section class="snapshot-currency" aria-label="' + escapeHtml(group.currency) + '">' +
          '<div class="snapshot-currency-heading"><span class="snapshot-currency-code">' +
          escapeHtml(group.currency) + '</span><strong class="snapshot-total">' +
          escapeHtml(money(group.total, group.currency)) + '</strong></div>' +
          '<p class="snapshot-group-label">' + escapeHtml(translate("spendingSnapshotCategories", locale)) + '</p>' +
          '<div class="snapshot-categories" role="list" aria-label="' +
          escapeHtml(translate("spendingSnapshotChartLabel", locale) + " · " + group.currency) + '">' +
          categories + '</div></section>';
      }).join("");

  const status = getBudgetStatus(items, budget);
  const feedback = $("snapshotBudgetFeedback");
  const progress = $("snapshotBudgetProgress");
  const fill = $("snapshotBudgetProgressFill");
  if (!status.configured) {
    feedback.textContent = translate("budgetNotSet", locale);
    progress.hidden = true;
    progress.setAttribute("aria-valuenow", "0");
    progress.setAttribute("aria-label", "");
    fill.style.width = "0%";
    fill.classList.remove("over");
    return;
  }

  const spentText = money(status.spent, status.currency);
  const totalText = money(status.budget, status.currency);
  const remainder = status.overBudget
    ? translate("budgetExceeded", locale) + " · " + money(Math.abs(status.remaining), status.currency)
    : money(status.remaining, status.currency) + " " + translate("budgetAvailable", locale);
  feedback.textContent = translate("budgetSpent", locale) + ": " + spentText +
    " / " + totalText + " · " + remainder;
  const percentage = Math.min(100, status.percentage);
  progress.hidden = false;
  progress.setAttribute("aria-valuenow", percentage.toFixed(1));
  progress.setAttribute("aria-label", translate("budgetSpent", locale) + ": " + spentText + " / " + totalText);
  fill.style.width = percentage.toFixed(1) + "%";
  fill.classList.toggle("over", status.overBudget);
}

function renderCalendar() {
  const year = calendarView.getFullYear();
  const month = calendarView.getMonth();
  const monthEvents = getEventsForMonth(items, year, month);
  $("calendarMonth").textContent = calendarView.toLocaleDateString(getIntlLocale(locale), { month: "long", year: "numeric" });

  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(2025, 5, 2 + index);
    return '<span class="calendar-weekday">' +
      escapeHtml(day.toLocaleDateString(getIntlLocale(locale), { weekday: "short" })) +
      "</span>";
  }).join("");
  $("calendarWeekdays").innerHTML = weekdays;

  const eventsByDate = new Map();
  for (const event of monthEvents) {
    if (!eventsByDate.has(event.date)) eventsByDate.set(event.date, []);
    eventsByDate.get(event.date).push(event);
  }

  const today = localDateValue();
  $("calendarGrid").innerHTML = getCalendarGrid(year, month).map((date) => {
    const dateEvents = eventsByDate.get(date) || [];
    const outside = date.slice(0, 7) !== year + "-" + String(month + 1).padStart(2, "0");
    const classes = [
      "calendar-day",
      outside ? "outside" : "",
      date === selectedCalendarDate ? "selected" : "",
      date === today ? "today" : "",
      dateEvents.length ? "has-events" : "",
      dateEvents.some((event) => event.kind === "trial") ? "has-trial" : ""
    ].filter(Boolean).join(" ");
    return '<button type="button" class="' + classes + '" data-calendar-date="' + date +
      '" aria-pressed="' + String(date === selectedCalendarDate) + '">' +
      String(Number(date.slice(8, 10))) + "</button>";
  }).join("");

  const selectedEvents = eventsByDate.get(selectedCalendarDate) || [];
  $("calendarEvents").innerHTML = selectedEvents.length
    ? '<div class="muted-copy">' + escapeHtml(formatDate(selectedCalendarDate, { weekday: "long", month: "long", day: "numeric" })) + "</div>" +
      selectedEvents.map((event) =>
        '<div class="calendar-event"><span class="event-mark ' + (event.kind === "trial" ? "trial" : "") +
        '"></span><span class="calendar-event-name">' + escapeHtml(event.name) +
        '</span><span class="calendar-event-meta">' +
        escapeHtml(translate(event.kind === "trial" ? "calendarTrial" : "calendarRenewal", locale)) +
        " · " + escapeHtml(money(event.price, event.currency)) + "</span></div>"
      ).join("")
    : '<p class="muted-copy">' + escapeHtml(translate("calendarNoEvents", locale)) + "</p>";
}

function renderReminderStatus() {
  const native = isNativeReminderAvailable();
  $("remindersPanel").hidden = !native;
  if (!native) return;
  const enabled = areRemindersEnabled(localStorage);
  const settings = getReminderSettings(localStorage);
  $("reminderTime").value = settings.time;
  $("reminderFrequency").value = String(settings.frequency);
  $("reminderToggle").textContent = translate(enabled ? "remindersDisable" : "remindersEnable", locale);
  $("reminderStatus").textContent = enabled
    ? translate("remindersEnabled", locale)
    : translate("remindersDescription", locale);
  $("exactAlarmButton").hidden = !enabled;
  checkExactAlarmPermission().then((status) => {
    const exact = status.exact_alarm === "granted";
    $("exactAlarmButton").hidden = !enabled || exact;
    if (enabled && !exact) $("reminderStatus").textContent = translate("remindersApproximate", locale);
  }).catch(() => {
    $("exactAlarmButton").hidden = !enabled;
  });
}


function renderUpcoming() {
  const target = $("upcomingList");
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  if (!sorted.length) {
    target.innerHTML = '<p class="inline-empty">' + escapeHtml(translate("noUpcoming", locale)) + "</p>";
    return;
  }
  target.innerHTML = sorted.map((item) => {
    const remaining = daysUntil(item.date);
    const dueText = remaining < 0
      ? translate("overdue", locale)
      : remaining === 0
        ? translate("today", locale)
        : remaining === 1
          ? translate("tomorrow", locale)
          : remaining + " " + translate("days", locale);
    const service = serviceForName(item.name);
    const avatarStyle = service
      ? ' style="--service-color:' + service.color + ';--service-icon-color:' + (service.iconColor || "#ffffff") + '"'
      : "";
    const icon = service ? service.icon : item.name.trim().charAt(0).toUpperCase();
    const cycle = translate(item.cycle === "week" ? "weekly" : item.cycle === "year" ? "yearly" : "monthly", locale);
    const trialDays = item.trialEndDate ? daysUntil(item.trialEndDate) : null;
    const trialFlag = trialDays !== null && trialDays >= 0 && trialDays <= 14
      ? '<small class="trial-flag">' + escapeHtml(translate("calendarTrial", locale)) + ' · ' +
        escapeHtml(formatDate(item.trialEndDate, { month: "short", day: "numeric" })) + '</small>'
      : "";
    return '<button class="upcoming-item" type="button" data-upcoming-id="' + escapeHtml(item.id) + '">' +
      '<span class="avatar"' + avatarStyle + '>' + escapeHtml(icon) + '</span>' +
      '<span class="upcoming-main"><b dir="auto">' + escapeHtml(item.name) + '</b><small>' +
      escapeHtml(cycle) + ' · ' + escapeHtml(formatDate(item.date, { month: "short", day: "numeric" })) + '</small>' + trialFlag + '</span>' +
      '<span class="upcoming-side"><b>' + escapeHtml(money(item.price, item.currency)) +
      '</b><small><span class="due-pill ' + (remaining < 0 ? "overdue" : remaining <= 3 ? "soon" : "") + '">' +
      escapeHtml(dueText) + '</span></small></span></button>';
  }).join("");
}

function renderRadar() {
  const host = $("radarMarkers");
  if (!host) return;
  host.replaceChildren();
  const horizon = 30;
  const due = items
    .map((item) => ({ item, remaining: daysUntil(item.date) }))
    .filter(({ remaining }) => remaining <= horizon)
    .sort((a, b) => a.remaining - b.remaining);
  const radar = host.closest(".radar");
  if (radar) radar.hidden = due.length === 0;
  for (const { remaining } of due.slice(0, 8)) {
    const dot = document.createElement("span");
    const position = Math.max(0, Math.min(horizon, remaining)) / horizon * 100;
    dot.className = "radar-dot" + (remaining < 0 ? " overdue" : remaining <= 7 ? " soon" : "");
    dot.style.setProperty("--pos", position + "%");
    host.append(dot);
  }
}

function setActiveView(view) {
  const views = { overview: "overviewView", subscriptions: "subscriptionsView", calendar: "calendarView", insights: "insightsView" };
  const active = views[view] ? view : "overview";
  const targetId = views[active];
  for (const id of Object.values(views)) $(id).hidden = id !== targetId;
  for (const button of $("bottomNav").querySelectorAll("[data-view]")) {
    if (button.dataset.view === active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderFinancialOrbit() {
  const host = $("orbitItems");
  if (!host) return;
  host.replaceChildren();
  const visible = [...items].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  for (const [index, item] of visible.entries()) {
    const node = document.createElement("div");
    node.className = "atlas-marker";
    node.dataset.destination = String(index + 1).padStart(2, "0");
    const pin = document.createElement("span");
    pin.className = "atlas-pin";
    pin.setAttribute("aria-hidden", "true");
    const copy = document.createElement("span");
    copy.className = "atlas-marker-copy";
    const name = document.createElement("b");
    name.textContent = item.name;
    name.dir = "auto";
    const amount = document.createElement("small");
    amount.textContent = money(item.price, item.currency);
    copy.append(name, amount);
    node.append(pin, copy);
    host.append(node);
  }
}
function render() {
  const totals = new Map();
  for (const item of items) {
    totals.set(item.currency, (totals.get(item.currency) || 0) + monthlyEquivalent(item.price, item.cycle));
  }
  $("monthly").textContent = totals.size
    ? [...totals.entries()].map(([currency, total]) => money(total, currency)).join("\n")
    : money(0, "DZD");
  $("count").textContent = String(items.length);

  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  $("next").textContent = sorted.length
    ? formatDate(sorted[0].date, { month: "short", day: "numeric" })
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
        const serviceIcon = serviceForName(item.name);
        const avatarStyle = serviceIcon
          ? ' style="--service-color:' + serviceIcon.color + ';--service-icon-color:' + (serviceIcon.iconColor || "#ffffff") + '"'
          : "";
        const trial = item.trialEndDate
          ? '<small>' + escapeHtml(translate("calendarTrial", locale)) + ": " + escapeHtml(formatDate(item.trialEndDate)) + "</small>"
          : "";
        return '<button class="item" data-id="' + escapeHtml(item.id) + '"><span class="avatar"' + avatarStyle + ">" +
          escapeHtml(serviceIcon ? serviceIcon.icon : item.name.trim().charAt(0).toUpperCase()) +
          '</span><span class="details"><b dir="auto">' + escapeHtml(item.name) + "</b><small>" +
          escapeHtml(money(item.price, item.currency)) + " / " + escapeHtml(cycleText) +
          " · " + escapeHtml(translate(categoryKey(effectiveCategory(item)), locale)) +
          "</small>" + trial + '</span><span class="due ' + (remaining <= 3 ? "soon" : "") + '">' +
          escapeHtml(dueText) + "<small>" + escapeHtml(formatDate(item.date)) +
          "</small></span></button>";
      }).join("")
    : '<p class="empty">' + escapeHtml(translate("empty", locale)) + "</p>";

  renderFinancialOrbit();
  renderRadar();
  renderUpcoming();
  renderSpendingSnapshot();
  renderSpendingInsights();
  renderCalendar();

  if (storageReadError) {
    showNotice(translate("storageError", locale));
  }
}

function managementChannelKey(channel) {
  return ({
    "google-play": "managementChannelGooglePlay",
    "apple-app-store": "managementChannelApple",
    "provider-website": "managementChannelProvider",
    "carrier-third-party": "managementChannelCarrier",
    unknown: "managementChannelUnknown"
  })[channel] || "managementChannelUnknown";
}

function setManagementLink(element, link) {
  if (!link?.url) {
    element.hidden = true;
    element.removeAttribute("href");
    element.textContent = "";
    return;
  }
  element.href = link.url;
  element.textContent = translate(link.labelKey, locale);
  element.hidden = false;
}

function renderManagementLinks() {
  const panel = $("managementLinks");
  panel.hidden = false;
  const model = resolveManagementLinks({
    serviceName: $("name").value.trim(),
    channel: $("channel").value,
    customManageUrl: $("manageUrl").value.trim(),
    customCancelUrl: $("cancelUrl").value.trim()
  });
  $("managementChannelNote").textContent = translate(managementChannelKey(model.channel), locale);
  setManagementLink($("manageLink"), model.primary);
  setManagementLink($("cancelLink"), model.secondary);
  setManagementLink($("helpLink"), model.fallback?.url
    ? { url: model.fallback.url, labelKey: "managementOpenHelp" }
    : null);
  $("managementFallback").hidden = !model.fallback?.messageKey;
  $("managementFallback").textContent = model.fallback?.messageKey
    ? translate(model.fallback.messageKey, locale)
    : "";
  const stale = model.primary?.stale || model.secondary?.stale || model.fallback?.stale;
  const lastVerified = model.primary?.lastVerified || model.secondary?.lastVerified || model.fallback?.lastVerified;
  $("managementFreshness").hidden = !stale;
  $("managementFreshness").textContent = stale
    ? translate("managementStale", locale).replace("{date}", lastVerified || "")
    : "";
  $("managementCustomNote").hidden = !model.custom;
  $("managementCustomNote").textContent = model.custom
    ? translate("managementCustomUnverified", locale)
    : "";
}

function openEditor(item) {
  editing = item?.id || null;
  selectedServiceId = null;
  showFormNotice("");
  $("servicePicker").hidden = Boolean(item);
  $("deleteSubscription").hidden = !editing;
  $("serviceSearch").value = "";
  renderServiceSuggestions("");
  $("formTitle").textContent = translate(editing ? "editTitle" : "addTitle", locale);
  $("name").value = item?.name || "";
  $("price").value = item?.price ?? "";
  $("currency").value = item?.currency || "DZD";
  $("cycle").value = item?.cycle || "month";
  $("date").value = item?.date || localDateValue();
  $("category").value = item ? effectiveCategory(item) : "other";
  $("trialEndDate").value = item?.trialEndDate || "";
  $("channel").value = item?.channel || "unknown";
  $("manageUrl").value = item?.manageUrl || "";
  $("cancelUrl").value = item?.cancelUrl || "";
  $("editor").showModal();
  renderManagementLinks();
}

$("add").addEventListener("click", () => openEditor());
$("homeAdd").addEventListener("click", () => openEditor());
$("overviewViewAll").addEventListener("click", () => setActiveView("subscriptions"));
for (const button of $("bottomNav").querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => setActiveView(button.dataset.view));
}
$("upcomingList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-upcoming-id]");
  if (!button) return;
  const item = items.find((candidate) => candidate.id === button.dataset.upcomingId);
  if (item) openEditor(item);
});
$("serviceSearch").addEventListener("input", () => renderServiceSuggestions($("serviceSearch").value));

$("serviceOptions").addEventListener("click", (event) => {
  const option = event.target.closest(".service-option");
  if (!option) return;
  if (option.hasAttribute("data-service-custom")) {
    selectedServiceId = "custom";
    $("name").value = "";
    $("serviceSearch").value = "";
    renderServiceSuggestions("");
    renderManagementLinks();
    $("name").focus();
    return;
  }
  const service = SERVICE_SUGGESTIONS.find((candidate) => candidate.id === option.dataset.serviceId);
  if (!service) return;
  selectedServiceId = service.id;
  $("name").value = service.name;
  if (service.category) $("category").value = service.category;
  renderServiceSuggestions($("serviceSearch").value);
  renderManagementLinks();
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

$("deleteSubscription").addEventListener("click", () => {
  if (editing === null) return;
  const item = items.find((candidate) => candidate.id === editing);
  if (!item) return;
  if (!window.confirm(translate("deleteConfirm", locale).replace("{name}", () => item.name))) return;
  try {
    const result = deleteSubscription(localStorage, editing);
    items = result.subscriptions;
    editing = null;
    $("editor").close();
    render();
    showNotice(translate("deleteSuccess", locale));
    if (areRemindersEnabled(localStorage)) {
      synchronizeReminders(items, locale).then(renderReminderStatus).catch(() => {});
    }
  } catch {
    showFormNotice(translate("deleteError", locale));
  }
});
for (const id of ["name", "channel", "manageUrl", "cancelUrl"]) {
  $(id).addEventListener("input", renderManagementLinks);
  $(id).addEventListener("change", renderManagementLinks);
}

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (storageReadError) {
    showFormNotice(translate("storageError", locale));
    return;
  }

  let manageUrl = null;
  let cancelUrl = null;
  try {
    if ($("manageUrl").value.trim()) manageUrl = validateExternalUrl($("manageUrl").value.trim()).url;
    if ($("cancelUrl").value.trim()) cancelUrl = validateExternalUrl($("cancelUrl").value.trim()).url;
  } catch {
    showFormNotice(translate("invalidLink", locale));
    return;
  }

  const record = {
    id: editing || globalThis.crypto?.randomUUID?.() || String(Date.now()),
    name: $("name").value.trim(),
    price: Number($("price").value),
    currency: $("currency").value,
    cycle: $("cycle").value,
    date: $("date").value,
    category: $("category").value,
    trialEndDate: $("trialEndDate").value || null,
    channel: $("channel").value,
    manageUrl,
    cancelUrl
  };
  const nextItems = editing
    ? items.map((item) => item.id === editing ? record : item)
    : [...items, record];

  try {
    items = saveSubscriptions(localStorage, nextItems);
    showNotice("");
    showFormNotice("");
    $("editor").close();
    render();
    if (areRemindersEnabled(localStorage)) {
      synchronizeReminders(items, locale).then(renderReminderStatus).catch(() => {});
    }
  } catch {
    showFormNotice(translate("saveError", locale));
  }
});

$("list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (!button) return;
  const item = items.find((candidate) => candidate.id === button.dataset.id);
  if (item) openEditor(item);
});

$("chooseBackup").addEventListener("click", () => $("importBackupFile").click());

$("saveBudget").addEventListener("click", () => {
  const amount = Number($("budgetAmount").value);
  const currency = $("budgetCurrency").value;
  if (!Number.isFinite(amount) || amount < 0) {
    showNotice(translate("saveError", locale));
    return;
  }
  const nextBudget = { amount, currency };
  try {
    localStorage.setItem(BUDGET_KEY, JSON.stringify(nextBudget));
    budget = nextBudget;
    showNotice("");
    renderSpendingInsights();
    renderSpendingSnapshot();
  } catch {
    showNotice(translate("saveError", locale));
  }
});


function downloadBackup() {
  const backup = {
    app: "Lopyra",
    version: 1,
    createdAt: new Date().toISOString(),
    locale,
    budget,
    subscriptions: items
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "lopyra-backup-" + localDateValue() + ".json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("backupFeedback").textContent = translate("backupExported", locale);
}

$("exportBackup").addEventListener("click", () => {
  try { downloadBackup(); }
  catch { $("backupFeedback").textContent = translate("backupExportError", locale); }
});

$("importBackupFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const serialized = await file.arrayBuffer();
    // Compatibility is decided by the validated subscription schema, not app/version
    // envelope fields. Older backups may be a bare array or use legacy wrapper keys.
    const backup = parseBackupDocument(serialized);
    const imported = backup.subscriptions;
    if (!window.confirm(translate("backupConfirm", locale) + " (" + imported.length + ")")) return;
    // All records, budget and locale values were validated by parseBackupDocument
    // before this confirmation, so a rejected file cannot mutate existing data.
    const applied = applyBackupDocument(localStorage, backup, {
      currentBudget: budget,
      currentLocale: locale
    });
    items = applied.subscriptions;
    budget = applied.budget;
    locale = applied.locale;
    $("budgetAmount").value = budget.amount || "";
    $("budgetCurrency").value = budget.currency;
    applyLanguage();
    if (areRemindersEnabled(localStorage)) {
      synchronizeReminders(items, locale).then(renderReminderStatus).catch(() => {});
    }
    $("backupFeedback").textContent = translate("backupImported", locale);
    showNotice("");
  } catch {
    $("backupFeedback").textContent = translate("backupImportError", locale);
  } finally {
    event.target.value = "";
  }
});

$("calendarPrev").addEventListener("click", () => {
  calendarView = new Date(calendarView.getFullYear(), calendarView.getMonth() - 1, 1);
  selectedCalendarDate = localDateValue(calendarView);
  renderCalendar();
});
$("calendarNext").addEventListener("click", () => {
  calendarView = new Date(calendarView.getFullYear(), calendarView.getMonth() + 1, 1);
  selectedCalendarDate = localDateValue(calendarView);
  renderCalendar();
});
$("calendarGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-calendar-date]");
  if (!button) return;
  selectedCalendarDate = button.dataset.calendarDate;
  const [year, month] = selectedCalendarDate.split("-").map(Number);
  calendarView = new Date(year, month - 1, 1);
  renderCalendar();
});

$("googleSignIn").addEventListener("click", () => {
  connectGoogleAccount($("googleSignIn"), $("googleAccountStatus"));
});

$("googleCancelSignIn").addEventListener("click", async () => {
  await abandonInFlightGoogleSignIn();
  $("googleAccountStatus").textContent = translate("googleSignInAbandoned", locale);
});

window.addEventListener("lopyra:google-signin-disabled", () => {
  const message = translate("googleSignInDisabled", locale);
  googleSignInAbandoned = true;
  renderGoogleAccount(message);
  $("googleCopyDiagnosticReport").hidden = false;
  // A hung request must not trap the user in first-run onboarding.
  $("welcomeGoogleSignIn").disabled = true;
  $("welcomeStatus").textContent = message;
  $("welcomeContinueWithoutAccount").disabled = false;
});

$("googleCopyDiagnosticReport").addEventListener("click", async () => {
  const report = createGoogleAuthDiagnosticReport();
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(report);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = report;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      textarea.remove();
      if (!copied) throw new Error("Clipboard unavailable");
    }
    $("googleAccountStatus").textContent = translate("googleReportCopied", locale);
  } catch {
    $("googleAccountStatus").textContent = translate("googleSignInError", locale);
  }
});

$("welcomeGoogleSignIn").addEventListener("click", () => {
  connectGoogleAccount($("welcomeGoogleSignIn"), $("welcomeStatus"), true);
});

$("welcomeContinueWithoutAccount").addEventListener("click", async () => {
  await abandonInFlightGoogleSignIn();
  completeFirstRunWelcome();
  $("welcomeDialog").close();
});

$("welcomeDialog").addEventListener("cancel", () => {
  // Android Back or Escape means "continue without connecting an account".
  if (googleSignInInFlight) abandonInFlightGoogleSignIn();
  completeFirstRunWelcome();
});

$("googleSignOut").addEventListener("click", async () => {
  const button = $("googleSignOut");
  button.disabled = true;
  try {
    await signOutWithGoogle(localStorage);
    renderGoogleAccount(translate("googleSignedOut", locale));
  } catch {
    renderGoogleAccount(translate("googleSignOutError", locale));
  } finally {
    button.disabled = false;
  }
});

$("saveReminderSettings").addEventListener("click", async () => {
  try {
    persistReminderSettings({
      time: $("reminderTime").value,
      frequency: Number($("reminderFrequency").value)
    }, localStorage);
    if (areRemindersEnabled(localStorage)) {
      await synchronizeReminders(items, locale);
    }
    $("reminderStatus").textContent = translate("reminderSettingsSaved", locale);
  } catch {
    $("reminderStatus").textContent = translate("reminderTestFailed", locale);
  }
});

$("exactAlarmButton").addEventListener("click", async () => {
  try {
    const result = await requestExactAlarmPermission();
    if (result.exactAlarmGranted && areRemindersEnabled(localStorage)) {
      await synchronizeReminders(items, locale);
    }
    await renderReminderStatus();
  } catch {
    $("reminderStatus").textContent = translate("reminderTestFailed", locale);
  }
});

$("testReminder").addEventListener("click", async () => {
  try {
    const result = await sendTestNotification(locale);
    $("reminderStatus").textContent = !result.granted
      ? translate("remindersDenied", locale)
      : result.exactAlarmGranted
        ? translate("reminderTestScheduled", locale)
        : translate("remindersApproximate", locale);
  } catch {
    $("reminderStatus").textContent = translate("reminderTestFailed", locale);
  }
});

$("reminderToggle").addEventListener("click", async () => {
  try {
    if (areRemindersEnabled(localStorage)) {
      await disableReminders(localStorage);
      renderReminderStatus();
      return;
    }
    const result = await enableReminders(items, locale, localStorage);
    renderReminderStatus();
    $("reminderStatus").textContent = !result.granted
      ? translate("remindersDenied", locale)
      : result.exactAlarmGranted
        ? translate("remindersEnabled", locale)
        : translate("remindersApproximate", locale);
  } catch {
    $("reminderStatus").textContent = translate("remindersDenied", locale);
  }
});

async function refreshDeviceReminders() {
  if (!isNativeReminderAvailable()) {
    renderReminderStatus();
    return;
  }
  renderReminderStatus();
  if (areRemindersEnabled(localStorage)) {
    try {
      const result = await synchronizeReminders(items, locale);
      renderReminderStatus();
      if (result.permissionDenied) $("reminderStatus").textContent = translate("remindersDenied", locale);
      else if (!result.exactAlarmGranted) $("reminderStatus").textContent = translate("remindersApproximate", locale);
    } catch {
      $("reminderStatus").textContent = translate("remindersDenied", locale);
    }
  }
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

setActiveView("overview");
applyLanguage();
refreshDeviceReminders();
showFirstRunWelcome();
