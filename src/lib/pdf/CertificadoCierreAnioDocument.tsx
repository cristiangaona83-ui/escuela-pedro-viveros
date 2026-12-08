import { Document, Page, View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { CertificateInstitutionalHeader, CertificateSignatureFooter } from "./OfficialCertificateShared";
import { FinalGradesTable, ReportIntro, StudentIdentification } from "./AcademicReportShared";
import type { SubjectAverageRow } from "./OfficialCertificateShared";
import type { InstitutionalProfile } from "@/services/school-config";
import type { FinalSituation, Foundation } from "@/lib/promotion";

const NOT_OFFICIAL_NOTICE =
  "El presente informe es de carácter institucional y no reemplaza el Certificado Anual de Estudios oficial emitido por el Ministerio de Educación.";

export interface CertificadoCierreAnioProps {
  folio: string;
  studentName: string;
  studentRun: string;
  courseFormalName: string;
  /** Nombre formal del curso siguiente, o null si no aplica (8° Básico, que concluye la Enseñanza Básica). */
  nextCourseFormalName: string | null;
  year: number;
  rows: SubjectAverageRow[];
  generalAverage: number | null;
  attendanceRate: number | null;
  /** Situación final registrada en la plataforma (year_end_results); nunca calculada a partir de las notas. */
  situation: FinalSituation | null;
  /** Solo cuando existe una resolución fundada confirmada. */
  foundation?: Foundation | null;
  /** Recomendación opcional para la familia. */
  recommendation?: string | null;
  /** Borrador: sin folio, sin firmas escaneadas y marcado como no definitivo. */
  draft?: boolean;
  homeroomTeacherName: string | null;
  issuedAt: string;
  verificationCode: string;
  directorSignatureDataUri?: string | null;
  stampDataUri?: string | null;
  profile: InstitutionalProfile;
}

/** Informe de Cierre de Año: resultados finales para la familia. Solo el <Page>, para la impresión masiva. */
export function CertificadoCierreAnioPage(props: CertificadoCierreAnioProps) {
  const { studentName, studentRun, courseFormalName, nextCourseFormalName, year, rows, homeroomTeacherName, profile, foundation, recommendation, draft } = props;
  const promoted = !draft && props.situation === "promovido";
  const situationText = draft ? "PENDIENTE DE RESOLUCIÓN" : props.situation === "promovido" ? "PROMOVIDO/A" : "REPROBADO/A";
  const compact = Boolean((!draft && foundation) || recommendation);
  return (
    <Page size="A4" style={[pdfStyles.page, { padding: compact ? 24 : 30 }]}>
      <CertificateInstitutionalHeader title="INFORME DE CIERRE DE AÑO ESCOLAR" year={year} profile={profile} />
      {draft && (
        <Text style={{ marginBottom: 6, padding: 4, borderWidth: 1.5, borderColor: "#8a1c1c", color: "#8a1c1c", fontSize: 10, textAlign: "center", fontFamily: "Helvetica-Bold" }}>
          BORRADOR — DOCUMENTO NO DEFINITIVO, SIN VALIDEZ
        </Text>
      )}
      <StudentIdentification
        studentName={studentName}
        studentRun={studentRun}
        courseName={courseFormalName}
        year={year}
        homeroomTeacherName={homeroomTeacherName}
      />
      <ReportIntro>Estimada familia: este informe comunica los resultados finales del año escolar {year}.</ReportIntro>

      <FinalGradesTable rows={rows} generalAverage={props.generalAverage} attendanceRate={props.attendanceRate} compact={compact} />

      <View style={{ marginTop: compact ? 6 : 10, borderWidth: 1.5, borderColor: "#274a3a", padding: compact ? 5 : 8 }} wrap={false}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={{ width: 150, fontSize: 9.5, color: "#274a3a", fontFamily: "Helvetica-Bold" }}>Situación final</Text>
          <Text style={{ flex: 1, fontSize: draft ? 11 : 13, fontFamily: "Helvetica-Bold" }}>{situationText}</Text>
        </View>
        {promoted && (
          <View style={{ flexDirection: "row", marginTop: 4 }}>
            <Text style={{ width: 150, fontSize: 9.5, color: "#274a3a", fontFamily: "Helvetica-Bold" }}>
              {nextCourseFormalName ? "Curso al que es promovido/a" : "Continuidad de estudios"}
            </Text>
            <Text style={{ flex: 1, fontSize: 10 }}>{nextCourseFormalName ?? "Concluye la Enseñanza Básica"}</Text>
          </View>
        )}
      </View>

      {!draft && foundation && (
        <View style={{ marginTop: 6, borderWidth: 1, borderColor: "#274a3a", paddingHorizontal: 8, paddingVertical: 5 }} wrap={false}>
          <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold", color: "#274a3a", marginBottom: 2 }}>{foundation.title}</Text>
          {foundation.modality ? (
            <Text style={{ fontSize: 8, lineHeight: 1.3 }}>
              <Text style={pdfStyles.bold}>Modalidad: </Text>
              {foundation.modality}.
            </Text>
          ) : null}
          {foundation.basis ? (
            <Text style={{ fontSize: 8, lineHeight: 1.3 }}>
              <Text style={pdfStyles.bold}>Fundamento normativo: </Text>
              {foundation.basis}.
            </Text>
          ) : null}
          <Text style={{ fontSize: 8, lineHeight: 1.3, textAlign: "justify", marginTop: 2 }}>{foundation.text}</Text>
        </View>
      )}
      {recommendation && (
        <View style={{ marginTop: 6 }} wrap={false}>
          <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold", color: "#274a3a", marginBottom: 2 }}>Recomendaciones para el próximo año escolar</Text>
          <Text style={{ fontSize: 8, lineHeight: 1.3, textAlign: "justify" }}>{recommendation}</Text>
        </View>
      )}

      <CertificateSignatureFooter
        homeroomTeacherName={homeroomTeacherName}
        issuedAt={props.issuedAt}
        folio={props.folio}
        verificationCode={props.verificationCode}
        directorSignatureDataUri={draft ? null : props.directorSignatureDataUri}
        stampDataUri={draft ? null : props.stampDataUri}
        profile={profile}
        notice={NOT_OFFICIAL_NOTICE}
      />
    </Page>
  );
}

/** Uso individual: un <Document> con la misma página que arriba. */
export function CertificadoCierreAnioDocument(props: CertificadoCierreAnioProps) {
  return (
    <Document title={`Informe de Cierre de Año - ${props.studentName}`}>
      <CertificadoCierreAnioPage {...props} />
    </Document>
  );
}
