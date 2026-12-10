import { describe, expect, it } from "vitest";
import { quoteBody } from "@/components/QuoteBuilder";

const customer = { name: "عميل تجريبي", phone: "967777777777", city: "صنعاء" };
const lines = [{
  key: "TEST_ITEM",
  name: "بطارية اختبار",
  unit: "حبة",
  price: 100,
  qty: 2,
  specs: ["الموديل: TEST-900", "السعة: 200 أمبير"],
}];

describe("مواصفات الأصناف في عرض السعر", () => {
  it("يعرض مواصفات المنتجات افتراضيًا كما في العرض الحالي", () => {
    const { html } = quoteBody("RAFAL-Q-TEST", customer, lines, "");

    expect(html).toContain("بطارية اختبار");
    expect(html).toContain("TEST-900");
    expect(html).toContain("200 أمبير");
  });

  it("ينشئ عرضًا بأسماء الأصناف فقط عند إخفاء المواصفات", () => {
    const { html } = quoteBody("RAFAL-Q-TEST", customer, lines, "", false);

    expect(html).toContain("بطارية اختبار");
    expect(html).not.toContain("TEST-900");
    expect(html).not.toContain("200 أمبير");
  });
});
