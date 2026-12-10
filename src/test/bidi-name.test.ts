import { describe, expect, it } from "vitest";
import seed from "@/data/seed-catalog.json";
import { bidiName, nameParts } from "@/lib/bidi";

const LRI = "\u2066";
const PDI = "\u2069";
const EN = "Rack-mounted high-voltage Energy storage battery";
const nameOf = (key: string) => {
  const row = seed.find((r) => r.key === key);
  if (!row) throw new Error(`Missing seed row ${key}`);
  return row.name;
};

describe("rack names read in the right visual order", () => {
  it("keeps the six-battery count in front of the English phrase", () => {
    expect(bidiName(nameOf("RACK_EVE_HV_6_MODULES"))).toBe(
      `راك بطاريات رافال عالية الجهد (6بطاريات) ${LRI}6 ${EN}${PDI}`,
    );
  });

  it("keeps every rack count in front of its English phrase", () => {
    for (const count of [6, 8, 9, 10, 13, 14, 15]) {
      expect(bidiName(nameOf(`RACK_EVE_HV_${count}_MODULES`))).toContain(`${LRI}${count} ${EN}${PDI}`);
    }
  });

  it("isolates the phrase but leaves the 51.2 with the Arabic unit that follows it", () => {
    expect(bidiName(`بطارية رافال عالية الجهد ${EN} 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة`)).toBe(
      `بطارية رافال عالية الجهد ${LRI}${EN}${PDI} 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة`,
    );
  });

  it("leaves a name without an English phrase untouched", () => {
    const plain = "قاعدة معدنية للراكات حتى 5 طبقات";
    expect(bidiName(plain)).toBe(plain);
  });
});

describe("the English phrase is pulled out of the name intact", () => {
  it("skips the stray punctuation run and takes the real phrase", () => {
    expect(nameParts(nameOf("RACK_EVE_HV_6_MODULES"))).toEqual({
      head: "راك بطاريات رافال عالية الجهد (6بطاريات)",
      phrase: `6 ${EN}`,
      tail: "",
    });
  });

  it("keeps the count with the phrase and the Arabic units in the tail", () => {
    expect(nameParts(`بطارية رافال عالية الجهد ${EN} 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة`)).toEqual({
      head: "بطارية رافال عالية الجهد",
      phrase: EN,
      tail: "51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة",
    });
  });

  it("reports no phrase for a name that has none", () => {
    expect(nameParts("قاعدة معدنية للراكات حتى 5 طبقات").phrase).toBe("");
  });
});
