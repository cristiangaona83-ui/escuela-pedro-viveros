import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, FolderCheck, Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { buttonClassName } from "@/components/ui/Button";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { DOCUMENT_ROLES, getEnrollmentDocumentation, getEnrollmentSummary } from "@/services/enrollment-documents";
import { commitmentsTemplate } from "@/config/enrollment-documents";
import { DocumentationPanel } from "@/features/matricula/DocumentationPanel";

export const metadata: Metadata = { title: "Documentación de matrícula" };

export default async function EnrollmentDocumentationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string; aviso?: string; pie?: string; alimentacion?: string }>;
}) {
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, [...DOCUMENT_ROLES])) {
    return <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para ver la documentación de matrícula." />;
  }

  const [{ id }, { nuevo, aviso, pie, alimentacion }] = await Promise.all([params, searchParams]);
  const summary = await getEnrollmentSummary(id);
  if (!summary) notFound();
  const documentation = await getEnrollmentDocumentation(summary);
  const template = commitmentsTemplate(summary.year);

  return (
    <div className="mx-auto max-w-4xl">
      <Breadcrumbs
        items={[
          { label: "Matrícula", href: "/plataforma/matricula" },
          { label: "Documentación", href: `/plataforma/matricula/documentacion?anio=${summary.academicYearId}` },
          { label: summary.studentName },
        ]}
      />
      <div className="mt-2 flex items-center gap-3">
        <FolderCheck className="h-6 w-6 text-brand-700" />
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{summary.studentName}</h1>
          <p className="text-sm text-slate-500">
            Matrícula {summary.year} · {summary.course}
            {summary.folio ? ` · Folio ${summary.folio}` : ""} ·{" "}
            <Link href={`/plataforma/estudiantes/${summary.studentId}`} className="font-medium text-brand-700 hover:underline">
              Ficha del estudiante
            </Link>
          </p>
        </div>
      </div>

      {nuevo && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0" /> Matrícula registrada. Revisa la vista previa e imprime.
          </span>
          <span className="flex flex-wrap gap-2">
            <Link href="/plataforma/matricula/prematricula" className={buttonClassName("secondary", "sm")}>Volver a pre-matrículas</Link>
            <Link href="/plataforma/matricula/nueva" className={buttonClassName("secondary", "sm")}>Matricular a otro estudiante</Link>
          </span>
        </div>
      )}
      {aviso === "decisiones" && (
        <p className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          La matrícula quedó registrada, pero las decisiones de compromisos y autorizaciones no se guardaron. Márcalas abajo y presiona «Guardar decisiones» antes de imprimir.
        </p>
      )}

      {pie === "error" && (
        <p className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          La matrícula quedó registrada, pero la situación PIE no se guardó.{" "}
          <Link href={`/plataforma/estudiantes/${summary.studentId}?tab=pie`} className="font-medium underline">Regístrala en la ficha del estudiante</Link> antes de imprimir.
        </p>
      )}

      {alimentacion === "error" && (
        <p className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          La matrícula quedó registrada, pero la alimentación escolar no se guardó.{" "}
          <Link href={`/plataforma/estudiantes/${summary.studentId}`} className="font-medium underline">Regístrala en la ficha del estudiante</Link> antes de imprimir.
        </p>
      )}

      <div className="mt-6">
        <DocumentationPanel
          key={JSON.stringify(documentation.commitments)}
          enrollmentId={summary.id}
          year={summary.year}
          templatePath={template?.publicPath ?? null}
          commitments={documentation.commitments}
          signers={documentation.signers}
          prematriculaImageAnswer={documentation.prematriculaImageAnswer}
          files={documentation.files}
          signatures={documentation.signatures}
          history={documentation.history}
          autoPreview={Boolean(nuevo) && !aviso && !pie && !alimentacion}
        />
      </div>
    </div>
  );
}
