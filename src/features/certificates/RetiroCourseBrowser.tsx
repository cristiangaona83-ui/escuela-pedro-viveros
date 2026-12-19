"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Folder, ArrowLeft, Search, Users, Download, Eye, FileText, AlertCircle, Clock, ChevronDown, ChevronRight } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDate, formatRun } from "@/lib/utils";
import { WITHDRAWAL_CERT_LABELS, WITHDRAWAL_CERT_TYPES } from "@/lib/withdrawal-roles";
import { WithdrawStudentButton } from "@/features/students/WithdrawStudentButton";
import type { RetiroCourseFolder, RetiroStudent } from "@/services/withdrawal-documents";

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.\-\s]/g, "");
}

function matches(student: RetiroStudent, query: string): boolean {
  const q = normalize(query.trim());
  if (!q) return true;
  return normalize(`${student.last_names} ${student.first_names} ${student.run}`).includes(q);
}

/** Emite los documentos que le falten a un retiro (sin repetir el retiro). */
function IssuePendingButton({ withdrawalId }: { withdrawalId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setLoading(true);
    setError(null);
    const response = await fetch(`/plataforma/api/retiros/${withdrawalId}/emitir`, { method: "POST" });
    const data = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudieron emitir los documentos.");
      return;
    }
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-800 disabled:opacity-50"
      >
        {loading ? "Emitiendo…" : "Emitir documentos pendientes"}
      </button>
      {error && (
        <span className="flex items-center gap-1 text-[11px] text-red-600">
          <AlertCircle className="h-3 w-3 shrink-0" /> {error}
        </span>
      )}
    </span>
  );
}

/** Documentos del estudiante: oficiales si fue retirado; si no, solo vista previa. */
function StudentDocuments({
  student,
  academicYearId,
  year,
  canWithdraw,
}: {
  student: RetiroStudent;
  academicYearId: string;
  year: number | null;
  canWithdraw: boolean;
}) {
  const isActive = student.enrollmentStatus === "activa";
  const previewUrl = (type: string) =>
    `/plataforma/api/certificados/retiro/vista-previa?estudiante=${student.id}&anio=${academicYearId}&tipo=${type}`;

  return (
    <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      {student.withdrawals.map((w) => {
        const missing = WITHDRAWAL_CERT_TYPES.filter((t) => !w.documents.some((d) => d.cert_type === t));
        return (
          <div key={w.id} className="space-y-2">
            <p className="text-xs text-slate-600">
              Retirado(a) el <span className="font-medium">{formatDate(w.effective_date)}</span>
              {w.destination_school ? ` · Destino: ${w.destination_school}` : ""}
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {w.documents.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-800">{WITHDRAWAL_CERT_LABELS[d.cert_type]}</span>
                    <span className="text-slate-500">
                      Folio <span className="whitespace-nowrap">{d.folio}</span>
                      {d.status !== "vigente" && <span className="ml-1 text-red-600">({d.status})</span>}
                      {!d.storage_path && (
                        <span className="ml-1 inline-flex items-center gap-0.5 text-amber-700" title="El PDF se genera y se guarda al abrirlo por primera vez">
                          <Clock className="h-3 w-3" /> PDF por generar
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 font-medium text-brand-700">
                    <a href={`/plataforma/api/certificados/retiro/${d.id}/pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                      <FileText className="h-3.5 w-3.5" /> Abrir
                    </a>
                    <a href={`/plataforma/api/certificados/retiro/${d.id}/pdf?descargar=1`} className="inline-flex items-center gap-1 hover:underline">
                      <Download className="h-3.5 w-3.5" /> Descargar
                    </a>
                  </span>
                </li>
              ))}
            </ul>
            {missing.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs text-amber-700">Pendiente: {missing.map((t) => WITHDRAWAL_CERT_LABELS[t]).join(" y ")}.</p>
                <IssuePendingButton withdrawalId={w.id} />
              </div>
            )}
          </div>
        );
      })}

      {isActive && (
        <div className="space-y-2">
          <p className="text-xs text-slate-600">
            Sigue matriculado(a). Puedes <span className="font-medium">ver</span> cómo saldrán sus documentos (vista previa sin validez).
            Al registrar el retiro se emiten los oficiales, con folio, firma y timbre, listos para descargar e imprimir.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {WITHDRAWAL_CERT_TYPES.map((t) => (
              <a
                key={t}
                href={previewUrl(t)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Eye className="h-3.5 w-3.5" /> Ver {WITHDRAWAL_CERT_LABELS[t].toLowerCase()}
              </a>
            ))}
            {canWithdraw && (
              <WithdrawStudentButton
                studentId={student.id}
                academicYearId={academicYearId}
                studentName={`${student.first_names} ${student.last_names}`}
                year={year ?? undefined}
                canViewDocuments
              />
            )}
          </div>
        </div>
      )}

      {!isActive && student.withdrawals.length === 0 && (
        <p className="text-xs text-slate-500">
          Retirado(a) antes de que la plataforma emitiera estos documentos: no tiene documentos oficiales.
        </p>
      )}
    </div>
  );
}

function StudentRow({
  student,
  subtitle,
  open,
  onToggle,
  ...rest
}: {
  student: RetiroStudent;
  subtitle: string;
  open: boolean;
  onToggle: () => void;
  academicYearId: string;
  year: number | null;
  canWithdraw: boolean;
}) {
  const withdrawn = student.enrollmentStatus !== "activa";
  return (
    <li className="py-2">
      <button type="button" onClick={onToggle} className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={open}>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-slate-800">
            {student.last_names}, {student.first_names}
          </span>
          <span className="text-xs text-slate-500">{subtitle}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {withdrawn ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Retirado(a)</span>
          ) : (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Matriculado(a)</span>
          )}
          {open ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </span>
      </button>
      {open && <StudentDocuments student={student} {...rest} />}
    </li>
  );
}

/**
 * Constancia de retiro y Certificado de traslado por curso: cada carpeta trae
 * a todos sus estudiantes, matriculados y retirados. Al presionar uno se ven
 * sus documentos: los oficiales (descargar e imprimir) si fue retirado, o la
 * vista previa si sigue matriculado.
 */
export function RetiroCourseBrowser({
  folders,
  academicYearId,
  year,
  canWithdraw,
}: {
  folders: RetiroCourseFolder[];
  academicYearId: string | null;
  year: number | null;
  canWithdraw: boolean;
}) {
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [openStudentId, setOpenStudentId] = useState<string | null>(null);

  const selectedCourse = folders.find((f) => f.id === selectedCourseId) ?? null;

  const globalMatches = useMemo(() => {
    if (selectedCourse || !query.trim()) return [];
    return folders.flatMap((f) => f.students.filter((s) => matches(s, query)).map((student) => ({ student, courseLabel: f.courseLabel })));
  }, [folders, selectedCourse, query]);

  const courseMatches = useMemo(() => (selectedCourse ? selectedCourse.students.filter((s) => matches(s, query)) : []), [selectedCourse, query]);

  if (!academicYearId) {
    return <EmptyState icon={Folder} title="Sin año académico activo" description="Activa un año académico en Administración para ver los cursos." />;
  }

  const rowProps = { academicYearId, year, canWithdraw };
  const toggle = (id: string) => setOpenStudentId((current) => (current === id ? null : id));

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={selectedCourse ? `Buscar en ${selectedCourse.courseLabel}…` : "Buscar estudiante por nombre o RUN en todos los cursos…"}
          className="pl-9"
        />
      </div>

      {selectedCourse ? (
        <div>
          <button
            type="button"
            onClick={() => {
              setSelectedCourseId(null);
              setQuery("");
              setOpenStudentId(null);
            }}
            className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            <ArrowLeft className="h-4 w-4" /> Todos los cursos
          </button>
          <h3 className="mb-2 text-sm font-semibold text-slate-900">
            {selectedCourse.courseLabel} <span className="font-normal text-slate-400">· {selectedCourse.students.length} estudiantes</span>
          </h3>
          {courseMatches.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {courseMatches.map((s) => (
                <StudentRow key={s.id} student={s} subtitle={formatRun(s.run)} open={openStudentId === s.id} onToggle={() => toggle(s.id)} {...rowProps} />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Users}
              title={selectedCourse.students.length === 0 ? "Sin estudiantes en este curso" : "Sin resultados"}
              description={selectedCourse.students.length === 0 ? undefined : "Prueba con otro nombre, apellido o RUN."}
            />
          )}
        </div>
      ) : query.trim() ? (
        <div>
          <p className="mb-2 text-xs text-slate-500">{globalMatches.length} resultado(s)</p>
          {globalMatches.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {globalMatches.map(({ student, courseLabel }) => (
                <StudentRow
                  key={student.id}
                  student={student}
                  subtitle={`${courseLabel} · ${formatRun(student.run)}`}
                  open={openStudentId === student.id}
                  onToggle={() => toggle(student.id)}
                  {...rowProps}
                />
              ))}
            </ul>
          ) : (
            <EmptyState icon={Users} title="Sin resultados" description="Prueba con otro nombre, apellido o RUN." />
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          {folders.map((folder) => {
            const withdrawn = folder.students.filter((s) => s.enrollmentStatus !== "activa").length;
            return (
              <button key={folder.id} type="button" onClick={() => setSelectedCourseId(folder.id)} className="text-left">
                <Card className="h-full transition-shadow hover:shadow-md">
                  <CardBody className="flex flex-col items-center gap-2 py-5 text-center">
                    <Folder className="h-8 w-8 text-brand-600" strokeWidth={1.5} />
                    <span className="text-sm font-semibold text-slate-900">{folder.courseLabel}</span>
                    <span className="text-xs text-slate-500">
                      {folder.students.length} estudiantes{withdrawn > 0 ? ` · ${withdrawn} retirado(s)` : ""}
                    </span>
                  </CardBody>
                </Card>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
