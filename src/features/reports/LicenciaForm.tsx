"use client";

import { useState } from "react";
import { Printer, Eye, Download } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/Field";
import { formatRun } from "@/lib/utils";

export interface LicenseCandidate {
  id: string;
  name: string;
  run: string;
  average: number | null;
  /** Asignaturas con promedio bajo la nota mínima de aprobación. */
  failedSubjects: number;
  /** Promedio general y todas las asignaturas con nota de aprobación. */
  approved: boolean;
}

export function LicenciaForm({
  courseId,
  academicYearId,
  defaultDate,
  students,
  kind = "basica",
}: {
  courseId: string;
  academicYearId: string;
  defaultDate: string;
  students: LicenseCandidate[];
  /** "kinder": diploma conmemorativo, sin calificaciones. */
  kind?: "basica" | "kinder";
}) {
  const graded = kind === "basica";
  const noun = graded ? "licencia" : "diploma";
  const approvedIds = students.filter((s) => s.approved).map((s) => s.id);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(approvedIds));
  const [date, setDate] = useState(defaultDate);
  const [paper, setPaper] = useState("carta");
  const [signature, setSignature] = useState(false);

  /** Con `download` el PDF se guarda en el equipo; sin él se abre para verlo o imprimirlo. */
  function href(ids: string[], download = false): string {
    const params = new URLSearchParams({ course_id: courseId, year: academicYearId, date, paper });
    if (signature) params.set("firma", "1");
    if (download) params.set("descargar", "1");
    for (const id of ids) params.append("student_id", id);
    return `/plataforma/api/informes/licencia?${params.toString()}`;
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // En el orden de la nómina, para que las hojas salgan ordenadas.
  const chosen = students.filter((s) => selected.has(s.id));
  const unapproved = graded ? chosen.filter((s) => !s.approved).length : 0;
  const canPrint = chosen.length > 0 && Boolean(date);
  const count = `${chosen.length} ${noun}${chosen.length === 1 ? "" : "s"}`;
  const chosenIds = chosen.map((s) => s.id);

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="flex flex-wrap items-end gap-4">
          <div className="w-48">
            <label htmlFor="license-date" className="mb-1 block text-xs font-medium text-slate-500">Fecha {graded ? "de la licencia" : "del diploma"}</label>
            <Input id="license-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="w-48">
            <label htmlFor="license-paper" className="mb-1 block text-xs font-medium text-slate-500">Tamaño de hoja (horizontal)</label>
            <Select id="license-paper" value={paper} onChange={(e) => setPaper(e.target.value)}>
              <option value="carta">Carta</option>
              <option value="oficio">Oficio</option>
            </Select>
          </div>
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input type="checkbox" checked={signature} onChange={(e) => setSignature(e.target.checked)} />
            Incluir firma y timbre digitales del Director
          </label>
          <div className="ml-auto flex flex-wrap gap-2">
            {canPrint ? (
              <>
                <a href={href(chosenIds, true)} className={buttonClassName("primary")}>
                  <Download className="h-4 w-4" /> Descargar {count}
                </a>
                <a href={href(chosenIds)} target="_blank" rel="noopener noreferrer" className={buttonClassName("secondary")}>
                  <Printer className="h-4 w-4" /> Imprimir
                </a>
              </>
            ) : (
              <Button type="button" disabled>
                <Download className="h-4 w-4" /> Descargar {count}
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      {unapproved > 0 && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Hay {unapproved} estudiante{unapproved === 1 ? "" : "s"} marcado{unapproved === 1 ? "" : "s"} sin calificaciones aprobatorias registradas.
          La licencia declara que aprobó todos los cursos de Enseñanza Básica: confirma su situación final antes de imprimir.
        </p>
      )}

      <Card>
        <CardBody>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(new Set(students.map((s) => s.id)))}>
              Marcar todos
            </Button>
            {graded && (
              <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(new Set(approvedIds))}>
                Solo con notas aprobadas ({approvedIds.length})
              </Button>
            )}
            <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(new Set())}>
              Desmarcar
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="w-10 py-2 pr-3"><span className="sr-only">Seleccionar</span></th>
                  <th className="py-2 pr-3">Estudiante</th>
                  <th className="py-2 pr-3">RUN</th>
                  {graded && <th className="py-2 pr-3">Calificaciones</th>}
                  <th className="py-2 pr-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3">
                      <input type="checkbox" aria-label={`Seleccionar a ${s.name}`} checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                    </td>
                    <td className="py-2 pr-3 text-slate-800">{s.name}</td>
                    <td className="py-2 pr-3 text-slate-600">{formatRun(s.run)}</td>
                    {graded && (
                      <td className="py-2 pr-3">
                        {s.average === null ? (
                          <Badge tone="neutral">Sin calificaciones</Badge>
                        ) : (
                          <Badge tone={s.approved ? "success" : "warning"}>
                            Promedio {s.average.toFixed(1).replace(".", ",")}
                            {s.failedSubjects > 0 && ` · ${s.failedSubjects} bajo 4,0`}
                          </Badge>
                        )}
                      </td>
                    )}
                    <td className="py-2 pr-3">
                      {date && (
                        <div className="flex flex-wrap gap-2">
                          <a
                            href={href([s.id], true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
                          >
                            <Download className="h-3.5 w-3.5" /> Descargar
                          </a>
                          <a
                            href={href([s.id])}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" /> Ver PDF
                          </a>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
