import { Document, Page, View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { CertificateInstitutionalHeader, CertificateSignatureFooter } from "./OfficialCertificateShared";
import { FinalGradesTable, ReportIntro, StudentIdentification } from "./AcademicReportShared";
import type { SubjectAverageRow } from "./OfficialCertificateShared";
import type { InstitutionalProfile } from "@/services/school-config";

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
  promoted: boolean;
  homeroomTeacherName: string | null;
  issuedAt: string;
  verificationCode: string;
  directorSignatureDataUri?: string | null;
  stampDataUri?: string | null;
  profile: InstitutionalProfile;
}

/** Informe de Cierre de Año: resultados finales para la familia. Solo el <Page>, para la impresión masiva. */
export function CertificadoCierreAnioPage(props: CertificadoCierreAnioProps) {
  const { studentName, studentRun, courseFormalName, nextCourseFormalName, year, rows, promoted, homeroomTeacherName, profile } = props;
  return (
    <Page size="A4" style={[pdfStyles.page, { padding: 30 }]}>
      <CertificateInstitutionalHeader title="INFORME DE CIERRE DE AÑO ESCOLAR" year={year} profile={profile} />
      <StudentIdentification
        studentName={studentName}
        studentRun={studentRun}
        courseName={courseFormalName}
        year={year}
        homeroomTeacherName={homeroomTeacherName}
      />
      <ReportIntro>Estimada familia: este informe comunica los resultados finales del año escolar {year}.</ReportIntro>

      <FinalGradesTable rows={rows} generalAverage={props.generalAverage} attendanceRate={props.attendanceRate} />

      <View style={{ marginTop: 10, borderWidth: 1.5, borderColor: "#274a3a", padding: 8 }} wrap={false}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={{ width: 150, fontSize: 9.5, color: "#274a3a", fontFamily: "Helvetica-Bold" }}>Situación final</Text>
          <Text style={{ flex: 1, fontSize: 13, fontFamily: "Helvetica-Bold" }}>{promoted ? "PROMOVIDO/A" : "REPITENTE"}</Text>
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

      <CertificateSignatureFooter
        homeroomTeacherName={homeroomTeacherName}
        issuedAt={props.issuedAt}
        folio={props.folio}
        verificationCode={props.verificationCode}
        directorSignatureDataUri={props.directorSignatureDataUri}
        stampDataUri={props.stampDataUri}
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
