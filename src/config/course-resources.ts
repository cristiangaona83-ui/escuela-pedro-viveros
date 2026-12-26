/** Material que se publica por curso en /cursos/aula. */
export const COURSE_SPACE_YEAR = 2027;

export const RESOURCE_CATEGORIES = {
  utiles: "Lista de útiles",
  horario: "Horario",
  lectura: "Plan lector",
  aviso: "Aviso",
  otro: "Otro",
} as const;

export type ResourceCategory = keyof typeof RESOURCE_CATEGORIES;

const ORDER = ["Prekínder", "Kínder", "1° Básico", "2° Básico", "3° Básico", "4° Básico", "5° Básico", "6° Básico", "7° Básico", "8° Básico"];
const position = (level: string) => {
  const i = ORDER.indexOf(level);
  return i < 0 ? ORDER.length : i;
};

export function sortCourses<T extends { level: string; letter: string }>(courses: T[]): T[] {
  return [...courses].sort((a, b) => position(a.level) - position(b.level) || a.letter.localeCompare(b.letter));
}

/** La letra solo se muestra cuando un nivel tiene más de un curso. */
export function courseName(course: { level: string; letter: string }, all: { level: string }[]): string {
  return all.filter((c) => c.level === course.level).length > 1 ? `${course.level} ${course.letter}` : course.level;
}
