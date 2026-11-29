"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save, Eye, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { PERSONALITY_AREAS, PERSONALITY_INDICATOR_KEYS, PERSONALITY_OBSERVATIONS_MAX, PERSONALITY_OBSERVATIONS_TITLE, PERSONALITY_SCALE, PERSONALITY_TOTAL } from "@/config/personality";
import type { PersonalityValue } from "@/types/database";

const TONE: Record<PersonalityValue, string> = {
  L: "border-emerald-500 bg-emerald-500 text-white",
  ED: "border-amber-500 bg-amber-500 text-white",
  PL: "border-rose-500 bg-rose-500 text-white",
  NO: "border-slate-500 bg-slate-500 text-white",
};

type Ratings = Record<string, PersonalityValue>;

/**
 * Registro del Informe de Desarrollo Personal y Social de un estudiante para un
 * semestre. Tocar de nuevo el valor marcado lo borra. Escribe directo a Supabase
 * con el cliente de sesión (RLS: dirección, UTP y profesor(a) jefe del curso).
 * La página monta este formulario con una `key` por estudiante y semestre, para
 * que lo marcado en un semestre nunca se guarde en el otro.
 */
export function PersonalityReportForm({
  studentId,
  academicYearId,
  courseId,
  semester,
  initialRatings,
  initialObservations,
}: {
  studentId: string;
  academicYearId: string;
  courseId: string;
  semester: 1 | 2;
  initialRatings: Ratings;
  initialObservations: string;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState({ ratings: initialRatings, observations: initialObservations });
  const [ratings, setRatings] = useState<Ratings>(initialRatings);
  const [observations, setObservations] = useState(initialObservations);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const dirty = observations !== saved.observations || PERSONALITY_INDICATOR_KEYS.some((k) => ratings[k] !== saved.ratings[k]);
  const filled = PERSONALITY_INDICATOR_KEYS.filter((k) => ratings[k]).length;
  const pdfHref = `/plataforma/api/informes/personalidad?student_id=${studentId}&year=${academicYearId}&sem=${semester}`;

  function setRating(key: string, value: PersonalityValue) {
    setMessage(null);
    setRatings((prev) => {
      const next = { ...prev };
      if (next[key] === value) delete next[key];
      else next[key] = value;
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase.from("personality_reports").upsert(
        {
          student_id: studentId,
          academic_year_id: academicYearId,
          semester,
          ratings,
          observations: observations.trim() || null,
          updated_by: auth.user?.id ?? null,
        },
        { onConflict: "student_id,academic_year_id,semester" }
      );
      if (error) throw error;
      await supabase.rpc("log_audit", {
        p_action: "registrar_informe_personalidad",
        p_module: "informes",
        p_entity: "personality_reports",
        p_entity_id: studentId,
        p_details: { semestre: semester, indicadores: filled },
      });
      setSaved({ ratings, observations });
      setMessage({ tone: "ok", text: "Informe guardado." });
      router.refresh();
    } catch (err) {
      console.error("[personalidad] error al guardar", err);
      setMessage({ tone: "error", text: "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Semestre">
        {([1, 2] as const).map((s) => (
          <Link
            key={s}
            href={`/plataforma/informes/personalidad/${courseId}/${studentId}?year=${academicYearId}&sem=${s}`}
            aria-current={s === semester ? "page" : undefined}
            onClick={(e) => {
              if (s !== semester && dirty && !window.confirm("Hay cambios sin guardar. ¿Cambiar de semestre y descartarlos?")) e.preventDefault();
            }}
            className={buttonClassName(s === semester ? "primary" : "secondary", "sm")}
          >
            {s}° Semestre
          </Link>
        ))}
      </div>

      <Card>
        <CardBody className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
          {PERSONALITY_SCALE.map((s) => (
            <span key={s.value} className="flex items-start gap-2">
              <span className={cn("inline-flex h-5 min-w-8 items-center justify-center rounded px-1 text-[11px] font-semibold", TONE[s.value])}>{s.value}</span>
              <span>
                <strong>{s.label}:</strong> {s.description}
              </span>
            </span>
          ))}
          <span className="text-slate-400">Toca de nuevo un valor para borrarlo.</span>
        </CardBody>
      </Card>

      {PERSONALITY_AREAS.map((area) => (
        <Card key={area.title}>
          <CardBody className="space-y-1">
            <h2 className="text-sm font-semibold text-brand-800">{area.title}</h2>
            <p className="pb-2 text-xs text-slate-400">{area.hint}</p>
            {area.indicators.map((ind) => (
              <div key={ind.key} className="flex flex-col gap-2 border-t border-slate-100 py-2 lg:flex-row lg:items-center lg:justify-between">
                <p className="text-sm text-slate-700 lg:max-w-[65%]">{ind.text}</p>
                <div className="flex shrink-0 gap-1" role="group" aria-label={ind.text}>
                  {PERSONALITY_SCALE.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      title={s.label}
                      aria-pressed={ratings[ind.key] === s.value}
                      onClick={() => setRating(ind.key, s.value)}
                      className={cn(
                        "h-8 min-w-10 rounded-md border px-2 text-xs font-semibold transition-colors",
                        ratings[ind.key] === s.value ? TONE[s.value] : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50"
                      )}
                    >
                      {s.value}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      ))}

      <Card>
        <CardBody>
          <label htmlFor="observations" className="mb-1 block text-sm font-medium text-slate-700">
            {PERSONALITY_OBSERVATIONS_TITLE}
          </label>
          <Textarea
            id="observations"
            rows={5}
            maxLength={PERSONALITY_OBSERVATIONS_MAX}
            value={observations}
            onChange={(e) => {
              setObservations(e.target.value);
              setMessage(null);
            }}
          />
          <p className="mt-1 text-xs text-slate-400">{observations.length}/{PERSONALITY_OBSERVATIONS_MAX} caracteres</p>
        </CardBody>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {semester}° Semestre:{" "}
            <strong>
              {filled}/{PERSONALITY_TOTAL}
            </strong>
            {dirty && <span className="ml-2 font-medium text-amber-600">· Cambios sin guardar</span>}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {message && (
              <span className={cn("inline-flex items-center gap-1 text-xs", message.tone === "ok" ? "text-emerald-700" : "text-red-700")}>
                {message.tone === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />} {message.text}
              </span>
            )}
            <a
              href={pdfHref}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName("secondary", "sm")}
              title={dirty ? "Guarda antes de ver el PDF para que incluya los últimos cambios" : "Ver el informe en PDF"}
            >
              <Eye className="h-4 w-4" /> Ver PDF
            </a>
            <Button type="button" size="sm" onClick={handleSave} disabled={saving || !dirty}>
              <Save className="h-4 w-4" /> {saving ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
