"use client";

import { useState } from "react";
import { FormField, Input, Select } from "@/components/ui/Field";
import { formatForeignDocument, isOtherDocument, parseForeignDocument } from "@/lib/run";

/**
 * Documento del apoderado/a: RUN o IPA chileno, o un documento de identidad
 * extranjero (país + número) para quien todavía no tiene RUN ni IPA. El
 * documento extranjero se guarda como "número (país)" en el mismo campo.
 */
export function GuardianDocumentField({
  id,
  value,
  onChange,
  required,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
}) {
  const [foreign, setForeign] = useState(() => isOtherDocument(value));
  const parsed = parseForeignDocument(value);
  const [country, setCountry] = useState(parsed.country);
  const [number, setNumber] = useState(parsed.country ? parsed.number : isOtherDocument(value) ? value : "");

  function switchTo(nextForeign: boolean) {
    setForeign(nextForeign);
    onChange(nextForeign ? formatForeignDocument(number, country) : "");
  }

  return (
    <div className="space-y-2">
      <FormField label="Tipo de documento" htmlFor={`${id}_type`}>
        <Select id={`${id}_type`} value={foreign ? "extranjero" : "run"} onChange={(e) => switchTo(e.target.value === "extranjero")}>
          <option value="run">RUN o IPA (Chile)</option>
          <option value="extranjero">Documento extranjero (sin RUN ni IPA)</option>
        </Select>
      </FormField>
      {foreign ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <FormField label="País del documento" htmlFor={`${id}_country`} required={required} error={error && !country.trim() ? "Indica el país" : undefined}>
            <Input
              id={`${id}_country`}
              value={country}
              placeholder="Ej. Bolivia"
              onChange={(e) => {
                setCountry(e.target.value);
                onChange(formatForeignDocument(number, e.target.value));
              }}
            />
          </FormField>
          <FormField label="N° de documento" htmlFor={id} required={required} error={error && country.trim() ? error : undefined}>
            <Input
              id={id}
              value={number}
              autoComplete="off"
              placeholder="Cédula de identidad o pasaporte"
              onChange={(e) => {
                setNumber(e.target.value);
                onChange(formatForeignDocument(e.target.value, country));
              }}
            />
          </FormField>
        </div>
      ) : (
        <FormField label="RUN / IPA" htmlFor={id} required={required} error={error} hint="Con guion, ej. 12345678-5">
          <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
        </FormField>
      )}
    </div>
  );
}
