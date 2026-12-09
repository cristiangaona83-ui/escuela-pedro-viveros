"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { CONFIRMATION_TEXT, TEXT_BLOCKS, TEXT_LIMITS, defaultBlocks, type Foundation, type PromotionTexts, type RegulationRefs, type TextBlock } from "@/lib/promotion";

const FIELDS: { key: keyof Foundation; label: string; hint?: string }[] = [
  { key: "title", label: "Título del recuadro" },
  { key: "text", label: "Texto" },
  { key: "modality", label: "Línea «Modalidad»", hint: "Vacía no se imprime." },
  { key: "basis", label: "Línea «Fundamento normativo»", hint: "Vacía no se imprime." },
];

const same = (a: Foundation, b: Foundation) => FIELDS.every((f) => a[f.key].trim() === b[f.key].trim());

/** Textos que imprime el Informe de Cierre (school_config; RLS: Dirección, UTP y Superadmin). */
export function PromotionTextsForm({ stored, refs }: { stored: PromotionTexts; refs: RegulationRefs }) {
  const router = useRouter();
  const defaults = defaultBlocks(refs);
  const [blocks, setBlocks] = useState<Record<TextBlock, Foundation>>({
    asistencia: stored.asistencia ?? defaults.asistencia,
    analisis: stored.analisis ?? defaults.analisis,
    repitencia: stored.repitencia ?? defaults.repitencia,
  });
  const [confirmation, setConfirmation] = useState(stored.confirmation ?? CONFIRMATION_TEXT);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  async function save() {
    setSaving(true);
    setMessage(null);
    // Solo se guarda lo que cambió: lo demás sigue al Reglamento vigente.
    const value: PromotionTexts = {};
    for (const key of Object.keys(TEXT_BLOCKS) as TextBlock[]) {
      if (blocks[key].text.trim() && !same(blocks[key], defaults[key])) value[key] = blocks[key];
    }
    if (confirmation.trim() && confirmation.trim() !== CONFIRMATION_TEXT) value.confirmation = confirmation.trim();
    const supabase = createClient();
    const { error } = await supabase
      .from("school_config")
      .upsert({ key: "promotion_texts", value: value as unknown as Record<string, unknown>, is_public: false }, { onConflict: "key" });
    if (!error) {
      await supabase.rpc("log_audit", { p_action: "actualizar_textos_promocion", p_module: "informes", p_entity: "school_config", p_entity_id: "promotion_texts", p_details: value as unknown as Record<string, unknown> });
    }
    setSaving(false);
    setMessage(
      error
        ? { error: true, text: "No pudimos guardar. Solo Dirección o UTP pueden cambiar estos textos." }
        : { error: false, text: "Guardado. Rige para los informes que se emitan desde ahora." }
    );
    router.refresh();
  }

  return (
    <fieldset disabled={saving} className="space-y-3 text-sm text-slate-700">
      {(Object.keys(TEXT_BLOCKS) as TextBlock[]).map((block) => (
        <details key={block} className="rounded-lg border border-slate-200 px-3 py-2">
          <summary className="cursor-pointer font-medium">{TEXT_BLOCKS[block]}</summary>
          <div className="mt-3 space-y-3">
            {FIELDS.map((f) => (
              <label key={f.key} className="block font-medium">
                {f.label}
                {f.key === "text" ? (
                  <Textarea
                    className="mt-1"
                    rows={5}
                    maxLength={TEXT_LIMITS.text}
                    value={blocks[block].text}
                    onChange={(e) => setBlocks((b) => ({ ...b, [block]: { ...b[block], text: e.target.value } }))}
                  />
                ) : (
                  <Input
                    className="mt-1"
                    maxLength={TEXT_LIMITS[f.key]}
                    value={blocks[block][f.key]}
                    onChange={(e) => setBlocks((b) => ({ ...b, [block]: { ...b[block], [f.key]: e.target.value } }))}
                  />
                )}
                {f.hint && <span className="mt-0.5 block text-xs font-normal text-slate-500">{f.hint}</span>}
              </label>
            ))}
            {block === "asistencia" && (
              <p className="text-xs text-slate-500">En 8° Básico, «al curso siguiente» se cambia solo por «concluyendo la Enseñanza Básica».</p>
            )}
            <Button type="button" variant="secondary" size="sm" onClick={() => setBlocks((b) => ({ ...b, [block]: defaults[block] }))}>
              Volver al texto original
            </Button>
          </div>
        </details>
      ))}
      <label className="block font-medium">
        Texto de la casilla de confirmación al promover
        <Input className="mt-1" maxLength={TEXT_LIMITS.confirmation} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
      </label>
      <Button type="button" size="sm" onClick={() => void save()}>
        {saving ? "Guardando…" : "Guardar textos"}
      </Button>
      {message && <p className={`text-xs ${message.error ? "text-red-700" : "text-emerald-700"}`}>{message.text}</p>}
    </fieldset>
  );
}
