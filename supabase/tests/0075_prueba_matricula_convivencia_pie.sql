-- PRUEBA de la migración 0075 (ejecutar DESPUÉS de ella).
-- Usa un estudiante ficticio y DESHACE todo: no queda ningún dato.
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_0075;
create temp table _prueba_0075 (n int generated always as identity, resultado text);

do $$
declare
  v text[] := '{}';
  v_rol text;
  v_user uuid;
  v_docente uuid;
  v_year27 uuid;
  v_course27 uuid;
  v_result jsonb;
  v_student uuid;
  v_enr uuid;
  v_count int;
begin
  select id into v_year27 from public.academic_years where year = 2027;
  select id into v_course27 from public.courses where academic_year_id = v_year27 limit 1;
  select ur.user_id into v_docente from public.user_roles ur join public.roles r on r.id = ur.role_id
    where r.code = 'docente' and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
      where x.user_id = ur.user_id and y.code in ('director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie')) limit 1;

  foreach v_rol in array array['convivencia', 'pie'] loop
    -- Se prefiere una cuenta que NO tenga además un rol que ya podía matricular.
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

      -- 1. Matricular (misma función que usa la pantalla).
      v_result := public.register_student_enrollment(jsonb_build_object(
        'academic_year_id', v_year27, 'course_id', v_course27, 'admission_type', 'Nueva',
        'student', jsonb_build_object('first_names', 'FICTICIO', 'paternal_last_name', 'PRUEBA', 'run', 'PRUEBA-0075'),
        'guardian', jsonb_build_object('full_name', 'APODERADO FICTICIO', 'phone', '+56900000000'),
        'substitute', jsonb_build_object('full_name', 'SUPLENTE FICTICIO', 'phone', '+56900000001')));
      v_student := (v_result->>'student_id')::uuid;
      v_enr := (v_result->>'enrollment_id')::uuid;
      v := array_append(v, 'OK: ' || v_rol || ' puede matricular');

      -- 2. Completar alimentación, situación PIE y compromisos.
      perform public.set_enrollment_school_meals(v_enr, '{"breakfast":"si"}');
      perform public.set_enrollment_pie_status(v_enr, 'pendiente');
      perform public.set_enrollment_pie_status(v_enr, 'no_pertenece');
      perform public.save_enrollment_commitments(v_enr, '{"signer":"titular"}');
      v := array_append(v, 'OK: ' || v_rol || ' completa alimentación, PIE y compromisos');

      -- 3. Lo que leen la pantalla de matrícula y la agenda.
      select count(*) into v_count from public.enrollments where id = v_enr;
      v := array_append(v, case when v_count = 1 then 'OK: ' || v_rol || ' ve la matrícula' else 'FALLA: ' || v_rol || ' no ve la matrícula' end);
      select count(*) into v_count from public.student_guardians sg
        join public.guardian_contact_info g on g.id = sg.guardian_id where sg.student_id = v_student;
      v := array_append(v, case when v_count = 2 then 'OK: ' || v_rol || ' ve titular y suplente' else 'FALLA: ' || v_rol || ' no ve los apoderados' end);
      select count(*) into v_count from public.enrollment_school_meals where enrollment_id = v_enr;
      v := array_append(v, case when v_count = 1 then 'OK: ' || v_rol || ' ve la alimentación' else 'FALLA: ' || v_rol || ' no ve la alimentación' end);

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

  -- 4. Un docente sigue sin poder matricular.
  if v_docente is not null then
    begin
      perform set_config('request.jwt.claim.sub', v_docente::text, true);
      perform set_config('request.jwt.claims', json_build_object('sub', v_docente, 'role', 'authenticated')::text, true);
      perform public.register_student_enrollment(jsonb_build_object(
        'academic_year_id', v_year27, 'course_id', v_course27,
        'student', jsonb_build_object('first_names', 'FICTICIO', 'paternal_last_name', 'PRUEBA', 'run', 'PRUEBA-0075')));
      raise exception 'FIN_PRUEBA';
    exception when others then
      v := array_append(v, case when sqlerrm = 'No autorizado' then 'OK: un docente no puede matricular'
        else 'FALLA: un docente pudo matricular o falló por otra causa: ' || sqlerrm end);
    end;
  end if;

  select count(*) into v_count from public.students where run = 'PRUEBA-0075';
  v := array_append(v, case when v_count = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedaron datos de prueba' end);
  insert into _prueba_0075 (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_0075 order by n;
