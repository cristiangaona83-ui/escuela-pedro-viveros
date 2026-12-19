"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Copy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select } from "@/components/ui/Field";
import type { RoleRow } from "@/types/database";

type Created = { fullName: string; email: string; password: string };

/**
 * Crea la cuenta de un funcionario (Administración → Usuarios y roles).
 * La contraseña inicial se muestra UNA sola vez, para entregársela a la persona.
 */
export function CreateStaffForm({ roles }: { roles: RoleRow[] }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  const docente = roles.find((r) => r.code === "docente");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setLoading(true);
    setError(null);
    setCreated(null);
    setCopied(false);

    const payload = {
      full_name: String(form.get("full_name") || ""),
      run: String(form.get("run") || ""),
      email: String(form.get("email") || ""),
      phone: String(form.get("phone") || ""),
      role_id: String(form.get("role_id") || ""),
      password: String(form.get("password") || ""),
    };
    const response = await fetch("/plataforma/api/administracion/funcionarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(data.error ?? "No se pudo crear el funcionario.");
      return;
    }
    setCreated({ fullName: payload.full_name.trim(), email: data.email, password: data.password });
    formEl.reset();
    router.refresh();
  }

  async function copyAccess() {
    if (!created) return;
    const text = `Plataforma Escuela Pedro Viveros Ormeño\nCorreo: ${created.email}\nContraseña: ${created.password}`;
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
  }

  return (
    <div className="space-y-4">
      {created && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="h-4 w-4" /> Cuenta creada: {created.fullName}
          </p>
          <p className="mt-2 text-xs">Entrégale estos datos para entrar. La contraseña no se vuelve a mostrar.</p>
          <dl className="mt-2 space-y-1 rounded-md bg-white px-3 py-2 font-mono text-xs text-slate-800">
            <div><dt className="inline text-slate-500">Correo: </dt><dd className="inline">{created.email}</dd></div>
            <div><dt className="inline text-slate-500">Contraseña: </dt><dd className="inline">{created.password}</dd></div>
          </dl>
          <button type="button" onClick={copyAccess} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline">
            <Copy className="h-3.5 w-3.5" /> {copied ? "Copiado" : "Copiar datos de acceso"}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Nombre completo" htmlFor="full_name" required>
          <Input id="full_name" name="full_name" required autoComplete="off" placeholder="Nombres y apellidos" />
        </FormField>
        <FormField label="RUN" htmlFor="run" hint="Opcional. Ej.: 10.341.942-5">
          <Input id="run" name="run" autoComplete="off" placeholder="12.345.678-9" />
        </FormField>
        <FormField label="Correo" htmlFor="email" required hint="Con este correo entrará a la plataforma.">
          <Input id="email" name="email" type="email" required autoComplete="off" />
        </FormField>
        <FormField label="Teléfono" htmlFor="phone">
          <Input id="phone" name="phone" type="tel" autoComplete="off" />
        </FormField>
        <FormField label="Rol" htmlFor="role_id" required hint="Para agregar más roles, usa «Asignar rol».">
          <Select id="role_id" name="role_id" required defaultValue={docente?.id ?? ""}>
            <option value="" disabled>Selecciona…</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </Select>
        </FormField>
        <FormField label="Contraseña inicial" htmlFor="password" hint="Opcional. Si la dejas en blanco, se genera una automáticamente.">
          <Input id="password" name="password" type="text" minLength={8} autoComplete="new-password" />
        </FormField>
        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        <Button type="submit" disabled={loading} className="w-full">
          <UserPlus className="h-4 w-4" /> {loading ? "Creando…" : "Crear funcionario"}
        </Button>
      </form>
    </div>
  );
}
