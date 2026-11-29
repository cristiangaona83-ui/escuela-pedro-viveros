import { Document, Page, View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { DocumentHeader } from "./DocumentHeader";
import {
  PERSONALITY_AREAS,
  PERSONALITY_COMMITMENT,
  PERSONALITY_GREETING,
  PERSONALITY_INTRO,
  PERSONALITY_OBSERVATIONS_TITLE,
  PERSONALITY_SCALE,
  PERSONALITY_SUBTITLE,
  PERSONALITY_TITLE,
} from "@/config/personality";
import type { PersonalityReportData } from "@/services/personality";

const GREEN = "#274a3a";
const LIGHT = "#f0f5f3";
const BORDER = "#b8d1c4";
const MARK_WIDTH = 30;

export interface PersonalityReportContext {
  rbd: string;
  homeroomTeacherName: string | null;
}

function Field({ label, value, grow = 1 }: { label: string; value: string; grow?: number }) {
  return (
    <View style={{ flexDirection: "row", flex: grow }}>
      <Text style={{ width: 82, padding: 3, fontSize: 8.5, fontFamily: "Helvetica-Bold", color: GREEN, backgroundColor: LIGHT }}>{label}</Text>
      <Text style={{ flex: 1, padding: 3, fontSize: 8.5 }}>{value || " "}</Text>
    </View>
  );
}

const markCell = { width: MARK_WIDTH, textAlign: "center", fontSize: 9, fontFamily: "Helvetica-Bold", paddingVertical: 2, borderLeftWidth: 1, borderLeftColor: BORDER } as const;

/** Una hoja del Informe de Desarrollo Personal y Social -- la misma para la emisión individual y la masiva. */
export function PersonalityReportPage({ report, context }: { report: PersonalityReportData; context: PersonalityReportContext }) {
  const grade = report.level.replace(/\s*Básico/i, "");
  const signatures = [
    { name: context.homeroomTeacherName, title: "Profesor(a) Jefe" },
    { name: null, title: "Jefatura UTP / Convivencia Escolar" },
    { name: null, title: "Toma de Conocimiento Apoderado(a)" },
  ];

  return (
    <Page size="LETTER" style={{ ...pdfStyles.page, padding: 32, paddingBottom: 40, fontSize: 9 }} wrap>
      <DocumentHeader />
      <View style={{ marginTop: -12 }}>
        <Text style={{ fontSize: 13, fontFamily: "Helvetica-Bold", textAlign: "center", color: "#1c3229" }}>{PERSONALITY_TITLE}</Text>
        <Text style={{ fontSize: 7.5, textAlign: "center", color: "#5c6b66", marginTop: 2, marginBottom: 7 }}>{PERSONALITY_SUBTITLE}</Text>
      </View>

      <View style={{ borderWidth: 1, borderColor: BORDER, marginBottom: 6 }}>
        <View style={{ flexDirection: "row" }}>
          <Field label="Estudiante:" value={report.studentName} grow={1.7} />
          <Field label="RUN:" value={report.studentRun} />
        </View>
        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: BORDER }}>
          <Field label="Curso:" value={`${grade} Básico   Letra: ${report.letter}`} grow={1.7} />
          <Field label="Año Escolar:" value={String(report.year)} />
        </View>
        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: BORDER }}>
          <Field label="Profesor(a) Jefe:" value={context.homeroomTeacherName ?? ""} grow={1.7} />
          <Field label="Semestre:" value={`1° Sem [${report.semester === 1 ? "X" : "  "}]    2° Sem [${report.semester === 2 ? "X" : "  "}]`} />
        </View>
        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: BORDER }}>
          <Field label="RBD:" value={context.rbd} />
        </View>
      </View>

      <Text style={{ fontSize: 8, lineHeight: 1.35, textAlign: "justify", marginBottom: 6 }}>
        <Text style={{ fontFamily: "Helvetica-Bold" }}>{PERSONALITY_GREETING} </Text>
        {PERSONALITY_INTRO}
      </Text>

      <View style={{ flexDirection: "row", flexWrap: "wrap", borderWidth: 1, borderColor: BORDER, marginBottom: 6 }}>
        {PERSONALITY_SCALE.map((s) => (
          <Text key={s.value} style={{ width: "50%", padding: 3, fontSize: 7.5 }}>
            <Text style={{ fontFamily: "Helvetica-Bold", color: GREEN }}>
              {s.value} = {s.label}:{" "}
            </Text>
            {s.description}
          </Text>
        ))}
      </View>

      <View style={{ borderWidth: 1, borderColor: BORDER }}>
        <View style={{ flexDirection: "row", backgroundColor: GREEN }}>
          <Text style={{ flex: 1, padding: 4, fontSize: 8.5, fontFamily: "Helvetica-Bold", color: "#ffffff" }}>ÁMBITOS E INDICADORES DE DESARROLLO</Text>
          {PERSONALITY_SCALE.map((s) => (
            <Text key={s.value} style={{ ...markCell, color: "#ffffff", paddingVertical: 4 }}>
              {s.value}
            </Text>
          ))}
        </View>
        {PERSONALITY_AREAS.map((area) => (
          <View key={area.title} wrap={false}>
            <Text style={{ borderTopWidth: 1, borderTopColor: BORDER, backgroundColor: LIGHT, padding: 3, fontSize: 8, fontFamily: "Helvetica-Bold", color: GREEN }}>
              {area.title.toUpperCase()} <Text style={{ fontFamily: "Helvetica" }}>({area.hint})</Text>
            </Text>
            {area.indicators.map((ind) => (
              <View key={ind.key} style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: BORDER }}>
                <Text style={{ flex: 1, paddingHorizontal: 5, paddingVertical: 2.5, fontSize: 8 }}>• {ind.text}</Text>
                {PERSONALITY_SCALE.map((s) => (
                  <Text key={s.value} style={markCell}>
                    {report.ratings[ind.key] === s.value ? "X" : " "}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        ))}
      </View>

      <View style={{ marginTop: 7 }} wrap={false}>
        <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold", color: GREEN, marginBottom: 3 }}>{PERSONALITY_OBSERVATIONS_TITLE.toUpperCase()}:</Text>
        <View style={{ borderWidth: 1, borderColor: BORDER, minHeight: 52, padding: 5 }}>
          <Text style={{ fontSize: 8.5, lineHeight: 1.35, textAlign: "justify" }}>{report.observations?.trim() || " "}</Text>
        </View>
      </View>

      <View style={{ marginTop: 6, borderWidth: 1, borderColor: BORDER, backgroundColor: LIGHT, padding: 5 }} wrap={false}>
        <Text style={{ fontSize: 8, lineHeight: 1.35, textAlign: "justify" }}>
          <Text style={{ fontFamily: "Helvetica-Bold", color: GREEN }}>Compromiso Escuela – Familia: </Text>
          {PERSONALITY_COMMITMENT}
        </Text>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 32 }} wrap={false}>
        {signatures.map((s) => (
          <View key={s.title} style={{ width: 168, alignItems: "center" }}>
            <View style={{ ...pdfStyles.signatureLine, marginTop: 0, width: 150 }} />
            {s.name && <Text style={{ ...pdfStyles.signatureName, fontSize: 8.5, lineHeight: 1.3, textAlign: "center" }}>{s.name}</Text>}
            <Text style={{ ...pdfStyles.signatureTitle, fontSize: 8, lineHeight: 1.3, marginTop: 2, textAlign: "center" }}>{s.title}</Text>
          </View>
        ))}
      </View>

      <Text
        style={{ position: "absolute", bottom: 16, left: 32, right: 32, textAlign: "center", fontSize: 7, color: "#8a938f" }}
        fixed
        render={({ subPageNumber, subPageTotalPages }) =>
          `${report.studentName} · ${report.courseLabel} · ${report.semester}° Semestre ${report.year} · Página ${subPageNumber} de ${subPageTotalPages}`
        }
      />
    </Page>
  );
}

export function PersonalityReportDocument({ report, context }: { report: PersonalityReportData; context: PersonalityReportContext }) {
  return (
    <Document title={`Informe de Desarrollo Personal y Social ${report.courseLabel} - ${report.studentName}`}>
      <PersonalityReportPage report={report} context={context} />
    </Document>
  );
}
