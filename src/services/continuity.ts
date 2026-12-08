import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { levelSortIndex, nextLevel } from "@/lib/course-levels";
import { runKey } from "@/lib/continuity";

/**
 * Continuidad entre años (solo lectura): en qué curso estaba cada estudiante el
 * año anterior, qué curso le correspondería y si ya está matriculado. Nada de
 * esto matricula ni cambia el año anterior: la matrícula se formaliza una por
 * una en el módulo de Matrículas.
 */
export interface ContinuityStudent {
  studentId: string;
  run: string;
  name: string;
  /** Curso del año anterior ("3° Básico A"); null si no tenía matrícula activa. */
  previousCourse: string | null;
  previousLevel: string | null;
  /** Curso que le correspondería; null si egresa o no hay curso anterior. */
  projectedLevel: string | null;
  /** 'provisional': aún no hay situación final de promoción registrada (o no tienes permiso para verla). */
  basis: "promovido" | "repitente" | "provisional";
  graduates: boolean;
  /** Análisis de promoción sin resolver: el curso de destino es provisional (no impide matricular). */
  pendingResolution?: boolean;
  /** Curso en el año destino si ya está matriculado. */
  enrolledCourse: string | null;
}

type EnrollmentJoin = {
  student_id: string;
  status: string;
  courses: { level: string; letter: string } | null;
  students: { run: string; first_names: string; last_names: string; status: string } | null;
};

const label = (c: { level: string; letter: string }) => [c.level, c.letter].filter(Boolean).join(" ");

/** Mapa por RUN normalizado de quienes estaban el año anterior o ya están en el año destino. */
export async function getContinuity(targetYearId: string): Promise<{ previousYear: number | null; byRun: Map<string, ContinuityStudent> }> {
  const supabase = await createClient();
  const { data: years } = await supabase.from("academic_years").select("id, year");
  const target = (years ?? []).find((y) => y.id === targetYearId);
  const previous = target ? (years ?? []).find((y) => y.year === target.year - 1) : undefined;
  if (!target || !previous) return { previousYear: null, byRun: new Map() };

  const enrollmentsOf = (yearId: string) =>
    fetchAllRows<EnrollmentJoin>((from, to) =>
      supabase
        .from("enrollments")
        .select("student_id, status, courses(level, letter), students(run, first_names, last_names, status)")
        .eq("academic_year_id", yearId)
        .order("id")
        .range(from, to)
        .then((r) => ({ data: r.data as unknown as EnrollmentJoin[] | null, error: r.error }))
    );

  const [before, after, { data: results }, { data: unresolved }] = await Promise.all([
    enrollmentsOf(previous.id),
    enrollmentsOf(target.id),
    supabase.from("year_end_results").select("student_id, status").eq("academic_year_id", previous.id),
    supabase.rpc("promotion_pending_students", { p_year_id: previous.id }),
  ]);
  const pendingIds = new Set(unresolved ?? []);
  const resultOf = new Map((results ?? []).map((r) => [r.student_id, r.status as "promovido" | "repitente"]));

  const byRun = new Map<string, ContinuityStudent>();
  for (const e of before) {
    if (e.status !== "activa" || !e.students || !e.courses) continue;
    const pendingResolution = pendingIds.has(e.student_id);
    const basis = (pendingResolution ? undefined : resultOf.get(e.student_id)) ?? "provisional";
    const next = nextLevel(e.courses.level);
    const projectedLevel = basis === "repitente" ? e.courses.level : next;
    byRun.set(runKey(e.students.run), {
      studentId: e.student_id,
      run: e.students.run,
      name: `${e.students.last_names}, ${e.students.first_names}`,
      previousCourse: label(e.courses),
      previousLevel: e.courses.level,
      projectedLevel,
      basis,
      graduates: !projectedLevel,
      pendingResolution,
      enrolledCourse: null,
    });
  }
  for (const e of after) {
    if (e.status !== "activa" || !e.students || !e.courses) continue;
    const key = runKey(e.students.run);
    const found = byRun.get(key);
    if (found) found.enrolledCourse = label(e.courses);
    else {
      byRun.set(key, {
        studentId: e.student_id,
        run: e.students.run,
        name: `${e.students.last_names}, ${e.students.first_names}`,
        previousCourse: null,
        previousLevel: null,
        projectedLevel: null,
        basis: "provisional",
        graduates: false,
        enrolledCourse: label(e.courses),
      });
    }
  }
  return { previousYear: previous.year, byRun };
}

/** Estudiantes del año anterior, ordenados por curso y apellido. */
export function previousStudents(byRun: Map<string, ContinuityStudent>): ContinuityStudent[] {
  return [...byRun.values()]
    .filter((s) => s.previousLevel)
    .sort((a, b) => levelSortIndex(a.previousLevel!) - levelSortIndex(b.previousLevel!) || a.name.localeCompare(b.name, "es"));
}
