-- PRUEBA de la migración 0068 (ejecutar DESPUÉS de ella).
-- Usa estudiantes ficticios y DESHACE todo: no queda ningún dato.
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_0068;
create temp table _prueba_0068 (n int generated always as identity, resultado text);

do $$
declare
  v text[] := '{}';
  v_director uuid;
  v_utp uuid;
  v_docente uuid;
  v_inspectoria uuid;
  v_year uuid;
  v_course uuid;
  v_a uuid;
  v_b uuid;
  v_case_a uuid;
  v_case_b uuid;
  v_text text;
  v_count int;
  v_snapshot jsonb := '{"reasons":["asistencia"]}';
  v_brief jsonb := '{"status":"promovido","mode":"simplificado","fields":{"confirmacion":"si"}}';
  v_external jsonb := '{"status":"repitente","mode":"externo","fields":{"consejo_fecha":"2026-12-04","consejo_acta":"PRUEBA"},"attested":true}';
  v_other_roles text[] := array['director','utp','superadmin','administrativo','convivencia','inspectoria_general','pie'];
begin
  select ur.user_id into v_director from public.user_roles ur join public.roles r on r.id = ur.role_id where r.code = 'director' limit 1;
  select ur.user_id into v_utp from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'utp' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = ur.user_id and y.code in ('director','superadmin')) limit 1;
  select ur.user_id into v_inspectoria from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'inspectoria_general' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = ur.user_id and y.code in ('director','utp','superadmin','convivencia','docente')) limit 1;
  select id into v_year from public.academic_years where year = 2026;
  -- Un curso con un docente (sin otros roles) que haga clases en él.
  select c.id, ta.teacher_id into v_course, v_docente
  from public.courses c join public.teacher_assignments ta on ta.course_id = c.id and ta.active
  where c.academic_year_id = v_year and c.level like '%Básico'
    and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = ta.teacher_id and y.code = any(v_other_roles))
  limit 1;
  if v_course is null then
    select id into v_course from public.courses where academic_year_id = v_year and level like '%Básico' limit 1;
  end if;

  begin
    if v_director is null or v_course is null then
      raise exception 'No hay usuario director o curso 2026 para probar';
    end if;
    perform set_config('request.jwt.claim.sub', v_director::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_director, 'role', 'authenticated')::text, true);

    insert into public.students (first_names, last_names, run) values ('FICTICIO', 'PRUEBA A', 'PRUEBA-0068-A') returning id into v_a;
    insert into public.students (first_names, last_names, run) values ('FICTICIO', 'PRUEBA B', 'PRUEBA-0068-B') returning id into v_b;
    insert into public.enrollments (student_id, course_id, academic_year_id) values (v_a, v_course, v_year), (v_b, v_course, v_year);
    v_case_a := public.open_promotion_case(v_a, v_year, array['asistencia']);
    v_case_b := public.open_promotion_case(v_b, v_year, array['asistencia']);

    perform public.register_promotion_resolution(v_case_a, '{"status":"pendiente"}', v_snapshot);
    select count(*) into v_count from public.year_end_results where student_id = v_a;
    v := array_append(v, case when v_count = 0 then 'OK: "pendiente" no fija ninguna situación final' else 'FALLA: pendiente fijó situación' end);

    begin
      perform public.register_promotion_resolution(v_case_a, '{"status":"promovido"}', v_snapshot);
      v := array_append(v, 'FALLA: promovió sin confirmación');
    exception when others then
      v := array_append(v, 'OK: promover exige la confirmación');
    end;
    begin
      perform public.register_promotion_resolution(v_case_b, '{"status":"repitente"}', v_snapshot);
      v := array_append(v, 'FALLA: registró repitencia sin respaldo');
    exception when others then
      v := array_append(v, 'OK: la repitencia sigue exigiendo respaldo');
    end;
    begin
      perform public.register_promotion_resolution(v_case_b, v_external, v_snapshot);
      v := array_append(v, 'FALLA: aceptó informe externo sin adjunto');
    exception when others then
      v := array_append(v, 'OK: informe externo exige el archivo');
    end;

    insert into public.promotion_files (case_id, kind, label, storage_path, created_by)
    values (v_case_b, 'externo', 'PRUEBA', 'promocion/informes/prueba-0068', v_director);
    begin
      perform public.register_promotion_resolution(v_case_b, v_external || '{"attested":false}', v_snapshot);
      v := array_append(v, 'FALLA: aceptó sin declaración');
    exception when others then
      v := array_append(v, 'OK: informe externo exige la declaración');
    end;
    perform public.register_promotion_resolution(v_case_b, v_external, v_snapshot);
    select status into v_text from public.year_end_results where student_id = v_b;
    v := array_append(v, case when v_text = 'repitente' then 'OK: con informe adjunto se registra sin llenar el análisis detallado' else 'FALLA: externo' end);

    if v_utp is not null then
      perform set_config('request.jwt.claim.sub', v_utp::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_utp, 'role', 'authenticated')::text, true);
    end if;
    perform public.register_promotion_resolution(v_case_a, v_brief, v_snapshot);
    select status into v_text from public.year_end_results where student_id = v_a;
    v := array_append(v, case when v_text = 'promovido' then
      case when v_utp is null then 'OK: promoción registrada (sin usuario solo UTP)' else 'OK: UTP promueve solo con la decisión y la confirmación' end
      else 'FALLA: promoción' end);
    begin
      perform public.register_promotion_resolution(v_case_a, v_brief, v_snapshot);
      v := array_append(v, 'FALLA: modificó una resolución confirmada');
    exception when others then
      v := array_append(v, 'OK: una resolución confirmada no se sobrescribe');
    end;

    perform set_config('request.jwt.claim.sub', v_director::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_director, 'role', 'authenticated')::text, true);
    insert into public.student_support (student_id, category, action, responsible_id) values
      (v_a, 'brecha_aprendizaje', 'x', v_director),
      (v_a, 'acompanamiento_socioemocional', 'x', v_director);

    if v_docente is not null then
      perform set_config('request.jwt.claim.sub', v_docente::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_docente, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select string_agg(category, ',') into v_text from public.student_support where student_id = v_a;
      v := array_append(v, case when v_text = 'brecha_aprendizaje' then 'OK: el docente del curso ve la brecha pero no lo socioemocional' else 'FALLA: docente ve ' || coalesce(v_text, 'nada') end);
      begin
        perform public.register_promotion_resolution(v_case_a, v_brief, v_snapshot);
        v := array_append(v, 'FALLA: docente registró una resolución');
      exception when others then
        v := array_append(v, 'OK: un docente no registra resoluciones');
      end;
      execute 'reset role';
    else
      v := array_append(v, 'OK: (sin usuario solo docente para probar)');
    end if;

    if v_inspectoria is not null then
      perform set_config('request.jwt.claim.sub', v_inspectoria::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_inspectoria, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      insert into public.student_support (student_id, category, action, responsible_id) values (v_a, 'compromiso_asistencia', 'x', v_inspectoria);
      select count(*) into v_count from public.student_support where student_id = v_a and category in ('brecha_aprendizaje','acompanamiento_socioemocional');
      v := array_append(v, case when v_count = 0 then 'OK: Inspectoría registra compromisos y no ve lo pedagógico reservado' else 'FALLA: Inspectoría ve ' || v_count end);
      execute 'reset role';
    else
      v := array_append(v, 'OK: (sin usuario solo Inspectoría para probar)');
    end if;

    raise exception 'FIN_PRUEBA';
  exception when others then
    -- Todo lo hecho arriba se deshace aquí; solo sobreviven los resultados.
    if sqlerrm <> 'FIN_PRUEBA' then
      v := array_append(v, 'FALLA inesperada: ' || sqlerrm);
    end if;
  end;

  select count(*) into v_count from public.students where run like 'PRUEBA-0068-%';
  v := array_append(v, case when v_count = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedaron datos de prueba' end);
  insert into _prueba_0068 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0068 order by n;
