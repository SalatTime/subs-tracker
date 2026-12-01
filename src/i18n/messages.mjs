export const SUPPORTED_LOCALES = Object.freeze(["en", "ar"]);

const MESSAGES = Object.freeze({
  en: Object.freeze({
    tagline: "Subscriptions, in rhythm.",
    monthlySpend: "YOUR RECURRING SPEND · MONTHLY",
    activeSubscriptions: "Active subscriptions",
    nextRenewal: "Next renewal",
    subscriptions: "Your subscriptions",
    add: "＋ Add",
    exportBackup: "Export backup (JSON)",
    importBackup: "Import backup (JSON)",
    importConfirm: "Importing this backup will replace all subscriptions on this device. Continue?",
    importSuccess: "Backup restored successfully.",
    importError: "The backup could not be imported. Your current subscriptions have not been changed.",
    addTitle: "Add subscription",
    editTitle: "Edit subscription",
    serviceName: "Service name",
    servicePlaceholder: "e.g. Streaming service",
    price: "Price",
    currency: "Currency",
    billingCycle: "Billing cycle",
    monthly: "Monthly",
    yearly: "Yearly",
    weekly: "Weekly",
    nextRenewalDate: "Next renewal",
    cancel: "Cancel",
    save: "Save subscription",
    empty: "Nothing here yet. Add your first subscription to get started.",
    overdue: "Overdue",
    today: "Today",
    tomorrow: "Tomorrow",
    days: "days",
    editPrompt: "Edit this subscription? Choose Cancel to leave it unchanged.",
    storageError: "Saved subscription data could not be read. Your existing data has been left untouched.",
    saveError: "Your changes could not be saved on this device.",
    language: "العربية"
  }),
  ar: Object.freeze({
    tagline: "اشتراكاتك، بتنظيم ووضوح.",
    monthlySpend: "إجمالي الاشتراكات · شهريًا",
    activeSubscriptions: "الاشتراكات النشطة",
    nextRenewal: "التجديد القادم",
    subscriptions: "اشتراكاتك",
    add: "＋ إضافة",
    exportBackup: "تصدير نسخة احتياطية (JSON)",
    importBackup: "استيراد نسخة احتياطية (JSON)",
    importConfirm: "سيؤدي استيراد هذه النسخة إلى استبدال جميع الاشتراكات على هذا الجهاز. هل تريد المتابعة؟",
    importSuccess: "تمت استعادة النسخة الاحتياطية بنجاح.",
    importError: "تعذر استيراد النسخة الاحتياطية. لم يتم تغيير اشتراكاتك الحالية.",
    addTitle: "إضافة اشتراك",
    editTitle: "تعديل الاشتراك",
    serviceName: "اسم الخدمة",
    servicePlaceholder: "مثال: خدمة بث",
    price: "السعر",
    currency: "العملة",
    billingCycle: "دورة الفوترة",
    monthly: "شهري",
    yearly: "سنوي",
    weekly: "أسبوعي",
    nextRenewalDate: "موعد التجديد القادم",
    cancel: "إلغاء",
    save: "حفظ الاشتراك",
    empty: "لا توجد اشتراكات بعد. أضف اشتراكك الأول للبدء.",
    overdue: "متأخر",
    today: "اليوم",
    tomorrow: "غدًا",
    days: "أيام",
    editPrompt: "هل تريد تعديل هذا الاشتراك؟ اختر إلغاء لتركه دون تغيير.",
    storageError: "تعذرت قراءة بيانات الاشتراكات المحفوظة. تركنا بياناتك الحالية دون تغيير.",
    saveError: "تعذر حفظ التغييرات على هذا الجهاز.",
    language: "English"
  })
});

export function resolveLocale(preferredLanguage = "en") {
  const language = String(preferredLanguage).toLowerCase();
  return language === "ar" || language.startsWith("ar-") ? "ar" : "en";
}

export function translate(key, locale = "en") {
  const language = SUPPORTED_LOCALES.includes(locale) ? locale : "en";
  return MESSAGES[language][key] ?? MESSAGES.en[key] ?? key;
}

export function getDirection(locale) {
  return locale === "ar" ? "rtl" : "ltr";
}
