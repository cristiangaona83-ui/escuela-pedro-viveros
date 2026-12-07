import { Document, Page } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { CertificateInstitutionalHeader, LinkedSubjectsNote, CertificateSignatureFooter } from "./OfficialCertificateShared";
import { AnnualGradesTable, ReportIntro, StudentIdentification } from "./AcademicReportShared";
import type { SubjectAverageRow, LinkedSubjectRow } from "./OfficialCertificateShared";
import type { InstitutionalProfile } from "@/services/school-config";

export interface CertificadoAnualEstudiosProps {
  folio: string;
  studentName: string;
  studentRun: string;
  courseFormalName: string;
  year: number;
  rows: SubjectAverageRow[];
  linkedRows: LinkedSubjectRow[];
  generalAverage: number | null;
  attendanceRate: number | null;
  homeroomTeacherName: string | null;
  issuedAt: string;
  verificationCode: string;
  directorSignatureDataUri?: string | null;
  stampDataUri?: string | null;
  profile: InstitutionalProfile;
}

/**
 * Informe Anual: historial detallado del año (ambos semestres). La situación
 * final no va aquí: la comunica el Informe de Cierre de Año. Solo el <Page>,
 * para combinar varias en la impresión masiva.
 */
export function CertificadoAnualEstudiosPage(props: CertificadoAnualEstudiosProps) {
  const { studentName, studentRun, courseFormalName, year, rows, linkedRows, homeroomTeacherName, profile } = props;
  return (
    <Page size="A4" style={[pdfStyles.page, { padding: 30 }]}>
      <CertificateInstitutionalHeader title="INFORME ANUAL DE CALIFICACIONES" year={year} profile={profile} />
      <StudentIdentification
        studentName={studentName}
        studentRun={studentRun}
        courseName={courseFormalName}
        year={year}
        homeroomTeacherName={homeroomTeacherName}
      />
      <ReportIntro>
        Historial académico del año escolar, según el Plan y Programas de Estudio aprobado por {profile.officialRecognition.planDecree} y las
        normas de evaluación, calificación y promoción del {profile.officialRecognition.evaluationDecree}.
      </ReportIntro>

      <AnnualGradesTable rows={rows} generalAverage={props.generalAverage} attendanceRate={props.attendanceRate} />

      <LinkedSubjectsNote rows={linkedRows} showWords />

      <CertificateSignatureFooter
        homeroomTeacherName={homeroomTeacherName}
        issuedAt={props.issuedAt}
        folio={props.folio}
        verificationCode={props.verificationCode}
        directorSignatureDataUri={props.directorSignatureDataUri}
        stampDataUri={props.stampDataUri}
        profile={profile}
      />
    </Page>
  );
}

/** Uso individual: un <Document> con la misma página que arriba. */
export function CertificadoAnualEstudiosDocument(props: CertificadoAnualEstudiosProps) {
  return (
    <Document title={`Informe Anual - ${props.studentName}`}>
      <CertificadoAnualEstudiosPage {...props} />
    </Document>
  );
}
