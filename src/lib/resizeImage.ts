// Réduit une photo avant l'envoi : un téléphone en donne souvent de 5 à 10 Mo, et le proxy du site (Vercel) refuse les
// requêtes de plus de 4,5 Mo. Une photo déjà raisonnable part telle quelle, sans perte.

const MAX_SIDE = 2000;
const MAX_BYTES = 3 * 1024 * 1024;
const QUALITY = 0.86;

export function targetSize(width: number, height: number, maxSide = MAX_SIDE): { width: number; height: number } {
  const ratio = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

export function needsResize(file: Pick<File, "size">, width: number, height: number): boolean {
  return file.size > MAX_BYTES || Math.max(width, height) > MAX_SIDE;
}

export async function resizeImageForUpload(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== "function") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  try {
    if (!needsResize(file, bitmap.width, bitmap.height)) return file;
    const { width, height } = targetSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPEG n'a pas de transparence : le fond blanc évite un fond noir derrière un PNG transparent
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}
