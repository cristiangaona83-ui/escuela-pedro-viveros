"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Field";
import type { RolloverPlan } from "@/services/year-rollover";

interface Summary {
  from_year: number;
  to_year: number;
  courses_created: number;
  courses_existing: number;
}

const STEPS = ["Años", "Elementos", "Vista previa", "Confirmación", "Resultado"];

/**
 * Asistente de traspaso: solo prepara la estructura del año destino. Ninguna
 * opción matricula estudiantes ni modifica el año de origen.
 */
export function YearRolloverForm({
  years,
  fromId,
  toId,
  plan,
}: {
  years: { id: string; year: number }[];
  fromId: string;
  toId: string;
  plan: RolloverPlan | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [copyHomeroom, setCopyHomeroom] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  const fromYear = years.find((y) => y.id === fromId);
  const toYear = years.find((y) => y.id === toId);
  const toCreate = plan?.courses.filter((c) => !c.exists) ?? [];
  const existing = plan?.courses.filter((c) => c.exists) ?? [];

  function navigate(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams();
    if (nextFrom) params.set("from", nextFrom);
    if (nextTo) params.set("to", nextTo);
    setSummary(null);
    setAccepted(false);
    router.push(`/plataforma/administracion/traspaso?${params.toString()}`);
  }

  async function run() {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/plataforma/api/traspaso-anio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromYearId: fromId, toYearId: toId, copyHomeroom }),
      });
      const json = (await res.json().catch(() => ({}))) as { summary?: Summary; error?: string };
      if (!res.ok || !json.summary) {
        setError(json.error ?? "No se pudo realizar el traspaso.");
        return;
      }
      setSummary(json.summary);
      setStep(4);
      router.refresh();
    } finally {
      setRunning(false);
    }
  }

  const ready = Boolean(plan && plan.courses.length > 0 && fromYear && toYear && toYear.year > fromYear.year);

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap gap-2" aria-label="Pasos del traspaso">
        {STEPS.map((name, i) => (
          <li key={name}>
            <Badge tone={i === step ? "brand" : i < step ? "success" : "neutral"}>
              {i + 1}. {name}
            </Badge>
          </li>
        ))}
      </ol>

      <Card>
        <CardBody className="space-y-4">
          {step === 0 && (
            <>
              <h2 className="text-lg font-semibold text-slate-900">Selección de años</h2>
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-40">
                  <label className="mb-1 block text-xs font-medium text-slate-500">Año de origen</label>
                  <Select value={fromId} onChange={(e) => navigate(e.target.value, toId === e.target.value ? "" : toId)}>
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>{y.year}</option>
                    ))}
                  </Select>
                </div>
                <ArrowRight className="mb-2.5 h-4 w-4 text-slate-400" />
                <div className="w-40">
                  <label className="mb-1 block text-xs font-medium text-slate-500">Año de destino</label>
                  <Select value={toId} onChange={(e) => navigate(fromId, e.target.value)}>
                    {years.filter((y) => y.id !== fromId).map((y) => (
                      <option key={y.id} value={y.id}>{y.year}</option>
                    ))}
                  </Select>
                </div>
              </div>
              {!ready && <p className="text-sm text-amber-700">El año de destino debe ser posterior y el de origen debe tener cursos activos.</p>}
            </>
          )}

          {step === 1 && (
            <>
              <h2 className="text-lg font-semibold text-slate-900">Elementos a preparar</h2>
              <ul className="space-y-2 text-sm text-slate-700">
                <li className="flex items-start gap-2">
                  <input type="checkbox" checked disabled className="mt-0.5 h-4 w-4" />
                  <span>Cursos que falten, conservando los cursos combinados.</span>
                </li>
                <li>
                  <label className="flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={copyHomeroom} onChange={(e) => setCopyHomeroom(e.target.checked)} />
                    <span>
                      Copiar el profesor/a jefe del año de origen <strong>solo a los cursos que se creen ahora</strong>. Déjalo sin marcar si las jefaturas cambian.
                    </span>
                  </label>
                </li>
              </ul>
              <p className="text-justify text-xs text-slate-500">
                Las asignaturas, la configuración de evaluación y los formatos de informes y documentos son comunes a todos los años: no se copian. La carga docente, los
                horarios y los antecedentes PIE se definen aparte. No se copian notas, asistencia, anotaciones, informes, certificados, convivencia ni situaciones de
                promoción.
              </p>
            </>
          )}

          {step === 2 && plan && (
            <>
              <h2 className="text-lg font-semibold text-slate-900">Vista previa</h2>
              <p className="text-sm text-slate-700">
                <strong>{toCreate.length}</strong> curso(s) por crear · <strong>{existing.length}</strong> ya existen y se conservan ·{" "}
                <strong>0</strong> matrículas
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] table-fixed text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                      <th className="w-[30%] py-2 pr-3">Curso</th>
                      <th className="w-[20%] py-2 pr-3">Acción</th>
                      <th className="w-[50%] py-2">Profesor/a jefe en {toYear?.year}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.courses.map((c) => (
                      <tr key={c.label} className="border-b border-slate-100 last:border-0">
                        <td className="py-1.5 pr-3 text-slate-800">
                          {c.label} {c.combined && <span className="text-xs text-slate-400">(combinado)</span>}
                        </td>
                        <td className="py-1.5 pr-3">
                          <Badge tone={c.exists ? "neutral" : "brand"}>{c.exists ? "Se conserva" : "Se crea"}</Badge>
                        </td>
                        <td className="py-1.5 text-slate-600">{c.exists ? (c.targetHomeroom ?? "Sin asignar") : copyHomeroom ? (c.sourceHomeroom ?? "Sin asignar") : "Sin asignar"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Continuidad proyectada (informativa)</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {plan.projected.length > 0
                    ? plan.projected.map((p) => `${p.level}: ${p.count}${p.provisional ? ` (${p.provisional} provisionales)` : ""}`).join(" · ")
                    : "Sin estudiantes que proyectar."}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {plan.graduating} egresan · {plan.alreadyEnrolled} ya matriculados en {toYear?.year}. La matrícula se formaliza una por una en el módulo de Matrículas.
                </p>
              </div>
              {plan.warnings.map((w) => (
                <p key={w} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <AlertCircle className="h-4 w-4 shrink-0" /> {w}
                </p>
              ))}
            </>
          )}

          {step === 3 && (
            <>
              <h2 className="text-lg font-semibold text-slate-900">Confirmación</h2>
              <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                El año {fromYear?.year} no se modifica: matrículas, calificaciones, asistencia, informes, certificados y jefaturas quedan intactos.
              </p>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                <span>
                  Confirmo crear {toCreate.length} curso(s) en {toYear?.year}.
                </span>
              </label>
              {error && (
                <p className="flex items-center gap-1 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4" /> {error}
                </p>
              )}
            </>
          )}

          {step === 4 && summary && (
            <>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-emerald-700">
                <CheckCircle2 className="h-5 w-5" /> Estructura {summary.to_year} preparada
              </h2>
              <ul className="space-y-1 text-sm text-slate-700">
                <li>{summary.courses_created} curso(s) creados</li>
                <li>{summary.courses_existing} curso(s) reutilizados sin cambios</li>
                <li>0 matrículas: se registran en el módulo de Matrículas</li>
              </ul>
              <p className="text-xs text-slate-500">La operación quedó registrada en la auditoría con tu usuario, la fecha y el detalle.</p>
            </>
          )}

          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
            {step > 0 && step < 4 && (
              <Button type="button" size="sm" variant="secondary" disabled={running} onClick={() => setStep(step - 1)}>
                Anterior
              </Button>
            )}
            {step < 3 && (
              <Button type="button" size="sm" disabled={!ready} onClick={() => setStep(step + 1)}>
                Siguiente <ArrowRight className="h-4 w-4" />
              </Button>
            )}
            {step === 3 && (
              <Button type="button" size="sm" disabled={!accepted || running} onClick={run}>
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {running ? "Preparando…" : "Preparar estructura"}
              </Button>
            )}
            {step === 4 && (
              <Button type="button" size="sm" variant="secondary" onClick={() => setStep(0)}>
                Volver al inicio
              </Button>
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
