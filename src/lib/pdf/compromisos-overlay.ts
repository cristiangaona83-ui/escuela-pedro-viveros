import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Commitments } from "@/lib/commitments";

/**
 * Completa el documento oficial de "Compromisos y autorizaciones": se usa el PDF
 * definitivo tal cual y solo se escribe encima de sus líneas y casillas, así el
 * diseño y los textos institucionales no pueden cambiar.
 *
 * Coordenadas en puntos, medidas sobre el PDF (origen abajo a la izquierda).
 */
export interface CompromisosData {
  studentName: string;
  studentId: string;
  course: string;
  guardianName: string;
  guardianId: string;
  commitments: Commitments;
  /** "Nombre · Cargo" del responsable del proceso, bajo la firma y timbre. */
  responsible?: string;
}

// Una ruta literal por año: así el archivo viaja con la función en el despliegue.
const TEMPLATE_FILES: Record<number, () => Promise<Buffer>> = {
  2027: () => readFile(path.join(process.cwd(), "public", "documents", "compromisos-autorizaciones-matricula-2027.pdf")),
};

type Line = [x: number, y: number, width: number];

const FIELDS_2027 = {
  page1: {
    studentName: [53, 672.4, 367] as Line,
    course: [427, 672.4, 115] as Line,
    guardianName: [53, 642, 325] as Line,
    guardianId: [384.5, 642, 158] as Line,
    date: [53, 611.5, 241] as Line,
    studentId: [301, 611.5, 241] as Line,
  },
  page2: {
    studentName: [53, 685.4, 367] as Line,
    course: [427, 685.4, 115] as Line,
    guardianName: [53, 654.9, 325] as Line,
    guardianId: [384.5, 654.9, 158] as Line,
    date: [53, 624.5, 489] as Line,
    creed: [53, 319.7, 489] as Line,
  },
  // Posición (x, línea base) del carácter ☐ de cada alternativa.
  boxes: {
    regulation_delivery: { impresa: [49.7, 95.8], digital: [181.8, 95.8], pendiente: [304, 95.8] },
    image_internal: { autorizo: [49.7, 496.9], no_autorizo: [122.3, 496.9] },
    image_public: { autorizo: [49.7, 466.2], no_autorizo: [122.3, 466.2] },
    religion: { opta: [49.7, 353], no_opta: [212.8, 353], no_aplica: [49.7, 303.1] },
    outings: { autorizo: [49.7, 244.3], no_autorizo: [178.9, 244.3] },
  } as Record<string, Record<string, [number, number]>>,
};

const INK = rgb(0.05, 0.07, 0.1);
/** Nombre ya impreso en la plantilla 2027 bajo "Firma y timbre de Inspectoría General". */
const PRINTED_RESPONSIBLE_2027 = "Elizabeth Acevedo Silva · Inspectora General";

/** Helvetica solo tiene el juego latino: se simplifica el carácter que no exista. */
function printable(font: PDFFont, value: string): string {
  const supported = new Set(font.getCharacterSet());
  return Array.from(value.normalize("NFC").replace(/\s+/g, " ").trim())
    .map((char) => {
      if (supported.has(char.codePointAt(0)!)) return char;
      // Letras con trazo, que NFD no separa.
      const stroke = ({ Ł: "L", ł: "l", Đ: "D", đ: "d", Ħ: "H", ħ: "h", ı: "i" } as Record<string, string>)[char];
      if (stroke) return stroke;
      const plain = char.normalize("NFD").replace(/[̀-ͯ]/g, "");
      return Array.from(plain).every((c) => supported.has(c.codePointAt(0)!)) ? plain : "?";
    })
    .join("");
}

/** Escribe sobre la línea; los textos largos reducen su tamaño para no cortarse ni salirse. */
function write(page: PDFPage, font: PDFFont, value: string, [x, y, width]: Line) {
  const text = printable(font, value);
  if (!text) return;
  const size = Math.min(10.5, (10.5 * (width - 4)) / font.widthOfTextAtSize(text, 10.5));
  page.drawText(text, { x: x + 2, y: y + 3.5, size, font, color: INK });
}

function mark(page: PDFPage, [x, y]: [number, number]) {
  const options = { thickness: 1.5, color: INK };
  page.drawLine({ start: { x: x + 2.2, y: y + 1.2 }, end: { x: x + 8.4, y: y + 7.4 }, ...options });
  page.drawLine({ start: { x: x + 2.2, y: y + 7.4 }, end: { x: x + 8.4, y: y + 1.2 }, ...options });
}

function dateText(value: string): string {
  const [y, m, d] = value.split("-");
  return y && m && d ? `${d} / ${m} / ${y}` : "";
}

/** `blankChoices`: datos personales completos y decisiones en blanco, para marcar a mano. */
export async function buildCompromisos(year: number, data: CompromisosData, blankChoices = false): Promise<Uint8Array> {
  const readTemplate = TEMPLATE_FILES[year];
  if (!readTemplate) throw new Error(`No hay plantilla de compromisos para el año ${year}`);

  // Las páginas se copian a un documento nuevo: guardar encima del original (que trae
  // actualizaciones incrementales) deja una referencia interna dañada.
  const source = await PDFDocument.load(await readTemplate());
  const pdf = await PDFDocument.create();
  for (const page of await pdf.copyPages(source, source.getPageIndices())) pdf.addPage(page);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const [first, second] = pdf.getPages();
  const c = data.commitments;
  const fields = FIELDS_2027;

  for (const [page, f] of [
    [first, fields.page1],
    [second, fields.page2],
  ] as const) {
    write(page, font, data.studentName, f.studentName);
    write(page, font, data.course, f.course);
    write(page, font, data.guardianName, f.guardianName);
    write(page, font, data.guardianId, f.guardianId);
    write(page, font, dateText(c.signature_date), f.date);
  }
  write(first, font, data.studentId, fields.page1.studentId);

  // El original solo se toca si Dirección configuró a otra persona: se cubre esa línea y se escribe centrada.
  if (data.responsible && data.responsible !== PRINTED_RESPONSIBLE_2027) {
    const text = printable(font, data.responsible);
    const size = Math.min(9.8, (9.8 * 230) / font.widthOfTextAtSize(text, 9.8));
    second.drawRectangle({ x: 300, y: 80.5, width: 245, height: 11.8, color: rgb(1, 1, 1) });
    second.drawText(text, { x: 421.8 - font.widthOfTextAtSize(text, size) / 2, y: 83.7, size, font, color: INK });
  }

  if (!blankChoices) {
    const pages: Record<string, PDFPage> = { regulation_delivery: first, image_internal: second, image_public: second, religion: second, outings: second };
    for (const [key, options] of Object.entries(fields.boxes)) {
      const position = options[c[key as keyof Commitments]];
      if (position) mark(pages[key], position);
    }
    if (c.religion === "opta") write(second, font, c.religion_creed, fields.page2.creed);
  }

  return pdf.save();
}

/** Une los documentos en un solo PDF, en el orden recibido y sin páginas añadidas. */
export async function mergePdfs(documents: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const bytes of documents) {
    const source = await PDFDocument.load(bytes);
    for (const page of await merged.copyPages(source, source.getPageIndices())) merged.addPage(page);
  }
  return merged.save();
}
