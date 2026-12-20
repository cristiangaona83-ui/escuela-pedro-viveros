import { Document, Page, View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { DocumentHeader } from "./DocumentHeader";
import { formatDate } from "@/lib/utils";

/** Informe profesional del psicólogo, generado bajo demanda. Contenido
 * administrativo -- nunca incluye diagnósticos clínicos (ese campo no
 * existe en el modelo de datos). */
export function PsychologistReportDocument({
  typeLabel,
  reportDate,
  studentName,
  courseLabel,
  professionalName,
  reason,
  background,
  actionsTaken,
  professionalObservations,
  agreements,
  institutionalRecommendations,
  followup,
  nextReviewDate,
  includeDirectorSignature,
  issuedAt,
}: {
  typeLabel: string;
  reportDate: string;
  studentName: string;
  courseLabel: string | null;
  professionalName: string;
  reason: string | null;
  background: string | null;
  actionsTaken: string | null;
  professionalObservations: string | null;
  agreements: string | null;
  institutionalRecommendations: string | null;
  followup: string | null;
  nextReviewDate: string | null;
  includeDirectorSignature: boolean;
  issuedAt: string;
}) {
  const section = (label: string, value: string | null) =>
    value ? (
      <View style={{ marginBottom: 10 }} wrap={false}>
        <Text style={[pdfStyles.bold, { marginBottom: 3 }]}>{label}</Text>
        <Text style={pdfStyles.paragraph}>{value}</Text>
      </View>
    ) : null;

  return (
    <Document title={`${typeLabel} - ${studentName}`}>
      <Page size="A4" style={pdfStyles.page}>
        <DocumentHeader dateLabel={`Emitido el ${formatDate(issuedAt)}`} />

        <Text style={pdfStyles.title}>{typeLabel.toUpperCase()}</Text>

        <View style={{ marginBottom: 12 }}>
          <Text style={pdfStyles.paragraph}>
            <Text style={pdfStyles.bold}>Fecha: </Text>
            {formatDate(reportDate)}
          </Text>
          <Text style={pdfStyles.paragraph}>
            <Text style={pdfStyles.bold}>Estudiante: </Text>
            {studentName}
            {courseLabel ? ` (${courseLabel})` : ""}
          </Text>
          <Text style={pdfStyles.paragraph}>
            <Text style={pdfStyles.bold}>Profesional responsable: </Text>
            {professionalName} — Psicólogo/a
          </Text>
        </View>

        {section("Motivo", reason)}
        {section("Antecedentes relevantes", background)}
        {section("Acciones realizadas", actionsTaken)}
        {section("Observaciones profesionales", professionalObservations)}
        {section("Acuerdos", agreements)}
        {section("Recomendaciones institucionales", institutionalRecommendations)}
        {section("Seguimiento", followup)}
        {nextReviewDate && (
          <Text style={pdfStyles.paragraph}>
            <Text style={pdfStyles.bold}>Fecha próxima revisión: </Text>
            {formatDate(nextReviewDate)}
          </Text>
        )}

        <View style={pdfStyles.footerRow} wrap={false}>
          <View style={[pdfStyles.signatureBlock, { width: 220 }]}>
            <View style={pdfStyles.signatureLine} />
            <Text style={pdfStyles.signatureName}>{professionalName}</Text>
            <Text style={pdfStyles.signatureTitle}>Psicólogo/a</Text>
          </View>
          {includeDirectorSignature && (
            <View style={[pdfStyles.signatureBlock, { width: 220 }]}>
              <View style={pdfStyles.signatureLine} />
              <Text style={pdfStyles.signatureName}>Firma Dirección</Text>
            </View>
          )}
        </View>

        <Text style={pdfStyles.disclaimer}>Documento interno de la Escuela — información profesional de carácter privado, no distribuir.</Text>
      </Page>
    </Document>
  );
}
