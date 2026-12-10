import { describe, expect, it } from "vitest";
import { quoteBody } from "@/components/QuoteBuilder";

const customer = { name: "عميل تجريبي", phone: "967777777777", city: "صنعاء" };
const lines = [{
  key: "TEST_ITEM",
  name: "بطارية اختبار",
  unit: "حبة",
  price: 100,
  qty: 1,
  specs: [] as string[],
}];

const rafal = quoteBody("RAFAL-Q-TEST", customer, lines, "", true, "rafal").html;
const jawbi = quoteBody("JAWBI-Q-TEST", customer, lines, "", true, "jawbi").html;

describe("رأس الفاتورة: الأنشطة وأرقام التواصل", () => {
  it("يعرض أنشطة رافال وأرقامها في فاتورة رافال", () => {
    expect(rafal).toContain("أنظمة الطاقة الشمسية · الكترونيات · غطاسات · كهربائيات");
    expect(rafal).toContain("للتواصل: <span class=\"ltr\">784127775 – 784127774 – 02356987</span>");
    expect(rafal).not.toContain("779222268");
  });

  it("يعرض نفس الأنشطة وأرقام الجوبي في فاتورة الجوبي", () => {
    expect(jawbi).toContain("أنظمة الطاقة الشمسية · الكترونيات · غطاسات · كهربائيات");
    expect(jawbi).toContain("للتواصل: <span class=\"ltr\">779222268 – 778222290 – 01222290</span>");
    expect(jawbi).not.toContain("784127775");
  });

  it("يحذف كلمة Materials من السطر الإنجليزي في الفاتورتين", () => {
    expect(rafal).toContain("Solar Energy Systems · Electronics · Pumps · Electrical<");
    expect(jawbi).toContain("Contact: <span class=\"ltr\">779222268 – 778222290 – 01222290</span>");
    expect(rafal).not.toContain("Electrical Materials");
    expect(jawbi).not.toContain("Electrical Materials");
  });
});
