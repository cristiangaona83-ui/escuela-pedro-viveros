import { View, Text, Image } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { getLogoDataUri } from "./DocumentHeader";
import { SITE } from "@/config/site";
import { formatDate } from "@/lib/utils";
import { DEFAULT_GRADING_CONFIG, roundGrade } from "@/config/grading";
import { gradeToWords } from "./academic-certificate-wording";
import type { InstitutionalProfile } from "@/services/school-config";
import { fitSignature, SIGNATURE_STANDARD } from "./signature-image";

/** Una nota parcial de una asignatura, con el período en que se aplicó. */
export interface PartialGrade {
  score: number;
  periodName: string;
  periodOrder: number;
}

/** Promedio de una asignatura en un período. */
export interface PeriodAverage {
  order: number;
  name: string;
  average: number | null;
}

export interface SubjectAverageRow {
  subjectName: string;
  average: number | null;
  periodAverages?: PeriodAverage[];
  /** Notas parciales que forman el promedio, en orden de aplicación. */
  grades?: PartialGrade[];
  /** true si las evaluaciones de la asignatura no pesan todas lo mismo (el promedio no es simple). */
  weighted?: boolean;
}

const formatScore = (value: number) => value.toFixed(1).replace(".", ",");

/** Espacio fijo + espacio normal: la línea solo se corta entre notas y no aparece un guion al final. */
const NOTE_SEPARATOR = "\u00a0 ";

/** "Primer Semestre" -> "1° Sem.": rótulo corto para agrupar las notas cuando hay más de un período. */
function shortPeriodLabel(name: string, order: number): string {
  if (/semestre/i.test(name)) return `${order}° Sem.`;
  if (/trimestre/i.test(name)) return `${order}° Trim.`;
  return name || `Período ${order}`;
}

/** Notas parciales de una fila: en una línea, o una línea por período si hay más de uno. */
function partialGradesText(grades: PartialGrade[] | undefined): string {
  if (!grades || grades.length === 0) return "—";
  const periods = [...new Set(grades.map((g) => g.periodOrder))].sort((a, b) => a - b);
  if (periods.length === 1) return grades.map((g) => formatScore(g.score)).join(NOTE_SEPARATOR);
  return periods
    .map((order) => {
      const inPeriod = grades.filter((g) => g.periodOrder === order);
      return `${shortPeriodLabel(inPeriod[0].periodName, order)}: ${inPeriod.map((g) => formatScore(g.score)).join(NOTE_SEPARATOR)}`;
    })
    .join("\n");
}

/** Una asignatura vinculada a otra (ej. un Taller vinculado a Lenguaje, ver
 * 0053_subjects_linked_subject.sql) -- su nota NO es una fila más de
 * `SubjectAverageRow`: ya fue absorbida en el promedio de `linkedToName`
 * (ver buildSubjectReport en services/report-data.ts). Se reporta aparte
 * solo para el apartado "Talleres complementarios" del certificado. */
export interface LinkedSubjectRow {
  subjectName: string;
  average: number | null;
  linkedToName: string;
}

/**
 * Piezas compartidas por los tres certificados académicos oficiales
 * (Anual, Semestral, Cierre de Año Escolar) -- mismo encabezado
 * institucional, misma tabla de calificaciones y mismo pie de firma en
 * los tres, para no repetir la maquetación tres veces. El párrafo de
 * cuerpo y la sección de situación/observaciones, que sí difieren entre
 * documentos, se arman en cada archivo de certificado por separado.
 *
 * Los datos institucionales (nombre, RBD, RECOFI, decretos, Director) se
 * reciben como prop `profile` (ver getInstitutionalProfile()) en vez de
 * importarse de SITE directamente -- así son editables desde
 * Administración → Configuración institucional sin tocar código.
 */

/** Alto de la zona reservada para la firma del Director sobre "Director" -- ver comentario en CertificateSignatureFooter. */
const SIGNATURE_MARK_HEIGHT = 64;

const STAMP_SIZE = SIGNATURE_STANDARD.stamp;
const SIGNATURE_ROW_GAP = SIGNATURE_STANDARD.gap;

/** Ancho de la línea bajo la firma en cada variante -- ancho fijo (no "100%") a propósito, ver comentario de más abajo. */
const NO_STAMP_LINE_WIDTH = pdfStyles.directorSignatureImage.width as number;
const WITH_STAMP_LINE_WIDTH = SIGNATURE_STANDARD.maxWidth + SIGNATURE_ROW_GAP + STAMP_SIZE;

/**
 * Firma del Director + timbre institucional, uno al lado del otro (firma a
 * la izquierda, timbre a la derecha -- nunca debajo). Componente central:
 * se usa en todos los documentos que hoy muestran la firma del Director
 * (CertificateSignatureFooter más abajo, CertificateAlumnoRegular.tsx y
 * SeguroEscolarInstitutionalDocument.tsx), así que agregar el timbre acá
 * se propaga a todos ellos sin tocarlos uno por uno.
 *
 * Reglas de "nunca romper el documento":
 *  - Siempre hay línea (con firma, sin firma, con o sin timbre) -- mismo
 *    `pdfStyles.signatureLine`, igual que el bloque del Profesor(a) Jefe.
 *  - El ancho de la línea SIEMPRE se pasa como número fijo (nunca
 *    `width: "100%"`): este componente se usa dentro de contenedores con
 *    `alignItems: "center"` (no "stretch") en CertificateAlumnoRegular.tsx y
 *    SeguroEscolarInstitutionalDocument.tsx, y ahí una vista sin ancho propio
 *    se autoajusta a su contenido en vez de heredar el ancho del padre -- un
 *    hijo con `width: "100%"` resuelve contra un ancho todavía indefinido y
 *    termina invisible (ancho 0, bug real que tenían ambos documentos). Por
 *    defecto usa `NO_STAMP_LINE_WIDTH` / `WITH_STAMP_LINE_WIDTH` (el ancho
 *    de la firma/timbre); `lineStyle.width` permite pasar otro número --
 *    CertificateSignatureFooter pasa `pdfStyles.signatureBlock.width` para
 *    que combine con el ancho real del bloque del Profesor(a) Jefe al lado.
 *  - Con firma y timbre: fila horizontal, timbre con `objectFit: "contain"`
 *    (no se deforma, mantiene proporción) en una caja fija -- nunca tapa la
 *    firma ni el texto de abajo (nombre/cargo, fuera de esta función).
 *  - El timbre NUNCA se muestra sin firma (evita un timbre "flotante" sin
 *    firma real sobre él, que no es un diseño válido).
 */
export function DirectorSignatureImage({
  directorSignatureDataUri,
  stampDataUri,
  lineStyle,
}: {
  directorSignatureDataUri?: string | null;
  stampDataUri?: string | null;
  /** Override puntual de la línea -- CertificateSignatureFooter pasa marginTop:0 y width:pdfStyles.signatureBlock.width. */
  lineStyle?: { marginTop?: number; width?: number };
}) {
  if (!directorSignatureDataUri) {
    return <View style={{ ...pdfStyles.signatureLine, width: NO_STAMP_LINE_WIDTH, ...lineStyle }} />;
  }
  if (!stampDataUri) {
    return (
      <View style={{ alignItems: "center" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
        <Image src={directorSignatureDataUri} style={signatureStyle(directorSignatureDataUri)} />
        <View style={{ ...pdfStyles.signatureLine, marginTop: 4, width: NO_STAMP_LINE_WIDTH, ...lineStyle }} />
      </View>
    );
  }
  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", columnGap: SIGNATURE_ROW_GAP }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
        <Image src={directorSignatureDataUri} style={signatureStyle(directorSignatureDataUri)} />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML */}
        <Image src={stampDataUri} style={{ width: STAMP_SIZE, height: STAMP_SIZE, objectFit: "contain" }} />
      </View>
      <View style={{ ...pdfStyles.signatureLine, marginTop: 4, width: WITH_STAMP_LINE_WIDTH, ...lineStyle }} />
    </View>
  );
}

function signatureStyle(dataUri: string) {
  return { ...fitSignature(dataUri, SIGNATURE_STANDARD.maxWidth, SIGNATURE_STANDARD.maxHeight), objectFit: "contain" as const };
}

/** Párrafo compacto (interlineado y margen reducidos) para que los tres certificados quepan en una sola página A4. */
export const compactParagraph = [pdfStyles.paragraph, { lineHeight: 1.3, marginBottom: 5 }];
export const compactHeading = [pdfStyles.bold, { fontSize: 10.5, marginBottom: 3 }];

export function CertificateInstitutionalHeader({ title, year, profile }: { title: string; year: number; profile: InstitutionalProfile }) {
  const logoDataUri = getLogoDataUri();
  const info = profile.officialRecognition;

  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {logoDataUri ? (
          // eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer, no es <img> HTML
          <Image src={logoDataUri} style={{ width: 52, height: 52, borderRadius: 8 }} />
        ) : (
          <View style={[pdfStyles.logoBox, { width: 52, height: 52 }]}>
            <Text style={pdfStyles.logoText}>PV</Text>
          </View>
        )}
        <View>
          <Text style={{ fontSize: 11, fontFamily: "Helvetica-Bold", color: "#213c30" }}>{profile.name.toUpperCase()}</Text>
          <Text style={{ fontSize: 8, color: "#5c6b66", marginTop: 2 }}>
            <Text style={pdfStyles.bold}>Región: </Text>
            {info.region}
          </Text>
          <Text style={{ fontSize: 8, color: "#5c6b66", marginTop: 0.5 }}>
            <Text style={pdfStyles.bold}>Provincia: </Text>
            {info.province}
          </Text>
          <Text style={{ fontSize: 8, color: "#5c6b66", marginTop: 0.5 }}>
            <Text style={pdfStyles.bold}>Comuna: </Text>
            {info.commune}
          </Text>
          <Text style={{ fontSize: 8, color: "#5c6b66", marginTop: 0.5 }}>
            <Text style={pdfStyles.bold}>RBD: </Text>
            {profile.rbd}
          </Text>
          <Text style={{ fontSize: 8, color: "#5c6b66", marginTop: 0.5 }}>
            <Text style={pdfStyles.bold}>Resolución RECOFI </Text>
            {info.recofi}
          </Text>
          <Text style={{ fontSize: 8, color: "#5c6b66", marginTop: 0.5 }}>
            <Text style={pdfStyles.bold}>Año Escolar: </Text>
            {year}
          </Text>
        </View>
      </View>

      <Text style={[pdfStyles.title, { fontSize: 14.5, marginTop: 8, marginBottom: 8 }]}>{title}</Text>
      <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold", textAlign: "center", marginTop: -6, marginBottom: 8, color: "#325a38" }}>
        ENSEÑANZA BÁSICA
      </Text>
    </View>
  );
}

/**
 * Tabla de asignaturas + Promedio General/Porcentaje de Asistencia -- una
 * sola tabla (un solo recuadro), como en el certificado oficial de
 * referencia: el promedio y la asistencia van al final de la MISMA tabla,
 * no en un cuadro aparte, separados de las asignaturas solo por un borde
 * superior más marcado. El encabezado "Calificación" y los valores debajo
 * (notas, promedio, asistencia) van todos centrados -- misma alineación en
 * encabezado y valores, para que toda la columna quede justo debajo del
 * título, al medio.
 */
export function GradesWordsTable({
  rows,
  summaryRows,
  showWords,
  scoreColumnLabel = "Calificación final",
  showPartials = true,
}: {
  rows: SubjectAverageRow[];
  /** Filas de resumen (Promedio General, Porcentaje de Asistencia) al final de la misma tabla. */
  summaryRows?: { label: string; value: string; words?: string }[];
  showWords: boolean;
  scoreColumnLabel?: string;
  /** Columna con todas las notas parciales de cada asignatura. */
  showPartials?: boolean;
}) {
  const cellPad = { padding: 3, fontSize: 8 };
  const scoreFlex = showWords ? 0.55 : 0.4;
  // Con la columna de notas parciales, asignatura y "en palabras" ceden espacio.
  const subjectFlex = showPartials ? 0.85 : 1;
  const wordsFlex = showPartials ? 0.6 : 0.75;
  const partialsFlex = showWords ? 1.1 : 1.4;
  const weighted = showPartials && rows.some((r) => r.weighted);
  // Filas algo más bajas cuando llevan notas parciales, para que el certificado siga cabiendo en una hoja.
  const rowPad = showPartials ? { ...cellPad, paddingVertical: 1.5 } : cellPad;
  return (
    <View>
    <View style={[pdfStyles.table, { marginTop: 8 }]}>
      <View style={pdfStyles.tableRowHeader}>
        <Text style={[pdfStyles.th, cellPad, { flex: subjectFlex }]}>Asignatura o Actividad de Aprendizaje</Text>
        {showPartials && <Text style={[pdfStyles.th, cellPad, { flex: partialsFlex }]}>Notas parciales</Text>}
        <Text style={[pdfStyles.th, cellPad, { textAlign: "center", flex: scoreFlex }]}>{scoreColumnLabel}</Text>
        {showWords && <Text style={[pdfStyles.th, cellPad, { flex: wordsFlex }]}>En palabras</Text>}
      </View>
      {rows.map((r) => (
        <View style={pdfStyles.tableRow} key={r.subjectName} wrap={false}>
          <Text style={[pdfStyles.td, rowPad, { flex: subjectFlex }]}>{r.subjectName}</Text>
          {showPartials && <Text style={[pdfStyles.td, rowPad, { flex: partialsFlex, fontSize: 7.2, lineHeight: 1.15 }]}>{partialGradesText(r.grades)}</Text>}
          <Text style={[pdfStyles.tdCenter, rowPad, { flex: scoreFlex }]}>
            {r.average === null ? "—" : r.average.toFixed(1).replace(".", ",")}
          </Text>
          {showWords && <Text style={[pdfStyles.td, rowPad, { flex: wordsFlex }]}>{gradeToWords(r.average)}</Text>}
        </View>
      ))}
      {summaryRows?.map((r, i) => (
        <View style={i === 0 ? [pdfStyles.tableRow, { borderTopWidth: 1, borderTopColor: "#1c2624" }] : pdfStyles.tableRow} key={r.label}>
          {/* Este rótulo ocupa dos columnas: lleva también el relleno de la segunda, o las cifras quedan corridas a la izquierda. */}
          <Text style={[pdfStyles.td, cellPad, pdfStyles.bold, showPartials ? { flex: subjectFlex + partialsFlex, paddingRight: cellPad.padding * 3 } : {}]}>
            {r.label}
          </Text>
          <Text style={[pdfStyles.tdCenter, cellPad, { flex: scoreFlex }]}>{r.value}</Text>
          {showWords && <Text style={[pdfStyles.td, cellPad, { flex: wordsFlex }]}>{r.words ?? ""}</Text>}
        </View>
      ))}
    </View>
      {weighted && (
        <Text style={{ fontSize: 7, color: "#5c6b66", marginTop: 2 }}>
          Las evaluaciones no tienen todas la misma ponderación: el promedio de cada asignatura considera el peso de cada una.
        </Text>
      )}
    </View>
  );
}

const ANNUAL = { subject: 1.5, notes: 1.7, average: 0.46, final: 0.58, words: 1.05 };
const DEFAULT_PERIODS = [
  { order: 1, name: "Primer Semestre" },
  { order: 2, name: "Segundo Semestre" },
];

/**
 * Tabla del Certificado Anual de Estudios: por cada semestre, sus notas
 * parciales y su promedio bajo un título común, y al final la calificación
 * anual.
 */
export function AnnualGradesTable({
  rows,
  generalAverage,
  attendanceRate,
}: {
  rows: SubjectAverageRow[];
  generalAverage: number | null;
  attendanceRate: number | null;
}) {
  // Primer y segundo semestre aparecen siempre; si hubiera otro período con evaluaciones, se agrega.
  const names = new Map(DEFAULT_PERIODS.map((p) => [p.order, p.name]));
  for (const row of rows) for (const p of row.periodAverages ?? []) if (p.name) names.set(p.order, p.name);
  const periods = [...names].sort(([a], [b]) => a - b).map(([order, name]) => ({ order, name }));

  const averageOf = (row: SubjectAverageRow, order: number) => row.periodAverages?.find((p) => p.order === order)?.average ?? null;
  const periodGeneral = (order: number) => {
    const values = rows.map((r) => averageOf(r, order)).filter((v): v is number => v !== null);
    return values.length ? roundGrade(values.reduce((a, b) => a + b, 0) / values.length, DEFAULT_GRADING_CONFIG) : null;
  };
  const show = (value: number | null) => (value === null ? "—" : formatScore(value));

  const cell = { paddingHorizontal: 3, paddingVertical: 2, fontSize: 8, color: "#1c2624" };
  const head = { ...cell, fontFamily: "Helvetica-Bold", color: "#274a3a", fontSize: 7.5 };
  const divider = { borderLeftWidth: 1, borderLeftColor: "#dce8e2" };
  const periodFlex = ANNUAL.notes + ANNUAL.average;
  const labelFlex = ANNUAL.subject;
  const weighted = rows.some((r) => r.weighted);

  return (
    <View>
      <View style={[pdfStyles.table, { marginTop: 8 }]}>
        <View style={{ flexDirection: "row", backgroundColor: "#f0f5f3" }}>
          <View style={{ flex: labelFlex, justifyContent: "center" }}>
            <Text style={head}>Asignatura o Actividad de Aprendizaje</Text>
          </View>
          {periods.map((p) => (
            <View key={p.order} style={{ flex: periodFlex, ...divider }}>
              <Text style={{ ...head, textAlign: "center", borderBottomWidth: 1, borderBottomColor: "#dce8e2" }}>{p.name.toUpperCase()}</Text>
              <View style={{ flexDirection: "row" }}>
                <Text style={{ ...head, flex: ANNUAL.notes }}>Notas parciales</Text>
                <Text style={{ ...head, flex: ANNUAL.average, textAlign: "center" }}>Prom.</Text>
              </View>
            </View>
          ))}
          <View style={{ flex: ANNUAL.final, justifyContent: "center", ...divider }}>
            <Text style={{ ...head, textAlign: "center" }}>Promedio final</Text>
          </View>
          <View style={{ flex: ANNUAL.words, justifyContent: "center", paddingLeft: 4 }}>
            <Text style={head}>En palabras</Text>
          </View>
        </View>

        {rows.map((r) => (
          <View style={pdfStyles.tableRow} key={r.subjectName} wrap={false}>
            <Text style={{ ...cell, flex: labelFlex }}>{r.subjectName}</Text>
            {periods.map((p) => (
              <View key={p.order} style={{ flex: periodFlex, flexDirection: "row", ...divider }}>
                <Text style={{ ...cell, flex: ANNUAL.notes, fontSize: 7.2, lineHeight: 1.2 }}>
                  {partialGradesText(r.grades?.filter((g) => g.periodOrder === p.order))}
                </Text>
                <Text style={{ ...cell, flex: ANNUAL.average, textAlign: "center", fontFamily: "Helvetica-Bold" }}>{show(averageOf(r, p.order))}</Text>
              </View>
            ))}
            <Text style={{ ...cell, flex: ANNUAL.final, textAlign: "center", fontFamily: "Helvetica-Bold", ...divider }}>{show(r.average)}</Text>
            <Text style={{ ...cell, flex: ANNUAL.words, fontSize: 7.5, paddingLeft: 7 }}>{gradeToWords(r.average)}</Text>
          </View>
        ))}

        <View style={[pdfStyles.tableRow, { borderTopWidth: 1, borderTopColor: "#1c2624" }]}>
          <Text style={{ ...cell, flex: labelFlex, fontFamily: "Helvetica-Bold" }}>Promedio General</Text>
          {periods.map((p) => (
            <View key={p.order} style={{ flex: periodFlex, flexDirection: "row", ...divider }}>
              <Text style={{ ...cell, flex: ANNUAL.notes }} />
              <Text style={{ ...cell, flex: ANNUAL.average, textAlign: "center", fontFamily: "Helvetica-Bold" }}>{show(periodGeneral(p.order))}</Text>
            </View>
          ))}
          <Text style={{ ...cell, flex: ANNUAL.final, textAlign: "center", fontFamily: "Helvetica-Bold", ...divider }}>{show(generalAverage)}</Text>
          <Text style={{ ...cell, flex: ANNUAL.words, fontSize: 7.5, paddingLeft: 7 }}>{generalAverage === null ? "" : gradeToWords(generalAverage)}</Text>
        </View>
        <View style={pdfStyles.tableRow}>
          <Text style={{ ...cell, flex: labelFlex + periodFlex * periods.length, fontFamily: "Helvetica-Bold" }}>Porcentaje de Asistencia</Text>
          <Text style={{ ...cell, flex: ANNUAL.final, textAlign: "center" }}>{attendanceRate === null ? "S/I" : `${attendanceRate.toFixed(0)} %`}</Text>
          <Text style={{ ...cell, flex: ANNUAL.words, fontSize: 7.5, paddingLeft: 7 }}>{attendanceRate === null ? "Sin información" : ""}</Text>
        </View>
      </View>
      <Text style={{ fontSize: 7, color: "#5c6b66", marginTop: 2 }}>
        El promedio final de cada asignatura corresponde al promedio de sus semestres.
        {weighted ? " Las evaluaciones no tienen todas la misma ponderación: el promedio de cada semestre considera el peso de cada una." : ""}
      </Text>
    </View>
  );
}

/**
 * Apartado "Talleres complementarios" -- lista los Talleres vinculados a una
 * asignatura troncal (ver `linked_subject_id`, 0053_subjects_linked_subject.sql)
 * con su propio promedio, aclarando a qué asignatura fue incorporada esa nota.
 * No se muestra nada (ni el título) cuando no hay Talleres vinculados, para
 * no alterar el certificado de cursos que no los usan.
 *
 * `showWords` debe ser el mismo valor que recibió `GradesWordsTable` en el
 * mismo certificado -- así la columna "Calificación" usa exactamente el
 * mismo ancho (flex) en ambas tablas y el número queda alineado bajo la
 * columna de notas de la tabla principal, en vez de quedar corrido.
 */
export function LinkedSubjectsNote({ rows, showWords }: { rows: LinkedSubjectRow[]; showWords: boolean }) {
  if (rows.length === 0) return null;
  const cellPad = { padding: 3, fontSize: 8 };
  const scoreFlex = showWords ? 0.55 : 0.4;
  return (
    <View style={{ marginTop: 6 }}>
      <Text style={compactHeading}>Talleres complementarios</Text>
      <View style={[pdfStyles.table, { marginTop: 2 }]}>
        <View style={pdfStyles.tableRowHeader}>
          <Text style={[pdfStyles.th, cellPad]}>Taller</Text>
          <Text style={[pdfStyles.th, cellPad, { textAlign: "center", flex: scoreFlex }]}>Calificación</Text>
          {showWords && <Text style={[pdfStyles.th, cellPad, { flex: 0.75 }]}>Incorporada al promedio de</Text>}
        </View>
        {rows.map((r) => (
          <View style={pdfStyles.tableRow} key={r.subjectName}>
            <Text style={[pdfStyles.td, cellPad]}>
              {showWords ? r.subjectName : `${r.subjectName} (vinculado a ${r.linkedToName})`}
            </Text>
            <Text style={[pdfStyles.tdCenter, cellPad, { flex: scoreFlex }]}>
              {r.average === null ? "—" : r.average.toFixed(1).replace(".", ",")}
            </Text>
            {showWords && <Text style={[pdfStyles.td, cellPad, { flex: 0.75 }]}>{r.linkedToName}</Text>}
          </View>
        ))}
      </View>
    </View>
  );
}

export function CertificateSignatureFooter({
  homeroomTeacherName,
  issuedAt,
  folio,
  verificationCode,
  directorSignatureDataUri,
  stampDataUri,
  profile,
}: {
  homeroomTeacherName: string | null;
  issuedAt: string;
  folio: string;
  verificationCode: string;
  /** Data URI de la firma escaneada del Director (ver getDirectorSignatureDataUri). Si es null, se muestra solo la línea de firma en blanco. */
  directorSignatureDataUri?: string | null;
  /** Data URI del timbre institucional (ver getInstitutionalStampDataUri). Si es null, se ve exactamente igual que antes. */
  stampDataUri?: string | null;
  profile: InstitutionalProfile;
}) {
  return (
    <View wrap={false}>
      {/* alignItems "flex-start" (no el "flex-end" de pdfStyles.footerRow) + una zona reservada de la
          misma altura en ambos bloques antes del nombre: así "Profesor(a) Jefe" y "Director" quedan a
          la misma altura sin importar que el bloque del Director tenga una línea extra (nombre del
          establecimiento) debajo. SIGNATURE_MARK_HEIGHT cubre el alto de la firma o del timbre (ver
          SIGNATURE_STANDARD) más la línea que va debajo (ver DirectorSignatureImage), con margen. */}
      <View style={[pdfStyles.footerRow, { marginTop: 4, alignItems: "flex-start" }]}>
        <View style={pdfStyles.signatureBlock}>
          <View style={{ height: SIGNATURE_MARK_HEIGHT, width: "100%", justifyContent: "flex-end", alignItems: "center" }}>
            <View style={[pdfStyles.signatureLine, { marginTop: 0 }]} />
          </View>
          <Text style={pdfStyles.signatureName}>{homeroomTeacherName ?? "—"}</Text>
          <Text style={pdfStyles.signatureTitle}>Profesor(a) Jefe</Text>
        </View>
        <View style={pdfStyles.signatureBlock}>
          <View style={{ height: SIGNATURE_MARK_HEIGHT, width: "100%", justifyContent: "flex-end", alignItems: "center" }}>
            <DirectorSignatureImage
              directorSignatureDataUri={directorSignatureDataUri}
              stampDataUri={stampDataUri}
              lineStyle={{ marginTop: 0, width: pdfStyles.signatureBlock.width }}
            />
          </View>
          <Text style={pdfStyles.signatureName}>{profile.director}</Text>
          <Text style={pdfStyles.signatureTitle}>{profile.directorTitle}</Text>
          <Text style={pdfStyles.signatureTitle}>{profile.name}</Text>
        </View>
      </View>

      <Text style={[pdfStyles.paragraph, { marginTop: 6, marginBottom: 3, lineHeight: 1.3 }]}>
        San Antonio, {formatDate(issuedAt, { day: "numeric", month: "long", year: "numeric" })}.
      </Text>

      <Text style={{ fontSize: 7.5, color: "#5c6b66", marginTop: 4 }}>Folio: {folio}</Text>
      <Text style={{ fontSize: 7.5, color: "#5c6b66", marginTop: 2 }}>Código de verificación: {verificationCode}</Text>

      <Text style={[pdfStyles.disclaimer, { marginTop: 6 }]}>
        Documento emitido electrónicamente por la plataforma institucional de la {profile.name}. Verifique su autenticidad en{" "}
        {SITE.domains.public}/verificar.
      </Text>
    </View>
  );
}
