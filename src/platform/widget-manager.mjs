import { Capacitor, registerPlugin } from "@capacitor/core";
import { buildWidgetSnapshot } from "../domain/widget.mjs";

const NativeWidget = registerPlugin("LopyraWidget");

export async function getHomeScreenWidgetStatus() {
  if (!Capacitor.isNativePlatform()) {
    return { available: false, supported: false, pinned: false };
  }
  return NativeWidget.getStatus();
}

export async function requestHomeScreenWidget() {
  if (!Capacitor.isNativePlatform()) {
    return { available: false, supported: false, requested: false };
  }
  return NativeWidget.requestPin();
}

export async function updateHomeScreenWidget(input) {
  if (!Capacitor.isNativePlatform()) return { available: false, updated: 0 };
  return NativeWidget.updateWidget(buildWidgetSnapshot(input));
}
