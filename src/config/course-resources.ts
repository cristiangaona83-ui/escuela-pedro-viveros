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

/** Niveles que comparten sala y se muestran como un solo curso. */
const COMBINED = ["Prekínder", "Kínder"];

export interface CourseRoom {
  /** Curso donde se guarda lo que se publique. */
  id: string;
  /** Todos los cursos de la sala (el combinado tiene más de uno). */
  ids: string[];
  name: string;
  homeroom: string | null;
  /** Niveles de la sala, en orden (el combinado tiene Prekínder y Kínder). */
  levels: string[];
}

/** Quienes acompañan a la jefatura en la sala (técnico o asistente de aula), por nivel. */
export const COURSE_ASSISTANTS: Record<string, { name: string; role: string }> = {
  "Prekínder": { name: "Fernanda Camilla Pereira", role: "Técnico en Educación Parvularia" },
  "Kínder": { name: "Fernanda Camilla Pereira", role: "Técnico en Educación Parvularia" },
  "1° Básico": { name: "María Patricia Ortiz", role: "Asistente de aula" },
};

/** Asistentes de una sala, sin repetir (el curso combinado comparte la misma persona). */
export function assistantsFor(levels: string[]): { name: string; role: string }[] {
  const seen = new Map<string, { name: string; role: string }>();
  for (const level of levels) {
    const a = COURSE_ASSISTANTS[level];
    if (a && !seen.has(a.name)) seen.set(a.name, a);
  }
  return [...seen.values()];
}

/** Listas de útiles 2027 (PDF en public/documents/utiles). Se agrega una fila por cada lista que se publique. */
export interface SupplyList {
  levels: string[];
  label: string;
  file: string;
}

export const SUPPLY_LISTS: SupplyList[] = [
  { levels: ["Prekínder", "Kínder"], label: "Prekínder y Kínder", file: "/documents/utiles/lista-utiles-2027-prekinder-y-kinder.pdf" },
  { levels: ["1° Básico"], label: "1° Básico", file: "/documents/utiles/lista-utiles-2027-1-basico.pdf" },
  { levels: ["2° Básico"], label: "2° Básico", file: "/documents/utiles/lista-utiles-2027-2-basico.pdf" },
  { levels: ["3° Básico"], label: "3° Básico", file: "/documents/utiles/lista-utiles-2027-3-basico.pdf" },
  { levels: ["4° Básico"], label: "4° Básico", file: "/documents/utiles/lista-utiles-2027-4-basico.pdf" },
  { levels: ["5° Básico"], label: "5° Básico", file: "/documents/utiles/lista-utiles-2027-5-basico.pdf" },
  { levels: ["7° Básico"], label: "7° Básico", file: "/documents/utiles/lista-utiles-2027-7-basico.pdf" },
  { levels: ["8° Básico"], label: "8° Básico", file: "/documents/utiles/lista-utiles-2027-8-basico.pdf" },
];

/** Listas de útiles que corresponden a una sala (sin repetir la de 7° y 8°). */
export function supplyListsFor(levels: string[]): SupplyList[] {
  return SUPPLY_LISTS.filter((list) => list.levels.some((level) => levels.includes(level)));
}

/** Ordena los cursos, une Prekínder y Kínder, y muestra la letra solo si un nivel tiene más de un curso. */
export function courseRooms(courses: { id: string; level: string; letter: string; homeroom: string | null }[]): CourseRoom[] {
  const sorted = [...courses].sort((a, b) => position(a.level) - position(b.level) || a.letter.localeCompare(b.letter));
  const rooms = new Map<string, typeof sorted>();
  for (const c of sorted) {
    const key = COMBINED.includes(c.level) ? `combinado:${c.letter}` : c.id;
    rooms.set(key, [...(rooms.get(key) ?? []), c]);
  }
  return [...rooms.values()].map((room) => {
    const names = room.map((c) => (sorted.filter((o) => o.level === c.level).length > 1 ? `${c.level} ${c.letter}` : c.level));
    const teachers = [...new Set(room.map((c) => c.homeroom).filter(Boolean))];
    return {
      id: room[0].id,
      ids: room.map((c) => c.id),
      name: room.length > 1 ? `${names.join(" y ")} (curso combinado)` : names[0],
      homeroom: teachers.join(" y ") || null,
      levels: [...new Set(room.map((c) => c.level))],
    };
  });
}
