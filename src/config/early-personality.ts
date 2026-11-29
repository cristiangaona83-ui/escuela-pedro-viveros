import type { EarlyPersonalityLevel, EarlyPersonalityPeriod, EarlyPersonalityValue, ParvulariaLevel } from "@/types/database";

/**
 * Textos fijos del Informe de Personalidad de Prekínder y Kínder (del Word
 * oficial). Las secciones, grupos e indicadores NO están aquí: se editan en la
 * plataforma (tablas early_personality_groups / early_personality_indicators).
 */
export const EARLY_INTRO =
  "Este informe describe el desarrollo personal y social del niño o niña durante el año escolar, en lenguaje claro para las familias. Está pensado para Prekínder (NT1, 4 a 5 años) y Kínder (NT2, 5 a 6 años) y se completa con la observación diaria, sin test ni comparaciones entre niños.";

export const EARLY_SCALE: { value: EarlyPersonalityValue; label: string; description: string }[] = [
  { value: "L", label: "Logrado", description: "Lo hace de manera autónoma y consistente." },
  { value: "ML", label: "Medianamente logrado", description: "Lo hace con apoyo o de forma intermitente." },
  { value: "NL", label: "No logrado aún", description: "Requiere mediación frecuente; está en proceso." },
  { value: "NO", label: "No observado", description: "No hubo oportunidad de observarlo en el periodo." },
];

export const EARLY_PERIODS: { value: EarlyPersonalityPeriod; label: string }[] = [
  { value: "sem1", label: "1.er semestre" },
  { value: "sem2", label: "2.º semestre" },
  { value: "anual", label: "Anual" },
];

export const EARLY_LEVEL_LABEL: Record<ParvulariaLevel, string> = {
  Prekínder: "Prekínder (NT1)",
  Kínder: "Kínder (NT2)",
};

export const EARLY_INDICATOR_LEVELS: { value: EarlyPersonalityLevel; label: string }[] = [
  { value: "Ambos", label: "Ambos niveles" },
  { value: "Prekínder", label: "Solo Prekínder" },
  { value: "Kínder", label: "Solo Kínder" },
];

/** Campos de "Síntesis y compromisos". */
export const EARLY_SYNTHESIS = [
  {
    key: "description",
    label: "Descripción general de la personalidad",
    hint: "Escribir 4 a 6 líneas con el perfil global del niño o niña: temperamento, forma de relacionarse, intereses y actitud frente al aprendizaje.",
    rows: 6,
  },
  { key: "strengths", label: "Fortalezas", hint: "", rows: 3 },
  { key: "support_areas", label: "Aspectos por apoyar", hint: "", rows: 3 },
  { key: "family_suggestions", label: "Sugerencias para la familia", hint: "", rows: 3 },
  { key: "family_agreements", label: "Acuerdos con la familia", hint: "", rows: 3 },
] as const;

export type EarlySynthesisKey = (typeof EARLY_SYNTHESIS)[number]["key"];

/** Orientaciones para quien redacta (se muestran en la plataforma, no en el PDF). */
export const EARLY_GUIDANCE = {
  howTo:
    "Marca el nivel de logro que mejor describe lo observado durante el periodo. Usa los comentarios para dar ejemplos concretos de situaciones reales.",
  writing:
    "Describir conductas observables (“comparte los materiales cuando se le pide”) y no etiquetas (“es egocéntrico”); destacar primero lo positivo; y recordar que a esta edad cada niño avanza a su propio ritmo.",
  examples: [
    {
      level: "Kínder",
      text: "Mateo es un niño alegre y curioso, que se integra con facilidad a los juegos grupales y respeta las normas de la sala. Se destaca por su cooperación y su interés por los cuentos. Con apoyo, ha ido mejorando su tolerancia a la frustración; se sugiere seguir conversando en casa sobre cómo expresar el enojo con palabras. Está en buen camino para su paso a 1.º básico.",
    },
    {
      level: "Prekínder",
      text: "Sofía es una niña tímida que, durante el semestre, ha logrado adaptarse a la rutina y a sus compañeras. Le gusta dibujar y cantar. Se siente más segura cuando una adulta la acompaña al iniciar nuevas actividades; la estamos animando a participar de a poco frente al grupo.",
    },
  ],
};

export function parseEarlyPeriod(value: string | null | undefined): EarlyPersonalityPeriod | null {
  return EARLY_PERIODS.find((p) => p.value === value)?.value ?? null;
}

export function earlyPeriodLabel(period: EarlyPersonalityPeriod): string {
  return EARLY_PERIODS.find((p) => p.value === period)!.label;
}
