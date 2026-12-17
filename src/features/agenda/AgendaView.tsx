"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Download, MapPin, Phone, Printer, Search } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Field";
import { buttonClassName } from "@/components/ui/Button";
import { telHref, type AgendaContact, type AgendaCourse } from "@/lib/contact-agenda";

const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
/** El RUT se encuentra escrito con o sin puntos y guion. */
const plainRun = (value: string) => value.replace(/[.\-\s]/g, "").toLowerCase();

function ContactCell({ title, contact }: { title: string; contact: AgendaContact | null }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      {contact ? (
        <>
          <p className="text-sm text-slate-800">
            {contact.name}
            {contact.relationship && <span className="text-slate-400"> ({contact.relationship})</span>}
          </p>
          <p className="mt-0.5 flex flex-wrap gap-x-3">
            {[contact.phone, contact.phoneAlt].filter(Boolean).map((phone, i) => (
              <a key={`${phone}-${i}`} href={telHref(phone)} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                <Phone className="h-3.5 w-3.5" aria-hidden /> {phone}
              </a>
            ))}
            {!contact.phone && !contact.phoneAlt && <span className="text-sm text-slate-400">Sin teléfono</span>}
          </p>
        </>
      ) : (
        <p className="text-sm text-slate-400">Sin registrar</p>
      )}
    </div>
  );
}

/** Carpetas por curso con buscador por nombre de estudiante, apoderado o número. */
export function AgendaView({ courses, yearId }: { courses: AgendaCourse[]; yearId: string }) {
  const [query, setQuery] = useState("");
  const q = normalize(query.trim());
  const runQuery = /\d/.test(q) ? plainRun(q) : "";
  const visible = q
    ? courses
        .map((c) => ({
          ...c,
          students: c.students.filter(
            (s) =>
              normalize(
                [s.name, s.guardian?.name, s.guardian?.phone, s.guardian?.phoneAlt, s.substitute?.name, s.substitute?.phone, s.substitute?.phoneAlt].join(" ")
              ).includes(q) || Boolean(runQuery && plainRun(s.run).includes(runQuery))
          ),
        }))
        .filter((c) => c.students.length > 0)
    : courses;

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <Input aria-label="Buscar en la agenda" className="pl-9" placeholder="Buscar por estudiante, RUT, apoderado o teléfono…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {visible.length === 0 && <p className="text-sm text-slate-500">{q ? "No hay coincidencias." : "Este año todavía no tiene cursos."}</p>}
      {visible.map((c) => (
        // La clave cambia al empezar o terminar de buscar: así las carpetas se abren con la búsqueda y vuelven cerradas.
        <details key={`${c.id}-${q ? "busqueda" : "lista"}`} open={Boolean(q)} className="group rounded-xl border border-slate-200 bg-white">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" aria-hidden />
            <span className="font-semibold text-slate-900">{c.label}</span>
            <Badge tone={c.students.length ? "brand" : "neutral"}>
              {c.students.length === 0 ? "Sin matriculados" : `${c.students.length} ${c.students.length === 1 ? "estudiante" : "estudiantes"}`}
            </Badge>
          </summary>
          {c.students.length === 0 ? (
            <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-500">Aún no hay estudiantes matriculados en este curso.</p>
          ) : (
            <div className="border-t border-slate-100">
              <ul className="divide-y divide-slate-100">
                {c.students.map((s) => (
                  <li key={s.studentId} className="grid gap-3 px-4 py-3 md:grid-cols-[1fr_1.2fr_1.2fr]">
                    <div>
                      <Link href={`/plataforma/estudiantes/${s.studentId}`} className="text-sm font-semibold text-slate-900 hover:text-brand-700">
                        {s.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">RUT {s.run || "sin registrar"}</p>
                      <p className="mt-0.5 flex gap-1 text-xs text-slate-600">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                        {s.address || "Dirección sin registrar"}
                      </p>
                    </div>
                    <ContactCell title="Titular" contact={s.guardian} />
                    <ContactCell title="Suplente" contact={s.substitute} />
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3">
                <a href={`/plataforma/api/agenda?year=${yearId}&curso=${c.id}`} target="_blank" rel="noopener noreferrer" className={buttonClassName("secondary", "sm")}>
                  <Printer className="h-4 w-4" /> Imprimir este curso
                </a>
                <a href={`/plataforma/api/agenda?year=${yearId}&curso=${c.id}&descargar=1`} className={buttonClassName("secondary", "sm")}>
                  <Download className="h-4 w-4" /> Descargar este curso
                </a>
              </div>
            </div>
          )}
        </details>
      ))}
    </div>
  );
}
