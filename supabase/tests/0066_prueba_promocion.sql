-- PRUEBA de la migración 0066 (ejecutar DESPUÉS de ella).
-- Crea un estudiante ficticio, recorre todo el procedimiento y DESHACE todo:
-- no queda ningún dato, folio ni registro de auditoría. Todas las filas del
-- resultado deben comenzar con "OK".

drop table if exists _prueba_0066;
create temp table _prueba_0066 (n int generated always as identity, resultado text);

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
  v_fields jsonb := '{"progreso":"x","brecha":"x","consecuencias":"x","socioemocional":"x","perspectiva_estudiante":"x","perspectiva_apoderado":"x","fecha_consulta":"2026-12-01","apoyos_recibidos":"x","familia_informada":"x","consejo_fecha":"2026-12-04","consejo_acta":"PRUEBA","consejo_participantes":"x","consejo_opinion":"x"}';
  v_save jsonb;
begin
  select ur.user_id into v_director from public.user_roles ur join public.roles r on r.id = ur.role_id where r.code = 'director' limit 1;
  select ur.user_id into v_utp from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'utp' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = ur.user_id and y.code in ('director','superadmin')) limit 1;
  select ur.user_id into v_docente from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'docente' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = ur.user_id and y.code in ('director','utp','superadmin','administrativo','convivencia','inspectoria_general','pie')) limit 1;
  select id into v_year from public.academic_years where year = 2026;
  select id into v_course from public.courses where academic_year_id = v_year and level like '%Básico' limit 1;

  begin
    if v_director is null or v_course is null then
      raise exception 'No hay usuario director o curso 2026 para probar';
    end if;
    perform set_config('request.jwt.claim.sub', v_director::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_director, 'role', 'authenticated')::text, true);

    insert into public.students (first_names, last_names, run) values ('FICTICIO', 'PRUEBA 0066', 'PRUEBA-0066') returning id into v_student;
    insert into public.enrollments (student_id, course_id, academic_year_id) values (v_student, v_course, v_year);

    v_case := public.open_promotion_case(v_student, v_year, array['asistencia']);
    v := array_append(v, 'OK: Dirección abre el análisis');

    begin
      insert into public.year_end_results (student_id, academic_year_id, status) values (v_student, v_year, 'promovido');
      v := array_append(v, 'FALLA: se registró la promoción saltándose el análisis');
    exception when others then
      v := array_append(v, 'OK: no se puede registrar la situación saltándose el análisis');
    end;

    begin
      perform public.confirm_promotion_case(v_case, '{"reasons":["asistencia"]}');
      v := array_append(v, 'FALLA: confirmó un expediente vacío');
    exception when others then
      v := array_append(v, 'OK: no confirma sin antecedentes');
    end;

    v_save := jsonb_build_object('reasons', jsonb_build_array('asistencia'), 'fields', v_fields, 'decision', 'promovido',
      'foundations', 'Fundamentos pedagógicos ficticios para la prueba de la migración.');
    perform public.save_promotion_case(v_case, v_save);
    perform public.save_promotion_accompaniment(v_case, '{"objetivos":"x","acciones":"x","responsables":"x"}', 'pendiente', null);
    select status into v_text from public.promotion_cases where id = v_case;
    v := array_append(v, case when v_text = 'pendiente_resolucion' then 'OK: con decisión guardada queda pendiente de resolución' else 'FALLA: estado ' || v_text end);

    select count(*) into v_count from public.promotion_pending_students(v_year) p where p = v_student;
    v := array_append(v, case when v_count = 1 then 'OK: Matrícula lo ve como pendiente' else 'FALLA: no figura como pendiente' end);

    if v_utp is not null then
      perform set_config('request.jwt.claim.sub', v_utp::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_utp, 'role', 'authenticated')::text, true);
      begin
        perform public.confirm_promotion_case(v_case, '{"reasons":["asistencia"]}');
        v := array_append(v, 'FALLA: UTP pudo confirmar');
      exception when others then
        v := array_append(v, 'OK: UTP analiza pero no confirma');
      end;
      perform set_config('request.jwt.claim.sub', v_director::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_director, 'role', 'authenticated')::text, true);
    else
      v := array_append(v, 'OK: (sin usuario solo UTP para probar)');
    end if;

    perform public.confirm_promotion_case(v_case, '{"reasons":["asistencia"]}');
    select status into v_text from public.year_end_results where student_id = v_student and academic_year_id = v_year;
    v := array_append(v, case when v_text = 'promovido' then 'OK: Dirección confirma y queda la situación final' else 'FALLA: sin situación final' end);

    begin
      perform public.save_promotion_case(v_case, v_save);
      v := array_append(v, 'FALLA: se modificó una resolución confirmada');
    exception when others then
      v := array_append(v, 'OK: la resolución confirmada no se modifica sin reabrir');
    end;
    begin
      delete from public.year_end_results where student_id = v_student;
      v := array_append(v, 'FALLA: se borró la situación final');
    exception when others then
      v := array_append(v, 'OK: la situación final confirmada no se puede borrar');
    end;

    if v_docente is not null then
      perform set_config('request.jwt.claim.sub', v_docente::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_docente, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      select count(*) into v_count from public.promotion_cases;
      v := array_append(v, case when v_count = 0 then 'OK: un docente no lee expedientes' else 'FALLA: docente lee expedientes' end);
      select count(*) into v_count from public.promotion_closure_status(v_year);
      v := array_append(v, case when v_count = 0 then 'OK: un docente no ve decisiones' else 'FALLA: docente ve decisiones' end);
      begin
        perform public.reopen_promotion_case(v_case, 'prueba');
        v := array_append(v, 'FALLA: docente reabrió');
      exception when others then
        v := array_append(v, 'OK: un docente no puede reabrir');
      end;
      execute 'reset role';
      perform set_config('request.jwt.claim.sub', v_director::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_director, 'role', 'authenticated')::text, true);
    else
      v := array_append(v, 'OK: (sin usuario solo docente para probar)');
    end if;

    execute 'set local role authenticated';
    select count(*) into v_count from public.promotion_case_versions where case_id = v_case;
    execute 'reset role';
    v := array_append(v, case when v_count >= 4 then 'OK: queda historial (' || v_count || ' versiones)' else 'FALLA: historial ' || v_count end);

    perform public.reopen_promotion_case(v_case, 'prueba');
    select status into v_text from public.promotion_cases where id = v_case;
    v := array_append(v, case when v_text = 'pendiente_resolucion' then 'OK: Dirección reabre dejando constancia' else 'FALLA: reapertura' end);

    raise exception 'FIN_PRUEBA';
  exception when others then
    -- Todo lo hecho arriba se deshace aquí; solo sobreviven los resultados.
    if sqlerrm <> 'FIN_PRUEBA' then
      v := array_append(v, 'FALLA inesperada: ' || sqlerrm);
    end if;
  end;

  select count(*) into v_count from public.students where run = 'PRUEBA-0066';
  v := array_append(v, case when v_count = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedó el estudiante de prueba' end);
  insert into _prueba_0066 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0066 order by n;
