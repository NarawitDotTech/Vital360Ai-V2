// Small JPEG thumbnail of the analysed square crop (client only). Stays on the device.

export const THUMB_MAX = 256;

export function makeThumb(img: ImageData, max = THUMB_MAX, quality = 0.72): string {
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  src.getContext("2d")!.putImageData(img, 0, 0);
  const side = Math.max(1, Math.min(max, Math.max(img.width, img.height)));
  const out = document.createElement("canvas");
  out.width = side;
  out.height = side;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, side, side);
  return out.toDataURL("image/jpeg", quality);
}
