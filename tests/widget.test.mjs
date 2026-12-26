import test from "node:test";
import assert from "node:assert/strict";
import { buildWidgetSnapshot } from "../src/domain/widget.mjs";

test("widget snapshot keeps the current spend and next-renewal labels", () => {
  assert.deepEqual(buildWidgetSnapshot({
    monthlyLabel: "Monthly spend",
    monthlyValue: "1,250.00 DZD",
    nextLabel: "Next renewal",
    nextValue: "Video · Jan 10"
  }), {
    monthlyLabel: "Monthly spend",
    monthlyValue: "1,250.00 DZD",
    nextLabel: "Next renewal",
    nextValue: "Video · Jan 10"
  });
});

test("widget snapshot supplies safe fallbacks for missing or blank values", () => {
  assert.deepEqual(buildWidgetSnapshot({
    monthlyLabel: " ",
    monthlyValue: null,
    nextLabel: "",
    nextValue: undefined
  }), {
    monthlyLabel: "MONTHLY SPEND",
    monthlyValue: "—",
    nextLabel: "NEXT RENEWAL",
    nextValue: "—"
  });
});

test("widget text is trimmed, control characters are removed and values are bounded", () => {
  const result = buildWidgetSnapshot({
    monthlyLabel: "  Spend\n  ",
    monthlyValue: "x".repeat(100),
    nextLabel: "Next\u0000",
    nextValue: "y".repeat(150)
  });
  assert.equal(result.monthlyLabel, "Spend");
  assert.equal(result.nextLabel, "Next");
  assert.equal(result.monthlyValue.length, 64);
  assert.equal(result.nextValue.length, 96);
});
