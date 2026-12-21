import type { Metadata } from "next";
import { UserPlus, Users } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Card, CardBody } from "@/components/ui/Card";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { getActiveAcademicYear, listCourseOptions, levelSortIndex } from "@/services/courses";
import { emptyMatriculaForm, mergeMatriculaForm, type MatriculaFormData } from "@/lib/matricula";
import { StaffEnrollmentWizard } from "@/features/matricula/StaffEnrollmentWizard";
import type { PrematriculaRequestRow } from "@/types/database";
import { RequestContinuity } from "@/features/matricula/RequestContinuity";
import { getContinuity } from "@/services/continuity";
import { getMatriculaFichaData } from "@/services/matricula-ficha";
import { commitmentsTemplate, responsibleFor, responsibleLine } from "@/config/enrollment-documents";
import { getEnrollmentResponsibles } from "@/services/school-config";
import { pieApplies } from "@/lib/pie";
import { studentIdentifier } from "@/lib/run";
import { getEnrollmentPieStatus, getPieBackground } from "@/services/pie-status";
import { mealsApply } from "@/lib/meals";
import { getEnrollmentMeals } from "@/services/school-meals";
import { ENROLLMENT_ROLES } from "@/lib/enrollment-roles";

export const metadata: Metadata = { title: "Nueva matrícula" };

export default async function NuevaMatriculaPage({ searchParams }: { searchParams: Promise<{ pre?: string; student?: string }> }) {
  const session = await getSessionContext();
  if (!session || !canWrite(session.roles, ENROLLMENT_ROLES)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Nueva matrícula</h1>
        <div className="mt-6">
          <EmptyState icon={Users} title="Sin acceso" description="No tienes permiso para registrar matrículas." />
        </div>
      </div>
    );
  }

  const { pre, student } = await searchParams;
  const supabase = await createClient();

  // Si viene de una pre-matrícula, la ficha parte con lo que completó la familia y el año de su campaña.
  let initial: MatriculaFormData = emptyMatriculaForm();
  let yearId: string | null = null;
  let yearLabel = "";
  let prematricula: PrematriculaRequestRow | null = null;
  if (pre) {
    const { data: request } = await supabase.from("prematricula_requests").select("*").eq("id", pre).maybeSingle();
    if (request) {
      prematricula = request as PrematriculaRequestRow;
      const { data: campaign } = await supabase
        .from("prematricula_campaigns")
        .select("academic_year_id, academic_years(year)")
        .eq("id", prematricula.campaign_id)
        .maybeSingle();
      const c = campaign as unknown as { academic_year_id: string; academic_years: { year: number } | null } | null;
      if (c) {
        yearId = c.academic_year_id;
        yearLabel = String(c.academic_years?.year ?? "");
      }
      // Las constancias que entrega el colegio las marca Inspectoría, no la familia.
      initial = {
        ...mergeMatriculaForm(prematricula.data as Partial<MatriculaFormData>),
        enrolled_at: new Date().toISOString().slice(0, 10),
        rules_informed: false,
        evaluation_rules_informed: false,
        privacy_informed: false,
        outings_informed: false,
        documents: {},
        notes: "",
        received_by: "",
      };
    }
  }

  if (!yearId) {
    const year = await getActiveAcademicYear();
    yearId = year?.id ?? null;
    yearLabel = String(year?.year ?? "");
  }

  // Continuidad (desde la lista de continuidad): la ficha parte con lo ya registrado el año anterior.
  let continuityLevel = "";
  let continuityName = "";
  let continuityPending = false;
  if (!prematricula && student && yearId) {
    const known = [...(await getContinuity(yearId)).byRun.values()].find((s) => s.studentId === student);
    const { data: years } = await supabase.from("academic_years").select("id, year");
    const previous = (years ?? []).find((y) => y.year === Number(yearLabel) - 1);
    // Igual que al imprimir la ficha: solo quien es únicamente Inspectoría no ve el RUN de los apoderados.
    const limited = session.roles.includes("inspectoria_general") && !session.roles.some((r) => ["director", "utp", "administrativo", "superadmin"].includes(r));
    const ficha = previous ? await getMatriculaFichaData(student, previous.id, limited) : null;
    if (known && ficha) {
      continuityLevel = known.projectedLevel ?? "";
      continuityName = known.name;
      continuityPending = Boolean(known.pendingResolution);
      initial = {
        ...ficha.form,
        admission_type: "Continuidad",
        level_requested: continuityLevel,
        enrolled_at: new Date().toISOString().slice(0, 10),
        rules_informed: false,
        evaluation_rules_informed: false,
        privacy_informed: false,
        outings_informed: false,
        documents: {},
        notes: "",
        received_by: "",
      };
    }
  }

  const template = commitmentsTemplate(yearLabel);
  // Responsable institucional del proceso (configurable). Quien opera queda en la auditoría.
  const responsible = template ? responsibleFor(await getEnrollmentResponsibles(), yearLabel) : null;
  if (responsible) initial = { ...initial, received_by: responsibleLine(responsible) };
  const familyAnswer = (prematricula?.data as Partial<MatriculaFormData> | undefined)?.image_authorization;

  // Situación PIE: se recupera lo ya registrado; el año anterior solo se muestra como antecedente.
  let pie: { year: number; known: boolean; background: string | null } | null = null;
  if (yearId && pieApplies(yearLabel)) {
    let studentId = continuityName ? student! : null;
    if (!studentId && studentIdentifier(initial.run, initial.ipe)) {
      const { data: found } = await supabase.from("students").select("id").eq("run", studentIdentifier(initial.run, initial.ipe)).maybeSingle();
      studentId = found?.id ?? null;
    }
    pie = { year: Number(yearLabel), known: Boolean(studentId), background: studentId ? await getPieBackground(studentId, Number(yearLabel)) : null };
    const { data: enrolled } = studentId
      ? await supabase.from("enrollments").select("id").eq("student_id", studentId).eq("academic_year_id", yearId).maybeSingle()
      : { data: null };
    initial = { ...initial, pie_status: (enrolled && (await getEnrollmentPieStatus(enrolled.id))) || "pendiente" };
  }

  // Alimentación JUNAEB: lo declarado en la pre-matrícula ya viene en la ficha; si el estudiante ya tiene matrícula
  // del año con información registrada, esa es la que se muestra. Sin información queda sin responder (nunca "No").
  if (yearId && mealsApply(yearLabel)) {
    let studentId = continuityName ? student! : null;
    if (!studentId && studentIdentifier(initial.run, initial.ipe)) {
      const { data: found } = await supabase.from("students").select("id").eq("run", studentIdentifier(initial.run, initial.ipe)).maybeSingle();
      studentId = found?.id ?? null;
    }
    const { data: enrolled } = studentId
      ? await supabase.from("enrollments").select("id").eq("student_id", studentId).eq("academic_year_id", yearId).maybeSingle()
      : { data: null };
    const saved = enrolled ? await getEnrollmentMeals(enrolled.id) : null;
    if (saved && (saved.breakfast || saved.lunch || saved.special_need)) initial = { ...initial, meals: saved };
  }

  const courseRows = yearId ? await listCourseOptions(yearId) : [];
  const courses = courseRows
    .slice()
    .sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.letter.localeCompare(b.letter, "es"))
    .map((c) => ({ id: c.id, label: c.letter ? `${c.level} ${c.letter}` : c.level }));

  // Con una sola sección del nivel pedido, el curso ya viene elegido.
  const requested = prematricula?.level_requested ?? continuityLevel;
  const candidates = requested ? courseRows.filter((c) => c.level === requested) : [];
  const initialCourseId = candidates.length === 1 ? candidates[0].id : "";

  return (
    <div className="mx-auto max-w-4xl">
      <Breadcrumbs
        items={[
          { label: "Matrícula", href: "/plataforma/matricula" },
          { label: prematricula ? "Matricular desde pre-matrícula" : "Nueva matrícula" },
        ]}
      />
      <div className="mt-2 flex items-center gap-3">
        <UserPlus className="h-6 w-6 text-brand-700" />
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Nueva matrícula {yearLabel}</h1>
          <p className="text-sm text-slate-500">
            Ficha de matrícula en 3 pasos. Si el RUN ya existe, se actualiza la ficha del estudiante (continuidad) en vez de duplicarla.
          </p>
        </div>
      </div>

      {prematricula && (
        <p className="mt-4 rounded-lg bg-brand-50 px-3.5 py-2.5 text-sm text-brand-800">
          Datos tomados de la pre-matrícula de <strong>{prematricula.student_name}</strong>. Revísalos, elige el curso y completa lo que corresponda a Inspectoría.
        </p>
      )}

      {prematricula && <RequestContinuity request={prematricula} />}
      {continuityName && (
        <p className="mt-4 rounded-lg bg-brand-50 px-3.5 py-2.5 text-sm text-brand-800">
          Continuidad de <strong>{continuityName}</strong>{continuityLevel ? <> · curso proyectado: <strong>{continuityLevel}</strong></> : null}. Confirma los datos con el apoderado/a y revisa el curso antes de guardar.
          {continuityPending && <strong> Su promoción está pendiente de resolución: el curso es provisional y podrá cambiarse una vez resuelta.</strong>}
        </p>
      )}

      <Card className="mt-6">
        <CardBody>
          {!yearId ? (
            <EmptyState icon={Users} title="Sin año académico" description="Crea o elige un año académico para matricular." />
          ) : courses.length === 0 ? (
            <EmptyState
              icon={Users}
              title={`El año ${yearLabel} no tiene cursos`}
              description="Crea los cursos del año (o prepáralos con el Traspaso de año) antes de matricular."
            />
          ) : (
            <StaffEnrollmentWizard
              academicYearId={yearId}
              yearLabel={yearLabel}
              courses={courses}
              initial={initial}
              initialCourseId={initialCourseId}
              prematriculaId={prematricula?.id ?? null}
              pie={pie}
              templatePath={template?.publicPath ?? null}
              prematriculaImageAnswer={familyAnswer === "autorizo" ? "Autorizo" : familyAnswer === "no_autorizo" ? "No autorizo" : ""}
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
