/**
 * Decisiones del documento de compromisos y autorizaciones. "" = pendiente de
 * respuesta: la casilla queda en blanco y nunca equivale a un rechazo.
 */
export interface Commitments {
  signer: "titular" | "suplente";
  signature_date: string;
  regulation_delivery: "" | "impresa" | "digital" | "pendiente";
  image_internal: "" | "autorizo" | "no_autorizo";
  image_public: "" | "autorizo" | "no_autorizo";
  religion: "" | "opta" | "no_opta" | "no_aplica";
  religion_creed: string;
  outings: "" | "autorizo" | "no_autorizo";
}

export function emptyCommitments(signatureDate = ""): Commitments {
  return {
    signer: "titular",
    signature_date: signatureDate,
    regulation_delivery: "",
    image_internal: "",
    image_public: "",
    religion: "",
    religion_creed: "",
    outings: "",
  };
}

/** Fila de la base de datos (con null) -> formulario. */
export function toCommitments(row: Partial<Record<keyof Commitments, string | null>> | null | undefined, signatureDate = ""): Commitments {
  const base = emptyCommitments(signatureDate);
  if (!row) return base;
  const out = { ...base } as Record<keyof Commitments, string>;
  for (const key of Object.keys(base) as (keyof Commitments)[]) out[key] = row[key] ?? base[key];
  return out as Commitments;
}

export const REGULATION_OPTIONS = [
  { value: "impresa", label: "Recibí copia impresa" },
  { value: "digital", label: "Recibí copia digital" },
  { value: "pendiente", label: "Entrega pendiente" },
] as const;

export const IMAGE_OPTIONS = [
  { value: "autorizo", label: "Autorizo" },
  { value: "no_autorizo", label: "No autorizo" },
] as const;

export const RELIGION_OPTIONS = [
  { value: "opta", label: "Opto por clases de Religión" },
  { value: "no_opta", label: "No opto por clases de Religión" },
  { value: "no_aplica", label: "No aplica al nivel / plan de estudios" },
] as const;

export const OUTING_OPTIONS = [
  { value: "autorizo", label: "Autorizo en principio" },
  { value: "no_autorizo", label: "No autorizo en principio" },
] as const;

export const SIGNED_DOCUMENTS = [
  { type: "ficha", label: "Ficha de matrícula" },
  { type: "compromisos", label: "Compromisos y autorizaciones" },
] as const;
export type SignedDocumentType = (typeof SIGNED_DOCUMENTS)[number]["type"];

export const ATTACHMENT_TYPES = [
  ...SIGNED_DOCUMENTS,
  { type: "identificacion", label: "Documentación de identificación" },
  { type: "complementarios", label: "Antecedentes complementarios" },
] as const;
export type AttachmentType = (typeof ATTACHMENT_TYPES)[number]["type"];
