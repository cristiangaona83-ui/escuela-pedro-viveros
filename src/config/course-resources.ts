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

/** Listas de útiles oficiales (PDF en public/documents/utiles), una por nivel. 7° y 8° comparten lista. */
export interface SupplyList {
  levels: string[];
  label: string;
  file: string;
}

export const SUPPLY_LISTS: SupplyList[] = [
  { levels: ["Prekínder"], label: "Prekínder", file: "/documents/utiles/lista-utiles-prekinder.pdf" },
  { levels: ["Kínder"], label: "Kínder", file: "/documents/utiles/lista-utiles-kinder.pdf" },
  { levels: ["1° Básico"], label: "1° Básico", file: "/documents/utiles/lista-utiles-1-basico.pdf" },
  { levels: ["2° Básico"], label: "2° Básico", file: "/documents/utiles/lista-utiles-2-basico.pdf" },
  { levels: ["3° Básico"], label: "3° Básico", file: "/documents/utiles/lista-utiles-3-basico.pdf" },
  { levels: ["4° Básico"], label: "4° Básico", file: "/documents/utiles/lista-utiles-4-basico.pdf" },
  { levels: ["5° Básico"], label: "5° Básico", file: "/documents/utiles/lista-utiles-5-basico.pdf" },
  { levels: ["6° Básico"], label: "6° Básico", file: "/documents/utiles/lista-utiles-6-basico.pdf" },
  { levels: ["7° Básico", "8° Básico"], label: "7° y 8° Básico", file: "/documents/utiles/lista-utiles-7-y-8-basico.pdf" },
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
