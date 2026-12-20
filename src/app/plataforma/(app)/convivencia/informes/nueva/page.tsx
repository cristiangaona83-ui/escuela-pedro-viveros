import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardBody } from "@/components/ui/Card";
import { listReportTypes } from "@/services/psychologistReports";
import { listPieRecords } from "@/services/pie-records";
import { listCases } from "@/services/convivencia";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { PsychologistReportForm, type StudentOption, type CaseOption } from "@/features/convivencia/PsychologistReportForm";

export const metadata: Metadata = { title: "Nuevo informe — Convivencia Educativa" };

const CREATE_ROLES = ["director", "superadmin", "psicologo"] as const;
const CASE_VISIBLE_ROLES = ["director", "superadmin", "convivencia"] as const;

export default async function NuevoInformePage() {
  const session = await getSessionContext();
  if (!canWrite(session?.roles ?? [], [...CREATE_ROLES])) redirect("/plataforma/convivencia/informes");

  const canSeeCases = canWrite(session?.roles ?? [], [...CASE_VISIBLE_ROLES]);
  const [reportTypes, pieRecords, cases] = await Promise.all([
    listReportTypes(),
    listPieRecords(),
    canSeeCases ? listCases() : Promise.resolve([]),
  ]);

  // Universo de estudiantes disponible para el informe: los ya visibles
  // para el profesional vía PIE (RLS: pie_records propios para psicologo).
  // No se amplía el acceso a estudiantes fuera de ese alcance en esta fase.
  const studentsMap = new Map<string, StudentOption>();
  for (const r of pieRecords) {
    if (r.students) studentsMap.set(r.student_id, { id: r.student_id, first_names: r.students.first_names, last_names: r.students.last_names });
  }
  const students: StudentOption[] = Array.from(studentsMap.values()).sort((a, b) => a.last_names.localeCompare(b.last_names, "es"));
  const caseOptions: CaseOption[] = cases.map((c) => ({ id: c.id, folio: c.folio, title: c.title }));

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/plataforma/convivencia/informes" className="text-xs font-medium text-brand-700 hover:underline">
        ← Informes profesionales
      </Link>
      <h2 className="mt-2 text-lg font-semibold text-slate-900">Nuevo informe profesional</h2>
      <Card className="mt-4">
        <CardBody>
          <PsychologistReportForm reportTypes={reportTypes} students={students} cases={caseOptions} />
        </CardBody>
      </Card>
    </div>
  );
}
