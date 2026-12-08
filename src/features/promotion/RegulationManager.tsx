"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { uploadPrivateFile } from "@/lib/supabase/storage";
import { REF_LABEL, type RegulationRefs } from "@/lib/promotion";
import { PrivateFileButton } from "./CaseActions";

interface Version {
  id: string;
  versionLabel: string;
  filePath: string | null;
  refs: RegulationRefs;
}

/** Versiones del Reglamento y a qué años rigen. Las resoluciones ya confirmadas conservan la versión que tenían. */
export function RegulationManager({ versions, years, canManage }: { versions: Version[]; years: [number, string][]; canManage: boolean }) {
  const router = useRouter();
  const latest = versions.at(-1);
  const [year, setYear] = useState(String((years.at(-1)?.[0] ?? new Date().getFullYear()) + 1));
  const [version, setVersion] = useState(latest?.id ?? "");
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [refs, setRefs] = useState<RegulationRefs | null>(latest?.refs ?? null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: () => Promise<string | null>) {
    setSaving(true);
    setMessage(null);
    try {
      const error = await action();
      setMessage(error ?? "Guardado.");
      if (!error) router.refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  const assign = () =>
    run(async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("evaluation_regulation_years")
        .upsert({ year: Number(year), regulation_id: version, assigned_by: auth.user?.id ?? null, assigned_at: new Date().toISOString() }, { onConflict: "year" });
      return error ? error.message : null;
    });

  const create = () =>
    run(async () => {
      const path = await uploadPrivateFile("reglamentos", file!, "document");
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("evaluation_regulations")
        .insert({ version_label: label.trim(), file_path: path, refs: { ...refs! }, created_by: auth.user?.id ?? null });
      if (!error) {
        setLabel("");
        setFile(null);
      }
      return error ? error.message : null;
    });

  return (
    <div className="space-y-4 text-sm text-slate-700">
      <ul className="space-y-2">
        {versions.map((v) => {
          const vigencia = years.filter(([, id]) => id === v.id).map(([y]) => y);
          return (
            <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium">{v.versionLabel}</span>
              <span className="text-xs text-slate-500">{vigencia.length ? `Rige: ${vigencia.join(", ")}` : "Sin año asignado"}</span>
              {v.filePath?.startsWith("/") ? (
                <a href={v.filePath} target="_blank" rel="noreferrer" className="text-xs font-medium text-brand-700 hover:underline">
                  Ver PDF
                </a>
              ) : (
                v.filePath && <PrivateFileButton path={v.filePath} label="Ver PDF" />
              )}
            </li>
          );
        })}
      </ul>

      {canManage && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium">
              Año escolar
              <Input className="mt-1 w-28" type="number" min={2025} value={year} onChange={(e) => setYear(e.target.value)} />
            </label>
            <label className="text-xs font-medium">
              Versión que rige
              <Select className="mt-1" value={version} onChange={(e) => setVersion(e.target.value)}>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.versionLabel}
                  </option>
                ))}
              </Select>
            </label>
            <Button type="button" variant="secondary" size="sm" disabled={saving || !version || !year} onClick={() => void assign()}>
              Asignar
            </Button>
          </div>

          {refs && (
            <details className="rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer font-medium">Cargar una versión nueva del Reglamento</summary>
              <div className="mt-3 space-y-2">
                <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nombre de la versión (ej. Actualización marzo 2028)" aria-label="Nombre de la versión" />
                <input type="file" accept=".pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block text-xs" aria-label="PDF del Reglamento" />
                <p className="text-xs text-slate-500">Revisa el número de artículo de cada materia en la nueva versión:</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(REF_LABEL) as (keyof RegulationRefs)[]).map((key) => (
                    <label key={key} className="text-xs font-medium">
                      {REF_LABEL[key]}
                      <Input className="mt-1" value={refs[key]} onChange={(e) => setRefs({ ...refs, [key]: e.target.value })} />
                    </label>
                  ))}
                </div>
                <Button type="button" size="sm" disabled={saving || !file || !label.trim()} onClick={() => void create()}>
                  {saving ? "Guardando…" : "Cargar versión"}
                </Button>
              </div>
            </details>
          )}
        </>
      )}
      {message && <p className="text-xs text-slate-600">{message}</p>}
    </div>
  );
}
