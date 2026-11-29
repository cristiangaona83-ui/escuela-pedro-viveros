import type { PersonalityValue } from "@/types/database";

/**
 * Informe de Desarrollo Personal y Social (1° a 8° Básico). Textos tal como
 * figuran en el formulario Word oficial. La `key` de cada indicador es lo que se
 * guarda en la base de datos: se puede corregir la redacción, pero no cambiar ni
 * reutilizar una clave ya usada.
 */
export const PERSONALITY_TITLE = "INFORME DE DESARROLLO PERSONAL Y SOCIAL";

export const PERSONALITY_SUBTITLE =
  "Enseñanza Básica (1° a 8° Año) • Basado en los Indicadores de Desarrollo Personal y Social (IDPS) y el Plan de Formación Ciudadana y Convivencia Escolar (MINEDUC)";

export const PERSONALITY_INTRO =
  "En nuestra escuela creemos que aprender va mucho más allá de las calificaciones. Este informe acompaña el proceso formativo de su hijo(a), observando cómo crece en su autoestima, cómo se relaciona con sus compañeros(as), cómo participa en la comunidad y cómo cuida su bienestar integral, en sintonía con los Objetivos de Aprendizaje Transversales (OAT) y los protocolos de buena convivencia del Ministerio de Educación.";

export const PERSONALITY_GREETING = "Estimada Familia y Apoderados(as):";

export const PERSONALITY_COMMITMENT =
  "En caso de requerir apoyo socioemocional, derivación a Dupla Psicosocial o activación de protocolos de convivencia escolar, el establecimiento coordinará oportunamente una entrevista con el/la apoderado(a) para trabajar en conjunto.";

export const PERSONALITY_OBSERVATIONS_TITLE = "Fortalezas destacadas y sugerencias de acompañamiento (Profesor/a Jefe)";

/** Máximo de caracteres de las observaciones: así el informe cabe en una sola hoja. */
export const PERSONALITY_OBSERVATIONS_MAX = 900;

export const PERSONALITY_SCALE: { value: PersonalityValue; label: string; description: string }[] = [
  { value: "L", label: "Logrado", description: "Manifiesta la conducta de manera autónoma y habitual." },
  { value: "ED", label: "En Desarrollo", description: "Lo logra la mayoría de las veces; requiere apoyo ocasional." },
  { value: "PL", label: "Por Lograr", description: "Requiere acompañamiento cercano y guía constante." },
  { value: "NO", label: "No Observado", description: "Aún no se han generado instancias para evaluarlo." },
];

export interface PersonalityArea {
  title: string;
  hint: string;
  indicators: { key: string; text: string }[];
}

export const PERSONALITY_AREAS: PersonalityArea[] = [
  {
    title: "1. Autoestima académica y motivación escolar",
    hint: "Confianza y compromiso con su aprendizaje",
    indicators: [
      { key: "autoestima_fortalezas", text: "Reconoce sus propias fortalezas, talentos y aspectos por mejorar con una actitud positiva." },
      { key: "autoestima_desafios", text: "Enfrenta los desafíos escolares y posibles errores como oportunidades para seguir aprendiendo." },
      { key: "autoestima_responsabilidad", text: "Demuestra responsabilidad, constancia y organización con sus tareas y materiales de clase." },
    ],
  },
  {
    title: "2. Clima de convivencia escolar y buen trato",
    hint: "Respeto, empatía y resolución pacífica",
    indicators: [
      { key: "convivencia_respeto", text: "Trata con respeto, amabilidad e inclusión a compañeros(as) y adultos, valorando la diversidad." },
      { key: "convivencia_escucha", text: "Practica la escucha activa y expresa sus emociones e ideas de manera asertiva, sin agredir." },
      { key: "convivencia_normas", text: "Respeta las normas de convivencia del aula y aplica el diálogo para resolver conflictos cotidianos." },
    ],
  },
  {
    title: "3. Participación y formación ciudadana",
    hint: "Sentido de pertenencia y trabajo colaborativo",
    indicators: [
      { key: "participacion_colaboracion", text: "Participa con entusiasmo y espíritu colaborativo en actividades grupales, proyectos y actos escolares." },
      { key: "participacion_compromisos", text: "Cumple responsablemente los compromisos y roles asumidos dentro de su curso o comunidad." },
      { key: "participacion_cuidado", text: "Cuida los espacios comunes, el mobiliario escolar y el entorno natural de su establecimiento." },
    ],
  },
  {
    title: "4. Hábitos de vida saludable y autocuidado",
    hint: "Bienestar físico, emocional y seguridad",
    indicators: [
      { key: "habitos_higiene", text: "Mantiene hábitos adecuados de higiene personal, orden y presentación diaria." },
      { key: "habitos_actividad", text: "Disfruta y participa activamente en actividades físicas, juegos recreativos y pausas activas." },
      { key: "habitos_seguridad", text: "Respeta las normas de seguridad escolar, autocuidado y buen uso de herramientas tecnológicas." },
    ],
  },
];

export const PERSONALITY_INDICATOR_KEYS: string[] = PERSONALITY_AREAS.flatMap((a) => a.indicators.map((i) => i.key));

export const PERSONALITY_TOTAL = PERSONALITY_INDICATOR_KEYS.length;

/** Semestre sugerido según la fecha en Chile: hasta julio, el 1°; desde agosto, el 2°. */
export function currentSemester(date: Date = new Date()): 1 | 2 {
  const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Santiago", month: "numeric" }).format(date));
  return month <= 7 ? 1 : 2;
}

export function parseSemester(value: string | null | undefined): 1 | 2 | null {
  return value === "1" ? 1 : value === "2" ? 2 : null;
}
