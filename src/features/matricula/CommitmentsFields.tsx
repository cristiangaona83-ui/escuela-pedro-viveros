"use client";

import { Download, FileText } from "lucide-react";
import { buttonClassName } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { COMMITMENTS_TEMPLATES } from "@/config/enrollment-documents";
import { IMAGE_OPTIONS, OUTING_OPTIONS, REGULATION_OPTIONS, RELIGION_OPTIONS, type Commitments } from "@/lib/commitments";
import { cn } from "@/lib/utils";

const PROSE = "text-xs leading-5 text-slate-500 text-justify hyphens-auto";

function Section({ number, title, children }: { number: string; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">{number}</span>
        <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
      </header>
      <div className="space-y-4 px-4 py-4">{children}</div>
    </section>
  );
}

/** Alternativas como casillas separadas y alineadas. */
function Options<T extends string>({
  name,
  legend,
  value,
  options,
  columns = "sm:grid-cols-3",
  onChange,
}: {
  name: string;
  legend: string;
  value: T;
  options: readonly { value: T; label: string; detail?: string; disabled?: boolean }[];
  columns?: string;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-slate-700">{legend}</legend>
      <div className={cn("grid gap-2", columns)}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm leading-5",
              value === o.value ? "border-brand-600 bg-brand-50 text-brand-900" : "border-slate-200 text-slate-700",
              o.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-brand-300"
            )}
          >
            <input type="radio" name={name} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-700" />
            <span className="min-w-0">
              <span className={cn("block", o.value === "" && value !== "" && "text-slate-500")}>{o.label}</span>
              {o.detail && <span className="block text-xs text-slate-500">{o.detail}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const PENDING = { value: "" as const, label: "Pendiente de respuesta" };

/**
 * Sección "Compromisos y autorizaciones institucionales". Se marca solo lo que
 * el apoderado/a manifestó; lo pendiente queda en blanco en el documento. Las
 * constancias de información (no son autorizaciones) llegan por separado.
 */
export function CommitmentsFields({
  value,
  onChange,
  templatePath,
  signers,
  prematriculaImageAnswer,
  verification,
  regulationNotice,
  outingsNotice,
}: {
  value: Commitments;
  onChange: (value: Commitments) => void;
  templatePath: string;
  signers: { titular: string; suplente: string };
  prematriculaImageAnswer?: string;
  /** Se pide al elegir al suplente: confirmar que puede formalizar la matrícula. */
  verification?: { checked: boolean; onChange: (checked: boolean) => void };
  regulationNotice?: React.ReactNode;
  outingsNotice?: React.ReactNode;
}) {
  const set = <K extends keyof Commitments>(key: K, v: Commitments[K]) => onChange({ ...value, [key]: v });
  const downloadName = Object.values(COMMITMENTS_TEMPLATES).find((t) => t.publicPath === templatePath)?.downloadName ?? true;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className={cn(PROSE, "flex-1")}>
          Registre solo lo que el apoderado/a manifestó expresamente. Lo pendiente queda en blanco para marcarlo a mano, y ninguna negativa impide la matrícula.
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <a href={templatePath} target="_blank" rel="noopener noreferrer" className={buttonClassName("secondary", "sm")}>
            <FileText className="h-4 w-4" aria-hidden /> Visualizar documento
          </a>
          <a href={templatePath} download={downloadName} className={buttonClassName("secondary", "sm")}>
            <Download className="h-4 w-4" aria-hidden /> Descargar PDF
          </a>
        </div>
      </div>

      <Section number="01" title="Identificación del apoderado que firma">
        <Options
          name="signer"
          legend="Representante que formaliza la matrícula"
          columns="sm:grid-cols-2"
          value={value.signer}
          options={[
            { value: "titular", label: "Apoderado/a titular", detail: signers.titular || "Sin nombre registrado" },
            { value: "suplente", label: "Apoderado/a suplente", detail: signers.suplente || "No hay suplente registrado", disabled: !signers.suplente },
          ]}
          onChange={(v) => {
            verification?.onChange(false);
            set("signer", v);
          }}
        />
        {value.signer === "suplente" && verification && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
            <input type="checkbox" checked={verification.checked} onChange={(e) => verification.onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-700" />
            Verifiqué que el apoderado/a suplente tiene atribuciones para formalizar esta matrícula.
          </label>
        )}
        <div className="max-w-xs">
          <FormField label="Fecha de firma" htmlFor="signature_date">
            <Input id="signature_date" type="date" value={value.signature_date} onChange={(e) => set("signature_date", e.target.value)} />
          </FormField>
        </div>
      </Section>

      <Section number="02" title="Entrega del Reglamento Interno">
        {regulationNotice}
        <Options
          name="regulation"
          legend="Copia entregada (situación efectiva al momento de la atención)"
          columns="sm:grid-cols-2 lg:grid-cols-4"
          value={value.regulation_delivery}
          options={[...REGULATION_OPTIONS, { value: "", label: "Sin marcar" }]}
          onChange={(v) => set("regulation_delivery", v)}
        />
      </Section>

      <Section number="03" title="Autorización de imágenes y videos">
        <p className={PROSE}>
          Las autorizaciones son independientes y voluntarias; su negativa no afecta la matrícula, la permanencia ni el derecho a la educación. Una opción sin marcar no constituye
          autorización.
        </p>
        {prematriculaImageAnswer && (
          <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">
            En la pre-matrícula respondió <strong>«{prematriculaImageAnswer}»</strong> a una pregunta general sobre uso de imágenes. Confirme con el apoderado/a cada una de las dos
            decisiones.
          </p>
        )}
        <Options name="image_internal" legend="Uso educativo interno, de acceso restringido" value={value.image_internal} options={[...IMAGE_OPTIONS, PENDING]} onChange={(v) => set("image_internal", v)} />
        <div className="border-t border-slate-100 pt-4">
          <Options
            name="image_public"
            legend="Difusión pública en sitio web y redes sociales oficiales de la escuela"
            value={value.image_public}
            options={[...IMAGE_OPTIONS, PENDING]}
            onChange={(v) => set("image_public", v)}
          />
        </div>
      </Section>

      <Section number="04" title="Preferencia sobre clases de Religión">
        <p className={PROSE}>Conforme al artículo 3 del Decreto Supremo N.º 924 de 1983 del Ministerio de Educación, la enseñanza de Religión es optativa para estudiantes y familias.</p>
        <Options name="religion" legend="Preferencia manifestada" columns="sm:grid-cols-2" value={value.religion} options={[...RELIGION_OPTIONS, PENDING]} onChange={(v) => set("religion", v)} />
        {value.religion === "opta" && (
          <FormField label="Credo solicitado (si corresponde)" htmlFor="religion_creed">
            <Input id="religion_creed" maxLength={80} value={value.religion_creed} onChange={(e) => set("religion_creed", e.target.value)} />
          </FormField>
        )}
      </Section>

      <Section number="05" title="Autorización para salidas y actividades educativas">
        {outingsNotice}
        <Options name="outings" legend="Autorización general en principio" value={value.outings} options={[...OUTING_OPTIONS, PENDING]} onChange={(v) => set("outings", v)} />
        <p className={PROSE}>Esta decisión es revocable y no sustituye la autorización escrita de cada salida, previa información de la actividad.</p>
      </Section>
    </div>
  );
}
