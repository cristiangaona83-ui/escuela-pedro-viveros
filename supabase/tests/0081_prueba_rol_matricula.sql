-- PRUEBA de la migración 0081 (ejecutar DESPUÉS de ella).
-- Usa un estudiante ficticio y DESHACE todo: no queda ni se borra ningún dato.
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_0081;
create temp table _prueba_0081 (n int generated always as identity, resultado text);

do $$
declare
  v text[] := '{}';
  v_user uuid;
  v_sinmat uuid;
  v_docente uuid;
  v_year27 uuid;
  v_course27 uuid;
  v_alta jsonb;
  v_baja jsonb;
  v_ficha jsonb;
  v_count int;
  v_admin text[] := array['director','utp','superadmin','inspectoria_general','administrativo'];
begin
  select id into v_year27 from public.academic_years where year = 2027;
  select id into v_course27 from public.courses where academic_year_id = v_year27 limit 1;

  -- Con rol "Matrícula y agenda" (se prefiere a quien no sea director ni superadmin).
  -- Si además tiene otros roles que ya matriculaban, se le quitan SOLO dentro de la
  -- prueba (todo se deshace), para comprobar que el rol nuevo basta por sí solo.
  select ur.user_id into v_user from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'matricula'
    order by exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
      where x.user_id = ur.user_id and y.code in ('director','superadmin'))
    limit 1;
  -- Con Convivencia o PIE, pero SIN "Matrícula y agenda" y sin rol que ya matriculara.
  select ur.user_id into v_sinmat from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code in ('convivencia', 'pie')
      and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
        where x.user_id = ur.user_id and (y.code = 'matricula' or y.code = any (v_admin)))
    limit 1;
  -- Un docente común.
  select ur.user_id into v_docente from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'docente' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
      where x.user_id = ur.user_id and (y.code in ('matricula','convivencia','pie') or y.code = any (v_admin))) limit 1;

  v_ficha := jsonb_build_object(
    'academic_year_id', v_year27, 'course_id', v_course27, 'admission_type', 'Nueva',
    'student', jsonb_build_object('first_names', 'FICTICIO', 'paternal_last_name', 'PRUEBA', 'run', 'PRUEBA-0081'));

  -- 1) Quien tiene "Matrícula y agenda" puede matricular y eliminar.
  if v_user is null then
    v := array_append(v, 'FALLA: nadie tiene el rol Matrícula y agenda');
  else
    begin
      delete from public.user_roles where user_id = v_user
        and role_id in (select id from public.roles where code = any (v_admin)); -- temporal
      perform set_config('request.jwt.claim.sub', v_user::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      v_alta := public.register_student_enrollment(v_ficha);
      v_baja := public.delete_enrollment_by_error((v_alta->>'enrollment_id')::uuid, 'prueba');
      select count(*) into v_count from public.enrollments where id = (v_alta->>'enrollment_id')::uuid;
      v := array_append(v, case when v_count = 0 and (v_baja->>'student_deleted')::boolean
        then 'OK: con el rol Matrícula y agenda se puede matricular y eliminar'
        else 'FALLA: con el rol Matrícula y agenda no se logró' end);
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA inesperada (con Matrícula y agenda): ' || sqlerrm);
      end if;
    end;
    execute 'reset role';
  end if;

  -- 2) Convivencia/PIE SIN ese rol ya no puede matricular.
  if v_sinmat is null then
    v := array_append(v, 'OMITIDO: nadie tiene Convivencia/PIE sin Matrícula y agenda (revisar la lista)');
  else
    begin
      perform set_config('request.jwt.claim.sub', v_sinmat::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_sinmat, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      perform public.register_student_enrollment(v_ficha);
      v := array_append(v, 'FALLA: alguien de Convivencia/PIE sin el rol pudo matricular');
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlerrm = 'No autorizado' then
        v := array_append(v, 'OK: Convivencia/PIE sin el rol no puede matricular');
      elsif sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA inesperada (sin el rol): ' || sqlerrm);
      end if;
    end;
    execute 'reset role';

    begin
      perform set_config('request.jwt.claim.sub', v_sinmat::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_sinmat, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      perform public.delete_enrollment_by_error(gen_random_uuid(), 'prueba');
      v := array_append(v, 'FALLA: alguien de Convivencia/PIE sin el rol pudo eliminar');
      execute 'reset role';
      raise exception 'FIN_PRUEBA';
    exception when others then
      if sqlerrm = 'No autorizado' then
        v := array_append(v, 'OK: Convivencia/PIE sin el rol no puede eliminar');
      elsif sqlerrm <> 'FIN_PRUEBA' then
        v := array_append(v, 'FALLA inesperada (eliminar sin el rol): ' || sqlerrm);
      end if;
    end;
    execute 'reset role';
  end if;

  -- 3) Cristian Saavedra Berrueta conserva Convivencia y no tiene Matrícula y agenda.
  select count(*) into v_count from public.profiles p
    where p.full_name ilike '%Saavedra Berrueta%'
      and exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = p.id and y.code = 'convivencia')
      and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = p.id and y.code = 'matricula');
  v := array_append(v, case when v_count = 1 then 'OK: Cristian Saavedra conserva Convivencia y no tiene Matrícula y agenda'
    else 'FALLA: Cristian Saavedra no quedó como se esperaba (' || v_count || ')' end);

  -- 4) Un docente sigue sin poder.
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

  select count(*) into v_count from public.students where run = 'PRUEBA-0081';
  v := array_append(v, case when v_count = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedaron datos de prueba' end);
  insert into _prueba_0081 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0081 order by n;
