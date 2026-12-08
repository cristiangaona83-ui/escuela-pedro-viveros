"use client";

import { FormField, Input, Select } from "@/components/ui/Field";
import { IMAGE_OPTIONS, OUTING_OPTIONS, REGULATION_OPTIONS, RELIGION_OPTIONS, type Commitments } from "@/lib/commitments";

function Choice<T extends string>({
  name,
  legend,
  value,
  options,
  pendingLabel = "Pendiente de respuesta",
  onChange,
}: {
  name: string;
  legend: string;
  value: T | "";
  options: readonly { value: T; label: string }[];
  pendingLabel?: string;
  onChange: (value: T | "") => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {[...options, { value: "" as const, label: pendingLabel }].map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} className="h-4 w-4 border-slate-300" />
            <span className={o.value === "" ? "text-slate-500" : undefined}>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Sección compacta "Compromisos y autorizaciones institucionales". Se marca solo
 * lo que el apoderado/a manifestó; lo pendiente queda en blanco en el documento.
 */
export function CommitmentsFields({
  value,
  onChange,
  templatePath,
  signers,
  prematriculaImageAnswer,
}: {
  value: Commitments;
  onChange: (value: Commitments) => void;
  templatePath: string;
  signers?: { titular: string; suplente: string };
  prematriculaImageAnswer?: string;
}) {
  const set = <K extends keyof Commitments>(key: K, v: Commitments[K]) => onChange({ ...value, [key]: v });

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500">
        Registra solo lo que el apoderado/a manifestó expresamente. Lo pendiente queda en blanco para marcarlo a mano, y ninguna negativa impide la matrícula.{" "}
        <a href={templatePath} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline underline-offset-2">
          Leer el documento
        </a>
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Quien firma" htmlFor="signer">
          <Select id="signer" value={value.signer} onChange={(e) => set("signer", e.target.value as Commitments["signer"])}>
            <option value="titular">Apoderado/a titular{signers?.titular ? ` — ${signers.titular}` : ""}</option>
            <option value="suplente" disabled={signers ? !signers.suplente : false}>
              Apoderado/a suplente{signers?.suplente ? ` — ${signers.suplente}` : ""}
            </option>
          </Select>
        </FormField>
        <FormField label="Fecha de firma" htmlFor="signature_date">
          <Input id="signature_date" type="date" value={value.signature_date} onChange={(e) => set("signature_date", e.target.value)} />
        </FormField>
      </div>

      <Choice name="regulation" legend="Entrega del Reglamento Interno (situación efectiva)" value={value.regulation_delivery} options={REGULATION_OPTIONS} pendingLabel="Sin marcar" onChange={(v) => set("regulation_delivery", v)} />

      <Choice name="image_internal" legend="Imágenes y videos: uso educativo interno, de acceso restringido" value={value.image_internal} options={IMAGE_OPTIONS} onChange={(v) => set("image_internal", v)} />
      <Choice name="image_public" legend="Imágenes y videos: difusión pública en sitio web y redes sociales oficiales" value={value.image_public} options={IMAGE_OPTIONS} onChange={(v) => set("image_public", v)} />
      {prematriculaImageAnswer && (
        <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          En la pre-matrícula respondió <strong>«{prematriculaImageAnswer}»</strong> a una pregunta general sobre uso de imágenes. Confirma con el apoderado/a cada una de las dos decisiones.
        </p>
      )}

      <Choice name="religion" legend="Clases de Religión" value={value.religion} options={RELIGION_OPTIONS} onChange={(v) => set("religion", v)} />
      {value.religion === "opta" && (
        <FormField label="Credo solicitado (si corresponde)" htmlFor="religion_creed">
          <Input id="religion_creed" maxLength={80} value={value.religion_creed} onChange={(e) => set("religion_creed", e.target.value)} />
        </FormField>
      )}

      <Choice name="outings" legend="Salidas y actividades educativas" value={value.outings} options={OUTING_OPTIONS} onChange={(v) => set("outings", v)} />
      <p className="text-xs text-slate-500">Es revocable y no reemplaza la autorización escrita de cada salida.</p>
    </div>
  );
}
