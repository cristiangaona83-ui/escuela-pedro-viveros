import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Document, Page, View, Text, Image, Svg, Path } from "@react-pdf/renderer";
import { formatRun } from "@/lib/utils";
import { fitSignature, SIGNATURE_STANDARD } from "./signature-image";

/**
 * Licencia de Enseñanza Básica (8° Básico), hoja completa lista para imprimir
 * en papel blanco: orla, escudo, datos del establecimiento y del estudiante.
 */

export type LicensePaper = "carta" | "oficio";

/** Tamaños en puntos, apaisados. Oficio = 216 x 330 mm. */
export const PAPER_SIZE: Record<LicensePaper, [number, number]> = {
  carta: [792, 612],
  oficio: [935.43, 612.28],
};

export interface LicenseSchool {
  name: string;
  rbd: string;
  region: string;
  province: string;
  commune: string;
  director: string;
}

export interface LicenseStudent {
  studentName: string;
  studentRun: string;
}

export interface LicenseCommonProps {
  school: LicenseSchool;
  /** Año escolar. */
  year: number;
  /** Fecha de emisión "YYYY-MM-DD". */
  issueDate: string;
  paper: LicensePaper;
  /** Solo si se pide incluir la firma digital; si no, la línea queda en blanco para firmar a mano. */
  signatureDataUri?: string | null;
  stampDataUri?: string | null;
}

const BLUE = "#1795c9";
const INK = "#111111";
export const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** En la licencia la firma y el timbre van un poco más pequeños que el tamaño estándar. */
const SIGNATURE_SCALE = 0.85;
const SIGNATURE_WIDTH = SIGNATURE_STANDARD.maxWidth * SIGNATURE_SCALE;
const SIGNATURE_HEIGHT = SIGNATURE_STANDARD.maxHeight * SIGNATURE_SCALE;
const STAMP_SIZE = SIGNATURE_STANDARD.stamp * SIGNATURE_SCALE;
/** Margen de la hoja hasta la orla (las impresoras no llegan al borde) y ancho de la orla. */
const MARGIN = 24;
const BAND = 28;
/** Proporción (ancho / alto) del archivo del escudo. */
export const CREST_RATIO = 900 / 638;
const CREST_WIDTH = 138;
const CREST_HEIGHT = CREST_WIDTH / CREST_RATIO;
const TOP_GAP = CREST_WIDTH + 34;

/** Escudo de Chile, el mismo en todas las licencias y diplomas. */
export function getCrestDataUri(): string | null {
  try {
    const path = join(process.cwd(), "public", "images", "escudo-chile-diploma.png");
    return `data:image/png;base64,${readFileSync(path).toString("base64")}`;
  } catch {
    return null;
  }
}

type Side = "top" | "bottom" | "left" | "right";

/** Dibuja la orla: un motivo repetido a lo largo de cada lado, con el hueco del escudo arriba. */
function Frame({ width, height }: { width: number; height: number }) {
  const x0 = MARGIN;
  const y0 = MARGIN;
  const x1 = width - MARGIN;
  const y1 = height - MARGIN;
  const gapStart = (width - TOP_GAP) / 2;
  const gapEnd = gapStart + TOP_GAP;

  const fills: string[] = [];
  const strokes: string[] = [];
  const n = (value: number) => value.toFixed(2);

  /** (u a lo largo del lado, v desde el borde exterior hacia adentro) -> coordenadas de la hoja. */
  function point(side: Side, start: number, u: number, v: number): string {
    if (side === "top") return `${n(start + u)} ${n(y0 + v)}`;
    if (side === "bottom") return `${n(start + u)} ${n(y1 - v)}`;
    if (side === "left") return `${n(x0 + v)} ${n(start + u)}`;
    return `${n(x1 - v)} ${n(start + u)}`;
  }

  function motifs(side: Side, from: number, to: number) {
    const count = Math.max(1, Math.round((to - from) / 22));
    const w = (to - from) / count;
    const k = w / 22;
    for (let i = 0; i < count; i++) {
      const at = from + i * w;
      const p = (u: number, v: number) => point(side, at, u * k, v);
      // Hoja central apuntando hacia afuera.
      fills.push(`M ${p(11, 5)} C ${p(16.5, 9)} ${p(15.5, 15)} ${p(11, 18)} C ${p(6.5, 15)} ${p(5.5, 9)} ${p(11, 5)} Z`);
      // Roleos a cada lado de la hoja.
      strokes.push(`M ${p(10, 21)} C ${p(1, 21)} ${p(0.5, 7)} ${p(6, 7)} C ${p(9, 7)} ${p(8.5, 12)} ${p(5.5, 11.5)}`);
      strokes.push(`M ${p(12, 21)} C ${p(21, 21)} ${p(21.5, 7)} ${p(16, 7)} C ${p(13, 7)} ${p(13.5, 12)} ${p(16.5, 11.5)}`);
      // Festón interior y punto de unión.
      strokes.push(`M ${p(0, 25)} C ${p(5, 18.5)} ${p(17, 18.5)} ${p(22, 25)}`);
      fills.push(`M ${p(0, 2.5)} L ${p(2.6, 5.5)} L ${p(0, 8.5)} L ${p(-2.6, 5.5)} Z`);
      fills.push(`M ${p(11, 20.5)} L ${p(13, 23)} L ${p(11, 25.5)} L ${p(9, 23)} Z`);
    }
  }

  motifs("top", x0 + BAND, gapStart);
  motifs("top", gapEnd, x1 - BAND);
  motifs("bottom", x0 + BAND, x1 - BAND);
  motifs("left", y0 + BAND, y1 - BAND);
  motifs("right", y0 + BAND, y1 - BAND);

  // Rosetas de las esquinas.
  for (const [cx, cy] of [
    [x0 + BAND / 2, y0 + BAND / 2],
    [x1 - BAND / 2, y0 + BAND / 2],
    [x0 + BAND / 2, y1 - BAND / 2],
    [x1 - BAND / 2, y1 - BAND / 2],
  ]) {
    for (const [dx, dy] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      fills.push(
        `M ${n(cx)} ${n(cy)} C ${n(cx + dx * 2)} ${n(cy + dy * 9)} ${n(cx + dx * 9)} ${n(cy + dy * 12)} ${n(cx + dx * 11)} ${n(cy + dy * 11)} C ${n(cx + dx * 12)} ${n(cy + dy * 9)} ${n(cx + dx * 9)} ${n(cy + dy * 2)} ${n(cx)} ${n(cy)} Z`
      );
    }
    strokes.push(
      `M ${n(cx)} ${n(cy - 12)} L ${n(cx + 4)} ${n(cy - 6)} M ${n(cx)} ${n(cy - 12)} L ${n(cx - 4)} ${n(cy - 6)} M ${n(cx)} ${n(cy + 12)} L ${n(cx + 4)} ${n(cy + 6)} M ${n(cx)} ${n(cy + 12)} L ${n(cx - 4)} ${n(cy + 6)}`
    );
  }

  /** Marco rectangular a `inset` puntos hacia adentro; arriba se interrumpe en el hueco del escudo. */
  function outline(inset: number) {
    return `M ${n(gapStart)} ${n(y0 + inset)} L ${n(x0 + inset)} ${n(y0 + inset)} L ${n(x0 + inset)} ${n(y1 - inset)} L ${n(x1 - inset)} ${n(y1 - inset)} L ${n(x1 - inset)} ${n(y0 + inset)} L ${n(gapEnd)} ${n(y0 + inset)}`;
  }
  const ends = `M ${n(gapStart)} ${n(y0)} L ${n(gapStart)} ${n(y0 + BAND + 3)} M ${n(gapEnd)} ${n(y0)} L ${n(gapEnd)} ${n(y0 + BAND + 3)}`;

  // Un punto menos de alto que la hoja: si el dibujo la iguala, react-pdf lo manda a una hoja aparte.
  return (
    <Svg width={width} height={height - 1} viewBox={`0 0 ${width} ${height - 1}`} style={{ position: "absolute", top: 0, left: 0 }}>
      <Path d={outline(0)} stroke={BLUE} strokeWidth={1.6} fill="none" />
      <Path d={outline(BAND)} stroke={BLUE} strokeWidth={1.2} fill="none" />
      <Path d={outline(BAND + 3)} stroke={BLUE} strokeWidth={0.6} fill="none" />
      <Path d={ends} stroke={BLUE} strokeWidth={1} fill="none" />
      <Path d={strokes.join(" ")} stroke={BLUE} strokeWidth={1.1} fill="none" />
      <Path d={fills.join(" ")} fill={BLUE} />
    </Svg>
  );
}

/** Espacio punteado de un formulario, con el dato ya escrito encima. */
function Blank({ children, style, size }: { children: string; style?: object; size: number }) {
  return (
    <View style={{ borderBottomWidth: 0.9, borderBottomColor: INK, borderBottomStyle: "dotted", paddingHorizontal: 4, ...style }}>
      {/* Sin cortar palabras con guion: un nombre propio nunca se divide. */}
      <Text hyphenationCallback={(word) => [word]} style={{ fontFamily: "Times-Bold", fontSize: size, textAlign: "center", lineHeight: 1.2 }}>
        {children || " "}
      </Text>
    </View>
  );
}

/** La hoja de un estudiante -- la misma para la impresión individual y la de todo el curso. */
export function LicenciaBasicaPage({
  studentName,
  studentRun,
  school,
  year,
  issueDate,
  paper,
  signatureDataUri,
  stampDataUri,
}: LicenseStudent & LicenseCommonProps) {
  const [width, height] = PAPER_SIZE[paper];
  /** En carta la hoja es más angosta: la letra se reduce en proporción. */
  const k = paper === "oficio" ? 1 : 0.9;
  const crest = getCrestDataUri();
  const [issueYear, issueMonth, issueDay] = issueDate.split("-").map(Number);
  const side = MARGIN + BAND + (paper === "oficio" ? 52 : 30);
  const name = studentName.toLocaleUpperCase("es-CL");
  // Un nombre largo se achica lo necesario para quedar en una sola línea (≈0,68 de ancho por mayúscula).
  const nameSpace = width - side * 2 - 140 * k;
  const nameSize = Math.min(16 * k, nameSpace / (name.length * 0.68));
  const body = 16.5 * k;
  const columnWidth = 220 * k;

  const placeRows: [string, string][] = [
    ["REGIÓN", school.region],
    ["PROVINCIA", school.province],
    ["COMUNA", school.commune],
    ["R. B. D. Nº", school.rbd],
    ["AÑO ESCOLAR", String(year)],
  ];

  return (
    <Page size={PAPER_SIZE[paper]} style={{ fontFamily: "Times-Roman", color: INK }}>
      <Frame width={width} height={height} />

      {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
      {crest && <Image src={crest} style={{ position: "absolute", top: MARGIN - 4, left: (width - CREST_WIDTH) / 2, width: CREST_WIDTH, height: CREST_HEIGHT }} />}

      <View style={{ position: "absolute", top: MARGIN + BAND + 24, left: side - 10, width: columnWidth, alignItems: "center" }}>
        <Text style={{ fontSize: 14.5 * k, fontFamily: "Times-Bold" }}>REPÚBLICA DE CHILE</Text>
        <Text style={{ fontSize: 11.5 * k, marginTop: 1 }}>MINISTERIO DE EDUCACIÓN</Text>
        <Text style={{ fontSize: 9.5 * k, marginTop: 1 }}>DIVISIÓN DE EDUCACIÓN GENERAL</Text>
        <Text style={{ fontSize: 9.5 * k, marginTop: 1 }}>SECRETARÍA REGIONAL MINISTERIAL</Text>
        <Text style={{ fontSize: 9.5 * k, marginTop: 1 }}>DE EDUCACIÓN</Text>
      </View>

      <View style={{ position: "absolute", top: MARGIN + CREST_HEIGHT + 2, left: 0, width, alignItems: "center" }}>
        <Text style={{ fontSize: 13.5 * k, fontFamily: "Times-Bold" }}>REPÚBLICA DE CHILE</Text>
        <Text style={{ fontSize: 13.5 * k, fontFamily: "Times-Bold", marginTop: 1 }}>MINISTERIO DE EDUCACIÓN</Text>
      </View>

      <View style={{ position: "absolute", top: MARGIN + BAND + 20, right: side - 12, width: columnWidth }}>
        {placeRows.map(([label, value]) => (
          <View key={label} style={{ flexDirection: "row", alignItems: "flex-end", marginBottom: 2 }}>
            <Text style={{ fontSize: 10 * k, width: 78 * k, paddingBottom: 1 }}>{label}</Text>
            <Text style={{ fontSize: 10 * k, width: 8, paddingBottom: 1 }}>:</Text>
            <Blank size={10.5 * k} style={{ flex: 1 }}>
              {value}
            </Blank>
          </View>
        ))}
      </View>

      <View style={{ position: "absolute", top: 172, left: side, width: width - side * 2 }}>
        <Text style={{ fontSize: 31 * k, fontFamily: "Times-Bold", textAlign: "center" }}>LICENCIA DE ENSEÑANZA BÁSICA</Text>

        <Blank size={17 * k} style={{ marginTop: 28 }}>
          {school.name.toLocaleUpperCase("es-CL")}
        </Blank>
        <Text style={{ fontSize: 10.5 * k, textAlign: "center", marginTop: 2 }}>(Nombre Completo del Establecimiento Educacional)</Text>

        <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 18 }}>
          <Text style={{ fontSize: body, paddingBottom: 1 }}>Certifica que Don(ña) </Text>
          <Blank size={nameSize} style={{ flex: 1, marginLeft: 4 }}>
            {name}
          </Blank>
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 14 }}>
          <Text style={{ fontSize: body, paddingBottom: 1 }}>R.U.N.: </Text>
          <Blank size={16 * k} style={{ flex: 1, marginLeft: 4 }}>
            {formatRun(studentRun)}
          </Blank>
        </View>

        <Text hyphenationCallback={(word) => [word]} style={{ fontSize: body, lineHeight: 1.65, textAlign: "justify", marginTop: 14 }}>
          ha aprobado todos los cursos correspondientes a la Enseñanza Básica, dando cumplimiento a la obligatoriedad escolar de este nivel
          educativo, conforme a lo dispuesto en el artículo 19, N.º 10, de la Constitución Política de la República de Chile.
        </Text>
      </View>

      <View style={{ position: "absolute", right: side, bottom: MARGIN + BAND + 52, width: 330 * k, alignItems: "center" }}>
        <View style={{ height: 62, flexDirection: "row", alignItems: "flex-end", justifyContent: "center", columnGap: SIGNATURE_STANDARD.gap }}>
          {signatureDataUri && (
            // eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML
            <Image src={signatureDataUri} style={{ ...fitSignature(signatureDataUri, SIGNATURE_WIDTH, SIGNATURE_HEIGHT), objectFit: "contain" }} />
          )}
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
          {signatureDataUri && stampDataUri && <Image src={stampDataUri} style={{ width: STAMP_SIZE, height: STAMP_SIZE, objectFit: "contain" }} />}
        </View>
        <Blank size={12.5 * k} style={{ width: "100%" }}>
          {school.director}
        </Blank>
        <Text style={{ fontSize: 13.5 * k, marginTop: 2 }}>Nombre, Firma y Timbre Director(a)</Text>
      </View>

      <View style={{ position: "absolute", left: side + 20, right: side + 20, bottom: MARGIN + BAND + 18, flexDirection: "row", alignItems: "flex-end" }}>
        <Blank size={14 * k} style={{ flex: 2.6 }}>
          {school.commune}
        </Blank>
        <Text style={{ fontSize: body, marginHorizontal: 6 }}>,</Text>
        <Blank size={14 * k} style={{ flex: 0.5 }}>
          {String(issueDay)}
        </Blank>
        <Text style={{ fontSize: body, marginHorizontal: 8 }}>de</Text>
        <Blank size={14 * k} style={{ flex: 2.4 }}>
          {MONTHS[issueMonth - 1]}
        </Blank>
        <Text style={{ fontSize: body, marginHorizontal: 8 }}>de</Text>
        <Blank size={14 * k} style={{ flex: 0.9 }}>
          {String(issueYear)}
        </Blank>
      </View>
    </Page>
  );
}

export function LicenciaBasicaDocument({ students, ...common }: LicenseCommonProps & { students: LicenseStudent[] }) {
  return (
    <Document title={`Licencia de Enseñanza Básica ${common.year}`}>
      {students.map((s, i) => (
        <LicenciaBasicaPage key={`${s.studentRun}-${i}`} {...s} {...common} />
      ))}
    </Document>
  );
}
