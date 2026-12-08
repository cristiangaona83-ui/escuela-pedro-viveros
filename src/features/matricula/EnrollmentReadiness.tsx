import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAcademicYear, listAcademicYears } from "@/services/courses";
import { getContinuity, previousStudents } from "@/services/continuity";
import { COURSE_LEVEL_ORDER } from "@/lib/course-levels";

/** Estado de preparación del año que se está matriculando (el siguiente al vigente). */
export async function EnrollmentReadiness() {
  const [current, years] = await Promise.all([getCurrentAcademicYear(), listAcademicYears()]);
  const next = years.find((y) => y.year === (current?.year ?? 0) + 1);
  if (!next) return null;

  const supabase = await createClient();
  const [{ data: courses }, { data: requests }, { count: enrolled }, { byRun }] = await Promise.all([
    supabase.from("courses").select("level, homeroom_teacher_id, homeroom_name, combined_group").eq("academic_year_id", next.id).eq("active", true),
    supabase.from("prematricula_requests").select("status, prematricula_campaigns!inner(academic_year_id)").eq("prematricula_campaigns.academic_year_id", next.id),
    supabase.from("enrollments").select("id", { count: "exact", head: true }).eq("academic_year_id", next.id).eq("status", "activa"),
    getContinuity(next.id),
  ]);

  const list = courses ?? [];
  const missing = COURSE_LEVEL_ORDER.filter((level) => !list.some((c) => c.level === level));
  const withoutHomeroom = list.filter((c) => !c.homeroom_teacher_id && !c.homeroom_name);
  const withoutAccount = list.filter((c) => !c.homeroom_teacher_id && c.homeroom_name);
  const received = requests ?? [];
  const pendingRequests = received.filter((r) => r.status !== "matriculada" && r.status !== "rechazada").length;
  const continuing = previousStudents(byRun).filter((s) => !s.graduates);
  const pendingContinuity = continuing.filter((s) => !s.enrolledCourse).length;
  const ready = missing.length === 0;

  const items: [string, string][] = [
    ["Cursos", `${COURSE_LEVEL_ORDER.length - missing.length} de ${COURSE_LEVEL_ORDER.length}`],
    ["Cursos con profesor/a jefe", `${list.length - withoutHomeroom.length} de ${list.length}`],
    ["Cursos combinados", String(list.filter((c) => c.combined_group).length)],
    ["Pre-matrículas recibidas", String(received.length)],
    ["Pre-matrículas sin resolver", String(pendingRequests)],
    ["Matrículas confirmadas", String(enrolled ?? 0)],
    ["Continuidad pendiente", `${pendingContinuity} de ${continuing.length}`],
  ];

  return (
    <Card className="mt-6">
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">Preparación del año {next.year}</h2>
          <Badge tone={ready ? "success" : "danger"}>
            {ready ? <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> : <AlertTriangle className="mr-1 h-3.5 w-3.5" />}
            {ready ? "Habilitado para matricular" : "Faltan cursos"}
          </Badge>
        </div>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(([name, value]) => (
            <div key={name}>
              <dt className="text-xs text-slate-500">{name}</dt>
              <dd className="text-lg font-semibold text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
        {missing.length > 0 && <p className="text-sm text-red-700">Faltan cursos: {missing.join(", ")}.</p>}
        {(withoutHomeroom.length > 0 || withoutAccount.length > 0) && (
          <p className="text-justify text-xs text-slate-500">
            Pendiente, sin impedir la matrícula:{" "}
            {withoutHomeroom.length > 0 && <>jefatura sin asignar en {withoutHomeroom.map((c) => c.level).join(", ")}. </>}
            {withoutAccount.length > 0 && <>{withoutAccount.map((c) => `${c.homeroom_name} (${c.level})`).join(", ")} aún sin cuenta institucional. </>}
          </p>
        )}
        <p className="text-justify text-xs text-slate-500">Horarios, carga docente y planificaciones se pueden configurar después de iniciada la matrícula.</p>
        <Link href="/plataforma/matricula/continuidad" className="inline-block text-sm font-medium text-brand-700 hover:underline">
          Ver continuidad de estudiantes
        </Link>
      </CardBody>
    </Card>
  );
}
