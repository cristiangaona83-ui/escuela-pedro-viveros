-- PRUEBA de la migración 0070 (ejecutar DESPUÉS de ella).
-- Usa un estudiante ficticio y DESHACE todo: no queda ningún dato.
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_0070;
create temp table _prueba_0070 (n int generated always as identity, resultado text);

do $$
declare
  v text[] := '{}';
  v_director uuid;
  v_utp uuid;
  v_docente uuid;
  v_year uuid;
  v_course uuid;
  v_student uuid;
  v_case uuid;
  v_text text;
  v_count int;
  v_promote jsonb := '{"status":"promovido","mode":"simplificado","fields":{"confirmacion":"si"}}';
  v_snapshot jsonb := '{"reasons":["asistencia"]}';
begin
  select ur.user_id into v_director from public.user_roles ur join public.roles r on r.id = ur.role_id where r.code = 'director' limit 1;
  select ur.user_id into v_utp from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'utp' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = ur.user_id and y.code in ('director','superadmin')) limit 1;
  select ur.user_id into v_docente from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'docente' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = ur.user_id and y.code in ('director','utp','superadmin')) limit 1;
  select id into v_year from public.academic_years where year = 2026;
  select id into v_course from public.courses where academic_year_id = v_year and level like '%Básico' limit 1;

  begin
    if v_director is null or v_course is null then
      raise exception 'No hay usuario director o curso 2026 para probar';
    end if;
    perform set_config('request.jwt.claim.sub', v_director::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_director, 'role', 'authenticated')::text, true);

    insert into public.students (first_names, last_names, run) values ('FICTICIO', 'PRUEBA', 'PRUEBA-0070') returning id into v_student;
    insert into public.enrollments (student_id, course_id, academic_year_id) values (v_student, v_course, v_year);
    v_case := public.open_promotion_case(v_student, v_year, array['asistencia']);
    perform public.register_promotion_resolution(v_case, v_promote, v_snapshot);
    insert into public.certificates (folio, cert_type, student_id, academic_year_id) values ('PRUEBA-0070', 'cierre_anio', v_student, v_year);

    if v_docente is not null then
      perform set_config('request.jwt.claim.sub', v_docente::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_docente, 'role', 'authenticated')::text, true);
      begin
        perform public.reopen_promotion_case(v_case, 'prueba');
        v := array_append(v, 'FALLA: un docente deshizo una resolución');
      exception when others then
        v := array_append(v, 'OK: un docente no puede deshacer');
      end;
    else
      v := array_append(v, 'OK: (sin usuario solo docente para probar)');
    end if;

    if v_utp is not null then
      perform set_config('request.jwt.claim.sub', v_utp::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_utp, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into public.school_config (key, value, is_public) values ('promotion_texts', '{}', false)
      on conflict (key) do update set value = excluded.value;
      v := array_append(v, 'OK: UTP puede guardar los textos');
      update public.school_config set is_public = is_public where key = 'institutional_profile';
      get diagnostics v_count = row_count;
      v := array_append(v, case when v_count = 0 then 'OK: UTP no puede cambiar otra configuración' else 'FALLA: UTP cambió otra configuración' end);
      execute 'reset role';
    else
      v := array_append(v, 'OK: (sin usuario solo UTP; deshace Dirección)');
    end if;

    perform public.reopen_promotion_case(v_case, 'prueba');
    v := array_append(v, case when v_utp is null then 'OK: resolución deshecha' else 'OK: UTP deshace la resolución' end);
    select count(*) into v_count from public.year_end_results where student_id = v_student;
    v := array_append(v, case when v_count = 0 then 'OK: queda sin situación final' else 'FALLA: sigue la situación final' end);
    select status into v_text from public.promotion_cases where id = v_case;
    v := array_append(v, case when v_text = 'en_analisis' then 'OK: el expediente vuelve a análisis' else 'FALLA: estado ' || v_text end);
    select status into v_text from public.certificates where folio = 'PRUEBA-0070';
    v := array_append(v, case when v_text = 'anulado' then 'OK: el Informe de Cierre queda anulado' else 'FALLA: informe vigente' end);
    begin
      perform public.reopen_promotion_case(v_case, 'prueba');
      v := array_append(v, 'FALLA: deshizo sin haber resolución');
    exception when others then
      v := array_append(v, 'OK: sin resolución no hay nada que deshacer');
    end;
    perform public.register_promotion_resolution(v_case, v_promote, v_snapshot);
    select status into v_text from public.year_end_results where student_id = v_student;
    v := array_append(v, case when v_text = 'promovido' then 'OK: se puede registrar de nuevo' else 'FALLA: no se registró' end);

    raise exception 'FIN_PRUEBA';
  exception when others then
    -- Todo lo hecho arriba se deshace aquí; solo sobreviven los resultados.
    if sqlerrm <> 'FIN_PRUEBA' then
      v := array_append(v, 'FALLA inesperada: ' || sqlerrm);
    end if;
  end;

  select count(*) into v_count from public.students where run = 'PRUEBA-0070';
  v := array_append(v, case when v_count = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedaron datos de prueba' end);
  insert into _prueba_0070 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0070 order by n;
