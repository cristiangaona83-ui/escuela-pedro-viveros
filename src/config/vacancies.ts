/**
 * Comunicado de cierre de matrículas y cupos disponibles.
 *
 * El contenido vigente se edita en Administración → Sitio web → Cupos y
 * comunicado (school_config, key "cupos_publicos"). Lo de aquí es el valor
 * inicial mientras no se haya guardado nada desde el panel.
 */

export interface VacanciesContent {
  /** Muestra la página /vacantes y el aviso de la portada. */
  published: boolean;
  /** Muestra la tabla de cupos por curso. */
  showTable: boolean;
  year: number;
  /** Cupos por sala. Los cursos combinados comparten una sola sala. */
  capacity: number;
  title: string;
  /** Texto del comunicado. "## " = subtítulo, "* " = punto de lista, línea en blanco = párrafo nuevo. */
  body: string;
}

export const DEFAULT_VACANCIES: VacanciesContent = {
  published: true,
  showTable: true,
  year: 2027,
  capacity: 25,
  title: "Cierre de matrículas y solicitud de vacantes 2027",
  body: [
    "Estimadas familias y apoderados:",
    "",
    "Informamos a nuestra comunidad que el período oficial de matrículas del Sistema de Admisión Escolar (SAE) 2027 ha concluido.",
    "",
    "## ¿Qué hacer si aún buscas vacante para 2027?",
    "De acuerdo con las disposiciones del Ministerio de Educación, la gestión de cupos disponibles tras el cierre del proceso regular se realiza únicamente a través de la plataforma digital Anótate en la Lista.",
    "",
    "* No se realizan inscripciones presenciales ni listas de espera internas en el establecimiento.",
    "* El colegio se comunicará directamente por teléfono o correo electrónico con los apoderados inscritos solo en caso de generarse vacantes, respetando estrictamente el orden cronológico de solicitud de la plataforma.",
    "",
    "## Atención a familias ya matriculadas",
    "Para consultas sobre certificados de alumno regular, listas de útiles o inicio del año escolar 2027, puedes escribirnos a epviveros@gmail.com o comunicarte al +56 44 367 0367 de lunes a viernes, entre las 09:00 y 13:00 hrs.",
    "",
    "Saluda atentamente,",
    "Dirección y Equipo de Admisión",
  ].join("\n"),
};

export type BodyBlock = { type: "heading" | "paragraph"; text: string } | { type: "list"; items: string[] };

/** Convierte el texto del comunicado en bloques. */
export function parseBody(body: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  let joinable = false;
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    const last = blocks[blocks.length - 1];
    if (!line) {
      joinable = false;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push({ type: "heading", text: line.slice(3) });
      joinable = false;
    } else if (/^[*-] /.test(line)) {
      if (last?.type === "list") last.items.push(line.slice(2));
      else blocks.push({ type: "list", items: [line.slice(2)] });
      joinable = false;
    } else if (joinable && last?.type === "paragraph") {
      last.text += `\n${line}`;
    } else {
      blocks.push({ type: "paragraph", text: line });
      joinable = true;
    }
  }
  return blocks;
}

export interface CourseEnrollment {
  level: string;
  letter: string;
  combined_group: string | null;
  enrolled: number;
}

export interface VacancyRow {
  course: string;
  enrolled: number;
  available: number;
}

const ORDER = ["Prekínder", "Kínder", "1° Básico", "2° Básico", "3° Básico", "4° Básico", "5° Básico", "6° Básico", "7° Básico", "8° Básico"];
const position = (level: string) => {
  const i = ORDER.indexOf(level);
  return i < 0 ? ORDER.length : i;
};

/** Cupos por sala: los cursos con el mismo grupo combinado suman sus matrículas en una sola fila. */
export function vacancyRows(courses: CourseEnrollment[], capacity: number): VacancyRow[] {
  const sorted = [...courses].sort((a, b) => position(a.level) - position(b.level) || a.letter.localeCompare(b.letter));
  const rooms = new Map<string, { levels: string[]; enrolled: number }>();
  for (const c of sorted) {
    // Con un solo curso por nivel la letra no aporta; con dos o más, sí.
    const several = sorted.filter((o) => o.level === c.level).length > 1;
    const name = several ? `${c.level} ${c.letter}` : c.level;
    const key = c.combined_group ? `grupo:${c.combined_group}` : `curso:${c.level}:${c.letter}`;
    const room = rooms.get(key) ?? { levels: [], enrolled: 0 };
    room.levels.push(name);
    room.enrolled += c.enrolled;
    rooms.set(key, room);
  }
  return [...rooms.values()].map((r) => ({
    course: r.levels.length > 1 ? `${r.levels.join(" y ")} (curso combinado)` : r.levels[0],
    enrolled: r.enrolled,
    available: Math.max(0, capacity - r.enrolled),
  }));
}
