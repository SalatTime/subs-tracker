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
  createGoogleAuthDiagnosticReport, signInWithGoogle, signOutWithGoogle, abandonGoogleSignIn,
  setGoogleSignInEnabled, googleSignInErrorMessageKey, GOOGLE_SIGN_IN_DISABLED_KEY
} from "./platform/google-auth.mjs";
import { initFramework7Shell, getFramework7 } from "./ui/framework7-shell.mjs";
import { escapeHtml } from "./ui/escape-html.mjs";
import { resolveReturnFocus } from "./ui/dialog-focus.mjs";
import { deleteConfirmationText } from "./ui/confirm-copy.mjs";
import { nextCycleIndex } from "./ui/cycle-navigation.mjs";

const $ = (id) => document.getElementById(id);
const WELCOME_KEY = "lopyra.welcome.completed.v1";
let googleSignInInFlight = false;
// Incremented for every user-visible attempt. A stale attempt may never mutate the
// UI or clear the busy state of the attempt that replaced it.
let googleSignInAttempt = 0;
let locale = "en";
let items = [];
let storageReadError = false;
let editing = null;
let selectedHomeSubscriptionId = null;
let selectedServiceId = null;
let categoryFilter = null;
let calendarView = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = localDateValue();
let f7App = null;
let editorSheet = null;
let editorOpen = false;
let editorHistoryPushed = false;
let lastEditorFocus = null;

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

// Earlier builds permanently disabled Google sign-in after the 60-second watchdog.
// That watchdog is now recoverable, so drop the stale local flag once on startup.
try {
  if (localStorage.getItem(GOOGLE_SIGN_IN_DISABLED_KEY) === "1") setGoogleSignInEnabled(true, localStorage);
} catch {}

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

function categoryKey(category) {
  return "category" + category.charAt(0).toUpperCase() + category.slice(1);
}

function subscriptionCountText(count) {
  return translate(count === 1 ? "subscriptionCountOne" : "subscriptionCount", locale).replace("{count}", count);
}

function monthlyTotals() {
  const totals = new Map();
  for (const item of items) {
    totals.set(item.currency, (totals.get(item.currency) || 0) + monthlyEquivalent(item.price, item.cycle));
  }
  return totals;
}

function monthlyTotalText(totals, fallbackCurrency) {
  return totals.size
    ? [...totals.entries()].map(([currency, total]) => money(total, currency)).join("\n")
    : money(0, fallbackCurrency);
}

function serviceIconMarkup(service, className = "service-mark", fallback = "") {
  const classes = [...new Set([className, "service-mark"])].join(" ");
  if (service?.asset) {
    return '<span class="' + classes + ' service-mark--asset" aria-hidden="true">' +
      '<img src="' + escapeHtml(service.asset) + '" alt="" width="48" height="48" loading="eager" decoding="async"></span>';
  }
  const color = service?.color || "var(--accent)";
  const iconColor = service?.iconColor || (service ? "#ffffff" : "var(--accent-ink)");
  const glyph = service?.icon || fallback || "+";
  return '<span class="' + classes + '" style="--service-color:' + color +
    ";--service-icon-color:" + iconColor + '" aria-hidden="true">' + escapeHtml(glyph) + "</span>";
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
    "skipLink": "skipToContent",
    "tagline": "tagline",
    "summaryLabel": "nextPaymentLabel",
    "monthlyLabel": "homeMonthlyLabel",
    "activeLabel": "activeSubscriptions",
    "overviewTitle": "homeHeadline",
    "upcomingTitle": "upcomingTitle",
    "overviewViewAll": "viewAll",
    "homeAddLabel": "addFromList",
    "homeEmptyTitle": "homeEmptyTitle",
    "homeEmptyBody": "homeEmptyBody",
    "homeEmptyAddLabel": "homeEmptyAdd",
    "homeActivityLabel": "homeActivity",
    "homeMoreSummary": "homeMore",
    "categoryCardsTitle": "categoryCardsTitle",
    "snapshotKicker": "snapshotKicker",
    "listKicker": "listKicker",
    "listTitle": "listTitle",
    "add": "add",
    "calendarKicker": "calendarKicker",
    "calendarPageTitle": "calendarPageTitle",
    "calendarAgendaTitle": "calendarAgendaTitle",
    "calendarMonthSummary": "calendarMonthToggle",
    "insightsKicker": "insightsKicker",
    "insightsPageTitle": "activityTitle",
    "activitySubhead": "activitySubhead",
    "activityTotalLabel": "activityTotalLabel",
    "activityRecentTitle": "activityRecentTitle",
    "clearFilter": "filterClear",
    "navHome": "navOverview",
    "navSubscriptions": "navServices",
    "navCalendar": "navCalendar",
    "settingsOpenLabel": "settingsTitle",
    "settingsKicker": "settingsKicker",
    "settingsTitle": "settingsTitle",
    "languageTitle": "languageTitle",
    "languageDescription": "languageDescription",
    "privacyTitle": "privacyTitle",
    "privacyBody": "privacyBody",
    "serviceDirectoryTitle": "serviceDirectory",
    "servicePickerNote": "servicePickerNote",
    "serviceTrademarkNote": "serviceTrademarkNote",
    "moreOptionsSummary": "moreOptions",
    "closeEditor": "close",
    "ledgerService": "serviceSection",
    "ledgerNext": "nextPayment",
    "nameLabel": "serviceName",
    "suggestionsLabel": "serviceSearchLabel",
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
    "managementTitle": "managementTitle",
    "managementLoginNote": "managementLoginNote",
    "customLinkSummary": "customLinkSummary",
    "manageUrlLabel": "manageUrlLabel",
    "cancelUrlLabel": "cancelUrlLabel",
    "analyticsTitle": "analyticsTitle",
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
  $("subscriptionSearch").placeholder = translate("subscriptionSearchPlaceholder", locale);
  $("subscriptionSearch").setAttribute("aria-label", translate("subscriptionSearchLabel", locale));
  $("serviceOptions").setAttribute("aria-label", translate("serviceDirectory", locale));
  $("bottomNav").setAttribute("aria-label", translate("navigationLabel", locale));
  $("settingsOpen").setAttribute("aria-label", translate("settingsTitle", locale));
  $("overviewPeriod").textContent = new Date().toLocaleDateString(getIntlLocale(locale), { month: "long", year: "numeric" });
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
  if (editorOpen) renderManagementLinks();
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

function showToast(message) {
  if (!message) return;
  if (!f7App) {
    showNotice(message);
    return;
  }
  $("liveStatus").textContent = message;
  f7App.toast.show({ text: message, position: "bottom", horizontalPosition: "center", closeTimeout: 2600 });
}

function confirmAction({ title, text, okText, returnFocus = document.activeElement }) {
  if (!f7App) return Promise.resolve(window.confirm(text));
  return new Promise((resolve) => {
    let settled = false;
    let outcome = false;
    let cleanup = () => {};
    const finish = (value) => {
      if (settled) return;
      settled = true;
      outcome = Boolean(value);
      resolve(value);
    };
    const dialog = f7App.dialog.create({
      title,
      text: escapeHtml(text),
      cssClass: "lopyra-dialog",
      destroyOnClose: true,
      closeOnEscape: false,
      buttons: [
        { text: translate("cancel", locale), keyCodes: [27], onClick: () => finish(false) },
        { text: okText, strong: true, onClick: () => finish(true) }
      ],
      on: { closed: () => { finish(false); cleanup(outcome); } }
    });
    dialog.open();
    cleanup = enhanceDialogFocus(dialog, {
      returnFocus,
      onCancel: () => { finish(false); dialog.close(); }
    });
  });
}

function enhanceDialogFocus(dialog, { returnFocus, onCancel }) {
  const root = dialog.el;
  if (!root) return () => {};
  const title = root.querySelector(".dialog-title");
  const text = root.querySelector(".dialog-text");
  if (title) {
    if (!title.id) title.id = "lopyraDialogTitle";
    root.setAttribute("aria-labelledby", title.id);
  }
  if (text) {
    if (!text.id) text.id = "lopyraDialogText";
    root.setAttribute("aria-describedby", text.id);
  }
  root.setAttribute("role", "alertdialog");
  root.setAttribute("aria-modal", "true");
  const focusable = () => [...root.querySelectorAll("button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])")];
  const buttons = focusable();
  buttons[0]?.setAttribute("id", "lopyraDialogCancel");
  if (buttons.length > 1) buttons[buttons.length - 1].setAttribute("id", "lopyraDialogOk");
  const focusCancel = () => {
    if (!root.contains(document.activeElement)) buttons[0]?.focus({ preventScroll: true });
  };
  focusCancel();
  setTimeout(focusCancel, 50);
  dialog.once("opened", focusCancel);
  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onCancel();
      return;
    }
    if (event.key !== "Tab") return;
    const items = focusable();
    if (!items.length) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (!root.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  window.addEventListener("keydown", onKeyDown, true);
  let cleaned = false;
  return (confirmed = false) => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener("keydown", onKeyDown, true);
    const target = resolveReturnFocus(returnFocus, confirmed);
    if (target && target.isConnected) {
      setTimeout(() => target.focus({ preventScroll: true }), 0);
    }
  };
}

function syncCycleSegmented(value) {
  const cycle = ["week", "year", "month"].includes(value) ? value : "month";
  $("cycle").value = cycle;
  for (const button of $("cycleSegmented").querySelectorAll("[data-cycle]")) {
    const active = button.dataset.cycle === cycle;
    button.classList.toggle("button-active", active);
    button.setAttribute("aria-checked", String(active));
    button.tabIndex = active ? 0 : -1;
  }
}

function moveCycleSelection(event) {
  const buttons = [...$("cycleSegmented").querySelectorAll("[data-cycle]")];
  const current = buttons.indexOf(document.activeElement);
  if (current === -1) return;
  const next = nextCycleIndex(current, event.key, document.documentElement.dir === "rtl", buttons.length);
  if (next === null) return;
  event.preventDefault();
  const target = buttons[next];
  syncCycleSegmented(target.dataset.cycle);
  target.focus();
}

function trapEditorFocus(event) {
  if (event.key !== "Tab" || !editorOpen) return;
  const focusable = [...$("editor").querySelectorAll(
    'button:not([disabled]):not([hidden]),a[href],input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'
  )].filter((element) => element.getClientRects().length > 0);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (document.activeElement === $("editor")) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function openEditorSheet() {
  lastEditorFocus = document.activeElement;
  editorOpen = true;
  if (editorSheet) {
    editorSheet.open();
  } else {
    $("editor").classList.add("modal-in");
  }
  if (!editorHistoryPushed) {
    try {
      history.pushState({ lopyraEditor: true }, "");
      editorHistoryPushed = true;
    } catch {}
  }
}

function restoreEditorFocus() {
  const restore = lastEditorFocus;
  lastEditorFocus = null;
  const target = restore && restore !== document.body && document.contains(restore) && !restore.closest("[hidden]")
    ? restore
    : $("homeAdd");
  try { target?.focus({ preventScroll: true }); } catch {}
}

function closeEditorSheet({ fromHistory = false } = {}) {
  editorOpen = false;
  if (editorSheet) {
    editorSheet.close();
  } else {
    $("editor").classList.remove("modal-in");
    restoreEditorFocus();
  }
  if (editorHistoryPushed) {
    editorHistoryPushed = false;
    if (!fromHistory) {
      try { history.back(); } catch {}
    }
  }
}

function initFramework7Components() {
  f7App = getFramework7();
  if (!f7App) return;
  editorSheet = f7App.sheet.create({
    el: "#editor",
    backdrop: true,
    closeByBackdropClick: true,
    closeOnEscape: true,
    swipeToClose: false,
    on: {
      opened() {
        editorOpen = true;
        $("editor").focus({ preventScroll: true });
      },
      closed() {
        editorOpen = false;
        if (editorHistoryPushed) {
          editorHistoryPushed = false;
          try { history.back(); } catch {}
        }
        // F7 moves focus to the body after the close transition; restore on the next task.
        setTimeout(restoreEditorFocus, 0);
      }
    }
  });
  f7App.searchbar.create({
    el: "#subscriptionSearchbar",
    inputEl: "#subscriptionSearch",
    customSearch: true,
    disableButton: false,
    backdrop: false,
    inline: true
  });
  f7App.searchbar.create({
    el: "#serviceSearchbar",
    inputEl: "#serviceSearch",
    customSearch: true,
    disableButton: false,
    backdrop: false,
    inline: true
  });
  syncCycleSegmented($("cycle").value || "month");
  $("editor").addEventListener("keydown", trapEditorFocus);
  window.addEventListener("popstate", () => {
    if (!editorHistoryPushed) return;
    editorHistoryPushed = false;
    closeEditorSheet({ fromHistory: true });
  });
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
  $("googleSignIn").disabled = googleSignInInFlight || !isGoogleSignInEnabled();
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

  const attempt = ++googleSignInAttempt;
  const isCurrent = () => attempt === googleSignInAttempt;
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
    if (!isCurrent()) return;
    renderGoogleAccount(translate("googleConnected", locale));
    if (fromWelcome) {
      completeFirstRunWelcome();
      $("welcomeDialog").close();
    }
  } catch (error) {
    if (!isCurrent()) return;
    const message = translate(googleSignInErrorMessageKey(error), locale);
    statusNode.textContent = message;
    renderGoogleAccount(message);
    $("googleCopyDiagnosticReport").hidden = false;
  } finally {
    if (!isCurrent()) return;
    googleSignInInFlight = false;
    button.disabled = !isGoogleSignInEnabled();
    $("googleCancelSignIn").hidden = true;
    if (fromWelcome) $("welcomeContinueWithoutAccount").disabled = false;
  }
}

async function abandonInFlightGoogleSignIn() {
  if (!googleSignInInFlight) return { abandoned: false };
  // Invalidate this attempt first: its late continuation must not touch the UI.
  googleSignInAttempt += 1;
  googleSignInInFlight = false;
  $("googleCancelSignIn").hidden = true;
  $("googleSignIn").disabled = !isGoogleSignInEnabled();
  $("welcomeGoogleSignIn").disabled = !isGoogleSignInEnabled();
  $("welcomeContinueWithoutAccount").disabled = false;
  // Awaited so the native PluginCall is rejected and the next tap can start cleanly.
  return abandonGoogleSignIn();
}

function serviceOptionMarkup(service) {
  const selected = selectedServiceId === service.id;
  return '<button class="service-option' + (selected ? " selected" : "") +
    '" type="button" data-service-id="' + escapeHtml(service.id) +
    '" aria-pressed="' + String(selected) + '">' +
    serviceIconMarkup(service, "service-icon") +
    '<span class="service-copy"><span class="service-name" dir="auto">' +
    escapeHtml(service.name) + "</span></span></button>";
}

function customServiceOptionMarkup() {
  const customSelected = selectedServiceId === "custom";
  return '<button class="service-option custom-option' +
    (customSelected ? " selected" : "") +
    '" type="button" data-service-custom aria-pressed="' + String(customSelected) + '">' +
    '<span class="service-icon custom-icon" aria-hidden="true">+</span>' +
    '<span class="service-copy"><span class="service-name" dir="auto">' +
    escapeHtml(translate("serviceCustom", locale)) + '</span><span class="service-choose">' +
    escapeHtml(translate("serviceManual", locale)) + "</span></span></button>";
}

function renderServiceSuggestions(query = "") {
  const matches = searchServiceSuggestions(query);
  const cards = (list) => list.map(serviceOptionMarkup).join("");
  const custom = customServiceOptionMarkup();
  const noResults = query.trim() && matches.length === 0
    ? '<p class="service-empty">' + escapeHtml(translate("serviceNoResults", locale)) + "</p>"
    : "";
  // The custom entry leads so typing your own service never needs a scroll.
  if (query.trim()) {
    $("serviceOptions").innerHTML = custom + cards(matches) + noResults;
    return;
  }
  const ordered = [...matches].sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)));
  $("serviceOptions").innerHTML = custom +
    cards(ordered.filter((service) => service.popular)) +
    cards(ordered.filter((service) => !service.popular));
}

function renderCategoryCards() {
  const shortcuts = [
    { category: "entertainment", serviceId: "netflix" },
    { category: "cloud", serviceId: "icloud-plus" },
    { category: "productivity", serviceId: "microsoft-365" },
    { category: "gaming", serviceId: "playstation-plus" }
  ];
  $("categoryCards").innerHTML = shortcuts.map(({ category, serviceId }) => {
    const service = SERVICE_SUGGESTIONS.find((candidate) => candidate.id === serviceId) || null;
    const count = items.filter((item) => effectiveCategory(item) === category).length;
    const countText = translate(count === 1 ? "categoryServiceCountOne" : "categoryServiceCount", locale).replace("{count}", count);
    return '<button class="category-card" type="button" data-category="' + category +
      '" aria-label="' + escapeHtml(translate(categoryKey(category), locale) + ", " + countText) + '">' +
      serviceIconMarkup(service, "category-icon") +
      '<span class="category-copy"><strong>' + escapeHtml(translate(categoryKey(category), locale)) +
      "</strong><small>" + escapeHtml(countText) + "</small></span></button>";
  }).join("");
}

function activityEvents() {
  const events = [];
  for (const item of items) {
    events.push({
      id: item.id + "-renewal",
      name: item.name,
      kind: "renewal",
      date: item.date,
      price: item.price,
      currency: item.currency
    });
    if (item.trialEndDate) {
      events.push({
        id: item.id + "-trial",
        name: item.name,
        kind: "trial",
        date: item.trialEndDate,
        price: item.price,
        currency: item.currency
      });
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
}

function renderActivity() {
  const totals = monthlyTotals();
  $("activityTotal").textContent = monthlyTotalText(totals, budget.currency || "DZD");
  $("activityCount").textContent = subscriptionCountText(items.length);
  const events = activityEvents();
  $("activityList").innerHTML = events.length
    ? events.map((event) => {
        const service = serviceForName(event.name);
        const due = dueState(event.date);
        return '<div class="activity-item" role="listitem">' +
          serviceIconMarkup(service, "activity-mark", event.name.trim().charAt(0).toUpperCase()) +
          '<div class="activity-copy"><strong dir="auto">' + escapeHtml(event.name) + '</strong><small>' +
          escapeHtml(translate(event.kind === "trial" ? "calendarTrial" : "calendarRenewal", locale)) +
          " · " + escapeHtml(formatDate(event.date, { month: "short", day: "numeric" })) +
          '</small></div><span class="activity-amount"><b>' + escapeHtml(money(event.price, event.currency)) +
          '</b><small class="' + due.className + '">' + escapeHtml(due.text) + "</small></span></div>";
      }).join("")
    : '<p class="activity-empty">' + escapeHtml(translate("activityEmpty", locale)) + "</p>";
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

function upcomingPaymentEvents(horizonDays = 60) {
  const today = localDateValue();
  const events = [];
  for (const item of items) {
    if (item.date >= today && daysUntil(item.date) <= horizonDays) {
      events.push({ name: item.name, kind: "renewal", date: item.date, price: item.price, currency: item.currency, cycle: item.cycle });
    }
    if (item.trialEndDate && item.trialEndDate >= today && daysUntil(item.trialEndDate) <= horizonDays) {
      events.push({ name: item.name, kind: "trial", date: item.trialEndDate, price: item.price, currency: item.currency });
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

function renderCalendarAgenda() {
  const events = upcomingPaymentEvents();
  if (!events.length) {
    $("calendarAgenda").innerHTML = '<p class="muted-copy">' + escapeHtml(translate("calendarAgendaEmpty", locale)) + "</p>";
    return;
  }
  const byDate = new Map();
  for (const event of events) {
    if (!byDate.has(event.date)) byDate.set(event.date, []);
    byDate.get(event.date).push(event);
  }
  $("calendarAgenda").innerHTML = [...byDate.entries()].map(([date, dayEvents]) => {
    const heading = formatDate(date, { weekday: "long", month: "long", day: "numeric" });
    const rows = dayEvents.map((event) => {
      const service = serviceForName(event.name);
      return '<div class="agenda-row">' +
        serviceIconMarkup(service, "agenda-mark", event.name.trim().charAt(0).toUpperCase()) +
        '<div class="agenda-copy"><b dir="auto">' + escapeHtml(event.name) + "</b><small>" +
        escapeHtml(event.kind === "trial" ? translate("calendarTrial", locale) : cycleText(event.cycle)) +
        '</small></div><span class="agenda-amount">' + escapeHtml(money(event.price, event.currency)) + "</span></div>";
    }).join("");
    return '<section class="agenda-day" aria-label="' + escapeHtml(heading) + '">' +
      '<p class="agenda-date"><b>' + escapeHtml(formatDate(date, { weekday: "short", month: "short", day: "numeric" })) +
      '</b><span>' + escapeHtml(dueState(date).text) + "</span></p>" + rows + "</section>";
  }).join("");
}

function renderCalendar() {
  const year = calendarView.getFullYear();
  const month = calendarView.getMonth();
  const monthEvents = getEventsForMonth(items, year, month);
  $("calendarMonthLabel").textContent = calendarView.toLocaleDateString(getIntlLocale(locale), { month: "long", year: "numeric" });
  $("calendarPanel").dataset.calendarMonth = year + "-" + String(month + 1).padStart(2, "0");

  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, index) => {
    const day = new Date(2025, 5, 2 + index);
    const full = day.toLocaleDateString(getIntlLocale(locale), { weekday: "long" });
    return '<span class="calendar-weekday" role="columnheader" aria-label="' + escapeHtml(full) +
      '" title="' + escapeHtml(full) + '"><span aria-hidden="true">' +
      escapeHtml(translate("weekdayShort" + name, locale)) + "</span></span>";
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
    const eventLabel = dateEvents.length
      ? " · " + translate("calendarItemCount", locale).replace("{count}", dateEvents.length)
      : "";
    const label = formatDate(date, { weekday: "long", month: "long", day: "numeric" }) + eventLabel;
    return '<button type="button" class="' + classes + '" data-calendar-date="' + date +
      '" aria-label="' + escapeHtml(label) + '" aria-pressed="' + String(date === selectedCalendarDate) + '"' +
      (date === today ? ' aria-current="date"' : "") + ">" +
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


function dueState(date) {
  const remaining = daysUntil(date);
  if (remaining < 0) return { text: translate("overdue", locale), className: "due-overdue" };
  if (remaining === 0) return { text: translate("today", locale), className: "due-soon" };
  if (remaining === 1) return { text: translate("tomorrow", locale), className: "due-soon" };
  return {
    text: translate("inDays", locale).replace("{days}", remaining),
    className: remaining <= 3 ? "due-soon" : ""
  };
}

function cycleText(cycle) {
  return translate(cycle === "week" ? "weekly" : cycle === "year" ? "yearly" : "monthly", locale);
}

function renderUpcoming() {
  const target = $("upcomingList");
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  if (!sorted.length) {
    target.innerHTML = '<p class="section-note">' + escapeHtml(translate("noUpcoming", locale)) + "</p>";
    return;
  }
  target.innerHTML = sorted.map((item) => {
    const due = dueState(item.date);
    const trialDays = item.trialEndDate ? daysUntil(item.trialEndDate) : null;
    const trialFlag = trialDays !== null && trialDays >= 0 && trialDays <= 14
      ? '<span class="trial-flag">' + escapeHtml(translate("calendarTrial", locale)) + ' · ' +
        escapeHtml(formatDate(item.trialEndDate, { month: "short", day: "numeric" })) + '</span>'
      : "";
    const service = serviceForName(item.name);
    return '<button class="upcoming-item" type="button" data-upcoming-id="' + escapeHtml(item.id) + '">' +
      serviceIconMarkup(service, "upcoming-mark", item.name.trim().charAt(0).toUpperCase()) +
      '<span class="upcoming-main"><b dir="auto">' + escapeHtml(item.name) + '</b><small>' +
      escapeHtml(cycleText(item.cycle)) + ' · ' + escapeHtml(formatDate(item.date, { month: "short", day: "numeric" })) +
      '</small>' + trialFlag + '</span>' +
      '<span class="upcoming-side"><b>' + escapeHtml(money(item.price, item.currency)) +
      '</b><small class="' + due.className + '">' + escapeHtml(due.text) + '</small></span></button>';
  }).join("");
}

function renderHomeSubscriptionList() {
  const target = $("homeSubscriptionsList");
  if (!target) return;
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  $("homeSubscriptionsTitle").textContent = translate("navServices", locale);
  $("homeSubscriptionsCount").textContent = String(items.length);
  $("homeSubscriptionsViewAll").textContent = translate("viewAll", locale);

  target.innerHTML = sorted.map((item) => {
    const due = dueState(item.date);
    const service = serviceForName(item.name);
    const selected = item.id === selectedHomeSubscriptionId;
    return '<button class="home-subscription-row" type="button" data-home-subscription-id="' +
      escapeHtml(item.id) + '" aria-current="' + (selected ? "true" : "false") +
      '" aria-label="' + escapeHtml(item.name + ", " + money(item.price, item.currency) + ", " + due.text) + '">' +
      serviceIconMarkup(service, "home-subscription-mark", item.name.trim().charAt(0).toUpperCase()) +
      '<span class="home-subscription-copy"><b class="home-subscription-name" dir="auto">' +
      escapeHtml(item.name) + '</b><small class="home-subscription-meta">' +
      escapeHtml(cycleText(item.cycle)) + '</small></span>' +
      '<span class="home-subscription-side"><b class="home-subscription-price">' +
      escapeHtml(money(item.price, item.currency)) + '</b><small class="home-subscription-due ' +
      due.className + '">' + escapeHtml(due.text) + '</small></span></button>';
  }).join("");
}

function setActiveView(view) {
  const views = {
    overview: "overviewView",
    subscriptions: "subscriptionsView",
    calendar: "calendarView",
    insights: "insightsView",
    settings: "settingsView"
  };
  const active = views[view] ? view : "overview";
  const targetId = views[active];
  for (const id of Object.values(views)) $(id).hidden = id !== targetId;
  for (const button of document.querySelectorAll("[data-view]")) {
    if (button.dataset.view === active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}

function render() {
  const totals = monthlyTotals();
  $("monthly").textContent = monthlyTotalText(totals, budget.currency || "DZD");
  $("count").textContent = String(items.length);

  const dueSoon = items.filter((item) => {
    const remaining = daysUntil(item.date);
    return remaining >= 0 && remaining <= 7;
  }).length;
  const badge = $("navDueBadge");
  badge.textContent = dueSoon > 9 ? "9+" : String(dueSoon);
  badge.hidden = dueSoon === 0;

  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  const nextItem = sorted[0] || null;
  const due = nextItem ? dueState(nextItem.date) : { text: "", className: "" };
  $("nextPaymentAmount").textContent = nextItem ? money(nextItem.price, nextItem.currency) : "—";
  $("nextPaymentName").textContent = nextItem ? nextItem.name : translate("homeNoPayments", locale);
  $("nextPaymentWhen").textContent = due.text;
  $("nextPaymentWhen").className = due.text ? due.className : "";
  $("next").textContent = nextItem
    ? formatDate(nextItem.date, { weekday: "short", month: "short", day: "numeric" })
    : "";

  const empty = items.length === 0;
  $("homeEmpty").hidden = !empty;
  $("homeOverview").hidden = empty;
  $("homeMorePanel").hidden = empty;
  renderHomeSubscriptionList();

  const searchQuery = $("subscriptionSearch").value.trim();
  const normalizedQuery = searchQuery.toLocaleLowerCase(getIntlLocale(locale));
  const visible = sorted.filter((item) => {
    const matchesCategory = !categoryFilter || effectiveCategory(item) === categoryFilter;
    const matchesSearch = !normalizedQuery ||
      item.name.toLocaleLowerCase(getIntlLocale(locale)).includes(normalizedQuery);
    return matchesCategory && matchesSearch;
  });
  $("listKicker").textContent = subscriptionCountText(visible.length);
  const hasActiveFilter = Boolean(categoryFilter || normalizedQuery);
  $("listFilter").hidden = !hasActiveFilter;
  if (hasActiveFilter) {
    const labels = [];
    if (categoryFilter) labels.push(translate(categoryKey(categoryFilter), locale));
    if (normalizedQuery) labels.push("“" + searchQuery + "”");
    $("listFilterLabel").textContent = labels.join(" · ") + " · " + subscriptionCountText(visible.length);
  }

  const emptyTitle = normalizedQuery
    ? translate("subscriptionSearchEmptyTitle", locale)
    : categoryFilter
      ? translate("categoryEmptyTitle", locale)
      : translate("emptyTitle", locale);
  const emptyBody = normalizedQuery
    ? translate("subscriptionSearchEmptyBody", locale)
    : categoryFilter
      ? translate("categoryEmptyBody", locale).replace("{category}", translate(categoryKey(categoryFilter), locale))
      : translate("emptyBody", locale);

  $("list").innerHTML = visible.length
    ? visible.map((item) => {
        const due = dueState(item.date);
        const service = serviceForName(item.name);
        const trial = item.trialEndDate
          ? '<small class="item-trial">' + escapeHtml(translate("calendarTrial", locale)) + " · " + escapeHtml(formatDate(item.trialEndDate, { month: "short", day: "numeric" })) + "</small>"
          : "";
        return '<button class="item" data-id="' + escapeHtml(item.id) + '">' +
          serviceIconMarkup(service, "item-mark", item.name.trim().charAt(0).toUpperCase()) +
          '<span class="item-main"><b dir="auto">' + escapeHtml(item.name) + "</b><small>" +
          escapeHtml(cycleText(item.cycle)) + " · " + escapeHtml(formatDate(item.date, { month: "short", day: "numeric" })) +
          "</small>" + trial + '</span><span class="item-side"><b>' + escapeHtml(money(item.price, item.currency)) +
          '</b><small class="' + due.className + '">' + escapeHtml(due.text) + "</small></span></button>";
      }).join("")
    : '<div class="empty-state"><p class="empty-figure">0</p><h2>' +
      escapeHtml(emptyTitle) + '</h2><p>' + escapeHtml(emptyBody) +
      '</p><button class="button primary" type="button" data-empty-add>' +
      escapeHtml(translate("addFirst", locale)) + "</button></div>";

  renderCategoryCards();
  renderUpcoming();
  renderSpendingSnapshot();
  renderSpendingInsights();
  renderActivity();
  renderCalendarAgenda();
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

function usesAdvancedEditorFields(item) {
  return Boolean(item) && Boolean(
    item.trialEndDate || item.manageUrl || item.cancelUrl || (item.channel && item.channel !== "unknown")
  );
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
  const values = {
    name: item?.name || "", price: item?.price ?? "", currency: item?.currency || "DZD",
    cycle: item?.cycle || "month", date: item?.date || localDateValue(),
    category: item ? effectiveCategory(item) : "other", trialEndDate: item?.trialEndDate || "",
    channel: item?.channel || "unknown", manageUrl: item?.manageUrl || "", cancelUrl: item?.cancelUrl || ""
  };
  for (const [id, value] of Object.entries(values)) $(id).value = value;
  syncCycleSegmented(values.cycle);
  $("editorMore").open = usesAdvancedEditorFields(item);
  openEditorSheet();
  renderManagementLinks();
}

$("add").addEventListener("click", () => openEditor());
$("homeAdd").addEventListener("click", () => openEditor());
$("homeEmptyAdd").addEventListener("click", () => openEditor());
$("overviewViewAll").addEventListener("click", () => setActiveView("subscriptions"));
$("categoryCards").addEventListener("click", (event) => {
  const card = event.target.closest("[data-category]");
  if (!card) return;
  categoryFilter = card.dataset.category;
  setActiveView("subscriptions");
  render();
});
$("clearFilter").addEventListener("click", () => {
  $("subscriptionSearch").value = "";
  categoryFilter = null;
  render();
});
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => setActiveView(button.dataset.view));
}
$("homeSubscriptionsViewAll").addEventListener("click", () => setActiveView("subscriptions"));
$("homeSubscriptionsList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-home-subscription-id]");
  if (!button) return;
  const item = items.find((candidate) => candidate.id === button.dataset.homeSubscriptionId);
  if (!item) return;
  selectedHomeSubscriptionId = item.id;
  renderHomeSubscriptionList();
  openEditor(item);
});
$("upcomingList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-upcoming-id]");
  if (!button) return;
  const item = items.find((candidate) => candidate.id === button.dataset.upcomingId);
  if (item) openEditor(item);
});
$("serviceSearch").addEventListener("input", () => renderServiceSuggestions($("serviceSearch").value));
$("subscriptionSearch").addEventListener("input", () => render());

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

$("cycleSegmented").addEventListener("click", (event) => {
  const button = event.target.closest("[data-cycle]");
  if (!button) return;
  syncCycleSegmented(button.dataset.cycle);
});
$("cycleSegmented").addEventListener("keydown", moveCycleSelection);

$("cancel").addEventListener("click", () => closeEditorSheet());
$("closeEditor").addEventListener("click", () => closeEditorSheet());

$("deleteSubscription").addEventListener("click", async () => {
  if (editing === null) return;
  const item = items.find((candidate) => candidate.id === editing);
  if (!item) return;
  const confirmed = await confirmAction({
    title: translate("deleteSubscription", locale),
    text: deleteConfirmationText(item.name, locale),
    okText: translate("deleteAction", locale),
    returnFocus: (confirmed) => confirmed ? $("navSubscriptionsTab") : $("deleteSubscription")
  });
  if (!confirmed) return;
  try {
    const result = deleteSubscription(localStorage, editing);
    items = result.subscriptions;
    editing = null;
    lastEditorFocus = $("navSubscriptionsTab");
    closeEditorSheet();
    render();
    showNotice("");
    showToast(translate("deleteSuccess", locale));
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
    if (editing === null) categoryFilter = null;
    showNotice("");
    showFormNotice("");
    closeEditorSheet();
    render();
    showToast(translate("subscriptionSaved", locale));
    if (areRemindersEnabled(localStorage)) {
      synchronizeReminders(items, locale).then(renderReminderStatus).catch(() => {});
    }
  } catch {
    showFormNotice(translate("saveError", locale));
  }
});

$("list").addEventListener("click", (event) => {
  if (event.target.closest("[data-empty-add]")) {
    openEditor();
    return;
  }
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
    showToast(translate("budgetSaved", locale));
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
    const confirmed = await confirmAction({
      title: translate("backupTitle", locale),
      text: translate("backupConfirm", locale) + " (" + imported.length + ")",
      okText: translate("backupImport", locale),
      returnFocus: $("chooseBackup")
    });
    if (!confirmed) return;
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
    showToast(translate("backupImported", locale));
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

window.addEventListener("lopyra:google-signin-timeout", () => {
  if (!googleSignInInFlight) return;
  // The attempt is already abandoned in the auth service, so a late result cannot
  // commit. Exit the busy state so the user can deliberately try again.
  googleSignInAttempt += 1;
  googleSignInInFlight = false;
  const message = translate("googleSignInTimeout", locale);
  renderGoogleAccount(message);
  $("googleCopyDiagnosticReport").hidden = false;
  $("googleCancelSignIn").hidden = true;
  $("googleSignIn").disabled = !isGoogleSignInEnabled();
  $("welcomeGoogleSignIn").disabled = !isGoogleSignInEnabled();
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
    showToast(translate("googleReportCopied", locale));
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

initFramework7Shell();
setActiveView("overview");
initFramework7Components();
applyLanguage();
refreshDeviceReminders();
showFirstRunWelcome();
