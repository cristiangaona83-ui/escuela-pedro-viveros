let canvas: CanvasRenderingContext2D | null | undefined;

/**
 * Convierte un color CSS (#abc, rgb(), o un nombre como "red") a #rrggbb.
 * `null` si no es un color válido o es transparente. Los nombres solo se
 * resuelven en el navegador.
 */
export function toHexColor(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().toLowerCase();
  if (!v || v === "transparent" || v === "inherit" || v === "initial" || v === "auto") return null;

  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(v)) {
    return v.length === 4 ? `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}` : v;
  }

  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+)%?)?\s*\)$/.exec(v);
  if (rgb) {
    if (rgb[4] !== undefined && parseFloat(rgb[4]) === 0) return null;
    return `#${[rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
  }

  if (typeof document === "undefined") return null;
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) return null;
  // Un nombre inválido deja el valor anterior: se prueba con dos valores distintos para detectarlo.
  canvas.fillStyle = "#000001";
  canvas.fillStyle = v;
  const first = canvas.fillStyle;
  canvas.fillStyle = "#000002";
  canvas.fillStyle = v;
  return first === canvas.fillStyle && /^#[0-9a-f]{6}$/.test(first) ? first : null;
}
