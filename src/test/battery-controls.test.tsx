import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Catalog } from "@/components/Catalog";
import { createCatalogItem } from "@/lib/local-db";

vi.mock("@/lib/local-db", () => ({
  listCatalog: vi.fn().mockResolvedValue([]),
  createCatalogItem: vi.fn().mockResolvedValue({ key: "ITEM_TEST_CONTROL" }),
  saveCatalogItem: vi.fn(),
  deleteCatalogItem: vi.fn(),
  saveAutoRules: vi.fn(),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("battery control item category", () => {
  it("allows adding an item to the new category before that category has any products", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><Catalog pw="local" /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "إضافة صنف" }));
    fireEvent.change(screen.getByLabelText("اسم الصنف"), { target: { value: "كنترول بطارية تجريبي" } });
    fireEvent.change(screen.getByLabelText("السعر $"), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText("الفئة"), { target: { value: "battery_controls" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
    await waitFor(() => expect(createCatalogItem).toHaveBeenCalledWith({ data: {
      pw: "local", name: "كنترول بطارية تجريبي", price: 25, unit: "حبة",
      category: "battery_controls", category_title: "كنترولات وحماية البطاريات", specs: [],
    } }));
    client.clear();
  });
});