/** "12.345.678-5" / "123456785" -> "12345678-5" (formato de almacenamiento, ver StudentForm). "" si no hay nada. */
export function cleanRun(value: string | null | undefined): string {
  const clean = (value ?? "").replace(/[.\s-]/g, "").toUpperCase();
  if (clean.length < 2) return clean;
  return `${clean.slice(0, -1)}-${clean.slice(-1)}`;
}

/** Para imprimir: un RUN/IPE/IPA válido con puntos; otro documento (pasaporte, etc.) tal como se escribió. */
export function displayId(value: string | null | undefined): string {
  if (!value) return "";
  if (!isValidRun(value)) return value;
  const [body, dv] = cleanRun(value).split("-");
  return `${body.replace(/B(?=(d{3})+(?!d))/g, ".")}-${dv}`;
}

/** Un documento que no es de formato RUN (tiene letras distintas del dígito verificador K). */
export function isOtherDocument(value: string): boolean {
  const clean = value.replace(/[.\s-]/g, "");
  return /[A-JL-Z]/i.test(clean) || /K./i.test(clean);
}

/**
 * Documento de identidad extranjero (apoderado sin RUN ni IPA): se guarda en
 * el mismo campo como "número (país)", p. ej. "6123456 (Bolivia)". El país
 * hace que nunca se confunda con un RUN chileno (ver isOtherDocument).
 */
export function formatForeignDocument(number: string, country: string): string {
  const n = number.trim();
  const c = country.trim();
  if (!n) return "";
  return c ? `${n} (${c})` : n;
}

/** "6123456 (Bolivia)" -> { number: "6123456", country: "Bolivia" }. Otro documento: todo va en número. */
export function parseForeignDocument(value: string): { number: string; country: string } {
  const match = /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(value.trim());
  return match ? { number: match[1].trim(), country: match[2].trim() } : { number: value.trim(), country: "" };
}

/** Documento del apoderado: un RUN/IPA válido o un documento extranjero (con país o con letras). */
export function isValidGuardianDocument(value: string): boolean {
  return isValidRun(value) || isOtherDocument(value);
}

/** Cómo se guarda: un RUN/IPA se normaliza ("12345678-5"); otro documento se guarda como se escribió. */
export function guardianDocumentValue(value: string): string {
  return isOtherDocument(value) ? value.trim() : cleanRun(value);
}

/** Valida un RUN chileno (cuerpo numérico + dígito verificador, módulo 11). */
export function isValidRun(value: string | null | undefined): boolean {
  const run = cleanRun(value);
  const match = /^(\d{6,9})-([\dK])$/.exec(run);
  if (!match) return false;
  let sum = 0;
  let factor = 2;
  for (let i = match[1].length - 1; i >= 0; i--) {
    sum += Number(match[1][i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const rest = 11 - (sum % 11);
  const dv = rest === 11 ? "0" : rest === 10 ? "K" : String(rest);
  return dv === match[2];
}

/**
 * Identificador del estudiante (students.run): el RUN si lo tiene; si no, el IPE
 * (Identificador Provisorio Escolar de los estudiantes extranjeros), normalizado igual.
 */
export function studentIdentifier(run: string | null | undefined, ipe: string | null | undefined): string {
  return (run ?? "").trim() ? cleanRun(run) : cleanRun(ipe);
}
