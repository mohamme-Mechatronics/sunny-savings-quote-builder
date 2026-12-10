import { describe, expect, it } from "vitest";
import batteries from "../../data/catalog/rafal-batteries.json";

const SAR: Record<string, number> = {
  BAT_RAFAL_100: 720,
  BAT_RAFAL_200: 1300,
  BAT_RAFAL_314: 1500,
  BAT_RAFAL_FE12_100: 780,
  BAT_RAFAL_FE12_150: 1050,
  BAT_RAFAL_FE12_200: 1360,
  BAT_RAFAL_FE12_314: 1580,
  BAT_RAFAL_FE24_100: 1440,
  BAT_RAFAL_FE24_200: 2400,
  BAT_RAFAL_FE24_314: 3150,
};

const EXPECTED_NAMES: Record<string, string> = {
  BAT_RAFAL_100: "بطاريات رافال ليثيوم 100 امبير نظام 12",
  BAT_RAFAL_200: "بطاريات رافال ليثيوم 200 امبير نظام 12",
  BAT_RAFAL_314: "بطاريات رافال ليثيوم 314 امبير نظام 12",
  BAT_RAFAL_FE12_100: "بطاريات رافال ليثيوم بلاس حديد 100 امبير نظام 12",
  BAT_RAFAL_FE12_150: "بطاريات رافال ليثيوم بلاس حديد 150 امبير نظام 12",
  BAT_RAFAL_FE12_200: "بطاريات رافال ليثيوم بلاس حديد 200 امبير نظام 12",
  BAT_RAFAL_FE12_314: "بطاريات رافال ليثيوم بلاس حديد 314 امبير نظام 12",
  BAT_RAFAL_FE24_100: "بطاريات رافال ليثيوم بلاس حديد 100 امبير نظام 24",
  BAT_RAFAL_FE24_200: "بطاريات رافال ليثيوم بلاس حديد 200 امبير نظام 24",
  BAT_RAFAL_FE24_314: "بطاريات رافال ليثيوم بلاس حديد 314 امبير نظام 24",
};

describe("Rafal battery item names state the system as نظام 12 or نظام 24", () => {
  it("has no name shortened to نظام 1 or نظام 2", () => {
    const bad = batteries
      .filter((row) => /نظام\s*(1|2)\b/.test(row.name))
      .map((row) => row.name);
    expect(bad).toEqual([]);
  });

  it.each(Object.entries(EXPECTED_NAMES))("%s is named exactly as requested", (key, name) => {
    const row = batteries.find((r) => r.key === key);
    if (!row) throw new Error(`Missing ${key}`);
    expect(row.name).toBe(name);
  });
});

describe("Rafal battery prices are supplied in SAR", () => {
  it.each(Object.entries(SAR))("%s has the requested Saudi price", (key, sar) => {
    const row = batteries.find((r) => r.key === key);
    if (!row) throw new Error(`Missing ${key}`);
    expect(Math.round(row.price * 3.8)).toBe(sar);
  });
});
