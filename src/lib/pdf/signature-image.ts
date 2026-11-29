/**
 * Mejora de la firma escaneada antes de estamparla en un documento:
 * quita el fondo (papel blanco o grisáceo), refuerza el trazo, recorta los
 * márgenes vacíos -- así la firma se ve más grande en el mismo espacio -- y la
 * lleva a una resolución suficiente para imprimir.
 *
 * El archivo original en Storage no se modifica.
 */

/** Ancho mínimo y máximo (px) de la imagen resultante. */
const MIN_WIDTH = 900;
const MAX_WIDTH = 1400;
/** Cobertura desde la que un píxel cuenta como trazo al calcular el recorte. */
const INK_THRESHOLD = 0.35;
/** Si más que esta parte de la imagen parece "tinta", no es una firma sobre fondo claro: se deja como está. */
const MAX_INK_SHARE = 0.45;

/** Ante cualquier problema devuelve la imagen original: un documento nunca se queda sin firma por este paso. */
export async function enhanceSignature(dataUri: string | null): Promise<string | null> {
  if (!dataUri) return dataUri;
  const comma = dataUri.indexOf(",");
  if (comma < 0) return dataUri;
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(Buffer.from(dataUri.slice(comma + 1), "base64"))
      .rotate()
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    const pixels = width * height;

    // Cada píxel visto sobre papel blanco (así un fondo transparente cuenta como papel).
    const flat = new Uint8Array(pixels * 3);
    const histogram = new Array<number>(256).fill(0);
    for (let i = 0; i < pixels; i++) {
      const alpha = data[i * 4 + 3] / 255;
      for (let c = 0; c < 3; c++) flat[i * 3 + c] = Math.round(data[i * 4 + c] * alpha + 255 * (1 - alpha));
      histogram[Math.round(luminance(flat, i))]++;
    }

    // Tono del papel (lo más común entre lo claro) y de la tinta (lo más oscuro).
    const paper = percentile(histogram, pixels, 0.75);
    const dark = histogram.map((count, level) => (level < paper - 40 ? count : 0));
    const darkCount = dark.reduce((a, b) => a + b, 0);
    if (darkCount === 0 || darkCount > pixels * MAX_INK_SHARE) return dataUri;
    const ink = percentile(dark, darkCount, 0.35);

    // Margen para ignorar el ruido del papel.
    const noise = 14;
    const range = Math.max(30, paper - ink - noise);
    const out = Buffer.alloc(pixels * 4);
    const columns = new Array<number>(width).fill(0);
    const rows = new Array<number>(height).fill(0);
    for (let i = 0; i < pixels; i++) {
      const linear = Math.min(1, Math.max(0, (paper - noise - luminance(flat, i)) / range));
      if (linear === 0) continue;
      // Color de la tinta sin la mezcla con el papel, algo más oscuro.
      for (let c = 0; c < 3; c++) {
        const pure = paper - (paper - flat[i * 3 + c]) / Math.max(linear, 0.2);
        out[i * 4 + c] = Math.round(Math.min(255, Math.max(0, pure)) * 0.75);
      }
      // Exponente < 1: engrosa levemente los trazos tenues.
      out[i * 4 + 3] = Math.round(Math.pow(linear, 0.75) * 255);
      if (linear >= INK_THRESHOLD) {
        columns[i % width]++;
        rows[Math.floor(i / width)]++;
      }
    }

    const [left, right] = inkBounds(columns);
    const [top, bottom] = inkBounds(rows);
    if (right <= left || bottom <= top) return dataUri;
    const pad = Math.round(Math.max(right - left, bottom - top) * 0.02) + 2;
    const box = {
      left: Math.max(0, left - pad),
      top: Math.max(0, top - pad),
      width: Math.min(width, right + pad + 1) - Math.max(0, left - pad),
      height: Math.min(height, bottom + pad + 1) - Math.max(0, top - pad),
    };

    const png = await sharp(out, { raw: { width, height, channels: 4 } })
      .extract(box)
      .resize({ width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, box.width)), kernel: "lanczos3" })
      .sharpen({ sigma: 0.8 })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch (err) {
    console.error("[signature-image] no se pudo mejorar la firma; se usa la original", err);
    return dataUri;
  }
}

function luminance(rgb: Uint8Array, i: number): number {
  return 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
}

function percentile(histogram: number[], total: number, share: number): number {
  let seen = 0;
  for (let level = 0; level < histogram.length; level++) {
    seen += histogram[level];
    if (seen >= total * share) return level;
  }
  return histogram.length - 1;
}

/** Primera y última línea con trazo (se ignoran píxeles sueltos, típicos de un escaneo). */
function inkBounds(counts: number[]): [number, number] {
  const first = counts.findIndex((c) => c >= 2);
  let last = counts.length - 1;
  while (last >= 0 && counts[last] < 2) last--;
  return [first, first < 0 ? -1 : last];
}

/**
 * Tamaño más grande, con la proporción de la imagen, que cabe en
 * `maxWidth` x `maxHeight`. Si no se pueden leer las medidas (no es PNG),
 * devuelve la caja completa: úsese junto con `objectFit: "contain"`.
 */
export function fitSignature(dataUri: string, maxWidth: number, maxHeight: number): { width: number; height: number } {
  const match = /^data:image\/png;base64,/.exec(dataUri);
  if (match) {
    const header = Buffer.from(dataUri.slice(match[0].length, match[0].length + 44), "base64");
    if (header.length >= 24) {
      const width = header.readUInt32BE(16);
      const height = header.readUInt32BE(20);
      if (width > 0 && height > 0) {
        const scale = Math.min(maxWidth / width, maxHeight / height);
        return { width: width * scale, height: height * scale };
      }
    }
  }
  return { width: maxWidth, height: maxHeight };
}
