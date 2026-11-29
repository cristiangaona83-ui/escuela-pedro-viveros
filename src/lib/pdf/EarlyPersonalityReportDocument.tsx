import { Document, Page, View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { DocumentHeader } from "./DocumentHeader";
import { EARLY_INTRO, EARLY_LEVEL_LABEL, EARLY_PERIODS, EARLY_SCALE, EARLY_SYNTHESIS } from "@/config/early-personality";
import { ageLabel } from "@/lib/parvularia";
import { formatDate } from "@/lib/utils";
import type { EarlyReportData } from "@/services/early-personality";

const GREEN = "#274a3a";
const LIGHT = "#f0f5f3";
const BORDER = "#b8d1c4";

export interface EarlyReportContext {
  educatorName: string | null;
}

/** Fecha "solo día" (YYYY-MM-DD) en texto largo, sin que la zona horaria la corra un día. */
function longDate(value: string | null | undefined): string {
  return value ? formatDate(`${value}T12:00:00`, { day: "numeric", month: "long", year: "numeric" }) : "";
}

function InfoRow({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return (
    <View style={{ flexDirection: "row", borderTopWidth: first ? 0 : 1, borderTopColor: BORDER }}>
      <Text style={{ width: 150, paddingHorizontal: 3, paddingVertical: 2, fontSize: 8.5, fontFamily: "Helvetica-Bold", color: GREEN, backgroundColor: LIGHT }}>{label}</Text>
      <Text style={{ flex: 1, paddingHorizontal: 3, paddingVertical: 2, fontSize: 8.5 }}>{value || " "}</Text>
    </View>
  );
}

/** Hasta este número de indicadores, la tabla de un grupo no se reparte entre dos hojas. */
const MAX_UNBROKEN_ROWS = 20;

const markCell = { width: 30, textAlign: "center", fontSize: 8.5, fontFamily: "Helvetica-Bold", paddingVertical: 1.5, borderLeftWidth: 1, borderLeftColor: BORDER } as const;

function SectionTitle({ children }: { children: string }) {
  return (
    <Text style={{ backgroundColor: GREEN, color: "#ffffff", fontSize: 9, fontFamily: "Helvetica-Bold", padding: 4, marginTop: 6 }}>{children}</Text>
  );
}

/** Las hojas del Informe de Personalidad de un niño(a) -- las mismas para la emisión individual y la masiva. */
export function EarlyPersonalityReportPage({ report, context }: { report: EarlyReportData; context: EarlyReportContext }) {
  const record = report.record;
  const reportDate = record?.report_date ?? null;
  const birth = report.birthDate
    ? `${longDate(report.birthDate)} (${ageLabel(report.birthDate, reportDate ? new Date(`${reportDate}T12:00:00`) : new Date())})`
    : "";
  const periods = EARLY_PERIODS.map((p) => `${p.label} [${p.value === report.period ? "X" : "  "}]`).join("    ");
  const signatures = [
    { title: "Educadora", name: context.educatorName },
    { title: "Apoderado/a", name: null },
    { title: "Director/a o UTP", name: null },
  ];

  return (
    <Page size="LETTER" style={{ ...pdfStyles.page, padding: 34, paddingBottom: 42, fontSize: 9 }} wrap>
      <DocumentHeader />
      <View style={{ marginTop: -10 }}>
        <Text style={{ fontSize: 13, fontFamily: "Helvetica-Bold", textAlign: "center", color: "#1c3229" }}>INFORME DE PERSONALIDAD</Text>
        <Text style={{ fontSize: 10, fontFamily: "Helvetica-Bold", textAlign: "center", color: GREEN, marginTop: 2, marginBottom: 7 }}>
          {EARLY_LEVEL_LABEL[report.level].toUpperCase()}
        </Text>
      </View>
      <Text style={{ fontSize: 8.5, lineHeight: 1.35, textAlign: "justify", marginBottom: 7 }}>{EARLY_INTRO}</Text>

      <View style={{ borderWidth: 1, borderColor: BORDER, marginBottom: 7 }} wrap={false}>
        <InfoRow first label="Nombre completo:" value={report.studentName} />
        <InfoRow label="Nivel:" value={EARLY_LEVEL_LABEL[report.level]} />
        <InfoRow label="Fecha de nacimiento y edad:" value={birth} />
        <InfoRow label="Curso y año escolar:" value={`${report.courseLabel} · ${report.year}`} />
        <InfoRow label="Educadora a cargo:" value={context.educatorName ?? ""} />
        <InfoRow label="Periodo evaluado:" value={periods} />
        <InfoRow label="Fecha del informe:" value={longDate(reportDate)} />
      </View>

      <View style={{ borderWidth: 1, borderColor: BORDER, marginBottom: 3 }} wrap={false}>
        {EARLY_SCALE.map((s, i) => (
          <Text key={s.value} style={{ paddingHorizontal: 3, paddingVertical: 1.5, fontSize: 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: BORDER }}>
            <Text style={{ fontFamily: "Helvetica-Bold", color: GREEN }}>
              {s.value} – {s.label}:{" "}
            </Text>
            {s.description}
          </Text>
        ))}
      </View>

      {report.sections.map((section) => (
        <View key={section.section}>
          {section.groups.map(({ group, indicators, showObservations }, index) => (
            // Cada tabla va entera en una hoja (junto al título de su sección); solo se corta si es larguísima.
            <View key={group.id} wrap={indicators.length > MAX_UNBROKEN_ROWS}>
              {index === 0 && <SectionTitle>{section.section}</SectionTitle>}
              <View style={{ borderWidth: 1, borderColor: BORDER, marginTop: 4 }}>
                <View style={{ flexDirection: "row", backgroundColor: LIGHT }} wrap={false} minPresenceAhead={36}>
                  <Text style={{ flex: 1, padding: 3, fontSize: 8, fontFamily: "Helvetica-Bold", color: GREEN }}>{group.title || "Indicador"}</Text>
                  {EARLY_SCALE.map((s) => (
                    <Text key={s.value} style={{ ...markCell, color: GREEN, paddingVertical: 3, fontSize: 8 }}>
                      {s.value}
                    </Text>
                  ))}
                </View>
                {indicators.map((ind) => (
                  <View key={ind.id} style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: BORDER }} wrap={false}>
                    <Text style={{ flex: 1, paddingHorizontal: 5, paddingVertical: 1.5, fontSize: 8 }}>{ind.text}</Text>
                    {EARLY_SCALE.map((s) => (
                      <Text key={s.value} style={markCell}>
                        {record?.ratings[ind.id] === s.value ? "X" : " "}
                      </Text>
                    ))}
                  </View>
                ))}
                {showObservations && (
                  <View style={{ borderTopWidth: 1, borderTopColor: BORDER, padding: 3, minHeight: 18 }} wrap={false}>
                    <Text style={{ fontSize: 8, lineHeight: 1.35 }}>
                      <Text style={{ fontFamily: "Helvetica-Bold" }}>Observaciones: </Text>
                      {record?.group_observations[group.id]?.trim() ?? ""}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
      ))}

      {EARLY_SYNTHESIS.map((field, index) => (
        <View key={field.key} wrap={false}>
          {index === 0 && <SectionTitle>{`${report.sections.length + 1}. Síntesis y compromisos`}</SectionTitle>}
          <View style={{ marginTop: 4 }}>
            <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold", color: GREEN, marginBottom: 2 }}>{field.label}</Text>
            <View style={{ borderWidth: 1, borderColor: BORDER, minHeight: field.key === "description" ? 44 : 22, padding: 3 }}>
              <Text style={{ fontSize: 8.5, lineHeight: 1.35, textAlign: "justify" }}>{record?.[field.key]?.trim() || " "}</Text>
            </View>
          </View>
        </View>
      ))}

      <View style={{ marginTop: 6 }} wrap={false}>
        <Text style={{ fontSize: 9, fontFamily: "Helvetica-Bold", color: GREEN }}>Firmas</Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 26 }}>
          {signatures.map((s) => (
            <View key={s.title} style={{ width: 164, alignItems: "center" }}>
              <View style={{ ...pdfStyles.signatureLine, marginTop: 0, width: 150 }} />
              <Text style={{ fontSize: 8.5, lineHeight: 1.3, fontFamily: "Helvetica-Bold", textAlign: "center" }}>{s.title}</Text>
              <Text style={{ fontSize: 8, lineHeight: 1.3, color: "#5c6b66", textAlign: "center" }}>{s.name || "Nombre y firma"}</Text>
            </View>
          ))}
        </View>
        <Text style={{ fontSize: 8.5, marginTop: 6 }}>
          <Text style={{ fontFamily: "Helvetica-Bold" }}>Fecha de entrega a la familia: </Text>
          {longDate(record?.delivery_date) || "______________________"}
        </Text>
      </View>

      <Text
        style={{ position: "absolute", bottom: 17, left: 34, right: 34, textAlign: "center", fontSize: 7, color: "#8a938f" }}
        fixed
        render={({ subPageNumber, subPageTotalPages }) =>
          `${report.studentName} · ${report.courseLabel} · Año ${report.year} · Página ${subPageNumber} de ${subPageTotalPages}`
        }
      />
    </Page>
  );
}

export function EarlyPersonalityReportDocument({ report, context }: { report: EarlyReportData; context: EarlyReportContext }) {
  return (
    <Document title={`Informe de Personalidad ${report.courseLabel} - ${report.studentName}`}>
      <EarlyPersonalityReportPage report={report} context={context} />
    </Document>
  );
}
