/**
 * Plantilla de "Compromisos y autorizaciones" de cada año de matrícula. El PDF
 * publicado es el mismo que se completa en la plataforma (una sola copia).
 *
 * Para un año nuevo: agregar su archivo y su entrada. Nunca reemplazar el de un
 * año anterior: los documentos ya emitidos deben poder explicarse.
 */
export interface CommitmentsTemplate {
  year: number;
  /** Ruta pública (dentro de /public) del PDF en blanco. */
  publicPath: string;
  downloadName: string;
  pages: number;
}

export const COMMITMENTS_TEMPLATES: Record<number, CommitmentsTemplate> = {
  2027: {
    year: 2027,
    publicPath: "/documents/compromisos-autorizaciones-matricula-2027.pdf",
    downloadName: "Compromisos_Autorizaciones_PVO_2027.pdf",
    pages: 2,
  },
};

export interface EnrollmentResponsible {
  name: string;
  title: string;
}

/** Responsable institucional del proceso de cada año. Dirección puede cambiarlo en Configuración institucional. */
export const DEFAULT_RESPONSIBLES: Record<string, EnrollmentResponsible> = {
  "2027": { name: "Elizabeth Acevedo Silva", title: "Inspectora General" },
};

export const responsibleLine = (r: EnrollmentResponsible) => `${r.name} · ${r.title}`;

/** El del año; si aún no se define, el del proceso anterior más reciente. */
export function responsibleFor(all: Record<string, EnrollmentResponsible>, year: number | string): EnrollmentResponsible | null {
  const previous = Object.keys(all)
    .filter((y) => Number(y) <= Number(year))
    .sort((a, b) => Number(b) - Number(a))[0];
  return previous ? all[previous] : null;
}

export function commitmentsTemplate(year: number | string | null | undefined): CommitmentsTemplate | null {
  return COMMITMENTS_TEMPLATES[Number(year)] ?? null;
}
