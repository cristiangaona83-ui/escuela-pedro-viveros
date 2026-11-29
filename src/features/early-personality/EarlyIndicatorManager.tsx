"use client";

import { useState } from "react";
import { ArrowUp, ArrowDown, Eye, EyeOff, Plus, Check, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { EARLY_INDICATOR_LEVELS } from "@/config/early-personality";
import { bySection } from "@/lib/early-personality";
import type { EarlyPersonalityGroupRow, EarlyPersonalityIndicatorRow, EarlyPersonalityLevel } from "@/types/database";

/** Campo de texto que guarda al salir de él (o con Enter). Vacío = se recupera el valor anterior. */
function SavedInput({
  value,
  onSave,
  label,
  placeholder,
  allowEmpty = false,
  disabled,
  className,
}: {
  value: string;
  onSave: (next: string) => Promise<boolean>;
  label: string;
  placeholder?: string;
  allowEmpty?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  async function commit() {
    if (draft === null) return;
    const next = draft.trim();
    if (next === value || (!next && !allowEmpty)) {
      setDraft(null);
      return;
    }
    // Si falla, se conserva lo escrito para poder reintentar.
    if (await onSave(next)) setDraft(null);
  }

  return (
    <Input
      className={className}
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? value}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

function OrderButtons({ first, last, busy, onMove }: { first: boolean; last: boolean; busy: boolean; onMove: (d: -1 | 1) => void }) {
  const style = "rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30";
  return (
    <>
      <button type="button" title="Subir" aria-label="Subir" disabled={first || busy} onClick={() => onMove(-1)} className={style}>
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Bajar" aria-label="Bajar" disabled={last || busy} onClick={() => onMove(1)} className={style}>
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
    </>
  );
}

function ActiveButton({ active, busy, onClick }: { active: boolean; busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
    >
      {active ? <><EyeOff className="h-3.5 w-3.5" /> Desactivar</> : <><Eye className="h-3.5 w-3.5" /> Activar</>}
    </button>
  );
}

function AddIndicator({
  busy,
  defaultLevel,
  onAdd,
}: {
  busy: boolean;
  defaultLevel: EarlyPersonalityLevel;
  onAdd: (text: string, level: EarlyPersonalityLevel) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [level, setLevel] = useState<EarlyPersonalityLevel>(defaultLevel);
  return (
    <form
      className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (text.trim() && (await onAdd(text.trim(), level))) setText("");
      }}
    >
      <Input className="min-w-[240px] flex-1" aria-label="Nuevo indicador" placeholder="Nuevo indicador…" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="w-40">
        <Select aria-label="Nivel del nuevo indicador" value={level} onChange={(e) => setLevel(e.target.value as EarlyPersonalityLevel)}>
          {EARLY_INDICATOR_LEVELS.map((l) => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={busy || !text.trim()}>
        <Plus className="h-4 w-4" /> Agregar
      </Button>
    </form>
  );
}

/**
 * Administración de las secciones, grupos e indicadores del Informe de
 * Personalidad de Prekínder/Kínder. Nada se borra: se desactiva, así lo ya
 * evaluado se conserva. Escribe con el cliente de sesión (RLS: Dirección, UTP y
 * Superadmin).
 */
export function EarlyIndicatorManager({
  initialGroups,
  initialIndicators,
}: {
  initialGroups: EarlyPersonalityGroupRow[];
  initialIndicators: EarlyPersonalityIndicatorRow[];
}) {
  const [groups, setGroups] = useState(initialGroups);
  const [indicators, setIndicators] = useState(initialIndicators);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [newSection, setNewSection] = useState("");
  const [newTitle, setNewTitle] = useState("");

  const sections = bySection(groups, (g) => g);

  /** Ejecuta un cambio, lo deja en la bitácora y avisa el resultado. true si se guardó. */
  async function run(action: string, details: Record<string, unknown>, okText: string, task: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    try {
      await task();
      await createClient().rpc("log_audit", { p_action: action, p_module: "informes", p_entity: "early_personality_indicators", p_details: details });
      setMessage({ tone: "ok", text: okText });
      return true;
    } catch (err) {
      console.error("[personalidad-parvularia/indicadores]", err);
      setMessage({ tone: "error", text: "No se pudo guardar el cambio. Inténtalo de nuevo." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function patchIndicator(ind: EarlyPersonalityIndicatorRow, patch: Partial<EarlyPersonalityIndicatorRow>, okText: string) {
    return run("editar_indicador_personalidad_parvularia", { before: ind, patch }, okText, async () => {
      const { error } = await createClient().from("early_personality_indicators").update(patch).eq("id", ind.id);
      if (error) throw error;
      setIndicators((prev) => prev.map((i) => (i.id === ind.id ? { ...i, ...patch } : i)));
    });
  }

  async function patchGroups(ids: string[], patch: Partial<EarlyPersonalityGroupRow>, okText: string) {
    return run("editar_grupo_personalidad_parvularia", { ids, patch }, okText, async () => {
      const { error } = await createClient().from("early_personality_groups").update(patch).in("id", ids);
      if (error) throw error;
      setGroups((prev) => prev.map((g) => (ids.includes(g.id) ? { ...g, ...patch } : g)));
    });
  }

  /** Intercambia el orden de dos filas vecinas. */
  function swap<T extends { id: string; sort_order: number }>(
    table: "early_personality_groups" | "early_personality_indicators",
    a: T,
    b: T,
    apply: (update: (rows: T[]) => T[]) => void
  ) {
    void run("ordenar_personalidad_parvularia", { table, ids: [a.id, b.id] }, "Orden actualizado.", async () => {
      const supabase = createClient();
      const results = await Promise.all([
        supabase.from(table).update({ sort_order: b.sort_order }).eq("id", a.id),
        supabase.from(table).update({ sort_order: a.sort_order }).eq("id", b.id),
      ]);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      apply((rows) =>
        rows
          .map((r) => (r.id === a.id ? { ...r, sort_order: b.sort_order } : r.id === b.id ? { ...r, sort_order: a.sort_order } : r))
          .sort((x, y) => x.sort_order - y.sort_order)
      );
    });
  }

  function addIndicator(group: EarlyPersonalityGroupRow, text: string, level: EarlyPersonalityLevel) {
    const inGroup = indicators.filter((i) => i.group_id === group.id);
    const sortOrder = Math.max(0, ...inGroup.map((i) => i.sort_order)) + 1000;
    return run("agregar_indicador_personalidad_parvularia", { grupo: group.title || group.section, level, text }, "Indicador agregado.", async () => {
      const { data, error } = await createClient()
        .from("early_personality_indicators")
        .insert({ group_id: group.id, level, text, sort_order: sortOrder, active: true })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Sin respuesta");
      setIndicators((prev) => [...prev, data as EarlyPersonalityIndicatorRow]);
    });
  }

  function addGroup() {
    const section = newSection.trim();
    const title = newTitle.trim();
    if (!section) {
      setMessage({ tone: "error", text: "Escribe la sección del nuevo grupo." });
      return;
    }
    // En una sección existente va al final de ella; una sección nueva, al final del informe.
    const inSection = groups.filter((g) => g.section === section);
    const sortOrder = inSection.length > 0 ? Math.max(...inSection.map((g) => g.sort_order)) + 1 : Math.max(0, ...groups.map((g) => g.sort_order)) + 1000;
    void run("agregar_grupo_personalidad_parvularia", { section, title }, "Grupo agregado. Ahora agrégale indicadores.", async () => {
      const { data, error } = await createClient()
        .from("early_personality_groups")
        .insert({ section, title, has_observations: false, sort_order: sortOrder, active: true })
        .select("*")
        .single();
      if (error || !data) throw error ?? new Error("Sin respuesta");
      setGroups((prev) => [...prev, data as EarlyPersonalityGroupRow].sort((a, b) => a.sort_order - b.sort_order));
      setNewTitle("");
    });
  }

  const activeCount = indicators.filter((i) => i.active).length;

  return (
    <div className="space-y-6 pb-16">
      <p className="text-xs text-slate-500">
        {activeCount} indicadores activos · {indicators.length - activeCount} desactivados. Los textos se guardan al salir del campo.
      </p>

      {message && (
        <div
          role="status"
          className={cn(
            "fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-lg px-3 py-2 text-xs shadow-lg",
            message.tone === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
          )}
        >
          {message.tone === "ok" ? <Check className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />} {message.text}
        </div>
      )}

      {sections.map((section) => (
        <section key={section.items.map((g) => g.id).sort()[0]}>
          <div className="rounded-lg bg-brand-700 p-2">
            <SavedInput
              label="Nombre de la sección"
              value={section.section}
              disabled={busy}
              onSave={(next) => patchGroups(section.items.map((g) => g.id), { section: next }, "Sección actualizada.")}
            />
          </div>
          <div className="mt-3 space-y-4">
            {section.items.map((group, groupIndex) => {
              const rows = indicators.filter((i) => i.group_id === group.id).sort((a, b) => a.sort_order - b.sort_order);
              return (
                <Card key={group.id} className={cn(!group.active && "opacity-70")}>
                  <CardBody className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SavedInput
                        className="min-w-[220px] flex-1 font-semibold"
                        label="Título del grupo"
                        placeholder="Título del grupo (opcional)"
                        allowEmpty
                        value={group.title}
                        disabled={busy}
                        onSave={(next) => patchGroups([group.id], { title: next }, "Grupo actualizado.")}
                      />
                      <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          checked={group.has_observations}
                          disabled={busy}
                          onChange={(e) => void patchGroups([group.id], { has_observations: e.target.checked }, "Grupo actualizado.")}
                        />
                        Casilla de observaciones
                      </label>
                      {!group.active && <Badge tone="neutral">Grupo desactivado</Badge>}
                      <OrderButtons
                        first={groupIndex === 0}
                        last={groupIndex === section.items.length - 1}
                        busy={busy}
                        onMove={(d) => swap("early_personality_groups", group, section.items[groupIndex + d], setGroups)}
                      />
                      <ActiveButton
                        active={group.active}
                        busy={busy}
                        onClick={() => void patchGroups([group.id], { active: !group.active }, group.active ? "Grupo desactivado." : "Grupo activado.")}
                      />
                    </div>

                    {rows.map((ind, index) => (
                      <div key={ind.id} className={cn("flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2", !ind.active && "opacity-60")}>
                        <SavedInput
                          className="min-w-[240px] flex-1"
                          label="Texto del indicador"
                          value={ind.text}
                          disabled={busy}
                          onSave={(next) => patchIndicator(ind, { text: next }, "Indicador actualizado.")}
                        />
                        <div className="w-40">
                          <Select
                            aria-label="Nivel del indicador"
                            value={ind.level}
                            disabled={busy}
                            onChange={(e) => void patchIndicator(ind, { level: e.target.value as EarlyPersonalityLevel }, "Nivel actualizado.")}
                          >
                            {EARLY_INDICATOR_LEVELS.map((l) => (
                              <option key={l.value} value={l.value}>{l.label}</option>
                            ))}
                          </Select>
                        </div>
                        {!ind.active && <Badge tone="neutral">Desactivado</Badge>}
                        <OrderButtons
                          first={index === 0}
                          last={index === rows.length - 1}
                          busy={busy}
                          onMove={(d) => swap("early_personality_indicators", ind, rows[index + d], setIndicators)}
                        />
                        <ActiveButton
                          active={ind.active}
                          busy={busy}
                          onClick={() => void patchIndicator(ind, { active: !ind.active }, ind.active ? "Indicador desactivado." : "Indicador activado.")}
                        />
                      </div>
                    ))}

                    {/* En un grupo de un solo nivel (p. ej. "Solo Kínder"), el nuevo indicador parte con ese nivel. */}
                    <AddIndicator
                      busy={busy}
                      defaultLevel={rows.length > 0 && rows.every((r) => r.level === rows[0].level) ? rows[0].level : "Ambos"}
                      onAdd={(text, level) => addIndicator(group, text, level)}
                    />
                  </CardBody>
                </Card>
              );
            })}
          </div>
        </section>
      ))}

      <Card>
        <CardBody className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Agregar un grupo o una sección</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="new-section" className="mb-1 block text-xs font-medium text-slate-500">Sección (elige una existente o escribe una nueva)</label>
              <Input id="new-section" list="early-sections" value={newSection} onChange={(e) => setNewSection(e.target.value)} />
              <datalist id="early-sections">
                {sections.map((s) => (
                  <option key={s.section} value={s.section} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="new-title" className="mb-1 block text-xs font-medium text-slate-500">Título del grupo (opcional)</label>
              <Input id="new-title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            </div>
          </div>
          <Button type="button" size="sm" onClick={addGroup} disabled={busy}>
            <Plus className="h-4 w-4" /> Agregar grupo
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}
