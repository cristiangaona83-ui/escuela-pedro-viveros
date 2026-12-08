import { View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { gradeToWords } from "./academic-certificate-wording";
import { DEFAULT_GRADING_CONFIG, roundGrade } from "@/config/grading";
import { CONCEPT_LEGEND, gradeConcept } from "@/config/report-concepts";
import { formatRun } from "@/lib/utils";
import type { PartialGrade, SubjectAverageRow } from "./OfficialCertificateShared";
import { formatAttendance as attendanceText } from "@/lib/promotion";

/**
 * Piezas comunes de los tres informes académicos (Semestral, Anual y Cierre de
 * Año): identificación del estudiante, tablas de calificaciones y leyendas.
 * El encabezado institucional y las firmas vienen de OfficialCertificateShared.
 */

const GREEN = "#274a3a";
const LINE = "#cfded6";
const HEAD_FILL = "#e8f1ed";
/** Los promedios van sombreados y en negrita para distinguirlos de las notas parciales. */
const AVERAGE_FILL = "#f1f7f4";
const FINAL_FILL = "#dcebe3";

const cell = { paddingHorizontal: 4, paddingVertical: 2.5, fontSize: 8, color: "#1c2624" };
const head = { ...cell, fontFamily: "Helvetica-Bold", color: GREEN, fontSize: 7.5 };
const strong = { fontFamily: "Helvetica-Bold" };
const centered = { textAlign: "center" as const };
const divider = { borderLeftWidth: 1, borderLeftColor: LINE };
const rowLine = { flexDirection: "row" as const, borderTopWidth: 1, borderTopColor: LINE };
const frame = { borderWidth: 1, borderColor: LINE, marginTop: 8 };
const totalLine = { ...rowLine, borderTopColor: GREEN };

/** Espacio fijo + espacio normal: la línea solo se corta entre notas y no aparece un guion al final. */
const NOTE_SEPARATOR = "  ";

/**
 * Ancho exacto de columna, en porcentaje de la tabla. Con `flex` el ancho
 * dependía del contenido y del relleno de cada fila, y las líneas verticales no
 * coincidían entre el encabezado, las filas y los totales.
 */
const col = (percent: number) => ({ width: `${percent}%`, flexGrow: 0, flexShrink: 0 });

const formatScore = (value: number) => value.toFixed(1).replace(".", ",");

/** Nota o promedio tal como se muestra: número, o concepto en las asignaturas que lo usan. */
function showValue(value: number | null | undefined, concept?: boolean): string {
  if (value === null || value === undefined) return "—";
  return concept ? gradeConcept(value).code : formatScore(value);
}

function partialsText(grades: PartialGrade[] | undefined, concept?: boolean): string {
  if (!grades || grades.length === 0) return "—";
  return grades.map((g) => showValue(g.score, concept)).join(NOTE_SEPARATOR);
}

/** Datos del estudiante y del período, en dos columnas. */
export function StudentIdentification({
  studentName,
  studentRun,
  courseName,
  year,
  homeroomTeacherName,
  periodName,
}: {
  studentName: string;
  studentRun: string;
  courseName: string;
  year: number;
  homeroomTeacherName: string | null;
  periodName?: string;
}) {
  const fields: [string, string][] = [
    ["Estudiante", studentName],
    ["RUN", formatRun(studentRun)],
    ["Curso", courseName],
    ["Año académico", String(year)],
    ...(periodName ? ([["Semestre", periodName]] as [string, string][]) : []),
    ["Profesor(a) jefe", homeroomTeacherName ?? "—"],
  ];
  const pairs: [string, string][][] = [];
  for (let i = 0; i < fields.length; i += 2) pairs.push(fields.slice(i, i + 2));

  return (
    <View style={{ borderWidth: 1, borderColor: LINE }} wrap={false}>
      {pairs.map((pair, row) => (
        <View key={pair[0][0]} style={row === 0 ? { flexDirection: "row" } : rowLine}>
          {pair.map(([label, value], column) => (
            <View key={label} style={{ ...col(pair.length === 1 ? 100 : column === 0 ? 57 : 43), flexDirection: "row" }}>
              <Text style={{ ...head, width: 78, backgroundColor: HEAD_FILL }}>{label}</Text>
              <Text style={{ ...cell, flex: 1, fontSize: 8.5, ...strong }}>{value}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Promedio general de un conjunto de valores; las asignaturas con concepto no participan. */
function generalOf(rows: SubjectAverageRow[], valueOf: (r: SubjectAverageRow) => number | null): number | null {
  const values = rows.filter((r) => !r.concept).map(valueOf).filter((v): v is number => v !== null);
  return values.length ? roundGrade(values.reduce((a, b) => a + b, 0) / values.length, DEFAULT_GRADING_CONFIG) : null;
}

function Notes({ rows, extra }: { rows: SubjectAverageRow[]; extra?: string }) {
  const lines = [
    rows.some((r) => r.concept) ? CONCEPT_LEGEND : "",
    extra ?? "",
    rows.some((r) => r.weighted) ? "Las evaluaciones no tienen todas la misma ponderación: los promedios consideran el peso de cada una." : "",
  ].filter(Boolean);
  if (lines.length === 0) return null;
  return (
    <View style={{ marginTop: 3 }}>
      {lines.map((line) => (
        <Text key={line} style={{ fontSize: 7, color: "#5c6b66", lineHeight: 1.3 }}>
          {line}
        </Text>
      ))}
    </View>
  );
}

/** Informe Semestral: notas parciales del semestre y promedio por asignatura. */
export function SemesterGradesTable({
  rows,
  generalAverage,
  attendanceRate,
  attendanceLabel,
}: {
  rows: SubjectAverageRow[];
  generalAverage: number | null;
  attendanceRate: number | null;
  attendanceLabel: string;
}) {
  const W = { subject: 33, notes: 50, average: 17 };
  return (
    <View>
      <View style={frame}>
        <View style={{ flexDirection: "row", backgroundColor: HEAD_FILL }}>
          <Text style={{ ...head, ...col(W.subject) }}>Asignatura</Text>
          <Text style={{ ...head, ...col(W.notes), ...centered, ...divider }}>Calificaciones parciales</Text>
          <Text style={{ ...head, ...col(W.average), ...centered, ...divider }}>Promedio semestral</Text>
        </View>
        {rows.map((r) => (
          <View key={r.subjectName} style={rowLine} wrap={false}>
            <Text style={{ ...cell, ...col(W.subject) }}>{r.subjectName}</Text>
            <Text style={{ ...cell, ...col(W.notes), ...divider }}>{partialsText(r.grades, r.concept)}</Text>
            <Text style={{ ...cell, ...col(W.average), ...centered, ...strong, ...divider, backgroundColor: AVERAGE_FILL }}>
              {showValue(r.average, r.concept)}
            </Text>
          </View>
        ))}
        <View style={totalLine} wrap={false}>
          <Text style={{ ...cell, ...col(W.subject + W.notes), ...strong }}>Promedio general semestral</Text>
          <Text style={{ ...cell, ...col(W.average), ...centered, ...strong, fontSize: 9.5, ...divider, backgroundColor: FINAL_FILL }}>
            {showValue(generalAverage)}
          </Text>
        </View>
        <View style={rowLine} wrap={false}>
          <Text style={{ ...cell, ...col(W.subject + W.notes), ...strong }}>{attendanceLabel}</Text>
          <Text style={{ ...cell, ...col(W.average), ...centered, ...divider }}>{attendanceText(attendanceRate)}</Text>
        </View>
      </View>
      <Notes rows={rows} />
    </View>
  );
}

const DEFAULT_PERIODS = [
  { order: 1, name: "Primer Semestre" },
  { order: 2, name: "Segundo Semestre" },
];

/**
 * Informe Anual: por cada semestre, sus notas parciales y su promedio bajo un
 * título común, y al final el promedio anual de la asignatura.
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

  // Porcentajes de la tabla; cada semestre se divide por dentro en notas y promedio.
  const W = { subject: 20, final: 10 };
  const periodWidth = (100 - W.subject - W.final) / periods.length;
  const inner = { notes: 77, average: 23 };
  const averageOf = (row: SubjectAverageRow, order: number) => row.periodAverages?.find((p) => p.order === order)?.average ?? null;

  return (
    <View>
      <View style={frame}>
        <View style={{ flexDirection: "row", backgroundColor: HEAD_FILL }} wrap={false}>
          <View style={{ ...col(W.subject), justifyContent: "center" }}>
            <Text style={head}>Asignatura</Text>
          </View>
          {periods.map((p) => (
            <View key={p.order} style={{ ...col(periodWidth), ...divider }}>
              <Text style={{ ...head, ...centered, borderBottomWidth: 1, borderBottomColor: LINE }}>{p.name.toUpperCase()}</Text>
              <View style={{ flexDirection: "row" }}>
                <Text style={{ ...head, ...col(inner.notes), ...centered }}>Notas parciales</Text>
                <Text style={{ ...head, ...col(inner.average), ...centered, ...divider }}>Prom.</Text>
              </View>
            </View>
          ))}
          <View style={{ ...col(W.final), justifyContent: "center", ...divider }}>
            <Text style={{ ...head, ...centered }}>Promedio anual</Text>
          </View>
        </View>

        {rows.map((r) => (
          <View key={r.subjectName} style={rowLine} wrap={false}>
            <Text style={{ ...cell, ...col(W.subject) }}>{r.subjectName}</Text>
            {periods.map((p) => (
              <View key={p.order} style={{ ...col(periodWidth), flexDirection: "row", ...divider }}>
                <Text style={{ ...cell, ...col(inner.notes), fontSize: 7.4, lineHeight: 1.2 }}>
                  {partialsText(r.grades?.filter((g) => g.periodOrder === p.order), r.concept)}
                </Text>
                <Text style={{ ...cell, ...col(inner.average), ...centered, ...strong, ...divider, backgroundColor: AVERAGE_FILL }}>
                  {showValue(averageOf(r, p.order), r.concept)}
                </Text>
              </View>
            ))}
            <Text style={{ ...cell, ...col(W.final), ...centered, ...strong, fontSize: 9, ...divider, backgroundColor: FINAL_FILL }}>
              {showValue(r.average, r.concept)}
            </Text>
          </View>
        ))}

        <View style={totalLine} wrap={false}>
          <Text style={{ ...cell, ...col(W.subject), ...strong }}>Promedio general</Text>
          {periods.map((p) => (
            <View key={p.order} style={{ ...col(periodWidth), flexDirection: "row", ...divider }}>
              <Text style={{ ...cell, ...col(inner.notes) }} />
              <Text style={{ ...cell, ...col(inner.average), ...centered, ...strong, ...divider, backgroundColor: AVERAGE_FILL }}>
                {showValue(generalOf(rows, (r) => averageOf(r, p.order)))}
              </Text>
            </View>
          ))}
          <Text style={{ ...cell, ...col(W.final), ...centered, ...strong, fontSize: 9.5, ...divider, backgroundColor: FINAL_FILL }}>
            {showValue(generalAverage)}
          </Text>
        </View>
        <View style={rowLine} wrap={false}>
          <Text style={{ ...cell, ...col(100 - W.final), ...strong }}>Porcentaje de asistencia anual</Text>
          <Text style={{ ...cell, ...col(W.final), ...centered, ...divider }}>{attendanceRate === null ? "S/I" : attendanceText(attendanceRate)}</Text>
        </View>
      </View>
      <Notes rows={rows} extra="El promedio anual de cada asignatura corresponde al promedio de sus semestres." />
    </View>
  );
}

/** Informe de Cierre de Año: solo los resultados finales, sin notas parciales ni promedios semestrales. */
export function FinalGradesTable({
  rows,
  generalAverage,
  attendanceRate,
  compact,
}: {
  rows: SubjectAverageRow[];
  generalAverage: number | null;
  attendanceRate: number | null;
  /** Filas más bajas para que el cierre con fundamento siga cabiendo en una página. */
  compact?: boolean;
}) {
  const W = { subject: 50, grade: 20, words: 30 };
  const pad = { paddingVertical: compact ? 1.8 : 4, fontSize: compact ? 8.5 : 9 };
  const words = (r: SubjectAverageRow) => {
    if (r.average === null) return "—";
    return r.concept ? gradeConcept(r.average).label : gradeToWords(r.average);
  };
  return (
    <View>
      <View style={frame}>
        <View style={{ flexDirection: "row", backgroundColor: HEAD_FILL }} wrap={false}>
          <Text style={{ ...head, ...pad, ...col(W.subject) }}>Asignatura</Text>
          <Text style={{ ...head, ...pad, ...col(W.grade), ...centered, ...divider }}>Calificación final</Text>
          <Text style={{ ...head, ...pad, ...col(W.words), ...divider }}>En palabras</Text>
        </View>
        {rows.map((r) => (
          <View key={r.subjectName} style={rowLine} wrap={false}>
            <Text style={{ ...cell, ...pad, ...col(W.subject) }}>{r.subjectName}</Text>
            <Text style={{ ...cell, ...pad, ...col(W.grade), ...centered, ...strong, ...divider, backgroundColor: AVERAGE_FILL }}>
              {showValue(r.average, r.concept)}
            </Text>
            <Text style={{ ...cell, ...pad, ...col(W.words), ...divider }}>{words(r)}</Text>
          </View>
        ))}
        <View style={totalLine} wrap={false}>
          <Text style={{ ...cell, ...pad, ...col(W.subject), ...strong }}>Promedio general anual</Text>
          <Text style={{ ...cell, ...pad, ...col(W.grade), ...centered, ...strong, fontSize: 10.5, ...divider, backgroundColor: FINAL_FILL }}>
            {showValue(generalAverage)}
          </Text>
          <Text style={{ ...cell, ...pad, ...col(W.words), ...divider }}>{generalAverage === null ? "" : gradeToWords(generalAverage)}</Text>
        </View>
        <View style={rowLine} wrap={false}>
          <Text style={{ ...cell, ...pad, ...col(W.subject), ...strong }}>Porcentaje de asistencia anual</Text>
          <Text style={{ ...cell, ...pad, ...col(W.grade), ...centered, ...strong, ...divider }}>{attendanceText(attendanceRate)}</Text>
          <Text style={{ ...cell, ...pad, ...col(W.words), ...divider }} />
        </View>
      </View>
      {rows.some((r) => r.concept) && <Text style={{ fontSize: 7, color: "#5c6b66", marginTop: 3, lineHeight: 1.3 }}>{CONCEPT_LEGEND}</Text>}
    </View>
  );
}

/** Frase de contexto normativo, igual en los tres informes salvo la finalidad. */
export function ReportIntro({ children }: { children: React.ReactNode }) {
  return <Text style={[pdfStyles.paragraph, { fontSize: 8.5, lineHeight: 1.35, marginTop: 8, marginBottom: 0 }]}>{children}</Text>;
}
