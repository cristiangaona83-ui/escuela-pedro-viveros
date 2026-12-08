import { createClient } from "@/lib/supabase/server";
import { levelSortIndex } from "@/lib/course-levels";
import { getContinuity, previousStudents } from "@/services/continuity";

export interface RolloverCourse {
  level: string;
  letter: string;
  label: string;
  /** El año destino ya tiene este curso: se conserva tal como está. */
  exists: boolean;
  combined: boolean;
  sourceHomeroom: string | null;
  targetHomeroom: string | null;
}

export interface RolloverPlan {
  courses: RolloverCourse[];
  /** Proyección informativa por curso de destino; no se matricula a nadie. */
  projected: { level: string; count: number; provisional: number }[];
  graduating: number;
  alreadyEnrolled: number;
  warnings: string[];
}

type CourseRow = {
  level: string;
  letter: string;
  combined_group: string | null;
  homeroom_name: string | null;
  profiles: { full_name: string } | null;
};

/**
 * Vista previa del traspaso de estructura de un año a otro. Solo lectura: lo que
 * se ejecuta es la ruta /plataforma/api/traspaso-anio, que únicamente crea los
 * cursos que falten (y, si se pide, copia la jefatura a los que crea).
 */
export async function getRolloverPlan(fromYearId: string, toYearId: string): Promise<RolloverPlan> {
  const supabase = await createClient();
  const select = "level, letter, combined_group, homeroom_name, profiles!courses_homeroom_teacher_id_fkey(full_name)";
  const [{ data: source }, { data: target }, continuity] = await Promise.all([
    supabase.from("courses").select(select).eq("academic_year_id", fromYearId).eq("active", true),
    supabase.from("courses").select(select).eq("academic_year_id", toYearId),
    getContinuity(toYearId),
  ]);

  const homeroom = (c: CourseRow | undefined) => c?.profiles?.full_name ?? c?.homeroom_name ?? null;
  const targetRows = (target ?? []) as unknown as CourseRow[];

  const courses = ((source ?? []) as unknown as CourseRow[])
    .map((c) => {
      const existing = targetRows.find((t) => t.level === c.level && t.letter === c.letter);
      return {
        level: c.level,
        letter: c.letter,
        label: [c.level, c.letter].filter(Boolean).join(" "),
        exists: Boolean(existing),
        combined: Boolean((existing ?? c).combined_group),
        sourceHomeroom: homeroom(c),
        targetHomeroom: homeroom(existing),
      };
    })
    .sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.letter.localeCompare(b.letter, "es"));

  const students = previousStudents(continuity.byRun);
  const byLevel = new Map<string, { count: number; provisional: number }>();
  for (const s of students) {
    if (!s.projectedLevel) continue;
    const row = byLevel.get(s.projectedLevel) ?? { count: 0, provisional: 0 };
    row.count += 1;
    if (s.basis === "provisional") row.provisional += 1;
    byLevel.set(s.projectedLevel, row);
  }
  const projected = [...byLevel].map(([level, v]) => ({ level, ...v })).sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level));

  const warnings: string[] = [];
  for (const c of courses) if (c.exists && !c.targetHomeroom) warnings.push(`${c.label} ya existe en el año destino, pero sin profesor/a jefe.`);
  for (const p of projected) {
    if (!courses.some((c) => c.level === p.level)) warnings.push(`Hay ${p.count} estudiante(s) proyectados a ${p.level}, que no tiene curso.`);
  }

  return {
    courses,
    projected,
    graduating: students.filter((s) => s.graduates).length,
    alreadyEnrolled: students.filter((s) => s.enrolledCourse).length,
    warnings,
  };
}
