"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, UserRound, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { buttonClassName } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { emptyMatriculaForm, toRegisterPayload, type MatriculaFormData } from "@/lib/matricula";
import { MatriculaForm } from "./MatriculaForm";
import { CommitmentsFields } from "./CommitmentsFields";
import { emptyCommitments } from "@/lib/commitments";
import { santiagoToday } from "@/config/enrollment";
import { mealsAnswered, mealsApply } from "@/lib/meals";

interface Done {
  studentId: string;
  folio: string | null;
  created: boolean;
  studentName: string;
  mealsFailed: boolean;
}

/** Registro de matrícula en Inspectoría: la ficha en 3 pasos y, al guardar, todo queda registrado en una sola operación. */
export function StaffEnrollmentWizard({
  academicYearId,
  yearLabel,
  courses,
  initial,
  initialCourseId,
  prematriculaId,
  templatePath,
  prematriculaImageAnswer,
  pie,
}: {
  academicYearId: string;
  yearLabel: string;
  courses: { id: string; label: string }[];
  initial: MatriculaFormData;
  initialCourseId?: string;
  prematriculaId?: string | null;
  /** Documento de compromisos del año; sin él, la matrícula se registra como antes. */
  templatePath?: string | null;
  prematriculaImageAnswer?: string;
  /** Antecedente PIE para los años que registran la situación (desde 2027). */
  pie?: { year: number; known: boolean; background: string | null } | null;
}) {
  const router = useRouter();
  const [commitments, setCommitments] = useState(() => emptyCommitments(santiagoToday()));
  const [verified, setVerified] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [formKey, setFormKey] = useState(0);

  async function handleSubmit(data: MatriculaFormData, courseId: string): Promise<string | null> {
    const bySubstitute = Boolean(templatePath) && commitments.signer === "suplente";
    if (bySubstitute && !data.substitute.full_name.trim()) return "Elegiste que firma el apoderado/a suplente: registra su nombre en el paso 2 o cambia quién firma.";
    if (bySubstitute && !verified) return "Confirma en la tarjeta 01 que verificaste las atribuciones del apoderado/a suplente.";
    const supabase = createClient();
    const { data: result, error } = await supabase.rpc("register_student_enrollment", {
      // Con documento de compromisos, las autorizaciones se registran allí (por año), no en la ficha.
      p: toRegisterPayload(templatePath ? { ...data, image_authorization: "" } : data, { academic_year_id: academicYearId, course_id: courseId, prematricula_id: prematriculaId }),
    });
    if (error || !result) {
      console.error("[matricula] error al registrar", error);
      return error?.message?.includes("No autorizado")
        ? "No tienes permiso para registrar matrículas."
        : error?.message || "No se pudo registrar la matrícula. Revisa los datos e inténtalo de nuevo.";
    }
    // Pendiente es el estado sin registro: no se escribe, así no se pisa una confirmación ya hecha por PIE.
    let pieFailed = false;
    if (pie && (data.pie_status === "pertenece" || data.pie_status === "no_pertenece")) {
      const { error: pieError } = await supabase.rpc("set_enrollment_pie_status", { p_enrollment_id: result.enrollment_id, p_status: data.pie_status });
      if (pieError) console.error("[matricula] error al guardar la situación PIE", pieError);
      pieFailed = Boolean(pieError);
    }
    // Alimentación JUNAEB: solo se escribe lo que se respondió; sin respuesta queda "sin información".
    let mealsFailed = false;
    if (mealsApply(yearLabel) && mealsAnswered(data.meals)) {
      const { error: mealsError } = await supabase.rpc("set_enrollment_school_meals", { p_enrollment_id: result.enrollment_id, p: { ...data.meals } });
      if (mealsError) console.error("[matricula] error al guardar la alimentación escolar", mealsError);
      mealsFailed = Boolean(mealsError);
    }
    if (templatePath) {
      // La matrícula ya está confirmada: un problema al guardar las decisiones no la invalida.
      const { error: commitmentsError } = await supabase.rpc("save_enrollment_commitments", {
        p_enrollment_id: result.enrollment_id,
        p: { ...commitments },
        p_note: bySubstitute ? "Atribuciones del apoderado/a suplente verificadas" : null,
      });
      if (commitmentsError) console.error("[matricula] error al guardar compromisos", commitmentsError);
      setRedirecting(true); // evita un segundo envío mientras carga la documentación
      router.push(`/plataforma/matricula/documentacion/${result.enrollment_id}?nuevo=1${commitmentsError ? "&aviso=decisiones" : ""}${pieFailed ? "&pie=error" : ""}${mealsFailed ? "&alimentacion=error" : ""}`);
      return null;
    }
    setDone({
      studentId: result.student_id,
      folio: result.enrollment_number,
      created: result.created_student,
      studentName: `${data.first_names} ${data.paternal_last_name}`.trim(),
      mealsFailed,
    });
    return null;
  }

  if (redirecting) {
    return <p className="py-10 text-center text-sm text-slate-600">Matrícula registrada. Preparando la documentación…</p>;
  }

  if (done) {
    return (
      <Card>
        <CardBody className="space-y-4">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
            <h2 className="text-lg font-semibold">Matrícula registrada</h2>
          </div>
          <p className="text-sm text-slate-700">
            <strong>{done.studentName}</strong> quedó matriculado/a en el año {yearLabel}
            {done.folio ? <> con el folio <strong>{done.folio}</strong></> : null}. {done.created ? "Se creó su ficha de estudiante." : "Se actualizó su ficha de estudiante existente."}
          </p>
          {done.mealsFailed && (
            <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
              La alimentación escolar no se guardó: regístrala en la ficha del estudiante.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Link href={`/plataforma/estudiantes/${done.studentId}`} className={buttonClassName("primary", "sm")}>
              <UserRound className="h-4 w-4" /> Ver ficha del estudiante
            </Link>
            <a
              href={`/plataforma/api/matricula/ficha?student_id=${done.studentId}&year=${academicYearId}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName("secondary", "sm")}
            >
              <FileText className="h-4 w-4" /> Imprimir ficha de matrícula
            </a>
            <button
              type="button"
              onClick={() => {
                setDone(null);
                setFormKey((k) => k + 1);
                window.scrollTo({ top: 0 });
              }}
              className={buttonClassName("secondary", "sm")}
            >
              <UserPlus className="h-4 w-4" /> Matricular a otro estudiante
            </button>
          </div>
        </CardBody>
      </Card>
    );
  }

  return (
    <MatriculaForm
      key={formKey}
      mode="staff"
      yearLabel={yearLabel}
      courses={courses}
      // Al matricular a otro estudiante seguido, la ficha vuelve en blanco (conserva solo quien recibe).
      initial={formKey === 0 ? initial : { ...emptyMatriculaForm(), received_by: initial.received_by, pie_status: pie ? "pendiente" : "" }}
      pie={pie ? (formKey === 0 ? pie : { year: pie.year, known: false, background: null }) : undefined}
      initialCourseId={formKey === 0 ? initialCourseId : ""}
      submitLabel={templatePath ? "Confirmar e imprimir documentación completa" : "Matricular"}
      commitmentsSection={
        templatePath
          ? ({ data, rulesNotice, outingsNotice }) => (
              <CommitmentsFields
                value={commitments}
                onChange={setCommitments}
                templatePath={templatePath}
                signers={{ titular: data.guardian.full_name, suplente: data.substitute.full_name }}
                prematriculaImageAnswer={prematriculaImageAnswer}
                verification={{ checked: verified, onChange: setVerified }}
                regulationNotice={rulesNotice}
                outingsNotice={outingsNotice}
              />
            )
          : undefined
      }
      onSubmit={handleSubmit}
    />
  );
}
