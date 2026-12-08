import { Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import { enrollmentDayLabel, type EnrollmentDay } from "@/config/enrollment";

function Badges({ day }: { day: EnrollmentDay }) {
  if (!day.special && !day.last) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {day.special && <Badge tone="warning">Horario especial</Badge>}
      {day.last && <Badge tone="danger">Último día</Badge>}
    </span>
  );
}

const rowTone = (day: EnrollmentDay) => (day.last ? "bg-red-50" : day.sae ? "bg-brand-50" : "bg-white");

/** Calendario de atención: tabla en pantallas medianas o grandes y tarjetas en el teléfono (sin desplazamiento horizontal). */
export function EnrollmentCalendar({ days }: { days: EnrollmentDay[] }) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div>
      {sorted.some((d) => d.sae) && (
        <p className="mb-3 flex items-center gap-2 text-sm text-slate-600">
          <span className="h-4 w-4 shrink-0 rounded border border-brand-300 bg-brand-50" aria-hidden />
          Fondo verde: jornadas para estudiantes nuevos (SAE).
        </p>
      )}

      <div className="hidden overflow-hidden rounded-xl border border-slate-200 md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Calendario de matrícula por fecha, niveles y horario de atención</caption>
          <thead className="bg-brand-900 text-white">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Fecha</th>
              <th scope="col" className="px-4 py-3 font-semibold">Niveles o cursos</th>
              <th scope="col" className="px-4 py-3 font-semibold">Horario de atención</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sorted.map((d, i) => (
              <tr key={`${d.date}-${i}`} className={rowTone(d)}>
                <th scope="row" className="px-4 py-3 font-semibold text-slate-900">{enrollmentDayLabel(d.date)}</th>
                <td className={cn("px-4 py-3 text-slate-700", d.sae && "font-medium text-brand-800")}>{d.levels}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("whitespace-nowrap text-slate-700", (d.special || d.last) && "font-semibold text-slate-900")}>{d.hours}</span>
                    <Badges day={d} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {sorted.map((d, i) => (
          <li key={`${d.date}-${i}`} className={cn("rounded-xl border p-4", rowTone(d), d.last ? "border-red-200" : d.sae ? "border-brand-200" : "border-slate-200")}>
            <p className="font-semibold text-slate-900">{enrollmentDayLabel(d.date)}</p>
            <p className={cn("mt-1 text-sm text-slate-700", d.sae && "font-medium text-brand-800")}>{d.levels}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                {d.hours}
              </span>
              <Badges day={d} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
