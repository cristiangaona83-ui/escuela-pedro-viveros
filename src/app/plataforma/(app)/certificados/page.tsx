import type { Metadata } from "next";
import { Award } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDate } from "@/lib/utils";
import { listCertificates, listAlumnoRegularCourseFolders } from "@/services/certificates";
import { ALUMNO_REGULAR_ROLES } from "@/lib/certificate-roles";
import { AlumnoRegularCourseBrowser } from "@/features/certificates/AlumnoRegularCourseBrowser";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { ENROLLMENT_CERTIFICATE_ROLES } from "@/lib/enrollment-roles";
import { WITHDRAW_ROLES, WITHDRAWAL_DOCUMENT_ROLES, isWithdrawalCertType } from "@/lib/withdrawal-roles";
import { RetiroCourseBrowser } from "@/features/certificates/RetiroCourseBrowser";
import { listRetiroCourseFolders } from "@/services/withdrawal-documents";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Certificados" };

const CERT_LABELS: Record<string, string> = {
  alumno_regular: "Alumno Regular",
  informe_semestral: "Informe Semestral",
  informe_anual: "Informe Anual",
  cierre_anio: "Cierre de Año",
  certificado_matricula: "Certificado de Matrícula",
  constancia_retiro: "Constancia de retiro",
  certificado_traslado: "Certificado de traslado",
};


export default async function CertificadosPage() {
  const [certificates, { academicYearId, academicYear, folders }, session] = await Promise.all([
    listCertificates(),
    listAlumnoRegularCourseFolders(),
    getSessionContext(),
  ]);
  const roles = session?.roles ?? [];
  const canIssueEnrollmentCertificate = canWrite(roles, ENROLLMENT_CERTIFICATE_ROLES);
  const canIssueAlumnoRegular = canWrite(roles, [...ALUMNO_REGULAR_ROLES]);
  const canSeeWithdrawalDocuments = canWrite(roles, WITHDRAWAL_DOCUMENT_ROLES);
  const retiroFolders = canSeeWithdrawalDocuments && academicYearId ? await listRetiroCourseFolders(await createClient(), academicYearId) : [];

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Certificados</h1>
      <p className="mt-1 text-sm text-slate-500">Certificados de Alumno Regular y de Matrícula, y documentos de retiro, con folio único y verificación pública.</p>

      {canIssueAlumnoRegular && (
        <Card className="mt-6">
          <CardBody>
            <h2 className="font-semibold text-slate-900">Certificado de Alumno Regular</h2>
            <p className="mt-1 text-sm text-slate-500">Selecciona el curso del estudiante para generar el certificado.</p>
            <div className="mt-4">
              <AlumnoRegularCourseBrowser folders={folders} academicYearId={academicYearId} />
            </div>
          </CardBody>
        </Card>
      )}

      {canIssueEnrollmentCertificate && (
        <Card className="mt-6">
          <CardBody>
            <h2 className="font-semibold text-slate-900">Certificado de Matrícula {academicYear ?? ""}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Acredita la matrícula vigente del año, con curso y número de matrícula. Cambia el año con el selector de la barra superior.
            </p>
            <div className="mt-4">
              <AlumnoRegularCourseBrowser
                folders={folders}
                academicYearId={academicYearId}
                endpoint="/plataforma/api/certificados/matricula"
                buttonLabel="Certificado de Matrícula"
              />
            </div>
          </CardBody>
        </Card>
      )}

      {canSeeWithdrawalDocuments && (
        <Card className="mt-6">
          <CardBody>
            <h2 className="font-semibold text-slate-900">Retiros: Constancia de retiro y Certificado de traslado</h2>
            <p className="mt-1 text-sm text-slate-500">
              Selecciona el curso y presiona al estudiante. Si fue retirado, descarga e imprime sus documentos oficiales. Si sigue
              matriculado, puedes ver una vista previa; los oficiales se emiten solos al registrar el retiro.
            </p>
            <div className="mt-4">
              <RetiroCourseBrowser
                folders={retiroFolders}
                academicYearId={academicYearId}
                year={academicYear}
                canWithdraw={canWrite(roles, WITHDRAW_ROLES)}
              />
            </div>
          </CardBody>
        </Card>
      )}

      <Card className="mt-6">
        <CardBody>
          <h2 className="mb-4 font-semibold text-slate-900">Certificados emitidos</h2>
          {certificates.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Folio</th>
                      <th className="py-2 pr-4">Tipo</th>
                      <th className="py-2 pr-4">Estudiante</th>
                      <th className="py-2 pr-4">Emisión</th>
                      <th className="py-2 pr-4">Estado</th>
                      <th className="py-2">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {certificates.map((c) => {
                      const cert = c as unknown as {
                        id: string; folio: string; cert_type: string; issued_at: string; status: string;
                        students: { first_names: string; last_names: string } | null;
                      };
                      return (
                        <tr key={cert.id}>
                          <td className="py-2.5 pr-4 font-mono text-xs text-slate-600">{cert.folio}</td>
                          <td className="py-2.5 pr-4 text-slate-600">{CERT_LABELS[cert.cert_type] ?? cert.cert_type}</td>
                          <td className="py-2.5 pr-4 text-slate-800">
                            {cert.students ? `${cert.students.last_names}, ${cert.students.first_names}` : "—"}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-500">{formatDate(cert.issued_at)}</td>
                          <td className="py-2.5 pr-4">
                            <Badge tone={cert.status === "vigente" ? "success" : "danger"}>{cert.status}</Badge>
                          </td>
                          <td className="py-2.5 text-xs">
                            {isWithdrawalCertType(cert.cert_type) ? (
                              <a href={`/plataforma/api/certificados/retiro/${cert.id}/pdf?descargar=1`} className="font-medium text-brand-700 hover:underline">
                                Descargar
                              </a>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={Award} title="Sin certificados emitidos" description="Los certificados generados aparecerán aquí con su folio y estado." />
            )}
        </CardBody>
      </Card>
    </div>
  );
}
