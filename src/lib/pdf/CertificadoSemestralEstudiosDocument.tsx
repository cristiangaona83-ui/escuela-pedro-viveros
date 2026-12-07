import { Document, Page, View, Text } from "@react-pdf/renderer";
import { pdfStyles } from "./styles";
import { CertificateInstitutionalHeader, LinkedSubjectsNote, CertificateSignatureFooter, compactHeading } from "./OfficialCertificateShared";
import { ReportIntro, SemesterGradesTable, StudentIdentification } from "./AcademicReportShared";
import type { SubjectAverageRow, LinkedSubjectRow } from "./OfficialCertificateShared";
import type { InstitutionalProfile } from "@/services/school-config";

export interface CertificadoSemestralEstudiosProps {
  folio: string;
  studentName: string;
  studentRun: string;
  courseFormalName: string;
  periodName: string;
  year: number;
  rows: SubjectAverageRow[];
  linkedRows: LinkedSubjectRow[];
  generalAverage: number | null;
  attendanceRate: number | null;
  /** false cuando el semestre no tiene fechas: la asistencia es la del año a la fecha y se rotula así. */
  semesterAttendance: boolean;
  /** Observación registrada para este estudiante y semestre; sin ella no se imprime el apartado. */
  observation: string | null;
  homeroomTeacherName: string | null;
  issuedAt: string;
  verificationCode: string;
  directorSignatureDataUri?: string | null;
  stampDataUri?: string | null;
  profile: InstitutionalProfile;
}

/** Informe Semestral: rendimiento del estudiante durante un semestre. Solo el <Page>, para la impresión masiva. */
export function CertificadoSemestralEstudiosPage(props: CertificadoSemestralEstudiosProps) {
  const { studentName, studentRun, courseFormalName, periodName, year, rows, linkedRows, homeroomTeacherName, observation, profile } = props;
  return (
    <Page size="A4" style={[pdfStyles.page, { padding: 30 }]}>
      <CertificateInstitutionalHeader title="INFORME SEMESTRAL DE CALIFICACIONES" year={year} profile={profile} />
      <StudentIdentification
        studentName={studentName}
        studentRun={studentRun}
        courseName={courseFormalName}
        year={year}
        periodName={periodName}
        homeroomTeacherName={homeroomTeacherName}
      />
      <ReportIntro>
        Rendimiento académico del semestre, según el Plan y Programas de Estudio aprobado por {profile.officialRecognition.planDecree} y las
        normas de evaluación del {profile.officialRecognition.evaluationDecree}.
      </ReportIntro>

      <SemesterGradesTable
        rows={rows}
        generalAverage={props.generalAverage}
        attendanceRate={props.attendanceRate}
        attendanceLabel={props.semesterAttendance ? "Porcentaje de asistencia semestral" : "Porcentaje de asistencia del año a la fecha"}
      />

      <LinkedSubjectsNote rows={linkedRows} showWords />

      {observation && (
        <View style={{ marginTop: 8 }} wrap={false}>
          <Text style={compactHeading}>Observaciones</Text>
          <View style={{ borderWidth: 1, borderColor: "#cfded6", padding: 6 }}>
            <Text style={{ fontSize: 9, lineHeight: 1.4, textAlign: "justify" }}>{observation}</Text>
          </View>
        </View>
      )}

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
export function CertificadoSemestralEstudiosDocument(props: CertificadoSemestralEstudiosProps) {
  return (
    <Document title={`Informe Semestral - ${props.studentName}`}>
      <CertificadoSemestralEstudiosPage {...props} />
    </Document>
  );
}
