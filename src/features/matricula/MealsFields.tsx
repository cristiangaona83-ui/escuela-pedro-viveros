"use client";

import { useId } from "react";
import { FormField, Textarea } from "@/components/ui/Field";
import { MEALS_DETAIL_MAX, MEALS_NEED_OPTIONS, MEALS_YES_NO, mealsNeedsDetail, type MealsData } from "@/lib/meals";

function Choice({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {options.map((o) => (
        <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="radio"
            name={name}
            checked={value === o.value}
            // Volver a tocar la opción elegida la deja sin responder.
            onClick={() => value === o.value && onChange("")}
            onChange={() => onChange(o.value)}
            className="h-4 w-4 border-slate-300"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Los cuatro campos de Alimentación Escolar – JUNAEB; los usan la ficha de matrícula, la pre-matrícula y la edición en Inspectoría. */
export function MealsFields({ value, onChange }: { value: MealsData; onChange: (v: MealsData) => void }) {
  const id = useId();
  const set = <K extends keyof MealsData>(key: K, v: MealsData[K]) => onChange({ ...value, [key]: v });
  const needsDetail = mealsNeedsDetail(value.special_need);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">¿Desayuna en la escuela?</p>
          <Choice name={`${id}-breakfast`} value={value.breakfast} options={MEALS_YES_NO} onChange={(v) => set("breakfast", v as MealsData["breakfast"])} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">¿Almuerza en la escuela?</p>
          <Choice name={`${id}-lunch`} value={value.lunch} options={MEALS_YES_NO} onChange={(v) => set("lunch", v as MealsData["lunch"])} />
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">¿Presenta alguna necesidad alimentaria especial?</p>
        <Choice
          name={`${id}-need`}
          value={value.special_need}
          options={MEALS_NEED_OPTIONS}
          onChange={(v) => onChange({ ...value, special_need: v as MealsData["special_need"], special_need_detail: v === "ninguna" || v === "" ? "" : value.special_need_detail })}
        />
      </div>
      <FormField
        label="Especificar necesidad alimentaria"
        htmlFor={`${id}-detail`}
        hint={needsDetail ? "Indique qué alimentos debe evitar o qué cuidado necesita (sin diagnósticos extensos)." : "Se habilita al elegir una necesidad distinta de «Ninguna»."}
      >
        <Textarea
          id={`${id}-detail`}
          rows={2}
          maxLength={MEALS_DETAIL_MAX}
          disabled={!needsDetail}
          value={value.special_need_detail}
          onChange={(e) => set("special_need_detail", e.target.value)}
        />
      </FormField>
    </div>
  );
}
