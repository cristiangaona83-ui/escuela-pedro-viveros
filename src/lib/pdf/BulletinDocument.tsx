import { Document, Page, View, Text, Image as PdfImage, Link as PdfLink, StyleSheet } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";
import type { JSONContent } from "@tiptap/core";
import { pdfStyles } from "./styles";
import { DocumentHeader } from "./DocumentHeader";
import { SITE } from "@/config/site";
import { isSafeColor, isSafeUrl, safeAlignment, safeFontSizePx, safeImageWidth, formatBulletinDate, type BulletinAlignment } from "@/lib/bulletin-content";
import { findDirectorNameBlockIndex } from "@/lib/director-name";
import type { DirectorSignature } from "@/lib/pdf/director-signature";
import { fitSignature, SIGNATURE_STANDARD } from "./signature-image";

const bulletinStyles = StyleSheet.create({
  weekLine: { fontSize: 10.5, textAlign: "center", marginTop: -14, marginBottom: 20, color: "#5c6b66" },
  h1: { fontSize: 15, fontFamily: "Helvetica-Bold", color: "#0f1e18", marginTop: 16, marginBottom: 7 },
  h2: { fontSize: 13, fontFamily: "Helvetica-Bold", color: "#1c3229", marginTop: 14, marginBottom: 6 },
  h3: { fontSize: 11.5, fontFamily: "Helvetica-Bold", color: "#274a3a", marginTop: 10, marginBottom: 4 },
  paragraph: { fontSize: 10.5, lineHeight: 1.6, color: "#1c2624", marginBottom: 8 },
  listRow: { flexDirection: "row", marginBottom: 3 },
  listBullet: { width: 16, fontSize: 10.5, color: "#274a3a" },
  listContent: { flex: 1 },
  hr: { borderTopWidth: 1, borderTopColor: "#b8d1c4", marginVertical: 12 },
  imageWrap: { alignItems: "center", marginVertical: 8 },
  // El borde va en las filas (no en el contenedor) para que una tabla larga no deje un recuadro vacío al pie de la hoja.
  table: { marginBottom: 10 },
  tableRow: { flexDirection: "row", borderLeftWidth: 1, borderColor: "#b8d1c4" },
  tableFirstRow: { borderTopWidth: 1 },
  tableCell: { flex: 1, borderColor: "#b8d1c4", borderRightWidth: 1, borderBottomWidth: 1, padding: 5 },
  tableHeaderCell: { backgroundColor: "#f0f5f3" },
  tableCellText: { fontSize: 9.5, lineHeight: 1.4, color: "#1c2624" },
  tableHeaderText: { fontFamily: "Helvetica-Bold", color: "#213c30" },
  footer: { marginTop: 32, borderTopWidth: 1, borderTopColor: "#dce8e2", paddingTop: 10 },
  footerSlogan: { fontSize: 9, textAlign: "center", fontFamily: "Helvetica-Oblique", color: "#5c6b66" },
  pageNumber: { position: "absolute", bottom: 20, left: 0, right: 0, fontSize: 8, textAlign: "center", color: "#8a938f" },
});

const HEADING_STYLE: Record<number, Style> = { 1: bulletinStyles.h1, 2: bulletinStyles.h2, 3: bulletinStyles.h3 };

export type BulletinPageSize = "carta" | "oficio";

/**
 * "LETTER" (8,5x11in) y "FOLIO" (8,5x13in) son tamaños nativos de react-pdf/
 * pdfkit -- FOLIO equivale exactamente al tamaño Oficio usado en Chile para
 * documentos administrativos, y es distinto de "LEGAL" (8,5x14in), que no
 * corresponde. Se usan los tamaños estándar en vez de dimensiones custom en
 * mm para evitar cualquier redondeo.
 */
const PAGE_SIZE: Record<BulletinPageSize, "LETTER" | "FOLIO"> = { carta: "LETTER", oficio: "FOLIO" };

/** Espacio mínimo (pt) que debe quedar libre bajo un título para que no quede solo al final de una página, separado de su contenido. */
const HEADING_MIN_PRESENCE_AHEAD = 28;

type Mark = { type: string; attrs?: Record<string, unknown> };

/**
 * `ALLOWED_FONT_SIZES` (10/11/12/14/16/18/20/24) son valores en **px** -- el
 * mismo número que el editor aplica como `font-size:${n}px` en la página web
 * (ver renderInlineHTML en lib/bulletin-content.ts). react-pdf/pdfkit, en
 * cambio, interpreta `fontSize` en **puntos**, no píxeles: usar el mismo
 * número tal cual haría que un tamaño de 20px en la web saliera como 20pt en
 * el PDF -- un ~33% más grande de lo que se ve en pantalla (1px CSS = 0,75pt,
 * la conversión estándar a 96dpi). Por eso todo tamaño de fuente elegido en
 * el editor se convierte con este factor antes de pasarlo a <Text>.
 */
const PX_TO_PT = 0.75;

function inlineStyleFor(marks: Mark[] | undefined): Style {
  const has = (type: string) => marks?.some((m) => m.type === type) ?? false;
  const bold = has("bold");
  const italic = has("italic");

  const style: Style = {};
  if (bold && italic) style.fontFamily = "Helvetica-BoldOblique";
  else if (bold) style.fontFamily = "Helvetica-Bold";
  else if (italic) style.fontFamily = "Helvetica-Oblique";

  if (has("underline")) style.textDecoration = "underline";
  else if (has("strike")) style.textDecoration = "line-through";

  const textStyleMark = marks?.find((m) => m.type === "textStyle");
  const color = textStyleMark?.attrs?.color;
  if (isSafeColor(color)) style.color = color;
  const fontSizePx = safeFontSizePx(textStyleMark?.attrs?.fontSize);
  if (fontSizePx) style.fontSize = fontSizePx * PX_TO_PT;

  const highlightMark = marks?.find((m) => m.type === "highlight");
  if (highlightMark) {
    const hl = highlightMark.attrs?.color;
    style.backgroundColor = isSafeColor(hl) ? hl : "#fef08a";
  }

  const baseSize = typeof style.fontSize === "number" ? style.fontSize : 10.5;
  if (has("subscript")) {
    style.verticalAlign = "sub";
    style.fontSize = baseSize * 0.75;
  } else if (has("superscript")) {
    style.verticalAlign = "super";
    style.fontSize = baseSize * 0.75;
  }

  return style;
}

function renderInline(nodes: JSONContent[] | undefined, keyPrefix: string) {
  if (!nodes) return null;
  return nodes.map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    if (node.type === "hardBreak") return "\n";
    if (node.type !== "text" || !node.text) return null;
    const style = inlineStyleFor(node.marks as Mark[] | undefined);
    const linkMark = (node.marks as Mark[] | undefined)?.find((m) => m.type === "link");
    const href = linkMark?.attrs?.href;
    if (isSafeUrl(href)) {
      return (
        <PdfLink key={key} src={href} style={{ color: style.color ?? "#274a3a", textDecoration: "underline", ...style }}>
          {node.text}
        </PdfLink>
      );
    }
    return (
      <Text key={key} style={style}>
        {node.text}
      </Text>
    );
  });
}

function alignStyle(align: BulletinAlignment): Style {
  return { textAlign: align };
}

function renderList(node: JSONContent, keyPrefix: string, depth: number, ordered: boolean, cellKind: CellKind) {
  const items = node.content ?? [];
  return (
    <View key={keyPrefix} style={{ marginBottom: 6, marginLeft: depth * 14 }}>
      {items.map((item, i) => (
        <View key={`${keyPrefix}-li-${i}`} style={bulletinStyles.listRow}>
          <Text style={bulletinStyles.listBullet}>{ordered ? `${i + 1}.` : "•"}</Text>
          <View style={bulletinStyles.listContent}>{renderBlocks(item.content, `${keyPrefix}-li-${i}`, depth + 1, cellKind)}</View>
        </View>
      ))}
    </View>
  );
}

function renderTable(node: JSONContent, keyPrefix: string) {
  const rows = node.content ?? [];
  const columnCount = Math.max(
    1,
    ...rows.map((row) =>
      (row.content ?? []).reduce((sum, cell) => sum + (typeof cell.attrs?.colspan === "number" ? cell.attrs.colspan : 1), 0)
    )
  );
  const occupancy: boolean[][] = rows.map(() => Array(columnCount).fill(false));

  const rowElements = rows.map((row, rIdx) => {
    let colCursor = 0;
    const spacers: React.ReactNode[] = [];
    const cells = (row.content ?? []).map((cell, cIdx) => {
      const before: React.ReactNode[] = [];
      while (colCursor < columnCount && occupancy[rIdx][colCursor]) {
        before.push(<View key={`${keyPrefix}-r${rIdx}-s${colCursor}`} style={bulletinStyles.tableCell} />);
        colCursor++;
      }
      const colspan = typeof cell.attrs?.colspan === "number" ? cell.attrs.colspan : 1;
      const rowspan = typeof cell.attrs?.rowspan === "number" ? cell.attrs.rowspan : 1;
      for (let r = rIdx; r < Math.min(rIdx + rowspan, rows.length); r++) {
        for (let c = colCursor; c < colCursor + colspan; c++) {
          if (occupancy[r]) occupancy[r][c] = true;
        }
      }
      const isHeader = cell.type === "tableHeader";
      const bg = isSafeColor(cell.attrs?.backgroundColor) ? cell.attrs.backgroundColor : undefined;
      const cellKey = `${keyPrefix}-r${rIdx}-c${cIdx}`;
      const el = (
        <View
          key={cellKey}
          style={[bulletinStyles.tableCell, { flex: colspan }, isHeader ? bulletinStyles.tableHeaderCell : null, bg ? { backgroundColor: bg } : null].filter(
            Boolean
          ) as Style[]}
        >
          {renderBlocks(cell.content, cellKey, 0, isHeader ? "header" : "body")}
        </View>
      );
      colCursor += colspan;
      return [...before, el];
    });
    while (colCursor < columnCount && occupancy[rIdx][colCursor]) {
      spacers.push(<View key={`${keyPrefix}-r${rIdx}-s${colCursor}`} style={bulletinStyles.tableCell} />);
      colCursor++;
    }
    // Una fila no se parte entre páginas, salvo que sola sea más alta que la hoja (si no, su contenido se cortaría).
    return (
      <View key={`${keyPrefix}-row-${rIdx}`} style={rIdx === 0 ? [bulletinStyles.tableRow, bulletinStyles.tableFirstRow] : bulletinStyles.tableRow} wrap={estimateHeight({ type: "table", content: [row] }) > ROW_SPLIT_MIN}>
        {cells}
        {spacers}
      </View>
    );
  });

  // Los tramos que caben en una hoja nunca se parten: pasan completos a la siguiente.
  return (
    <View key={keyPrefix} style={bulletinStyles.table} wrap={estimateHeight(node) > ROW_SPLIT_MIN}>
      {rowElements}
    </View>
  );
}

type CellKind = "header" | "body" | undefined;

/** Alto máximo (pt, estimado) de un tramo de tabla o de un apartado que se mantiene entero en la misma página. */
const KEEP_TABLE_MAX = 450;
const ROW_SPLIT_MIN = 600;
const KEEP_SECTION_MAX = 300;
/** Ancho útil aproximado de la hoja (pt). */
const CONTENT_WIDTH = 510;

function textOf(node: JSONContent): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  return (node.content ?? []).map(textOf).join("");
}

function lineCount(text: string, width: number, charWidth: number): number {
  const perLine = Math.max(1, Math.floor(width / charWidth));
  return text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
}

/** Alto aproximado (pt, por exceso) de un bloque: solo sirve para decidir qué no conviene partir entre páginas. */
function estimateHeight(node: JSONContent, width = CONTENT_WIDTH, inCell = false): number {
  const children = node.content ?? [];
  switch (node.type) {
    case "paragraph":
      if (!node.content) return 0;
      return inCell ? lineCount(textOf(node), width, 5) * 14 : lineCount(textOf(node), width, 5.5) * 17 + 8;
    case "heading":
      return lineCount(textOf(node), width, 7.5) * 19 + 22;
    case "horizontalRule":
      return 25;
    case "image":
      return 470;
    case "table": {
      const columns = Math.max(1, ...children.map((row) => (row.content ?? []).length));
      const cellWidth = width / columns - 10;
      return (
        10 +
        children.reduce(
          (sum, row) => sum + 11 + Math.max(14, ...(row.content ?? []).map((cell) => estimateHeight(cell, cellWidth, true))),
          0
        )
      );
    }
    default:
      return children.reduce((sum, child) => sum + estimateHeight(child, width, inCell), 0) + (node.type === "listItem" ? 3 : 0);
  }
}

/**
 * Una tabla más alta que una hoja se divide en tramos que sí caben, cada uno con
 * la fila de encabezado repetida: así no quedan filas cortadas ni recuadros
 * vacíos al pie de la página.
 */
function splitTable(node: JSONContent): JSONContent[] {
  if (node.type !== "table" || estimateHeight(node) <= KEEP_TABLE_MAX) return [node];
  const rows = node.content ?? [];
  const firstBody = rows.findIndex((row) => !(row.content ?? []).every((c) => c.type === "tableHeader"));
  const header = rows.slice(0, Math.max(0, firstBody));
  const parts: JSONContent[] = [];
  let chunk: JSONContent[] = [];
  for (const row of rows.slice(header.length)) {
    if (chunk.length > 0 && estimateHeight({ ...node, content: [...header, ...chunk, row] }) > KEEP_TABLE_MAX) {
      parts.push({ ...node, content: [...header, ...chunk] });
      chunk = [];
    }
    chunk.push(row);
  }
  parts.push({ ...node, content: [...header, ...chunk] });
  return parts;
}

function totalHeight(nodes: JSONContent[]): number {
  return nodes.reduce((sum, node) => sum + estimateHeight(node), 0);
}

/**
 * Cuerpo del informativo por apartados (cada título con lo que le sigue): un
 * apartado corto pasa completo a la página siguiente en vez de partirse, y en
 * uno largo el título nunca queda solo, separado de su primer párrafo o tabla.
 */
function renderSections(blocks: JSONContent[], keyPrefix: string) {
  const isBreak = (n: JSONContent) => n.type === "heading" || n.type === "horizontalRule";
  const isFiller = (n: JSONContent) => n.type === "heading" || (n.type === "paragraph" && !n.content);
  const sections: JSONContent[][] = [];
  for (const block of blocks.flatMap(splitTable)) {
    const current = sections[sections.length - 1];
    if (!current || (isBreak(block) && !current.every(isFiller))) sections.push([block]);
    else current.push(block);
  }

  return sections.map((section, i) => {
    const key = `${keyPrefix}-${i}`;
    const firstBody = section.findIndex((n) => !isFiller(n));
    const hasHeading = section.some((n) => n.type === "heading");
    if (!hasHeading) return <View key={key}>{renderBlocks(section, key)}</View>;
    if (totalHeight(section) <= KEEP_SECTION_MAX) {
      return (
        <View key={key} wrap={false}>
          {renderBlocks(section, key)}
        </View>
      );
    }
    const lead = section.slice(0, firstBody < 0 ? section.length : firstBody + 1);
    if (totalHeight(lead) > ROW_SPLIT_MIN) return <View key={key}>{renderBlocks(section, key)}</View>;
    return (
      <View key={key}>
        <View wrap={false}>{renderBlocks(lead, `${key}-lead`)}</View>
        {renderBlocks(section.slice(lead.length), `${key}-rest`)}
      </View>
    );
  });
}

function renderBlocks(nodes: JSONContent[] | undefined, keyPrefix = "b", depth = 0, cellKind: CellKind = undefined) {
  if (!nodes) return null;
  return nodes.map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    switch (node.type) {
      case "heading": {
        const level = [1, 2, 3].includes(node.attrs?.level) ? (node.attrs!.level as number) : 2;
        const align = safeAlignment(node.attrs?.textAlign);
        return (
          <Text key={key} style={[HEADING_STYLE[level], alignStyle(align)]} minPresenceAhead={HEADING_MIN_PRESENCE_AHEAD}>
            {renderInline(node.content, key)}
          </Text>
        );
      }
      case "paragraph": {
        if (!node.content) return null;
        const align = safeAlignment(node.attrs?.textAlign);
        const baseStyle = cellKind ? bulletinStyles.tableCellText : bulletinStyles.paragraph;
        const style: Style[] = [baseStyle, alignStyle(align)];
        if (cellKind === "header") style.push(bulletinStyles.tableHeaderText);
        return (
          <Text key={key} style={style}>
            {renderInline(node.content, key)}
          </Text>
        );
      }
      case "bulletList":
        return renderList(node, key, depth, false, cellKind);
      case "orderedList":
        return renderList(node, key, depth, true, cellKind);
      case "table":
        return renderTable(node, key);
      case "horizontalRule":
        return <View key={key} style={bulletinStyles.hr} />;
      case "image": {
        // Solo data URI PNG/JPEG: las rutas que generan el PDF ya descargaron y
        // embebieron cada imagen (ver inlineBulletinImages) -- react-pdf no
        // soporta WEBP y nunca debe depender de descargar nada al renderizar.
        const src = node.attrs?.src;
        if (typeof src !== "string" || !/^data:image\/(png|jpeg);base64,/.test(src)) return null;
        return (
          <View key={key} style={bulletinStyles.imageWrap} wrap={false}>
            <PdfImage src={src} style={{ width: `${safeImageWidth(node.attrs?.width)}%`, maxHeight: 460, objectFit: "contain" }} />
          </View>
        );
      }
      default:
        return null;
    }
  });
}

const STAMP_SIZE = SIGNATURE_STANDARD.stamp;

/** react-pdf solo soporta PNG y JPEG -- una firma/timbre WEBP se omite en vez de romper el PDF. */
function isPdfImageDataUri(value: string | null | undefined): value is string {
  return typeof value === "string" && /^data:image\/(png|jpeg);base64,/.test(value);
}

const FLEX_ALIGN: Record<BulletinAlignment, "flex-start" | "center" | "flex-end"> = {
  left: "flex-start",
  justify: "flex-start",
  center: "center",
  right: "flex-end",
};

function SignatureImages({ signature, align }: { signature: DirectorSignature; align: BulletinAlignment }) {
  const stamp = isPdfImageDataUri(signature.stampDataUri) ? signature.stampDataUri : null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", columnGap: SIGNATURE_STANDARD.gap, alignSelf: FLEX_ALIGN[align], marginTop: 10, marginBottom: 2 }} wrap={false}>
      <PdfImage
        src={signature.signatureDataUri}
        style={{ ...fitSignature(signature.signatureDataUri, SIGNATURE_STANDARD.maxWidth, SIGNATURE_STANDARD.maxHeight), objectFit: "contain" }}
      />
      {stamp && <PdfImage src={stamp} style={{ width: STAMP_SIZE, height: STAMP_SIZE, objectFit: "contain" }} />}
    </View>
  );
}

export function BulletinDocument({
  number,
  title,
  weekLabel,
  publishDate,
  content,
  pageSize = "carta",
  signature,
}: {
  number: number;
  title: string;
  weekLabel: string;
  publishDate: string;
  content: JSONContent;
  pageSize?: BulletinPageSize;
  signature?: DirectorSignature | null;
}) {
  const blocks = content?.content ?? [];
  const activeSignature = signature && isPdfImageDataUri(signature.signatureDataUri) ? signature : null;
  const anchorIndex = activeSignature ? findDirectorNameBlockIndex(blocks, activeSignature.directorName) : -1;
  const anchorAlign = anchorIndex >= 0 ? safeAlignment(blocks[anchorIndex].attrs?.textAlign) : "center";
  // Donde empieza el cierre: el nombre del Director o, si no aparece, el último párrafo.
  const closingStart = activeSignature && anchorIndex >= 0 ? anchorIndex : Math.max(0, blocks.length - 1);
  // La despedida (el párrafo anterior al nombre) acompaña a la firma.
  const leadStart = activeSignature && anchorIndex > 0 && blocks[anchorIndex - 1].type === "paragraph" ? anchorIndex - 1 : closingStart;

  return (
    <Document title={`Informativo Semanal N.º ${number} - ${title}`}>
      <Page size={PAGE_SIZE[pageSize]} style={pdfStyles.page} wrap>
        <DocumentHeader dateLabel={`San Antonio, ${formatBulletinDate(publishDate)}`} />
        <Text style={pdfStyles.title}>INFORMATIVO SEMANAL N.º {number}</Text>
        <Text style={bulletinStyles.weekLine}>{weekLabel}</Text>

        <View>
          {renderSections(blocks.slice(0, leadStart), "b")}
          <View wrap={totalHeight(blocks.slice(leadStart)) > KEEP_SECTION_MAX}>
            {renderBlocks(blocks.slice(leadStart, closingStart), "lead")}
            {activeSignature && anchorIndex >= 0 ? (
              <>
                <SignatureImages signature={activeSignature} align={anchorAlign} />
                {renderBlocks(blocks.slice(closingStart), "closing")}
              </>
            ) : (
              <>
                {renderBlocks(blocks.slice(closingStart), "closing")}
                {activeSignature && (
                  <View style={{ alignItems: "center", marginTop: 20 }} wrap={false}>
                    <SignatureImages signature={activeSignature} align="center" />
                    <Text style={{ fontSize: 10.5, fontFamily: "Helvetica-Bold", color: "#1c2624" }}>{activeSignature.directorName}</Text>
                    <Text style={{ fontSize: 9.5, color: "#5c6b66" }}>{activeSignature.directorTitle}</Text>
                  </View>
                )}
              </>
            )}
            <View style={bulletinStyles.footer}>
              <Text style={bulletinStyles.footerSlogan}>{SITE.slogan}</Text>
            </View>
          </View>
        </View>

        <Text
          style={bulletinStyles.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
        />
      </Page>
    </Document>
  );
}
