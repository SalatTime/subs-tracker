import { translate } from "../i18n/messages.mjs";

export function deleteConfirmationText(name, locale) {
  return translate("deleteConfirm", locale).replace("{name}", () => String(name));
}
