import { createClient } from "@/lib/supabase/server";
import { listCourseOptions, levelSortIndex } from "@/services/courses";
import { formatRun } from "@/lib/utils";
import type { AgendaContact, AgendaCourse } from "@/lib/contact-agenda";

/** Las listas largas de ids se consultan por partes para no exceder el largo de la URL. */
function chunks<T>(items: T[], size = 150): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

/** Mismo armado que la ficha de matrícula (calle y número), más sector y comuna. */
function addressOf(s: { address_street: string | null; address_number: string | null; address_sector: string | null; address_commune: string | null } | null): string {
  if (!s) return "";
  const street = [s.address_street, s.address_number].filter(Boolean).join(" ");
  return [street, s.address_sector, s.address_commune].filter(Boolean).join(", ");
}

/**
 * Cursos del año con sus estudiantes matriculados y los apoderados titular y
 * suplente. Lee el RUN del estudiante, nunca el de los apoderados. `null` si la
 * base no entregó los datos.
 */
export async function getContactAgenda(academicYearId: string): Promise<AgendaCourse[] | null> {
  const supabase = await createClient();
  const [courses, { data: enrollmentRows, error }] = await Promise.all([
    listCourseOptions(academicYearId),
    supabase
      .from("enrollments")
      .select("student_id, course_id, students(first_names, last_names, run, address_street, address_number, address_sector, address_commune), courses(level, letter)")
      .eq("academic_year_id", academicYearId)
      .eq("status", "activa")
      .limit(2000),
  ]);
  if (error) {
    console.error("[agenda] no se pudieron leer las matrículas", error.message);
    return null;
  }
  const enrollments = (enrollmentRows ?? []) as unknown as {
    student_id: string;
    course_id: string;
    students: {
      first_names: string;
      last_names: string;
      run: string | null;
      address_street: string | null;
      address_number: string | null;
      address_sector: string | null;
      address_commune: string | null;
    } | null;
    courses: { level: string; letter: string } | null;
  }[];

  const links: { student_id: string; guardian_id: string; is_primary: boolean; is_substitute: boolean; relationship: string | null }[] = [];
  for (const ids of chunks(enrollments.map((e) => e.student_id))) {
    const { data, error: linkError } = await supabase
      .from("student_guardians")
      .select("student_id, guardian_id, is_primary, is_substitute, relationship")
      .in("student_id", ids);
    if (linkError) {
      console.error("[agenda] no se pudieron leer los vínculos", linkError.message);
      return null;
    }
    links.push(...(data ?? []));
  }

  // Vista sin RUN (respeta los permisos de la tabla de apoderados).
  const contacts = new Map<string, { full_name: string; phone: string | null; phone_alt: string | null; relationship: string | null }>();
  const guardianIds = [...new Set(links.filter((l) => l.is_primary || l.is_substitute).map((l) => l.guardian_id))];
  for (const ids of chunks(guardianIds)) {
    const { data, error: contactError } = await supabase.from("guardian_contact_info").select("id, full_name, phone, phone_alt, relationship").in("id", ids);
    if (contactError) {
      console.error("[agenda] no se pudieron leer los apoderados", contactError.message);
      return null;
    }
    for (const c of data ?? []) contacts.set(c.id, c);
  }

  const contactOf = (studentId: string, kind: "is_primary" | "is_substitute"): AgendaContact | null => {
    const link = links.find((l) => l.student_id === studentId && l[kind] && (kind === "is_primary" || !l.is_primary));
    const guardian = link ? contacts.get(link.guardian_id) : undefined;
    if (!link || !guardian) return null;
    return {
      name: guardian.full_name,
      relationship: link.relationship ?? guardian.relationship ?? "",
      phone: guardian.phone ?? "",
      phoneAlt: guardian.phone_alt ?? "",
    };
  };

  const byCourse = new Map<string, AgendaCourse & { level: string; letter: string }>();
  const folder = (id: string, level: string, letter: string) => {
    const current = byCourse.get(id) ?? { id, level, letter, label: `${level} ${letter}`.trim(), students: [] };
    byCourse.set(id, current);
    return current;
  };
  // Todos los cursos del año aparecen, aunque todavía no tengan estudiantes.
  for (const c of courses) folder(c.id, c.level, c.letter);
  for (const e of enrollments) {
    folder(e.course_id, e.courses?.level ?? "", e.courses?.letter ?? "").students.push({
      studentId: e.student_id,
      name: e.students ? `${e.students.last_names}, ${e.students.first_names}` : "—",
      run: e.students?.run ? formatRun(e.students.run) : "",
      address: addressOf(e.students),
      guardian: contactOf(e.student_id, "is_primary"),
      substitute: contactOf(e.student_id, "is_substitute"),
    });
  }

  return [...byCourse.values()]
    .sort((a, b) => levelSortIndex(a.level) - levelSortIndex(b.level) || a.letter.localeCompare(b.letter, "es"))
    .map(({ id, label, students }) => ({ id, label, students: students.sort((a, b) => a.name.localeCompare(b.name, "es")) }));
}
