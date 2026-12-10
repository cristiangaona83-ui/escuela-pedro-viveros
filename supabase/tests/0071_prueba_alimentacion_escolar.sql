-- PRUEBA de la migración 0071 (ejecutar DESPUÉS de ella).
-- Usa un estudiante ficticio y DESHACE todo: no queda ningún dato.
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_0071;
create temp table _prueba_0071 (n int generated always as identity, resultado text);

do $$
declare
  v text[] := '{}';
  v_director uuid;
  v_docente uuid;
  v_year26 uuid;
  v_year27 uuid;
  v_course26 uuid;
  v_course27 uuid;
  v_student uuid;
  v_enr26 uuid;
  v_enr27 uuid;
  v_count int;
  v_row public.enrollment_school_meals;
begin
  select ur.user_id into v_director from public.user_roles ur join public.roles r on r.id = ur.role_id where r.code = 'director' limit 1;
  select ur.user_id into v_docente from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'docente' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
      where x.user_id = ur.user_id and y.code in ('director','utp','superadmin','inspectoria_general','administrativo')) limit 1;
  select id into v_year26 from public.academic_years where year = 2026;
  select id into v_year27 from public.academic_years where year = 2027;
  select id into v_course26 from public.courses where academic_year_id = v_year26 limit 1;
  select id into v_course27 from public.courses where academic_year_id = v_year27 limit 1;

  begin
    if v_director is null or v_course26 is null or v_course27 is null then
      raise exception 'No hay usuario director o cursos 2026/2027 para probar';
    end if;
    perform set_config('request.jwt.claim.sub', v_director::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_director, 'role', 'authenticated')::text, true);

    insert into public.students (first_names, last_names, run) values ('FICTICIO', 'PRUEBA', 'PRUEBA-0071') returning id into v_student;
    insert into public.enrollments (student_id, course_id, academic_year_id) values (v_student, v_course26, v_year26) returning id into v_enr26;
    insert into public.enrollments (student_id, course_id, academic_year_id) values (v_student, v_course27, v_year27) returning id into v_enr27;

    -- 1. Una matrícula nueva no recibe ninguna respuesta por sí sola.
    select count(*) into v_count from public.enrollment_school_meals where enrollment_id in (v_enr26, v_enr27);
    v := array_append(v, case when v_count = 0 then 'OK: las matrículas no reciben respuestas automáticas' else 'FALLA: hay filas sin haberlas registrado' end);

    -- 2. Registrar en 2027.
    perform public.set_enrollment_school_meals(v_enr27, '{"breakfast":"si","lunch":"no","special_need":"alergia","special_need_detail":"Prueba"}');
    select * into v_row from public.enrollment_school_meals where enrollment_id = v_enr27;
    v := array_append(v, case when v_row.breakfast = 'si' and v_row.lunch = 'no' and v_row.special_need = 'alergia' and v_row.special_need_detail = 'Prueba'
      then 'OK: se registra la información 2027' else 'FALLA: no se registró bien' end);

    -- 3. Sin necesidad especial se limpia la especificación; vacío = sin responder.
    perform public.set_enrollment_school_meals(v_enr27, '{"breakfast":"","lunch":"si","special_need":"ninguna","special_need_detail":"texto que sobra"}');
    select * into v_row from public.enrollment_school_meals where enrollment_id = v_enr27;
    v := array_append(v, case when v_row.breakfast is null and v_row.lunch = 'si' and v_row.special_need = 'ninguna' and v_row.special_need_detail is null
      then 'OK: "Ninguna" limpia la especificación y vacío queda sin responder' else 'FALLA: no se limpió' end);

    -- 4. 2026 no se toca.
    begin
      perform public.set_enrollment_school_meals(v_enr26, '{"breakfast":"si"}');
      v := array_append(v, 'FALLA: se registró en 2026');
    exception when others then
      v := array_append(v, 'OK: el año 2026 no se puede modificar');
    end;

    -- 5. Valores no válidos.
    begin
      perform public.set_enrollment_school_meals(v_enr27, '{"special_need":"otra cosa"}');
      v := array_append(v, 'FALLA: aceptó una necesidad inválida');
    exception when others then
      v := array_append(v, 'OK: rechaza valores inválidos');
    end;

    -- 6. Un docente no puede ver ni escribir.
    if v_docente is not null then
      perform set_config('request.jwt.claim.sub', v_docente::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_docente, 'role', 'authenticated')::text, true);
      begin
        perform public.set_enrollment_school_meals(v_enr27, '{"breakfast":"no"}');
        v := array_append(v, 'FALLA: un docente escribió');
      exception when others then
        v := array_append(v, 'OK: un docente no puede escribir');
      end;
      execute 'set local role authenticated';
      select count(*) into v_count from public.enrollment_school_meals;
      execute 'reset role';
      v := array_append(v, case when v_count = 0 then 'OK: un docente no ve la información' else 'FALLA: un docente ve la información' end);
    else
      v := array_append(v, 'OK: (sin usuario solo docente para probar)');
    end if;

    raise exception 'FIN_PRUEBA';
  exception when others then
    -- Todo lo hecho arriba se deshace aquí; solo sobreviven los resultados.
    if sqlerrm <> 'FIN_PRUEBA' then
      v := array_append(v, 'FALLA inesperada: ' || sqlerrm);
    end if;
  end;

  select count(*) into v_count from public.students where run = 'PRUEBA-0071';
  v := array_append(v, case when v_count = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedaron datos de prueba' end);
  insert into _prueba_0071 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0071 order by n;
