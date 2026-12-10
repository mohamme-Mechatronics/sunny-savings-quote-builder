import { describe, expect, it } from "vitest";
import panels from "../../data/catalog/panels.json";

describe("Solar panel prices are supplied in USD", () => {
  it.each([
    ["PV_SDL_585", 94],
    ["PV_SDL_615", 98],
    ["PV_SDL_730", 117],
    ["PV_GCL_715", 120],
    ["PV_GCL_710", 118],
    ["PV_TRINA_720", 125],
    ["PV_JINKO_725", 123],
    ["PV_JINKO_730", 123],
  ] as const)("%s has the requested dollar price", (key, usd) => {
    const panel = panels.find((row) => row.key === key);
    if (!panel) throw new Error(`Missing catalog panel ${key}`);
    expect(panel.price).toBe(usd);
  });

  it("replaces the two previous Suntech panels", () => {
    expect(panels.some((row) => row.key === "PV_SUNTECH_595")).toBe(false);
    expect(panels.some((row) => row.key === "PV_SUNTECH_720")).toBe(false);
  });
});
