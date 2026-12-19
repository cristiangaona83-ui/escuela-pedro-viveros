import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getSessionContext } from "@/features/auth/session";
import { canWrite } from "@/features/auth/can";
import { cleanRun, isValidRun } from "@/lib/run";

export const runtime = "nodejs";

// Los mismos cargos que hoy asignan roles (RLS user_roles_write_admin).
const ALLOWED_ROLES = ["director", "superadmin"] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Contraseña inicial legible (sin caracteres que se confunden: 0/O, 1/l/I). */
function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 10; i++) out += chars[randomInt(chars.length)];
  return out;
}

/**
 * Crea la cuenta de un funcionario: usuario en Supabase Auth (con la clave de
 * servicio, que solo se usa para esa llamada a la API de Auth) y luego su
 * ficha y rol con el cliente de la sesión (RPC register_staff_member, que
 * vuelve a verificar que quien la llama sea Dirección o superadmin).
 * body: { full_name, run?, email, phone?, role_id, password? }
 */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!canWrite(session.roles, [...ALLOWED_ROLES])) {
    return NextResponse.json({ error: "Solo Dirección puede crear funcionarios." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const fullName = String(body.full_name ?? "").trim().replace(/\s+/g, " ");
  const email = String(body.email ?? "").trim().toLowerCase();
  const phone = String(body.phone ?? "").trim();
  const roleId = String(body.role_id ?? "").trim();
  const rawRun = String(body.run ?? "").trim();
  const customPassword = String(body.password ?? "");

  if (!fullName) return NextResponse.json({ error: "Escribe el nombre completo." }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "El correo no es válido." }, { status: 400 });
  if (!roleId) return NextResponse.json({ error: "Elige un rol." }, { status: 400 });
  if (rawRun && !isValidRun(rawRun)) return NextResponse.json({ error: "El RUN no es válido (revisa el dígito verificador)." }, { status: 400 });
  if (customPassword && customPassword.length < 8) {
    return NextResponse.json({ error: "La contraseña debe tener al menos 8 caracteres." }, { status: 400 });
  }
  const run = rawRun ? cleanRun(rawRun) : null;
  const password = customPassword || generatePassword();

  const supabase = await createClient();

  // Antes de crear la cuenta: el RUN y el correo no deben estar en uso.
  const [{ data: byEmail }, { data: byRun }] = await Promise.all([
    supabase.from("profiles").select("id").eq("email", email).maybeSingle(),
    run ? supabase.from("profiles").select("id, full_name").eq("run", run).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (byEmail) return NextResponse.json({ error: "Ya existe una cuenta con ese correo." }, { status: 409 });
  if (byRun) return NextResponse.json({ error: `Ese RUN ya pertenece a ${(byRun as { full_name: string }).full_name}.` }, { status: 409 });

  let admin;
  try {
    admin = createServiceRoleClient();
  } catch {
    return NextResponse.json(
      { error: "Falta configurar SUPABASE_SERVICE_ROLE_KEY en Vercel para crear cuentas desde la plataforma." },
      { status: 500 }
    );
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created?.user) {
    const msg = createError?.message ?? "";
    const friendly = /already|registered|exists/i.test(msg)
      ? "Ya existe una cuenta con ese correo en Supabase."
      : "No se pudo crear la cuenta en Supabase.";
    console.error("[funcionarios] createUser error", { message: msg, status: createError?.status });
    return NextResponse.json({ error: friendly }, { status: 500 });
  }

  const userId = created.user.id;
  const { error: rpcError } = await supabase.rpc("register_staff_member", {
    p_user_id: userId,
    p_full_name: fullName,
    p_run: run ?? undefined,
    p_phone: phone || undefined,
    p_role_id: roleId,
  });
  if (rpcError) {
    // Sin ficha ni rol no sirve la cuenta: se deshace para poder reintentar.
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    console.error("[funcionarios] register_staff_member error", { code: rpcError.code, message: rpcError.message });
    const friendly = /function .*does not exist|Could not find the function/i.test(rpcError.message)
      ? "Falta ejecutar en Supabase la actualización 0077 (crear funcionarios)."
      : rpcError.message || "No se pudo registrar al funcionario.";
    return NextResponse.json({ error: friendly }, { status: 500 });
  }

  return NextResponse.json({ ok: true, user_id: userId, email, password });
}
