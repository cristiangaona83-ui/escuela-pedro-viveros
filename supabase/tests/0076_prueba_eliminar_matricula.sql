-- PRUEBA de la migración 0076 (ejecutar DESPUÉS de ella).
-- Usa un estudiante ficticio y DESHACE todo: no queda ni se borra ningún dato.
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_0076;
create temp table _prueba_0076 (n int generated always as identity, resultado text);

do $$
declare
  v text[] := '{}';
  v_rol text;
  v_user uuid;
  v_docente uuid;
  v_year27 uuid;
  v_course27 uuid;
  v_alta jsonb;
  v_baja jsonb;
  v_ficha jsonb;
  v_count int;
begin
  select id into v_year27 from public.academic_years where year = 2027;
  select id into v_course27 from public.courses where academic_year_id = v_year27 limit 1;
  select ur.user_id into v_docente from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'docente' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
      where x.user_id = ur.user_id and y.code in ('director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie')) limit 1;
  v_ficha := jsonb_build_object(
    'academic_year_id', v_year27, 'course_id', v_course27, 'admission_type', 'Nueva',
    'student', jsonb_build_object('first_names', 'FICTICIO', 'paternal_last_name', 'PRUEBA', 'run', 'PRUEBA-0076'));

  foreach v_rol in array array['convivencia', 'pie'] loop
    -- Se prefiere una cuenta que NO tenga además un rol que ya podía eliminar.
    select ur.user_id into v_user from public.user_roles ur join public.roles r on r.id = ur.role_id
      where r.code = v_rol
      order by exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
        where x.user_id = ur.user_id and y.code in ('director','utp','superadmin','inspectoria_general','administrativo'))
      limit 1;
    if v_user is null then
      v := array_append(v, 'FALLA: nadie tiene el rol ' || v_rol);
      continue;
    end if;

    begin
      perform set_config('request.jwt.claim.sub', v_user::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      v_alta := public.register_student_enrollment(v_ficha);
      v_baja := public.delete_enrollment_by_error((v_alta->>'enrollment_id')::uuid, 'prueba');
      select count(*) into v_count from public.enrollments where id = (v_alta->>'enrollment_id')::uuid;
      v := array_append(v, case when v_count = 0 and (v_baja->>'student_deleted')::boolean
        then 'OK: ' || v_rol || ' puede eliminar una matrícula ingresada por error'
        else 'FALLA: ' || v_rol || ' no logró eliminarla' end);
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      -- Todo lo hecho dentro de este bloque se deshace; solo sobreviven los resultados.
      if sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA inesperada (' || v_rol || '): ' || sqlerrm);
      end if;
    end;
    execute 'reset role';
  end loop;

  -- Un docente sigue sin poder eliminar.
  if v_docente is not null then
    begin
      perform set_config('request.jwt.claim.sub', v_docente::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_docente, 'role', 'authenticated')::text, true);
      perform public.delete_enrollment_by_error(gen_random_uuid(), 'prueba');
      v := array_append(v, 'FALLA: un docente pudo llamar a la eliminación');
    exception when others then
      v := array_append(v, case when sqlerrm = 'No autorizado' then 'OK: un docente no puede eliminar'
        else 'FALLA: un docente falló por otra causa: ' || sqlerrm end);
    end;
  end if;

  select count(*) into v_count from public.students where run = 'PRUEBA-0076';
  v := array_append(v, case when v_count = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedaron datos de prueba' end);
  insert into _prueba_0076 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0076 order by n;
