import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Catalog } from "@/components/Catalog";
import { sectionsOf } from "@/lib/catalog-sections";

vi.mock("@/lib/local-db", async () => {
  const { default: seed } = await import("@/data/seed-catalog.json");
  return {
    listCatalog: vi.fn().mockResolvedValue(seed),
    saveCatalogItem: vi.fn(),
    createCatalogItem: vi.fn(),
    deleteCatalogItem: vi.fn(),
    saveAutoRules: vi.fn(),
  };
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("files the fire extinguishing breaker in the DC and AC breaker sections", () => {
  expect(sectionsOf("DC_FIRE_EXTINGUISHER_BREAKER", "dc_protection")).toEqual(["dc_protection", "ac_protection"]);
});

it("shows the breaker once inside each breaker folder on the catalog screen", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Catalog pw="local" /></QueryClientProvider>);
  await screen.findByRole("button", { name: /قواطع وحمايات DC/ });
  fireEvent.change(screen.getByPlaceholderText("بحث عن صنف..."), { target: { value: "اطفاء" } });
  await waitFor(() => {
    expect(screen.getAllByText("قاطع اطفاء حريق")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /قواطع وحمايات DC/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /قواطع وحمايات AC/ })).toBeTruthy();
  }, { timeout: 8000 });
  client.clear();
});
