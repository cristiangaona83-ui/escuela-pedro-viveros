/**
 * Asignaturas evaluadas con concepto (subjects.report_mode = 'concepto', p. ej.
 * Religión): las notas se registran igual en la plataforma, pero los informes
 * muestran el concepto y no las consideran en el promedio general.
 */
export const REPORT_CONCEPTS = [
  { code: "MB", label: "Muy Bueno", min: 6.0, range: "6,0 a 7,0" },
  { code: "B", label: "Bueno", min: 5.0, range: "5,0 a 5,9" },
  { code: "S", label: "Suficiente", min: 4.0, range: "4,0 a 4,9" },
  { code: "I", label: "Insuficiente", min: 0, range: "1,0 a 3,9" },
] as const;

export function gradeConcept(value: number): (typeof REPORT_CONCEPTS)[number] {
  return REPORT_CONCEPTS.find((c) => value >= c.min) ?? REPORT_CONCEPTS[REPORT_CONCEPTS.length - 1];
}

export const CONCEPT_LEGEND = `Conceptos: ${REPORT_CONCEPTS.map((c) => `${c.code} ${c.label} (${c.range})`).join(" · ")}. Las asignaturas con concepto no inciden en el promedio general ni en la promoción.`;
