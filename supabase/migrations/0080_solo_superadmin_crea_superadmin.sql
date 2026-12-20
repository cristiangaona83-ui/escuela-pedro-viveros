-- =============================================================================
-- Solo un superadmin puede crear o asignar el rol "superadmin"
-- =============================================================================
-- Hallazgo: "Crear funcionario" (0077) deja elegir cualquier rol y
-- register_staff_member() solo exigía ser Director o superadmin, así que un
-- Director podía crear una cuenta con rol Superadministrador. Además, la
-- política de user_roles original (0002) le da a Director el mismo poder que a
-- superadmin al asignar roles por la pantalla "Asignar rol".
--
-- Esta migración cierra las dos vías (el candado queda en la base de datos,
-- no solo en la pantalla):
--   1) register_staff_member(): si el rol pedido es superadmin, exige que quien
--      llama ya sea superadmin.
--   2) user_roles: para el rol superadmin, quien inserta, modifica o elimina
--      debe ser superadmin. Con cualquier otro rol Director sigue pudiendo
--      igual que hoy. (Es la misma regla del archivo 0022 que estaba pendiente:
--      si esta migración se ejecuta, NO hace falta ejecutar la 0022.)
--
-- Idempotente: se puede ejecutar más de una vez. No borra ni cambia datos, y
-- no toca la protección de "último administrador activo" (0006).
-- Ejecutar después de 0001-0079.
-- =============================================================================

-- 1) Crear funcionario: el rol superadmin solo lo puede dar un superadmin.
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
  if p_role_id is not null
     and exists (select 1 from public.roles r where r.id = p_role_id and r.code = 'superadmin')
     and not public.has_role('superadmin') then
    raise exception 'Solo Superadministrador puede asignar el rol Superadministrador';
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

-- 2) Asignar/quitar roles: el rol superadmin solo lo maneja un superadmin.
drop policy if exists "user_roles_write_admin" on public.user_roles;
drop policy if exists "user_roles_write_scope" on public.user_roles;

create policy "user_roles_write_scope" on public.user_roles
  for all to authenticated
  using (
    public.has_any_role(array['director', 'superadmin'])
    and (
      public.has_role('superadmin')
      or not exists (
        select 1 from public.roles r
        where r.id = user_roles.role_id and r.code = 'superadmin'
      )
    )
  )
  with check (
    public.has_any_role(array['director', 'superadmin'])
    and (
      public.has_role('superadmin')
      or not exists (
        select 1 from public.roles r
        where r.id = user_roles.role_id and r.code = 'superadmin'
      )
    )
  );
