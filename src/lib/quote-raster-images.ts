export type QuoteRasterImage = {
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

// Use the measured print layout, not guessed logo positions or aspect ratios.
export function measureQuoteImages(root: Element): QuoteRasterImage[] {
  const origin = root.getBoundingClientRect();
  return [...root.querySelectorAll("img")].map((image) => {
    const rect = image.getBoundingClientRect();
    if (!image.naturalWidth || !rect.width || !rect.height) {
      throw new Error("تعذر تحميل صورة الشعار أو رمز QR لإنشاء العرض");
    }
    return {
      src: image.src,
      x: rect.left - origin.left,
      y: rect.top - origin.top,
      width: rect.width,
      height: rect.height,
    };
  });
}

// Safari can omit nested images inside SVG foreignObject. Decode and paint the
// original cached data URLs directly onto the canvas underneath the Arabic text.
export async function drawQuoteImages(
  context: CanvasRenderingContext2D,
  images: QuoteRasterImage[],
  scale: number,
) {
  for (const placement of images) {
    const image = new Image();
    image.src = placement.src;
    try {
      await image.decode();
    } catch {
      throw new Error("تعذر إدراج صورة الشعار أو رمز QR في ملف PDF؛ حاولي مرة أخرى");
    }
    context.drawImage(image, placement.x * scale, placement.y * scale,
      placement.width * scale, placement.height * scale);
  }
}