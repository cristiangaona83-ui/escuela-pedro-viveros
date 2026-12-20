import { Document, Page, View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { DocumentHeader } from "./DocumentHeader";
import { formatDate } from "@/lib/utils";

/** Acta institucional de entrevista/reunión de un caso (Convivencia
 * Educativa o Inspectoría General). Contenido estructurado, generado bajo
 * demanda -- pensado para descargar, imprimir y firmar físicamente. */
export function CaseMinuteDocument({
  caseFolio,
  minuteType,
  occurredOn,
  occurredTime,
  location,
  studentNames,
  courseLabels,
  guardianName,
  staffPresent,
  reason,
  background,
  factsDescription,
  guardianVersion,
  agreements,
  schoolCommitments,
  guardianCommitments,
  measures,
  responsibleName,
  followupDate,
  observations,
  includeDirectorSignature,
}: {
  caseFolio: string;
  minuteType: "entrevista" | "reunion";
  occurredOn: string;
  occurredTime: string | null;
  location: string | null;
  studentNames: string[];
  courseLabels: string[];
  guardianName: string | null;
  staffPresent: string | null;
  reason: string | null;
  background: string | null;
  factsDescription: string | null;
  guardianVersion: string | null;
  agreements: string | null;
  schoolCommitments: string | null;
  guardianCommitments: string | null;
  measures: string | null;
  responsibleName: string;
  followupDate: string | null;
  observations: string | null;
  includeDirectorSignature: boolean;
}) {
  const title = minuteType === "reunion" ? "ACTA DE REUNIÓN" : "ACTA DE ENTREVISTA";

  const section = (label: string, value: string | null) =>
    value ? (
      <View style={{ marginBottom: 10 }} wrap={false}>
        <Text style={[pdfStyles.bold, { marginBottom: 3 }]}>{label}</Text>
        <Text style={pdfStyles.paragraph}>{value}</Text>
      </View>
    ) : null;

  return (
    <Document title={`${title} - ${caseFolio}`}>
      <Page size="A4" style={pdfStyles.page}>
        <DocumentHeader folio={caseFolio} />

        <Text style={pdfStyles.title}>{title}</Text>

        <View style={{ marginBottom: 12 }}>
          <Text style={pdfStyles.paragraph}>
            <Text style={pdfStyles.bold}>Fecha: </Text>
            {formatDate(occurredOn)}
            {occurredTime ? ` · ${occurredTime.slice(0, 5)} hrs.` : ""}
            {location ? `  ·  Lugar: ${location}` : ""}
          </Text>
          <Text style={pdfStyles.paragraph}>
            <Text style={pdfStyles.bold}>Estudiante(s): </Text>
            {studentNames.length > 0 ? studentNames.join("; ") : "—"}
            {courseLabels.length > 0 ? `  (${courseLabels.join(", ")})` : ""}
          </Text>
          {guardianName && (
            <Text style={pdfStyles.paragraph}>
              <Text style={pdfStyles.bold}>Apoderado/a: </Text>
              {guardianName}
            </Text>
          )}
          {staffPresent && (
            <Text style={pdfStyles.paragraph}>
              <Text style={pdfStyles.bold}>Funcionario(s) presentes: </Text>
              {staffPresent}
            </Text>
          )}
        </View>

        {section("Motivo de la entrevista o reunión", reason)}
        {section("Antecedentes expuestos", background)}
        {section("Descripción objetiva de los hechos", factsDescription)}
        {section("Versión o antecedentes aportados por el apoderado/a", guardianVersion)}
        {section("Acuerdos adoptados", agreements)}
        {section("Compromisos del establecimiento", schoolCommitments)}
        {section("Compromisos del apoderado/a", guardianCommitments)}
        {section("Medidas o acciones a realizar", measures)}

        <Text style={pdfStyles.paragraph}>
          <Text style={pdfStyles.bold}>Responsable: </Text>
          {responsibleName}
        </Text>
        {followupDate && (
          <Text style={pdfStyles.paragraph}>
            <Text style={pdfStyles.bold}>Fecha de seguimiento: </Text>
            {formatDate(followupDate)}
          </Text>
        )}
        {section("Observaciones", observations)}

        <View style={pdfStyles.footerRow} wrap={false}>
          <View style={[pdfStyles.signatureBlock, { width: 220 }]}>
            <View style={pdfStyles.signatureLine} />
            <Text style={pdfStyles.signatureName}>Firma Apoderado/a</Text>
          </View>
          <View style={[pdfStyles.signatureBlock, { width: 220 }]}>
            <View style={pdfStyles.signatureLine} />
            <Text style={pdfStyles.signatureName}>Firma Funcionario/a</Text>
          </View>
        </View>
        <View style={pdfStyles.footerRow} wrap={false}>
          <View style={[pdfStyles.signatureBlock, { width: 220 }]}>
            <View style={pdfStyles.signatureLine} />
            <Text style={pdfStyles.signatureName}>Firma Encargado/a / Responsable</Text>
          </View>
          {includeDirectorSignature && (
            <View style={[pdfStyles.signatureBlock, { width: 220 }]}>
              <View style={pdfStyles.signatureLine} />
              <Text style={pdfStyles.signatureName}>Firma Director/a</Text>
            </View>
          )}
        </View>

        <Text style={pdfStyles.disclaimer}>Documento interno de la Escuela — información de uso reservado, no distribuir.</Text>
      </Page>
    </Document>
  );
}
