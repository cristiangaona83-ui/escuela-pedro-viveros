import { createClient } from "@/lib/supabase/server";
import { DEFAULT_GRADING_CONFIG, roundGrade, computeWeightedAverage } from "@/config/grading";
import { sortByOfficialSubjectOrder, isExcludedFromReports, isTaller } from "@/config/curriculum-subjects";
import type { SubjectAverageRow, LinkedSubjectRow, PartialGrade, PeriodAverage } from "@/lib/pdf/OfficialCertificateShared";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

export interface StudentReportData {
  studentId: string;
  studentName: string;
  studentRun: string;
  courseLabel: string;
  courseLevel: string;
  courseLetter: string;
  courseId: string;
  rows: SubjectAverageRow[];
  /** Asignaturas vinculadas a otra (ej. un Taller vinculado a Lenguaje, ver 0053_subjects_linked_subject.sql) -- no aparecen en `rows` ni cuentan aparte en el promedio general: sus notas ya quedaron incorporadas al promedio de la asignatura troncal a la que apuntan. Se listan aquí solo a modo informativo, para el apartado "Talleres complementarios" del informe. */
  linkedRows: LinkedSubjectRow[];
  generalAverage: number | null;
}

interface EvaluationRow {
  id: string;
  subject_id: string;
  weight: number;
  eval_date: string | null;
  created_at: string;
  academic_periods: { name: string; order_index: number } | null;
  subjects: { name: string; linked_subject_id: string | null; report_mode: "nota" | "concepto" } | null;
}

/** Datos de evaluación que se leen para los informes (mismo select en el informe individual y el masivo). */
const EVALUATION_SELECT = "id, subject_id, weight, eval_date, created_at, academic_periods(name, order_index), subjects(name, linked_subject_id, report_mode)";

type ScoreEntry = { score: number | null; weight: number; sortKey: string; period: { name: string; order: number } };

/** Orden de las notas parciales: período, fecha de la evaluación y, a igual fecha, la que se creó primero. */
function evaluationSortKey(e: EvaluationRow): string {
  const order = String(e.academic_periods?.order_index ?? 99).padStart(2, "0");
  return `${order}|${e.eval_date ?? "9999-12-31"}|${e.created_at}`;
}

/**
 * Notas parciales con valor (las pendientes no se listan), en orden, el promedio de cada período (mismo cálculo
 * que el certificado de ese semestre) y si las ponderaciones de la asignatura difieren.
 */
function partialGrades(scores: ScoreEntry[]): { grades: PartialGrade[]; periodAverages: PeriodAverage[]; weighted: boolean } {
  const periods = new Map(scores.map((s) => [s.period.order, s.period.name]));
  const periodAverages = [...periods]
    .sort(([a], [b]) => a - b)
    .map(([order, name]) => ({ order, name, average: computeWeightedAverage(scores.filter((s) => s.period.order === order), DEFAULT_GRADING_CONFIG) }));
  const graded = scores.filter((s) => s.score !== null && s.score !== undefined).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  return {
    grades: graded.map((s) => ({ score: s.score as number, periodName: s.period.name, periodOrder: s.period.order })),
    periodAverages,
    weighted: new Set(graded.map((s) => Number(s.weight || 1))).size > 1,
  };
}
type SubjectBucket = { name: string; linkedTo: string | null; concept: boolean; scores: ScoreEntry[] };

/**
 * Arma las filas de asignaturas de un estudiante a partir de las
 * evaluaciones de su curso/período -- misma fórmula para el informe
 * individual y el masivo, para que nunca muestren números distintos.
 *
 * Una asignatura vinculada a otra (`linked_subject_id` no nulo, ej. un
 * Taller vinculado a Lenguaje) NO aparece como fila propia en la tabla
 * principal: sus evaluaciones se suman al mismo pool de la asignatura
 * troncal de destino, como si fueran evaluaciones de esa asignatura --
 * así el promedio de Lenguaje que se muestra ya las incorpora, y el
 * promedio general (que se calcula sobre `rows`) nunca las cuenta dos
 * veces ni por separado. El Taller igual se reporta en `linkedRows`, con
 * su propio promedio aislado, solo para mostrarlo en el apartado
 * "Talleres complementarios" -- ese número nunca se sale de ahí.
 *
 * El vínculo Taller→troncal no depende del nombre de la asignatura, solo de
 * que `linked_subject_id` esté seteado. La única excepción por nombre es
 * `isExcludedFromReports` (hoy solo Orientación): esas asignaturas se
 * evalúan y califican con normalidad en Evaluaciones/Calificaciones, pero no
 * figuran en el certificado oficial ni cuentan en el promedio general (ver
 * comentario de esa función en curriculum-subjects.ts).
 *
 * Con `excludeTalleres` (informes Semestral, Anual y de Cierre de Año) los
 * talleres -- por nombre ("Taller N") o por tener `linked_subject_id` -- se
 * descartan antes de todo lo anterior: no aparecen, no tienen apartado
 * "Talleres complementarios" y no suman al promedio de la asignatura
 * troncal ni al general.
 *
 * `rows` se ordena según el Plan de Estudio oficial del ciclo de
 * `courseLevel` (ver src/config/curriculum-subjects.ts), no alfabéticamente.
 */
function buildSubjectReport(
  evaluations: EvaluationRow[],
  scoreByEvalId: Map<string, number | null>,
  courseLevel: string,
  excludeTalleres: boolean
): { rows: SubjectAverageRow[]; linkedRows: LinkedSubjectRow[] } {
  const bySubject = new Map<string, SubjectBucket>();
  for (const e of evaluations) {
    if (isExcludedFromReports(e.subjects?.name)) continue;
    // Informes sin talleres: ni aparecen ni suman al promedio de la asignatura troncal a la que estén vinculados.
    if (excludeTalleres && (isTaller(e.subjects?.name) || e.subjects?.linked_subject_id)) continue;
    const entry: SubjectBucket =
      bySubject.get(e.subject_id) ?? {
        name: e.subjects?.name ?? "Asignatura",
        linkedTo: e.subjects?.linked_subject_id ?? null,
        concept: e.subjects?.report_mode === "concepto",
        scores: [],
      };
    entry.scores.push({
      score: scoreByEvalId.get(e.id) ?? null,
      weight: e.weight,
      sortKey: evaluationSortKey(e),
      period: { name: e.academic_periods?.name ?? "", order: e.academic_periods?.order_index ?? 99 },
    });
    bySubject.set(e.subject_id, entry);
  }

  // Asignaturas troncales (sin vínculo): parten con sus propias evaluaciones; más abajo absorben las de cualquier Taller que apunte a ellas.
  const mainScores = new Map<string, { name: string; concept: boolean; scores: ScoreEntry[] }>();
  for (const [id, bucket] of bySubject) {
    if (bucket.linkedTo === null) mainScores.set(id, { name: bucket.name, concept: bucket.concept, scores: [...bucket.scores] });
  }

  const linkedRows: LinkedSubjectRow[] = [];
  for (const [, bucket] of bySubject) {
    if (bucket.linkedTo === null) continue;
    const target = mainScores.get(bucket.linkedTo);
    if (target) target.scores.push(...bucket.scores);
    const linkedToName = target?.name ?? bySubject.get(bucket.linkedTo)?.name ?? "otra asignatura";
    linkedRows.push({ subjectName: bucket.name, average: computeWeightedAverage(bucket.scores, DEFAULT_GRADING_CONFIG), linkedToName });
  }

  const unsortedRows = Array.from(mainScores.values()).map((s) => {
    // Exactamente las notas que entran al promedio (incluidas las de un Taller absorbido, si lo hay).
    const partial = partialGrades(s.scores);
    return {
      subjectName: s.name,
      concept: s.concept,
      // Promedio final de la asignatura: promedio de sus semestres. En un informe semestral hay un solo período.
      average: meanOf(partial.periodAverages.map((p) => p.average)),
      ...partial,
    };
  });
  // Las asignaturas con concepto van al final, después de las que promedian.
  const rows = sortByOfficialSubjectOrder(unsortedRows, courseLevel).sort((a, b) => Number(a.concept) - Number(b.concept));
  linkedRows.sort((a, b) => a.subjectName.localeCompare(b.subjectName));

  return { rows, linkedRows };
}

/** Promedio simple de las notas con valor (semestres de una asignatura, o asignaturas del promedio general). */
function meanOf(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null);
  return valid.length ? roundGrade(valid.reduce((a, b) => a + b, 0) / valid.length, DEFAULT_GRADING_CONFIG) : null;
}

function generalAverageFromRows(rows: SubjectAverageRow[]): number | null {
  // Las asignaturas con concepto no inciden en el promedio general ni en la promoción.
  return meanOf(rows.filter((r) => !r.concept).map((r) => r.average));
}

export interface ReportOptions {
  /** Deja fuera los talleres: no se muestran ni inciden en ningún promedio (Semestral, Anual y Cierre de Año). */
  excludeTalleres?: boolean;
}

export async function getStudentSubjectAverages(
  studentId: string,
  academicYearId: string,
  periodId?: string,
  options: ReportOptions = {}
): Promise<StudentReportData | null> {
  const supabase = await createClient();

  const { data: student } = await supabase.from("students").select("first_names, last_names, run").eq("id", studentId).maybeSingle();
  if (!student) return null;

  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("courses(id, level, letter)")
    .eq("student_id", studentId)
    .eq("academic_year_id", academicYearId)
    .maybeSingle();

  const course = (enrollment as unknown as { courses: { id: string; level: string; letter: string } | null } | null)?.courses;
  if (!course) return null;

  let evalQuery = supabase
    .from("evaluations")
    .select(EVALUATION_SELECT)
    .eq("course_id", course.id);
  if (periodId) evalQuery = evalQuery.eq("period_id", periodId);
  const { data: evaluations, error: evaluationsError } = await evalQuery;
  // Un informe en blanco por una consulta fallida se confundiría con "sin notas".
  if (evaluationsError) throw new Error(`No se pudieron leer las evaluaciones: ${evaluationsError.message}`);
  const evaluationRows = (evaluations ?? []) as unknown as EvaluationRow[];

  const evalIds = evaluationRows.map((e) => e.id);
  const grades = evalIds.length
    ? await fetchAllRows((from, to) => supabase.from("grades").select("evaluation_id, score").eq("student_id", studentId).in("evaluation_id", evalIds).order("id").range(from, to))
    : [];

  const scoreByEval = new Map(grades.map((g) => [g.evaluation_id, g.score]));
  const { rows, linkedRows } = buildSubjectReport(evaluationRows, scoreByEval, course.level, Boolean(options.excludeTalleres));
  const generalAverage = generalAverageFromRows(rows);

  return {
    studentId,
    studentName: `${student.first_names} ${student.last_names}`,
    studentRun: student.run,
    courseLabel: `${course.level} ${course.letter}`,
    courseLevel: course.level,
    courseLetter: course.letter,
    courseId: course.id,
    rows,
    linkedRows,
    generalAverage,
  };
}

/**
 * Igual que getStudentSubjectAverages, pero para TODOS los estudiantes con
 * matrícula activa de un curso a la vez -- evaluaciones y notas del curso
 * completo en 2 consultas (no una por estudiante), para la nómina e
 * impresión masiva de Informes. Orden alfabético por apellido/nombre (no
 * existe hoy un campo de orden de nómina en enrollments -- mismo criterio
 * ya usado en el resto de la plataforma, ej. CourseStudentTable).
 */
export async function getCourseSubjectAverages(
  courseId: string,
  academicYearId: string,
  periodId?: string,
  options: ReportOptions = {}
): Promise<StudentReportData[]> {
  const supabase = await createClient();

  const { data: course } = await supabase.from("courses").select("id, level, letter").eq("id", courseId).maybeSingle();
  if (!course) return [];

  const { data: enrollments } = await supabase
    .from("enrollments")
    .select("student_id, students(id, first_names, last_names, run)")
    .eq("course_id", courseId)
    .eq("academic_year_id", academicYearId)
    .eq("status", "activa");

  type EnrollmentJoin = { student_id: string; students: { id: string; first_names: string; last_names: string; run: string } | null };
  const students = ((enrollments ?? []) as unknown as EnrollmentJoin[]).filter((e) => e.students);
  if (students.length === 0) return [];

  let evalQuery = supabase.from("evaluations").select(EVALUATION_SELECT).eq("course_id", courseId);
  if (periodId) evalQuery = evalQuery.eq("period_id", periodId);
  const { data: evaluations, error: evaluationsError } = await evalQuery;
  if (evaluationsError) throw new Error(`No se pudieron leer las evaluaciones: ${evaluationsError.message}`);
  const evaluationRows = (evaluations ?? []) as unknown as EvaluationRow[];
  const evalIds = evaluationRows.map((e) => e.id);

  // Un curso completo supera con facilidad el tope de filas por consulta.
  const allGrades = evalIds.length
    ? await fetchAllRows((from, to) => supabase.from("grades").select("student_id, evaluation_id, score").in("evaluation_id", evalIds).order("id").range(from, to))
    : [];

  const scoresByStudent = new Map<string, Map<string, number | null>>();
  for (const g of allGrades) {
    const m = scoresByStudent.get(g.student_id) ?? new Map<string, number | null>();
    m.set(g.evaluation_id, g.score);
    scoresByStudent.set(g.student_id, m);
  }

  const courseLabel = `${course.level} ${course.letter}`.trim();

  return students
    .slice()
    .sort((a, b) => a.students!.last_names.localeCompare(b.students!.last_names) || a.students!.first_names.localeCompare(b.students!.first_names))
    .map((e) => {
      const s = e.students!;
      const { rows, linkedRows } = buildSubjectReport(evaluationRows, scoresByStudent.get(s.id) ?? new Map(), course.level, Boolean(options.excludeTalleres));
      return {
        studentId: s.id,
        studentName: `${s.first_names} ${s.last_names}`,
        studentRun: s.run,
        courseLabel,
        courseLevel: course.level,
        courseLetter: course.letter,
        courseId: course.id,
        rows,
        linkedRows,
        generalAverage: generalAverageFromRows(rows),
      };
    });
}
