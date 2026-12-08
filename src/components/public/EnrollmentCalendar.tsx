import { Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import { enrollmentDayLabel, type EnrollmentDay } from "@/config/enrollment";

function Badges({ day }: { day: EnrollmentDay }) {
  if (!day.special && !day.last) return null;
  return (
    <span className="flex flex-wrap justify-center gap-1.5">
      {day.special && <Badge tone="warning">Horario especial</Badge>}
      {day.last && <Badge tone="danger">Último día</Badge>}
    </span>
  );
}

const rowTone = (day: EnrollmentDay) => (day.last ? "bg-red-50" : day.sae ? "bg-brand-50" : "bg-white");
/** Solo se destaca en negrita el horario que se sale de lo habitual. */
const hoursTone = (day: EnrollmentDay) => cn("whitespace-nowrap", day.special || day.last ? "font-semibold text-slate-900" : "text-slate-700");

/** Calendario de atención: tabla en pantallas medianas o grandes y tarjetas en el teléfono (sin desplazamiento horizontal). */
export function EnrollmentCalendar({ days }: { days: EnrollmentDay[] }) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div>
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 md:block">
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">Calendario de matrícula por fecha, niveles y horario de atención</caption>
          <colgroup>
            <col className="w-[31%]" />
            <col className="w-[41%]" />
            <col className="w-[28%]" />
          </colgroup>
          <thead className="bg-brand-900 text-white">
            <tr>
              <th scope="col" className="px-4 py-3 text-center font-semibold">Fecha</th>
              <th scope="col" className="px-4 py-3 text-left font-semibold">Niveles o cursos</th>
              <th scope="col" className="px-4 py-3 text-center font-semibold">Horario de atención</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sorted.map((d, i) => (
              <tr key={`${d.date}-${i}`} className={rowTone(d)}>
                <th scope="row" className="px-4 py-3 text-center align-middle font-semibold text-slate-900">{enrollmentDayLabel(d.date)}</th>
                <td className="px-4 py-3 text-left align-middle text-slate-700">{d.levels}</td>
                <td className="px-4 py-3 align-middle">
                  <div className="flex flex-col items-center gap-1">
                    <span className={hoursTone(d)}>{d.hours}</span>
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
          <li
            key={`${d.date}-${i}`}
            className={cn("flex flex-col items-center gap-1.5 rounded-xl border p-4 text-center", rowTone(d), d.last ? "border-red-200" : d.sae ? "border-brand-200" : "border-slate-200")}
          >
            <p className="font-semibold text-slate-900">{enrollmentDayLabel(d.date)}</p>
            <p className="text-sm leading-6 text-slate-700">{d.levels}</p>
            <p className="flex items-center gap-1.5 text-sm">
              <Clock className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
              <span className={hoursTone(d)}>{d.hours}</span>
            </p>
            <Badges day={d} />
          </li>
        ))}
      </ul>

      {sorted.some((d) => d.sae) && (
        <p className="mt-3 flex items-center gap-2 text-xs leading-5 text-slate-500">
          <span className="h-3.5 w-3.5 shrink-0 rounded border border-brand-300 bg-brand-50" aria-hidden />
          Fondo verde: jornadas para estudiantes nuevos (SAE).
        </p>
      )}
    </div>
  );
}
