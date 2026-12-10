import { afterEach, describe, expect, it, vi } from "vitest";
import { drawQuoteImages, measureQuoteImages } from "@/lib/quote-raster-images";

afterEach(() => vi.unstubAllGlobals());

describe("quote stationery in iPhone PDF exports", () => {
  it("paints both the header and QR directly at their measured positions", async () => {
    class DecodedImage {
      src = "";
      decode = vi.fn().mockResolvedValue(undefined);
    }
    vi.stubGlobal("Image", DecodedImage);
    const drawImage = vi.fn();
    const context = { drawImage } as unknown as CanvasRenderingContext2D;
    await drawQuoteImages(context, [
      { src: "data:image/jpeg;base64,HEADER", x: 4, y: 1, width: 786, height: 136 },
      { src: "data:image/jpeg;base64,QR", x: 730, y: 8, width: 45, height: 45 },
    ], 2.5);
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenNthCalledWith(1, expect.objectContaining({ src: "data:image/jpeg;base64,HEADER" }), 10, 2.5, 1965, 340);
    expect(drawImage).toHaveBeenNthCalledWith(2, expect.objectContaining({ src: "data:image/jpeg;base64,QR" }), 1825, 20, 112.5, 112.5);
  });

  it("does not silently export a PDF with missing stationery", async () => {
    class BrokenImage {
      src = "";
      decode = vi.fn().mockRejectedValue(new Error("decode failed"));
    }
    vi.stubGlobal("Image", BrokenImage);
    const drawImage = vi.fn();
    await expect(drawQuoteImages({ drawImage } as unknown as CanvasRenderingContext2D,
      [{ src: "data:image/jpeg;base64,HEADER", x: 0, y: 0, width: 786, height: 136 }], 2.5)).rejects.toThrow("PDF");
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("measures image coordinates relative to their quote section", () => {
    const root = document.createElement("div");
    const image = document.createElement("img");
    image.src = "data:image/jpeg;base64,QR";
    root.append(image);
    Object.defineProperty(image, "naturalWidth", { value: 100 });
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue({ left: 4, top: 600 } as DOMRect);
    vi.spyOn(image, "getBoundingClientRect").mockReturnValue({ left: 730, top: 608, width: 45, height: 45 } as DOMRect);
    expect(measureQuoteImages(root)).toEqual([{ src: image.src, x: 726, y: 8, width: 45, height: 45 }]);
  });
});