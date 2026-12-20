import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card, CardBody } from "@/components/ui/Card";
import { getCaseDetail } from "@/services/convivencia";
import { listStudentGuardiansFull } from "@/services/guardians";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { CaseMinuteForm } from "@/features/convivencia/CaseMinuteForm";
import type { GuardianOption } from "@/features/convivencia/InterviewForm";
import type { CaseMinuteModule } from "@/types/database";

export const metadata: Metadata = { title: "Nueva acta — Convivencia Educativa" };

const FULL_ROLES = ["director", "superadmin", "convivencia"] as const;
const OPERATE_ROLES = ["director", "superadmin", "convivencia", "inspectoria_general"] as const;

export default async function NuevaActaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [caseDetail, session] = await Promise.all([getCaseDetail(id), getSessionContext()]);
  if (!caseDetail) notFound();

  const canManage = canWrite(session?.roles ?? [], [...FULL_ROLES]);
  const canOperate = canWrite(session?.roles ?? [], [...OPERATE_ROLES]);
  if (!canOperate) redirect(`/plataforma/convivencia/casos/${id}`);

  // El módulo del acta queda fijado por quién la redacta: Inspectoría solo
  // puede redactar actas propias de su gestión (module = 'inspectoria');
  // Convivencia/Dirección redactan module = 'convivencia'.
  const minuteModule: CaseMinuteModule = canManage ? "convivencia" : "inspectoria";

  const guardianLists = await Promise.all(caseDetail.students.map((s) => listStudentGuardiansFull(s.student.id)));
  const guardians: GuardianOption[] = guardianLists.flatMap((list, i) =>
    list.map((g) => ({
      id: g.guardian.id,
      full_name: g.guardian.full_name,
      studentLabel: `${caseDetail.students[i].student.last_names}, ${caseDetail.students[i].student.first_names}`,
    }))
  );

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/plataforma/convivencia/casos/${id}`} className="text-xs font-medium text-brand-700 hover:underline">
        ← Caso N.º {caseDetail.folio}
      </Link>
      <h2 className="mt-2 text-lg font-semibold text-slate-900">Nueva acta</h2>
      <p className="text-sm text-slate-500">Se registrará como acta de {minuteModule === "convivencia" ? "Convivencia Educativa" : "Inspectoría General"}.</p>
      <Card className="mt-4">
        <CardBody>
          <CaseMinuteForm caseId={id} module={minuteModule} students={caseDetail.students.map((s) => s.student)} guardians={guardians} />
        </CardBody>
      </Card>
    </div>
  );
}
