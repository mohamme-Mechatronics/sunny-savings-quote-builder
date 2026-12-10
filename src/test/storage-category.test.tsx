import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Catalog } from "@/components/Catalog";
import { createCatalogItem } from "@/lib/local-db";

vi.mock("@/lib/local-db", () => ({
  listCatalog: vi.fn().mockResolvedValue([]),
  createCatalogItem: vi.fn().mockResolvedValue({ key: "ITEM_TEST_STORAGE" }),
  saveCatalogItem: vi.fn(),
  deleteCatalogItem: vi.fn(),
  saveAutoRules: vi.fn(),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it.each(["راك تخزين تجريبي", "كبينة تخزين تجريبية"])("saves %s in storage even when the category has no existing items", async (name) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Catalog pw="local" /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "إضافة صنف" }));
  fireEvent.change(screen.getByLabelText("اسم الصنف"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("السعر $"), { target: { value: "40" } });
  fireEvent.change(screen.getByLabelText("الفئة"), { target: { value: "racks" } });
  fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
  await waitFor(() => expect(createCatalogItem).toHaveBeenCalledWith({ data: {
    pw: "local", name, price: 40, unit: "حبة", category: "racks",
    category_title: "راكات وكبائن التخزين", specs: [],
  } }));
  client.clear();
});