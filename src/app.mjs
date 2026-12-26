import { monthlyEquivalent } from "./domain/billing.mjs";
import { groupMonthlyDistribution } from "./domain/distribution.mjs";
import { shouldShowWelcome } from "./domain/onboarding.mjs";
import { daysUntilDate } from "./domain/dates.mjs";
import { STORAGE_KEY, loadSubscriptions, saveSubscriptions, parseBackupDocument } from "./storage/subscriptions.mjs";
import { getDirection, getIntlLocale, resolveLocale, translate } from "./i18n/messages.mjs";
import { SERVICE_SUGGESTIONS, searchServiceSuggestions } from "./domain/services.mjs";
import { summarizeSpending, getBudgetStatus, getCurrencyProjection } from "./domain/finance.mjs";
import { prepareSubscriptionList } from "./domain/subscription-list.mjs";
import { getUpcomingPayments } from "./domain/upcoming.mjs";
import { getCalendarGrid, getEventsForMonth } from "./domain/calendar.mjs";
import {
  areRemindersEnabled, checkExactAlarmPermission, disableReminders, enableReminders,
  getReminderSettings, isNativeReminderAvailable, requestExactAlarmPermission,
  saveReminderSettings as persistReminderSettings, sendTestNotification, synchronizeReminders
} from "./platform/notification-manager.mjs";
import {
  getGoogleProfile, googleAuthErrorReport, isGoogleSignInConfigured, isGoogleSignInSupported,
  signInWithGoogle, signOutWithGoogle
} from "./platform/google-auth.mjs";
import { renderProfilePhoto } from "./platform/profile-photo.mjs";
import { getHomeScreenWidgetStatus, requestHomeScreenWidget, updateHomeScreenWidget } from "./platform/widget-manager.mjs";

const $ = (id) => document.getElementById(id);

// Keep the tools sheet dismissible even if later app initialization fails.
// Pointer events cover Android touch; click also supports keyboard activation.
function closeToolsFromInteraction(event) {
  const target = event.target instanceof Element ? event.target.closest("#closeTools") : null;
  if (!target) return;
  const dialog = $("toolsDialog");
  if (!dialog?.open) return;
  event.preventDefault();
  event.stopPropagation();
  dialog.close();
}
document.addEventListener("pointerup", closeToolsFromInteraction, true);
document.addEventListener("click", closeToolsFromInteraction, true);
const toolsCloseButton = $("closeTools");
if (toolsCloseButton) {
  const dismissTools = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const dialog = $("toolsDialog");
    if (dialog?.open) dialog.close();
  };
  toolsCloseButton.addEventListener("pointerup", dismissTools);
  toolsCloseButton.addEventListener("click", dismissTools);
}
$("toolsDialog")?.addEventListener("cancel", (event) => {
  event.preventDefault();
  event.currentTarget.close();
});
const LOCALE_KEY = "lopyra.locale.v1";
const BUDGET_KEY = "lopyra.budget.v1";
const WELCOME_KEY = "lopyra.welcome.completed.v1";
const REMINDER_ONBOARDING_KEY = "lopyra.reminder.onboarding.completed.v1";
const PROFILE_PHOTO_KEY = "lopyra.profile.photo.v1";
let selectedSubscriptionId = null;
let distributionCurrency = null;
let googleSignInInFlight = false;
let locale = "en";
let items = [];
let storageReadError = false;
let editing = null;
let selectedServiceId = null;
let calendarView = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = localDateValue();
let spendingPeriod = "month";
let subscriptionQuery = "";
let subscriptionSort = "renewal";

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

function dueLabel(value) {
  const remaining = daysUntil(value);
  if (remaining < 0) return translate("overdue", locale);
  if (remaining === 0) return translate("today", locale);
  if (remaining === 1) return translate("tomorrow", locale);
  return remaining + " " + translate("days", locale);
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

function serviceForName(name) {
  return SERVICE_SUGGESTIONS.find((service) =>
    service.name.toLocaleLowerCase("en") === String(name).toLocaleLowerCase("en")
  );
}

function effectiveCategory(item) {
  if (item.category && item.category !== "other") return item.category;
  return serviceForName(item.name)?.category || "other";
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
  "chartTitle": "chartTitle",
  "chartCurrencyLabel": "chartCurrencyLabel",
  "chartEmptyTitle": "chartEmptyTitle",
  "chartEmptyBody": "chartEmptyBody",
  "subscriptionListHint": "subscriptionListHint",
  "profilePhotoPickButton": "profilePhotoChange",
  "profileSettingsTitle": "profileSettingsTitle",
  "toolsOpenHint": "toolsOpenHint",
  "selectedSubscriptionTitle": "selectedSubscription",
  "selectedEdit": "editAction",
  "selectedDelete": "deleteAction",
  "calendarFiveDaysTitle": "nextFiveDays",
  "calendarFullMonthLabel": "fullMonthCalendar",
  "settingsToolsTitle": "settingsTools",
  "profilePhotoHint": "profilePhotoHint",
  "removeProfilePhoto": "removePhoto",
  "summaryLabel": "monthlySpend",
  "activeLabel": "activeSubscriptions",
  "nextLabel": "nextRenewal",
  "overviewTitle": "overviewTitle",
  "upcomingTitle": "upcomingTitle",
  "overviewViewAll": "viewAll",
  "homeAdd": "add",
  "listTitle": "subscriptions",
  "addLabel": "add",
  "calendarPageTitle": "calendarTitle",
  "calendarFiveDaysTitleText": "nextFiveDays",
  "insightsPageTitle": "analyticsTitle",
  "insightsHint": "insightsHint",
  "navHomeLabel": "navHomeShort",
  "navSubscriptionsLabel": "navSubscriptionsShort",
  "navCalendarLabel": "navCalendarShort",
  "navInsightsLabel": "navInsightsShort",
  "orbitAlertsTitle": "alertsTitle",
  "annualLabel": "annualForecast",
  "periodMonthly": "monthly",
  "periodYearly": "yearly",
  "subscriptionSearchLabel": "subscriptionSearchLabel",
  "subscriptionSortLabel": "subscriptionSortLabel",
  "insightsForecastTitle": "insightsForecastTitle",
  "forecastNote": "currencyNote",
  "editorServiceStep": "editorServiceStep",
  "editorBillingStep": "editorBillingStep",
  "moreDetails": "moreDetails",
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
  "welcomeEyebrow": "welcomeEyebrow",
  "welcomeTitle": "welcomeTitle",
  "welcomeDescription": "welcomeDescription",
  "welcomePrivacy": "welcomePrivacy",
  "welcomeGoogleLabel": "googleSignIn",
  "welcomeContinueWithoutAccount": "welcomeSkip",
  "welcomeReminderTitle": "remindersTitle",
  "welcomeReminderDescription": "remindersDescription",
  "welcomeWidgetTitle": "widgetTitle",
  "welcomeWidgetDescription": "widgetDescription",
  "welcomeAddWidget": "widgetAdd",
  "welcomeAddSubscription": "addLabel",
  "widgetToolsTitle": "widgetTitle",
  "widgetToolsDescription": "widgetDescription",
  "widgetToolsAdd": "widgetAdd",
  "backupTitle": "backupTitle",
  "backupDescription": "backupDescription",
  "exportBackup": "backupExport",
  "chooseBackup": "backupImport",
  "cancel": "cancel",
  "saveButton": "save"
};
  for (const [id, key] of Object.entries(textFields)) {
    const element = $(id);
    if (element) element.textContent = translate(key, locale);
  }
  $("name").placeholder = translate("servicePlaceholder", locale);
  $("serviceSearch").placeholder = translate("serviceSearchPlaceholder", locale);
  $("serviceSearch").setAttribute("aria-label", translate("serviceSearchLabel", locale));
  $("serviceOptions").setAttribute("aria-label", translate("serviceSuggestions", locale));
  $("bottomNav").setAttribute("aria-label", translate("navigationLabel", locale));
  $("subscriptionSearch").placeholder = translate("subscriptionSearchPlaceholder", locale);
  $("subscriptionSearch").setAttribute("aria-label", translate("subscriptionSearchLabel", locale));
  $("subscriptionSort").setAttribute("aria-label", translate("subscriptionSortLabel", locale));
  $("periodToggle").setAttribute("aria-label", translate("periodToggleLabel", locale));
  $("calendarFiveDays").setAttribute("aria-label", translate("nextFiveDays", locale));
  $("add").setAttribute("aria-label", translate("addTitle", locale));
  const sortLabels = { renewal: "sortRenewalDate", name: "sortName", amount: "sortAmount" };
  for (const [value, key] of Object.entries(sortLabels)) {
    const option = $("subscriptionSort").querySelector('option[value="' + value + '"]');
    if (option) option.textContent = translate(key, locale);
  }
  const rtl = getDirection(locale) === "rtl";
  $("calendarPrev").textContent = rtl ? "›" : "‹";
  $("calendarNext").textContent = rtl ? "‹" : "›";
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
  $("budgetAmount").setAttribute("aria-label", translate("budgetAmount", locale));
  $("budgetCurrency").setAttribute("aria-label", translate("budgetCurrency", locale));
  $("calendarPrev").setAttribute("aria-label", translate("calendarPrev", locale));
  $("calendarNext").setAttribute("aria-label", translate("calendarNext", locale));
  renderServiceSuggestions($("serviceSearch").value);
  render();
  renderReminderStatus();
  renderGoogleAccount();
  renderProfile();
}

function showNotice(message) {
  const notice = $("notice");
  notice.textContent = message;
  notice.hidden = !message;
}


function profileInitials(name) {
  const parts = String(name || "L").trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0].charAt(0) + parts[parts.length - 1].charAt(0) : (parts[0] || "L").slice(0, 2)).toLocaleUpperCase(locale);
}
function renderProfile() {
  const profile = getGoogleProfile(localStorage);
  let localPhoto = null;
  try { localPhoto = localStorage.getItem(PROFILE_PHOTO_KEY); } catch {}
  const name = profile?.name?.trim() || profile?.email?.trim() || "";
  const initials = $("profileInitials");
  initials.textContent = profileInitials(name || "L");
  renderProfilePhoto({
    image: $("profilePhotoImage"),
    initials,
    localPhoto,
    googlePhoto: profile?.imageUrl || null
  });
  $("removeProfilePhoto").hidden = !localPhoto;
  $("removeProfilePhoto").setAttribute("aria-label", translate("removePhoto", locale));
  const prefix = name ? translate("greetingHello", locale) : translate("greetingGuest", locale);
  $("greetingTitle").innerHTML = escapeHtml(prefix) + ' <span>' + escapeHtml(name || "Lopyra") + "</span>";
}
async function saveLocalProfilePhoto(file) {
  if (!file || !file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) throw new TypeError("Unsupported or oversized profile image.");
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const source = new Image();
      source.onload = () => resolve(source);
      source.onerror = () => reject(new Error("Image could not be decoded."));
      source.src = sourceUrl;
    });
    const side = 256;
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Canvas is unavailable.");
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(image, (image.naturalWidth-crop)/2, (image.naturalHeight-crop)/2, crop, crop, 0, 0, side, side);
    let quality = 0.82;
    let photoData = canvas.toDataURL("image/jpeg", quality);
    while (photoData.length > 420000 && quality > 0.55) {
      quality -= 0.08;
      photoData = canvas.toDataURL("image/jpeg", quality);
    }
    if (photoData.length > 420000) throw new RangeError("Profile image is too large after compression.");
    localStorage.setItem(PROFILE_PHOTO_KEY, photoData);
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

const GOOGLE_DIAGNOSTIC_VIEWS = {
  settings: {
    box: "googleDiagnostic",
    title: "googleErrorDetailsTitle",
    button: "googleCopyDiagnostic",
    text: "googleAccountDiagnostic"
  },
  welcome: {
    box: "welcomeDiagnostic",
    title: "welcomeErrorDetailsTitle",
    button: "welcomeCopyDiagnostic",
    text: "welcomeDiagnosticText"
  }
};

function googleDiagnosticNodes(view) {
  const ids = GOOGLE_DIAGNOSTIC_VIEWS[view];
  return ids ? {
    box: $(ids.box),
    title: $(ids.title),
    button: $(ids.button),
    text: $(ids.text)
  } : null;
}

function renderGoogleDiagnostic(view, report = "") {
  const nodes = googleDiagnosticNodes(view);
  if (!nodes?.box) return;
  const text = typeof report === "string" ? report.trim() : "";
  nodes.box.hidden = !text;
  if (nodes.title) nodes.title.textContent = text ? translate("googleErrorDetails", locale) : "";
  if (nodes.button) {
    nodes.button.textContent = translate("googleCopyErrorDetails", locale);
    nodes.button.disabled = !text;
  }
  if (nodes.text) nodes.text.textContent = text;
}

async function copyGoogleDiagnostic(view) {
  const nodes = googleDiagnosticNodes(view);
  const text = nodes?.text?.textContent || "";
  if (!text) return;
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    // Clipboard permission can be denied; selecting the text is the safe fallback.
  }
  if (!copied) {
    try {
      const range = document.createRange();
      range.selectNodeContents(nodes.text);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    } catch {}
  }
  if (copied && nodes.button) {
    nodes.button.textContent = translate("googleErrorDetailsCopied", locale);
  }
}

function renderGoogleAccount(statusMessage = null) {
  renderProfile();
  renderGoogleDiagnostic("settings");
  const panel = $("googleAccountPanel");
  panel.hidden = !isGoogleSignInSupported();
  if (panel.hidden) return;
  const profile = getGoogleProfile(localStorage);
  const connected = Boolean(profile);
  $("googleProfile").hidden = !connected;
  $("googleSignIn").hidden = connected;
  $("googleSignOut").hidden = !connected;
  $("googleSignIn").disabled = !isGoogleSignInConfigured();
  $("googleAccountName").textContent = profile?.name || profile?.email || "";
  $("googleAccountEmail").textContent = profile?.email || "";
  const avatar = $("googleAccountAvatar");
  avatar.onerror = () => { avatar.hidden = true; };
  if (profile?.imageUrl) {
    avatar.src = profile.imageUrl;
    avatar.alt = profile.name || translate("googleAccountTitle", locale);
    avatar.hidden = false;
  } else {
    avatar.onerror = null;
    avatar.removeAttribute("src");
    avatar.alt = "";
    avatar.hidden = true;
  }
  $("googleAccountStatus").textContent = statusMessage || (
    connected ? translate("googleConnected", locale) :
    isGoogleSignInConfigured() ? "" : translate("googleSetupRequired", locale)
  );
}

function completeFirstRunWelcome() {
  try { localStorage.setItem(WELCOME_KEY, "1"); } catch {}
}

async function refreshWidgetAction(buttonId, statusId) {
  const button = $(buttonId);
  const status = $(statusId);
  if (!button || !status) return;
  try {
    const widget = await getHomeScreenWidgetStatus();
    if (widget.pinned) {
      button.hidden = true;
      status.textContent = translate("widgetAdded", locale);
      return;
    }
    button.hidden = false;
    button.textContent = translate("widgetAdd", locale);
    button.disabled = !widget.supported;
    status.textContent = widget.supported
      ? translate("widgetDescription", locale)
      : translate("widgetUnsupported", locale);
  } catch {
    button.disabled = true;
    status.textContent = translate("widgetUnsupported", locale);
  }
}

async function requestWidgetFromButton(buttonId, statusId) {
  const button = $(buttonId);
  const status = $(statusId);
  if (!button || !status) return;
  button.disabled = true;
  try {
    const result = await requestHomeScreenWidget();
    if (result.pinned) {
      button.hidden = true;
      status.textContent = translate("widgetAdded", locale);
    } else if (!result.supported) {
      status.textContent = translate("widgetUnsupported", locale);
    } else if (result.requested) {
      status.textContent = translate("widgetRequested", locale);
    } else {
      status.textContent = translate("widgetUnsupported", locale);
    }
  } catch {
    status.textContent = translate("widgetUnsupported", locale);
  } finally {
    if (!button.hidden) button.disabled = false;
  }
}

function renderWelcomeSetupStatus() {
  const remindersEnabled = areRemindersEnabled(localStorage);
  $("welcomeEnableReminders").textContent = translate(
    remindersEnabled ? "remindersDisable" : "remindersEnable", locale
  );
  $("welcomeReminderStatus").textContent = translate(
    remindersEnabled ? "remindersEnabled" : "remindersDescription", locale
  );
  void refreshWidgetAction("welcomeAddWidget", "welcomeWidgetStatus");
}

function showFirstRunReminderPrompt() {
  if (!isNativeReminderAvailable()) {
    showFirstRunWelcome();
    return;
  }

  try {
    const completed = localStorage.getItem(REMINDER_ONBOARDING_KEY) === "1";
    const enabled = areRemindersEnabled(localStorage);
    if (enabled && !completed) localStorage.setItem(REMINDER_ONBOARDING_KEY, "1");
    if (completed || enabled) {
      showFirstRunWelcome();
      return;
    }

    const laterLabels = {
      en: "Later", ar: "لاحقاً", fr: "Plus tard", es: "Más tarde",
      de: "Später", pt: "Mais tarde", tr: "Daha sonra"
    };
    $("reminderOnboardingEyebrow").textContent = translate("welcomeEyebrow", locale);
    $("reminderOnboardingPrivacy").textContent = translate("welcomePrivacy", locale);
    $("reminderOnboardingTitle").textContent = translate("welcomeReminderTitle", locale);
    $("reminderOnboardingDescription").textContent = translate("welcomeReminderDescription", locale);
    $("reminderOnboardingEnable").textContent = translate("remindersEnable", locale);
    $("reminderOnboardingLater").textContent = laterLabels[locale] || laterLabels.en;
    $("reminderOnboardingDialog").showModal();
  } catch {
    // Permission onboarding must never block access to the app.
    showFirstRunWelcome();
  }
}

function showFirstRunWelcome() {
  if (!isNativeReminderAvailable()) return;
  try {
    const completed = localStorage.getItem(WELCOME_KEY) === "1";
    const hasGoogleProfile = Boolean(getGoogleProfile(localStorage));

    if (hasGoogleProfile) completeFirstRunWelcome();

    if (!shouldShowWelcome({
      native: true,
      completed,
      hasGoogleProfile
    })) return;

    const googleButton = $("welcomeGoogleSignIn");
    googleButton.hidden = !(isGoogleSignInSupported() && isGoogleSignInConfigured());
    if (!googleButton.hidden) renderGoogleDiagnostic("welcome");
    renderWelcomeSetupStatus();
    $("welcomeReminderCard").hidden = localStorage.getItem(REMINDER_ONBOARDING_KEY) === "1" || areRemindersEnabled(localStorage);
    $("welcomeDialog").showModal();
  } catch {
    // A storage or dialog issue must never prevent access to the app.
  }
}

async function connectGoogleAccount(button, statusNode, fromWelcome = false) {
  const diagnosticView = fromWelcome ? "welcome" : "settings";
  renderGoogleDiagnostic(diagnosticView);
  if (!isGoogleSignInConfigured()) {
    statusNode.textContent = translate("googleSetupRequired", locale);
    return;
  }
  if (googleSignInInFlight) return;

  googleSignInInFlight = true;
  button.disabled = true;
  if (fromWelcome) $("welcomeContinueWithoutAccount").disabled = true;
  statusNode.textContent = translate("googleSigningIn", locale);

  try {
    // The native provider owns the ActivityResult callback and resolves this
    // promise with the selected account or a real Google authentication error.
    await signInWithGoogle(localStorage);
    renderGoogleDiagnostic(diagnosticView);
    renderGoogleAccount(translate("googleConnected", locale));
    if (fromWelcome) {
      statusNode.textContent = translate("googleConnected", locale);
      button.hidden = true;
    }
  } catch (error) {
    const code = typeof error?.code === "string"
      ? error.code.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 64)
      : "";
    const reason = [code, error?.message, error].filter(Boolean).join(" ");
    const message = translate(
      /cancel/i.test(reason) ? "googleSignInCancelled" : "googleSignInError",
      locale
    );
    const feedback = code ? message + " · " + code : message;
    const report = googleAuthErrorReport(error);
    statusNode.dataset.authError = code;
    if (fromWelcome) {
      statusNode.textContent = feedback;
      renderGoogleDiagnostic(diagnosticView, report);
    } else {
      renderGoogleAccount(feedback);
      renderGoogleDiagnostic(diagnosticView, report);
    }
  } finally {
    googleSignInInFlight = false;
    button.disabled = !isGoogleSignInConfigured();
    if (fromWelcome) $("welcomeContinueWithoutAccount").disabled = false;
  }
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
      escapeHtml(service.icon) + '</span><span class="service-name">' +
      escapeHtml(service.name) + "</span></button>";
  }).join("");
  const noResults = query.trim() && matches.length === 0
    ? '<p class="service-empty">' + escapeHtml(translate("serviceNoResults", locale)) + "</p>"
    : "";
  const customSelected = selectedServiceId === "custom";
  const custom = '<button class="service-option custom-option' +
    (customSelected ? " selected" : "") +
    '" type="button" data-service-custom aria-pressed="' + String(customSelected) + '">' +
    '<span class="service-icon custom-icon" aria-hidden="true">＋</span>' +
    '<span class="service-name">' + escapeHtml(translate("serviceCustom", locale)) +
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
    fill.style.width = Math.min(100, budgetStatus.percentage).toFixed(1) + "%";
    fill.classList.toggle("over", budgetStatus.overBudget);
  }

  $("categoryInsights").innerHTML = summaries.length
    ? summaries.map((group) => {
        const rows = group.categories.map((entry) =>
          '<div class="category-row" role="listitem"><div class="category-head"><strong>' +
          escapeHtml(translate(categoryKey(entry.category), locale)) +
          '</strong><span>' + escapeHtml(money(entry.amount, group.currency)) +
          '</span></div><div class="category-track" aria-hidden="true"><div class="category-fill" style="width:' +
          (entry.share * 100).toFixed(1) + '%"></div></div></div>'
        ).join("");
        return '<div class="category-currency">' + escapeHtml(group.currency) +
          " · " + escapeHtml(money(group.total, group.currency)) + "</div>" + rows;
      }).join("")
    : '<p class="muted-copy">' + escapeHtml(translate("empty", locale)) + "</p>";
  $("categorySummary").textContent = summaries.length
    ? translate("categoryBreakdown", locale) + ": " + summaries.map((group) =>
        group.categories.map((entry) =>
          translate(categoryKey(entry.category), locale) + " " + money(entry.amount, group.currency) +
          " (" + Math.round(entry.share * 100) + "%)"
        ).join(", ")
      ).join(" · ")
    : translate("empty", locale);

  $("forecastList").innerHTML = summaries.length
    ? summaries.map((group) => {
        const projection = getCurrencyProjection(items, group.currency);
        return '<div class="forecast-row"><span class="forecast-currency">' + escapeHtml(group.currency) +
          '</span><div class="forecast-metric"><span>' + escapeHtml(translate("monthlyForecast", locale)) +
          '</span><strong>' + escapeHtml(money(projection.monthly, group.currency)) +
          '</strong></div><div class="forecast-metric"><span>' + escapeHtml(translate("yearlyForecast", locale)) +
          '</span><strong>' + escapeHtml(money(projection.yearly, group.currency)) +
          "</strong></div></div>";
      }).join("")
    : '<p class="muted-copy">' + escapeHtml(translate("empty", locale)) + "</p>";

  const ring = $("budgetRing");
  const ringText = $("budgetRingText");
  const percentage = budgetStatus.configured && Number.isFinite(budgetStatus.percentage)
    ? Math.max(0, Math.min(100, budgetStatus.percentage)) : 0;
  ring.style.setProperty("--progress", percentage.toFixed(1));
  ringText.textContent = budgetStatus.configured ? Math.round(percentage) + "%" : "—";
  ring.setAttribute("aria-label", budgetStatus.configured
    ? Math.round(percentage) + "% " + translate("budgetTitle", locale)
    : translate("budgetNotSet", locale));

}

function renderCalendar() {
  const year = calendarView.getFullYear();
  const month = calendarView.getMonth();
  const monthEvents = getEventsForMonth(items, year, month);
  const monthLabel = calendarView.toLocaleDateString(getIntlLocale(locale), { month: "long", year: "numeric" });
  $("calendarMonth").textContent = monthLabel;
  $("calendarMonthInline").textContent = monthLabel;
  $("calendarMonthFull").textContent = monthLabel;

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
    const dateLabel = formatDate(date, { weekday: "long", month: "long", day: "numeric" }) +
      (dateEvents.length ? " · " + dateEvents.map((event) =>
        event.name + " " + translate(event.kind === "trial" ? "calendarTrial" : "calendarRenewal", locale)
      ).join(", ") : "");
    return '<button type="button" class="' + classes + '" data-calendar-date="' + date +
      '" aria-pressed="' + String(date === selectedCalendarDate) + '" aria-label="' +
      escapeHtml(dateLabel) + '">' +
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
  renderFiveDayCalendar();

}


function renderFiveDayCalendar() {
  const target = $("calendarFiveDays");
  const center = dateOnly(selectedCalendarDate);
  const days = Array.from({ length: 5 }, (_, index) => {
    const day = new Date(center);
    day.setDate(center.getDate() + index - 2);
    return day;
  });
  const months = new Map();
  for (const day of days) {
    const monthKey = day.getFullYear() + "-" + day.getMonth();
    if (!months.has(monthKey)) months.set(monthKey, getEventsForMonth(items, day.getFullYear(), day.getMonth()));
  }
  target.innerHTML = days.map((day) => {
    const value = localDateValue(day);
    const selected = value === selectedCalendarDate;
    const monthKey = day.getFullYear() + "-" + day.getMonth();
    const hasEvents = months.get(monthKey).some((event) => event.date === value);
    return '<button type="button" class="calendar-five-day ' + (hasEvents ? "has-events" : "") +
      '" data-five-day="' + value + '" aria-pressed="' + String(selected) + '" aria-label="' +
      escapeHtml(formatDate(value, { weekday: "long", month: "long", day: "numeric" })) + '">' +
      "<small>" + escapeHtml(day.toLocaleDateString(getIntlLocale(locale), { weekday: "short" })) +
      "</small><b>" + day.getDate() + "</b></button>";
  }).join("");
  const selectedDate = dateOnly(selectedCalendarDate);
  const monthEvents = getEventsForMonth(items, selectedDate.getFullYear(), selectedDate.getMonth());
  const events = monthEvents.filter((event) => event.date === selectedCalendarDate);
  $("calendarMiniEvents").innerHTML = events.length
    ? events.map((event) => '<div class="calendar-event"><span class="event-mark ' + (event.kind === "trial" ? "trial" : "") +
      '"></span><span class="calendar-event-name">' +
      escapeHtml(event.name) + '</span><span class="calendar-event-meta">' +
      escapeHtml(translate(event.kind === "trial" ? "calendarTrial" : "calendarRenewal", locale)) + " · " +
      escapeHtml(money(event.price, event.currency)) + "</span></div>").join("")
    : '<p class="muted-copy">' + escapeHtml(translate("calendarNoEvents", locale)) + "</p>";
}

function renderReminderStatus() {
  const native = isNativeReminderAvailable();
  $("remindersPanel").hidden = !native;
  $("remindersTools").hidden = !native;
  $("widgetTools").hidden = !native;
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
  const sorted = getUpcomingPayments(items, 3);
  if (!sorted.length) {
    target.innerHTML = '<p class="inline-empty">' + escapeHtml(translate("noUpcoming", locale)) + "</p>";
    return;
  }
  target.innerHTML = sorted.map((item) => {
    const remaining = daysUntil(item.date);
    const service = serviceForName(item.name);
    const avatarStyle = service
      ? ' style="--service-color:' + service.color + ';--service-icon-color:' + (service.iconColor || "#ffffff") + '"'
      : "";
    const icon = service ? service.icon : item.name.trim().charAt(0).toUpperCase();
    const cycle = translate(item.cycle === "week" ? "weekly" : item.cycle === "year" ? "yearly" : "monthly", locale);
    return '<button class="upcoming-item" type="button" data-upcoming-id="' + escapeHtml(item.id) + '">' +
      '<span class="avatar"' + avatarStyle + '>' + escapeHtml(icon) + '</span>' +
      '<span class="upcoming-main"><b>' + escapeHtml(item.name) + '</b><small>' +
      escapeHtml(cycle) + ' · ' + escapeHtml(formatDate(item.date, { month: "short", day: "numeric" })) + '</small></span>' +
      '<span class="upcoming-side"><b>' + escapeHtml(money(item.price, item.currency)) +
      '</b><small><span class="due-pill ' + (remaining < 0 ? "overdue" : remaining <= 3 ? "soon" : "") + '">' +
      escapeHtml(dueLabel(item.date)) + '</span></small></span></button>';
  }).join("");
}

function renderHomeAlerts() {
  const alerts = [];
  for (const item of items) {
    if (item.trialEndDate) {
      const trialDays = daysUntil(item.trialEndDate);
      if (trialDays >= 0 && trialDays <= 7) alerts.push({ item, kind: "trial", days: trialDays });
    }
    const renewalDays = daysUntil(item.date);
    if (renewalDays <= 3 && item.date !== item.trialEndDate) {
      alerts.push({ item, kind: "renewal", days: renewalDays });
    }
  }
  alerts.sort((a, b) => a.days - b.days);
  const visible = alerts.slice(0, 3);
  $("orbitAlerts").hidden = visible.length === 0;
  $("orbitAlertsList").innerHTML = visible.map(({ item, kind }) => {
    const label = translate(kind === "trial" ? "calendarTrial" : "calendarRenewal", locale);
    return '<button class="alert-item" type="button" data-alert-id="' + escapeHtml(item.id) + '">' +
      '<span><strong>' + escapeHtml(item.name) + '</strong><small>' +
      escapeHtml(dueLabel(kind === "trial" ? item.trialEndDate : item.date)) + '</small></span>' +
      '<span class="alert-tag">' + escapeHtml(label) + "</span></button>";
  }).join("");
}

function openToolsDialog(section = null) {
  const dialog = $("toolsDialog");
  if (!dialog.open) dialog.showModal();
  if (section === "reminders") $("remindersTools").open = true;
  if (section === "widget") $("widgetTools").open = true;
  if (isNativeReminderAvailable()) void refreshWidgetAction("widgetToolsAdd", "widgetToolsStatus");
}

function setActiveView(view) {
  const screens = {
    overview: $("overviewView"),
    subscriptions: $("subscriptionsView"),
    calendar: $("calendarView"),
    insights: $("insightsView")
  };
  const target = screens[view] ? view : "overview";
  for (const [name, element] of Object.entries(screens)) {
    if (element) element.hidden = name !== target;
  }
  for (const button of $("bottomNav").querySelectorAll("[data-view]")) {
    const active = button.dataset.view === target;
    button.classList.toggle("active",active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (target === "calendar") renderCalendar();
  if (target === "insights") renderSpendingInsights();
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}

let shownSubscriptionId = null;

function replayAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

function renderSelectedSubscription() {
  const item = items.find((candidate) => candidate.id === selectedSubscriptionId) || null;
  if (!item) selectedSubscriptionId = null;
  if (selectedSubscriptionId !== shownSubscriptionId) {
    shownSubscriptionId = selectedSubscriptionId;
    const panel = $("selectedSubscriptionDetails").closest(".selected-subscription-panel");
    if (panel) replayAnimation(panel, "swap");
  }
  $("selectedSubscriptionEmpty").hidden = Boolean(item);
  $("selectedSubscriptionDetails").hidden = !item;
  $("selectedEdit").disabled = !item;
  $("selectedDelete").disabled = !item;
  if (item) {
    const cycle = translate(item.cycle === "week" ? "weekly" : item.cycle === "year" ? "yearly" : "monthly", locale);
    const due = dueLabel(item.date);
    $("selectedName").textContent = item.name;
    $("selectedPrice").textContent = money(item.price, item.currency);
    $("selectedMeta").textContent = cycle + " · " + translate(categoryKey(effectiveCategory(item)), locale);
    $("selectedDue").textContent = due + " · " + formatDate(item.date, { year: "numeric", month: "long", day: "numeric" });
  }
  for (const button of $("list").querySelectorAll("[data-id]")) button.setAttribute("aria-pressed", String(button.dataset.id === selectedSubscriptionId));
}
function selectSubscription(id){const item=items.find(v=>v.id===id);if(!item)return;selectedSubscriptionId=id;distributionCurrency=item.currency;render();}
function deleteSelectedSubscription() {
  const item = items.find((candidate) => candidate.id === selectedSubscriptionId);
  if (!item || !window.confirm(translate("deleteConfirm", locale) + " " + item.name)) return;
  try {
    items = saveSubscriptions(localStorage, items.filter((candidate) => candidate.id !== item.id));
    selectedSubscriptionId = items[0]?.id || null;
    showNotice("");
    render();
    if (areRemindersEnabled(localStorage)) synchronizeReminders(items, locale).then(renderReminderStatus).catch(() => {});
  } catch { showNotice(translate("saveError", locale)); }
}
const DONUT_COLORS=Object.freeze(["#E53945","#FF625D","#B71C2C","#F07870","#8E1B29","#D64949","#FF4D57","#6F2029"]);
function shareLabel(value){return new Intl.NumberFormat(getIntlLocale(locale),{maximumFractionDigits:1}).format(value)+"%";}
function updatePeriodControls() {
  const yearly = spendingPeriod === "year";
  for (const [id, active] of [["periodMonthly", !yearly], ["periodYearly", yearly]]) {
    const button = $(id);
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("active",active);
  }
  $("chartTitle").textContent = translate(yearly ? "chartTitleYearly" : "chartTitle", locale);
}

function renderMonthlyDistribution(groups){
 const selector=$("distributionCurrency"),selectorLabel=$("chartCurrencyLabel"),svg=$("subscriptionDonut"),track='<circle class="donut-track" cx="120" cy="120" r="86"></circle>';
 updatePeriodControls();
 if(!groups.length){
  const currency=budget.currency||"DZD";
  distributionCurrency=null;selector.hidden=true;selectorLabel.hidden=true;selector.innerHTML="";svg.innerHTML=track;
  $("monthly").textContent=money(0,currency);$("annualForecast").textContent=money(0,currency);
  $("summaryLabel").textContent=translate(spendingPeriod==="year"?"yearlySpend":"monthlySpend",locale);
  $("donutCenterFoot").textContent=translate("chartEmptyTitle",locale);$("chartCaption").textContent=translate("chartEmptyBody",locale);$("chartCurrencyHint").textContent=translate("chartEmptyBody",locale);$("chartEmpty").hidden=false;return;
 }
 const group=groups.find(g=>g.currency===distributionCurrency)||groups.find(g=>g.currency===budget.currency)||groups[0];
 distributionCurrency=group.currency;selector.hidden=groups.length<2;selectorLabel.hidden=groups.length<2;
 selector.innerHTML=groups.map(g=>'<option value="'+escapeHtml(g.currency)+'">'+escapeHtml(g.currency+" · "+money(g.total,g.currency))+"</option>").join("");selector.value=group.currency;
 const displayTotal=spendingPeriod==="year"?group.total*12:group.total;
 $("chartCurrencyHint").textContent=groups.length>1?translate("chartCurrencyHint",locale):translate("chartSelectHint",locale);
 $("monthly").textContent=money(displayTotal,group.currency);
 $("annualForecast").textContent=money(group.total*12,group.currency);
 $("summaryLabel").textContent=translate(spendingPeriod==="year"?"yearlySpend":"monthlySpend",locale);
 $("chartEmpty").hidden=true;
 const selected=group.items.find(i=>i.id===selectedSubscriptionId)||null;
 $("donutCenterFoot").textContent=selected?selected.name+" · "+shareLabel(selected.share):group.count+" "+translate("activeSubscriptions",locale);
 $("chartCaption").textContent=selected?shareLabel(selected.share)+" "+translate("chartShareLabel",locale):translate("chartSelectHint",locale);
 const radius=86,circ=2*Math.PI*radius,gap=group.items.length>1?Math.min(7,circ/(group.items.length*2)):0,reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;let offset=0;
 svg.innerHTML=track+group.items.map((item,index)=>{
  const length=Math.max(0,circ*item.share/100-gap),dash=reduced?length:0,active=item.id===selectedSubscriptionId?" selected":"";
  const label=item.name+", "+shareLabel(item.share)+", "+money(item.monthlyAmount,group.currency);
  const markup='<circle class="donut-segment'+active+'" data-segment-id="'+escapeHtml(item.id)+'" cx="120" cy="120" r="'+radius+'" stroke="'+DONUT_COLORS[index%DONUT_COLORS.length]+'" stroke-dasharray="'+dash+" "+circ+'" stroke-dashoffset="'+(-offset).toFixed(2)+'" tabindex="0" role="button" aria-pressed="'+String(item.id===selectedSubscriptionId)+'" aria-label="'+escapeHtml(label)+'"></circle>';
  offset+=circ*item.share/100;return markup;
 }).join("");
 svg.setAttribute("aria-label",group.currency+" · "+money(displayTotal,group.currency)+" · "+group.count+" "+translate("activeSubscriptions",locale));
 if(!reduced)requestAnimationFrame(()=>svg.querySelectorAll(".donut-segment").forEach(segment=>{const item=group.items.find(v=>v.id===segment.dataset.segmentId),length=item?Math.max(0,circ*item.share/100-gap):0;segment.setAttribute("stroke-dasharray",length.toFixed(2)+" "+circ.toFixed(2));}));
}
function renderSubscriptionRows(){
 const visible=prepareSubscriptionList(items,{query:subscriptionQuery,sort:subscriptionSort,locale});
 $("sideCount").textContent=subscriptionQuery.trim()?visible.length+"/"+items.length:String(items.length);
 $("list").innerHTML=visible.length?visible.map(item=>{
  const service=serviceForName(item.name),icon=service?service.icon:item.name.trim().charAt(0).toUpperCase(),style=service?' style="--service-color:'+service.color+';--service-icon-color:'+(service.iconColor||"#ffffff")+'"':"";
  const cycle=translate(item.cycle==="week"?"weekly":item.cycle==="year"?"yearly":"monthly",locale);
  return '<button type="button" class="item subscription-row" data-id="'+escapeHtml(item.id)+'" aria-pressed="'+String(item.id===selectedSubscriptionId)+'"><span class="avatar"'+style+'>'+escapeHtml(icon)+'</span><span class="details"><b>'+escapeHtml(item.name)+'</b><small>'+escapeHtml(formatDate(item.date,{month:"short",day:"numeric"})+" · "+dueLabel(item.date))+'</small></span><span class="item-value"><b>'+escapeHtml(money(item.price,item.currency))+'</b><small>'+escapeHtml(cycle)+'</small></span></button>';
 }).join(""):'<p class="empty">'+escapeHtml(translate(items.length?"noSearchResults":"empty",locale))+'</p>';
}
async function syncHomeScreenWidget() {
  try {
    const groups = groupMonthlyDistribution(items);
    const preferred = groups.find((group) => group.currency === budget.currency) || groups[0] || null;
    const next = getUpcomingPayments(items, 1)[0] || null;
    const monthlyValue = preferred
      ? money(preferred.total, preferred.currency)
      : money(0, budget.currency || "DZD");
    const nextValue = next
      ? next.name + " · " + formatDate(next.date, { month: "short", day: "numeric" })
      : "—";
    await updateHomeScreenWidget({
      monthlyLabel: translate("monthlySpend", locale),
      monthlyValue,
      nextLabel: translate("nextRenewal", locale),
      nextValue
    });
  } catch {
    // The home screen widget is optional; it must never interrupt app rendering.
  }
}

function render(){
 const groups=groupMonthlyDistribution(items),sorted=[...items].sort((a,b)=>a.date.localeCompare(b.date)),preferred=groups.find(g=>g.currency===budget.currency)||groups[0]||null;
 if(!distributionCurrency||!groups.some(g=>g.currency===distributionCurrency))distributionCurrency=preferred?.currency||null;
 if(!selectedSubscriptionId||!items.some(i=>i.id===selectedSubscriptionId))selectedSubscriptionId=groups.find(g=>g.currency===distributionCurrency)?.items[0]?.id||sorted[0]?.id||null;
 $("count").textContent=String(items.length);$("next").textContent=sorted.length?formatDate(sorted[0].date,{month:"short",day:"numeric"}):"—";
 renderMonthlyDistribution(groups);renderSubscriptionRows();renderSelectedSubscription();renderUpcoming();renderHomeAlerts();renderSpendingInsights();renderCalendar();renderProfile();void syncHomeScreenWidget();if(storageReadError)showNotice(translate("storageError",locale));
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
  $("currency").value = item?.currency || "DZD";
  $("cycle").value = item?.cycle || "month";
  $("date").value = item?.date || localDateValue();
  $("category").value = item ? effectiveCategory(item) : "other";
  $("trialEndDate").value = item?.trialEndDate || "";
  $("editorExtra").open = Boolean(item);
  $("editor").showModal();
}

$("add").addEventListener("click", () => openEditor());
$("homeAdd").addEventListener("click", () => openEditor());
$("overviewViewAll").addEventListener("click", () => setActiveView("subscriptions"));
$("periodMonthly").addEventListener("click", () => { spendingPeriod = "month"; render(); });
$("periodYearly").addEventListener("click", () => { spendingPeriod = "year"; render(); });
$("subscriptionSearch").addEventListener("input", () => { subscriptionQuery = $("subscriptionSearch").value; renderSubscriptionRows(); });
$("subscriptionSort").addEventListener("change", () => { subscriptionSort = $("subscriptionSort").value; renderSubscriptionRows(); });
$("orbitAlertsList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-alert-id]");
  if (!button) return;
  const item = items.find((candidate) => candidate.id === button.dataset.alertId);
  if (item) { selectSubscription(item.id); $("subscriptionDetailDialog").showModal(); }
});
$("selectedEdit").addEventListener("click",()=>{const item=items.find(v=>v.id===selectedSubscriptionId);if(item){$("subscriptionDetailDialog").close();openEditor(item);}});
$("selectedDelete").addEventListener("click", deleteSelectedSubscription);
for (const button of $("bottomNav").querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => setActiveView(button.dataset.view));
}
$("upcomingList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-upcoming-id]");
  if (!button) return;
  const item = items.find((candidate) => candidate.id === button.dataset.upcomingId);
  if (item) { selectSubscription(item.id); $("subscriptionDetailDialog").showModal(); }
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
    $("name").focus();
    return;
  }
  const service = SERVICE_SUGGESTIONS.find((candidate) => candidate.id === option.dataset.serviceId);
  if (!service) return;
  selectedServiceId = service.id;
  $("name").value = service.name;
  if (service.category) $("category").value = service.category;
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
  replayAnimation($("appShell"), "language-swap");
  locale = resolveLocale($("language").value);
  try { localStorage.setItem(LOCALE_KEY, locale); } catch {}
  applyLanguage();
});

$("cancel").addEventListener("click", () => $("editor").close());

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (storageReadError) {
    showNotice(translate("storageError", locale));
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
    trialEndDate: $("trialEndDate").value || null
  };
  const nextItems = editing
    ? items.map((item) => item.id === editing ? record : item)
    : [...items, record];

  try {
    items = saveSubscriptions(localStorage, nextItems);
    showNotice("");
    $("editor").close();
    selectedSubscriptionId = record.id;
    render();
    if (areRemindersEnabled(localStorage)) {
      synchronizeReminders(items, locale).then(renderReminderStatus).catch(() => {});
    }
  } catch {
    showNotice(translate("saveError", locale));
  }
});

$("list").addEventListener("click",(event)=>{const button=event.target.closest("[data-id]");if(!button)return;selectSubscription(button.dataset.id);$("subscriptionDetailDialog").showModal();});
$("subscriptionDonut").addEventListener("click",(event)=>{const segment=event.target.closest("[data-segment-id]");if(!segment)return;selectSubscription(segment.dataset.segmentId);$("subscriptionDetailDialog").showModal();});
$("subscriptionDonut").addEventListener("keydown",(event)=>{if(event.key!=="Enter"&&event.key!==" ")return;const segment=event.target.closest("[data-segment-id]");if(!segment)return;event.preventDefault();selectSubscription(segment.dataset.segmentId);$("subscriptionDetailDialog").showModal();});
$("distributionCurrency").addEventListener("change",()=>{distributionCurrency=$("distributionCurrency").value;const group=groupMonthlyDistribution(items).find(g=>g.currency===distributionCurrency);selectedSubscriptionId=group?.items[0]?.id||null;render();});
function installSheetDrag(dialog) {
  const handle = dialog.querySelector(".sheet-grabber");
  if (!handle || typeof window.PointerEvent !== "function") return;

  let pointerId = null;
  let startY = 0;
  let lastY = 0;
  let lastAt = 0;
  let distance = 0;
  let velocity = 0;
  let closeTimer = 0;

  function reset() {
    if (closeTimer) window.clearTimeout(closeTimer);
    closeTimer = 0;
    dialog.style.removeProperty("transform");
    dialog.style.removeProperty("transition");
  }

  function finish(event, canceled = false) {
    if (event.pointerId !== pointerId) return;
    const activePointer = pointerId;
    pointerId = null;
    try {
      if (handle.hasPointerCapture(activePointer)) handle.releasePointerCapture(activePointer);
    } catch {}
    if (canceled) {
      dialog.style.transition = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "none" : "transform 180ms ease-out";
      dialog.style.transform = "translateY(0)";
      closeTimer = window.setTimeout(reset, 190);
      return;
    }

    const threshold = Math.max(96, Math.min(160, dialog.offsetHeight * 0.22));
    const shouldClose = distance >= threshold || (distance >= 48 && velocity >= 0.75);
    if (shouldClose) {
      dialog.style.transition = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "none" : "transform 180ms cubic-bezier(.25,.8,.25,1)";
      dialog.style.transform = "translateY(" + Math.max(distance, dialog.offsetHeight) + "px)";
      closeTimer = window.setTimeout(() => {
        if (dialog.open) dialog.close();
        reset();
      }, 190);
    } else {
      dialog.style.transition = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "none" : "transform 200ms cubic-bezier(.2,.8,.2,1)";
      dialog.style.transform = "translateY(0)";
      closeTimer = window.setTimeout(reset, 210);
    }
  }

  handle.addEventListener("pointerdown", (event) => {
    if (!dialog.open || pointerId !== null || event.isPrimary === false ||
        (event.pointerType === "mouse" && event.button !== 0)) return;
    if (closeTimer) window.clearTimeout(closeTimer);
    closeTimer = 0;
    pointerId = event.pointerId;
    startY = lastY = event.clientY;
    lastAt = Date.now();
    distance = velocity = 0;
    dialog.style.transition = "none";
    try { handle.setPointerCapture(pointerId); } catch {}
  });

  handle.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;
    const now = Date.now();
    distance = Math.max(0, event.clientY - startY);
    velocity = (event.clientY - lastY) / Math.max(1, now - lastAt);
    lastY = event.clientY;
    lastAt = now;
    dialog.style.transform = "translateY(" + distance.toFixed(1) + "px)";
  });

  handle.addEventListener("pointerup", (event) => finish(event));
  handle.addEventListener("pointercancel", (event) => finish(event, true));
  handle.addEventListener("lostpointercapture", (event) => finish(event, true));
  dialog.addEventListener("close", reset);
}

installSheetDrag($("subscriptionDetailDialog"));
installSheetDrag($("toolsDialog"));

$("closeSubscriptionDetail").addEventListener("click",()=>$("subscriptionDetailDialog").close());
$("subscriptionDetailDialog").addEventListener("click",(event)=>{if(event.target===$("subscriptionDetailDialog"))$("subscriptionDetailDialog").close();});
$("toolsDialog").addEventListener("click",(event)=>{if(event.target===$("toolsDialog"))$("toolsDialog").close();});
$("profilePhotoPickButton").addEventListener("click",()=>$("profilePhotoInput").click());

$("chooseBackup").addEventListener("click", () => $("importBackupFile").click());

$("saveBudget").addEventListener("click", () => {
  const amount = Number($("budgetAmount").value);
  const currency = $("budgetCurrency").value;
  if (!Number.isFinite(amount) || amount < 0) {
    showNotice(translate("saveError", locale));
    return;
  }
  budget = { amount, currency };
  try {
    localStorage.setItem(BUDGET_KEY, JSON.stringify(budget));
    showNotice("");
    renderSpendingInsights();
    void syncHomeScreenWidget();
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
    if (file.size > 2 * 1024 * 1024) throw new RangeError("Backup file is too large.");
    const serialized = await file.text();
    // Compatibility is decided by the validated subscription schema, not app/version
    // envelope fields. Older backups may be a bare array or use legacy wrapper keys.
    const backup = parseBackupDocument(serialized);
    const imported = backup.subscriptions;
    const importedBudget = backup.hasBudget
      ? { amount: Number(backup.budget?.amount), currency: backup.budget?.currency }
      : budget;
    if (backup.hasBudget && (!backup.budget || typeof backup.budget !== "object" ||
        !Number.isFinite(importedBudget.amount) || importedBudget.amount < 0 ||
        !["DZD", "EUR", "USD", "GBP", "MAD", "TND", "CAD"].includes(importedBudget.currency))) {
      throw new TypeError("Invalid backup budget.");
    }
    const importedLocale = ["en", "ar", "fr", "es", "de", "pt", "tr"].includes(backup.locale)
      ? backup.locale : locale;
    if (!window.confirm(translate("backupConfirm", locale) + " (" + imported.length + ")")) return;
    // Validate first, then retain the previous values for rollback if storage fails.
    const previousSubscriptions = localStorage.getItem(STORAGE_KEY);
    const previousBudget = localStorage.getItem(BUDGET_KEY);
    const previousLocale = localStorage.getItem(LOCALE_KEY);
    try {
      saveSubscriptions(localStorage, imported);
      localStorage.setItem(BUDGET_KEY, JSON.stringify(importedBudget));
      localStorage.setItem(LOCALE_KEY, importedLocale);
    } catch (storageError) {
      try {
        if (previousSubscriptions === null) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, previousSubscriptions);
        if (previousBudget === null) localStorage.removeItem(BUDGET_KEY);
        else localStorage.setItem(BUDGET_KEY, previousBudget);
        if (previousLocale === null) localStorage.removeItem(LOCALE_KEY);
        else localStorage.setItem(LOCALE_KEY, previousLocale);
      } catch {}
      throw storageError;
    }
    items = imported;
    budget = importedBudget;
    locale = importedLocale;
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
$("calendarFiveDays").addEventListener("click", (event) => {
  const button = event.target.closest("[data-five-day]");
  if (!button) return;
  selectedCalendarDate = button.dataset.fiveDay;
  const [year, month] = selectedCalendarDate.split("-").map(Number);
  calendarView = new Date(year, month - 1, 1);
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

$("googleCopyDiagnostic").addEventListener("click", () => {
  copyGoogleDiagnostic("settings");
});

$("reminderOnboardingEnable").addEventListener("click", async () => {
  const button = $("reminderOnboardingEnable");
  const status = $("reminderOnboardingStatus");
  button.disabled = true;
  status.textContent = "";
  try {
    const result = await enableReminders(items, locale, localStorage);
    if (result.granted) {
      localStorage.setItem(REMINDER_ONBOARDING_KEY, "1");
      renderReminderStatus();
      $("reminderOnboardingDialog").close();
    } else {
      status.textContent = translate("remindersDenied", locale);
    }
  } catch {
    status.textContent = translate("remindersDenied", locale);
  } finally {
    button.disabled = false;
  }
});

$("reminderOnboardingLater").addEventListener("click", () => {
  try { localStorage.setItem(REMINDER_ONBOARDING_KEY, "1"); } catch {}
  $("reminderOnboardingDialog").close();
});

$("reminderOnboardingDialog").addEventListener("cancel", () => {
  try { localStorage.setItem(REMINDER_ONBOARDING_KEY, "1"); } catch {}
});
$("reminderOnboardingDialog").addEventListener("close", () => {
  showFirstRunWelcome();
});

$("welcomeGoogleSignIn").addEventListener("click", () => {
  connectGoogleAccount($("welcomeGoogleSignIn"), $("welcomeStatus"), true);
});

$("welcomeEnableReminders").addEventListener("click", async () => {
  const button = $("welcomeEnableReminders");
  const status = $("welcomeReminderStatus");
  button.disabled = true;
  let result = null;
  try {
    if (areRemindersEnabled(localStorage)) {
      await disableReminders(localStorage);
    } else {
      result = await enableReminders(items, locale, localStorage);
      if (!result.granted) {
        status.textContent = translate("remindersDenied", locale);
        return;
      }
    }
    renderReminderStatus();
    const enabled = areRemindersEnabled(localStorage);
    button.textContent = translate(enabled ? "remindersDisable" : "remindersEnable", locale);
    status.textContent = enabled
      ? translate(result?.exactAlarmGranted ? "remindersEnabled" : "remindersApproximate", locale)
      : translate("remindersDescription", locale);
  } catch {
    status.textContent = translate("remindersDenied", locale);
  } finally {
    button.disabled = false;
  }
});

$("welcomeAddWidget").addEventListener("click", () => {
  void requestWidgetFromButton("welcomeAddWidget", "welcomeWidgetStatus");
});

$("widgetToolsAdd").addEventListener("click", () => {
  void requestWidgetFromButton("widgetToolsAdd", "widgetToolsStatus");
});

$("welcomeAddSubscription").addEventListener("click", () => {
  completeFirstRunWelcome();
  $("welcomeDialog").close();
  openEditor();
});

$("welcomeCopyDiagnostic").addEventListener("click", () => {
  copyGoogleDiagnostic("welcome");
});

$("welcomeContinueWithoutAccount").addEventListener("click", () => {
  completeFirstRunWelcome();
  $("welcomeDialog").close();
});

$("welcomeDialog").addEventListener("cancel", () => {
  // Android Back or Escape means "continue without connecting an account".
  completeFirstRunWelcome();
});

$("profilePhotoButton").addEventListener("click",()=>openToolsDialog());
$("profilePhotoInput").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    await saveLocalProfilePhoto(file);
    renderProfile();
    showNotice(translate("photoSaved", locale));
  } catch { showNotice(translate("photoError", locale)); }
  finally { event.target.value = ""; }
});
$("removeProfilePhoto").addEventListener("click", () => {
  try {
    localStorage.removeItem(PROFILE_PHOTO_KEY);
    renderProfile();
    showNotice(translate("photoRemoved", locale));
  } catch { showNotice(translate("photoError", locale)); }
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
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("[Lopyra Offline] Service worker registration failed.", error);
  });
}

setActiveView("overview");
applyLanguage();
refreshDeviceReminders();
showFirstRunReminderPrompt();
