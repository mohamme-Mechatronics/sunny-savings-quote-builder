import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QuoteBuilder } from "@/components/QuoteBuilder";

// A customer saved by name only keeps phone = "name:<name>"; picking one must not re-render forever.
vi.mock("@/lib/local-db", () => ({
  listCatalog: vi.fn(async () => []),
  listCustomers: vi.fn(async () => [
    { id: "c1", name: "عميل بدون رقم", phone: "name:عميل بدون رقم", city: "" },
  ]),
  listQuotes: vi.fn(async () => []),
  saveQuote: vi.fn(async () => ({ id: "q1", quote_no: "RAFAL-Q-1" })),
  ensureCustomerByPhone: vi.fn(async () => ({ id: "c1" })),
  getKwhPrice: vi.fn(async () => ({ kwh_price: 290 })),
  setKwhPrice: vi.fn(async () => ({})),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("opens a name-only customer without an infinite render loop", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <QuoteBuilder pw="local" initialCustomerId="c1" />
    </QueryClientProvider>
  );
  // The customer list arrives asynchronously; the loop only starts once it is loaded.
  await screen.findByText("عميل بدون رقم");
  expect(screen.getByText("إنشاء عرض السعر")).toBeTruthy();
});
