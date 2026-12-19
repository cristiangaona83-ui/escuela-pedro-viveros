-- =============================================================================
-- Crear funcionarios desde la plataforma (Administración → Usuarios y roles)
-- =============================================================================
-- Hasta ahora las cuentas se creaban a mano en Supabase (Authentication →
-- Users) y después se asignaba el rol en la plataforma. Ahora la cuenta se crea
-- desde un formulario de la plataforma (la ruta del servidor crea el usuario en
-- Supabase Auth) y esta función completa su ficha y su rol en un solo paso.
--
--   1) profiles.run: RUN del funcionario (opcional, único si se ingresa).
--   2) register_staff_member(): pone nombre, RUN y teléfono, y asigna el rol.
--      Solo Dirección y superadmin (los mismos que hoy asignan roles).
--
-- Ejecutar después de 0001-0076. No borra ni cambia datos existentes.
-- =============================================================================

alter table public.profiles add column if not exists run text;
create unique index if not exists profiles_run_unique on public.profiles (run) where run is not null;

create or replace function public.register_staff_member(
  p_user_id uuid,
  p_full_name text,
  p_run text,
  p_phone text,
  p_role_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := nullif(trim(coalesce(p_full_name, '')), '');
  v_run text := nullif(upper(regexp_replace(coalesce(p_run, ''), '[.\s]', '', 'g')), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if not public.has_any_role(array['director','superadmin']) then
    raise exception 'No autorizado';
  end if;
  if v_name is null then
    raise exception 'Falta el nombre del funcionario';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'La cuenta del funcionario no existe';
  end if;
  if v_run is not null and exists (select 1 from public.profiles where run = v_run and id <> p_user_id) then
    raise exception 'Ya existe un funcionario con ese RUN';
  end if;

  update public.profiles set
    full_name = v_name,
    run = coalesce(v_run, run),
    phone = coalesce(v_phone, phone),
    active = true
  where id = p_user_id;

  if p_role_id is not null then
    insert into public.user_roles (user_id, role_id) values (p_user_id, p_role_id)
    on conflict (user_id, role_id) do nothing;
  end if;

  perform public.log_audit('crear_funcionario', 'administracion', 'profiles', p_user_id::text,
    jsonb_build_object('full_name', v_name, 'run', v_run, 'role_id', p_role_id));
end;
$$;

revoke execute on function public.register_staff_member(uuid, text, text, text, uuid) from public;
grant execute on function public.register_staff_member(uuid, text, text, text, uuid) to authenticated;
