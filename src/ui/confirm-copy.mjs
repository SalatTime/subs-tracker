import { translate } from "../i18n/messages.mjs";
import { escapeHtml } from "./escape-html.mjs";

export function deleteConfirmationText(name, locale) {
  return translate("deleteConfirm", locale).replace("{name}", () => escapeHtml(name));
}
