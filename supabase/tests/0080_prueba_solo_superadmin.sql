-- PRUEBA de la migración 0080 (ejecutar DESPUÉS de ella).
-- Todo se deshace al terminar: no queda ningún cambio en los datos.
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_0080;
create temp table _prueba_0080 (n int generated always as identity, resultado text);

do $$
declare
  v text[] := '{}';
  v_super uuid;     -- alguien con rol superadmin
  v_dir uuid;       -- Director (se le quita superadmin solo dentro de cada prueba)
  v_objetivo uuid;  -- cuenta sobre la que se prueba (no participa de las anteriores)
  v_rol_super uuid;
  v_rol_docente uuid;
begin
  select id into v_rol_super from public.roles where code = 'superadmin';
  select id into v_rol_docente from public.roles where code = 'docente';
  select ur.user_id into v_super from public.user_roles ur where ur.role_id = v_rol_super limit 1;
  -- Cualquier Director sirve: si además es superadmin, dentro de cada prueba se le
  -- quita ese rol TEMPORALMENTE (todo se deshace al terminar cada bloque).
  select ur.user_id into v_dir from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'director'
    order by exists (select 1 from public.user_roles x where x.user_id = ur.user_id and x.role_id = v_rol_super)
    limit 1;
  select p.id into v_objetivo from public.profiles p
    where p.id is distinct from v_super and p.id is distinct from v_dir
      and not exists (select 1 from public.user_roles x where x.user_id = p.id and x.role_id = v_rol_super)
    limit 1;

  if v_super is null or v_objetivo is null then
    v := array_append(v, 'FALLA: no hay superadmin o cuenta de prueba para ejecutar la prueba');
  end if;

  -- 1) Director (sin superadmin) no puede crear funcionario con rol superadmin.
  if v_dir is null then
    v := array_append(v, 'FALLA: no existe ninguna cuenta con rol director para probar');
  else
    begin
      delete from public.user_roles where user_id = v_dir and role_id = v_rol_super; -- temporal
      perform set_config('request.jwt.claim.sub', v_dir::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_dir, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      perform public.register_staff_member(v_objetivo, 'FICTICIO PRUEBA', null, null, v_rol_super);
      v := array_append(v, 'FALLA: un Director pudo crear un funcionario con rol superadmin');
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlerrm like 'Solo Superadministrador%' then
        v := array_append(v, 'OK: un Director no puede crear un funcionario superadmin');
      elsif sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA inesperada (director crea superadmin): ' || sqlerrm);
      end if;
    end;
    execute 'reset role';

    -- 2) Director sí puede crear funcionario con un rol normal.
    begin
      delete from public.user_roles where user_id = v_dir and role_id = v_rol_super; -- temporal
      perform set_config('request.jwt.claim.sub', v_dir::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_dir, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      perform public.register_staff_member(v_objetivo, 'FICTICIO PRUEBA', null, null, v_rol_docente);
      v := array_append(v, 'OK: un Director sí puede crear un funcionario con rol normal');
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA: un Director no pudo crear un funcionario normal: ' || sqlerrm);
      end if;
    end;
    execute 'reset role';

    -- 3) Director no puede darse/dar el rol superadmin directamente en user_roles.
    begin
      delete from public.user_roles where user_id = v_dir and role_id = v_rol_super; -- temporal
      perform set_config('request.jwt.claim.sub', v_dir::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_dir, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into public.user_roles (user_id, role_id) values (v_dir, v_rol_super);
      v := array_append(v, 'FALLA: un Director pudo asignarse el rol superadmin');
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlstate = '42501' then
        v := array_append(v, 'OK: un Director no puede asignar el rol superadmin');
      elsif sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA inesperada (asignar superadmin): ' || sqlerrm);
      end if;
    end;
    execute 'reset role';

    -- 4) Director sí puede asignar un rol normal en user_roles.
    begin
      delete from public.user_roles where user_id = v_dir and role_id = v_rol_super; -- temporal
      perform set_config('request.jwt.claim.sub', v_dir::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_dir, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into public.user_roles (user_id, role_id) values (v_objetivo, v_rol_docente) on conflict do nothing;
      v := array_append(v, 'OK: un Director sí puede asignar un rol normal');
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA: un Director no pudo asignar un rol normal: ' || sqlerrm);
      end if;
    end;
    execute 'reset role';
  end if;

  -- 5) Un superadmin sí puede crear un funcionario superadmin.
  if v_super is not null and v_objetivo is not null then
    begin
      perform set_config('request.jwt.claim.sub', v_super::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_super, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      perform public.register_staff_member(v_objetivo, 'FICTICIO PRUEBA', null, null, v_rol_super);
      v := array_append(v, 'OK: un superadmin sí puede crear un funcionario superadmin');
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA: un superadmin no pudo crear un superadmin: ' || sqlerrm);
      end if;
    end;
    execute 'reset role';
  end if;

  if exists (select 1 from public.user_roles where user_id = v_objetivo and role_id = v_rol_super) then
    v := array_append(v, 'FALLA: quedó un rol de prueba en la cuenta de prueba');
  else
    v := array_append(v, 'OK: no quedó ningún dato de prueba');
  end if;

  insert into _prueba_0080 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0080 order by n;
