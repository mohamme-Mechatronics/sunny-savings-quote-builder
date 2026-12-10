import { describe, expect, it } from "vitest";
import { yemenPhone } from "@/components/QuoteBuilder";
describe("yemenPhone", () => {
  it("adds 967 to a 9-digit number", () => expect(yemenPhone("777123456")).toBe("967777123456"));
  it("drops a leading 0", () => expect(yemenPhone("0777123456")).toBe("967777123456"));
  it("keeps a full international number", () => expect(yemenPhone("+967 777123456")).toBe("967777123456"));
});
