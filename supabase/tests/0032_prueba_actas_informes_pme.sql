-- PRUEBA de permisos de Actas de caso, Informes del psicólogo y PME
-- (migraciones 0031 y 0032). Ejecutar cuando quiera revisar esos permisos.
-- Todo se arma y se DESHACE dentro de la prueba: no queda ningún dato, y los
-- roles de las personas reales no cambian (los roles de prueba se otorgan solo
-- dentro de la prueba, a docentes sin otros roles, y se deshacen).
-- Todas las filas del resultado deben comenzar con "OK".

drop table if exists _prueba_actas;
create temp table _prueba_actas (n int generated always as identity, resultado text);

create or replace function pg_temp.act_as(p_user uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$f$;

do $$
declare
  v text[] := '{}';
  u uuid[];
  v_conv uuid; v_insp uuid; v_psi_a uuid; v_psi_b uuid; v_utp uuid; v_doc uuid;
  v_student uuid; v_type uuid; v_year uuid;
  v_case uuid; v_case2 uuid;
  v_m1 uuid; v_m2 uuid; v_m3 uuid;
  v_r1 uuid; v_r2 uuid; v_r3 uuid;
  v_plan uuid;
  n int;
begin
  -- Seis docentes sin ningún rol relacionado con estos módulos.
  select array_agg(id) into u from (
    select p.id from public.profiles p
    where exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id where x.user_id = p.id and y.code = 'docente')
      and not exists (select 1 from public.user_roles x join public.roles y on y.id = x.role_id
        where x.user_id = p.id and y.code in ('director','superadmin','utp','convivencia','inspectoria_general','psicologo','pie','administrativo'))
    limit 6) s;
  if coalesce(array_length(u, 1), 0) < 6 then
    v := array_append(v, 'FALLA: se necesitan 6 docentes sin otros roles para la prueba');
    insert into _prueba_actas (resultado) select unnest(v);
    return;
  end if;
  v_conv := u[1]; v_insp := u[2]; v_psi_a := u[3]; v_psi_b := u[4]; v_utp := u[5]; v_doc := u[6];

  select id into v_student from public.students limit 1;
  select id into v_type from public.convivencia_case_types limit 1;
  select id into v_year from public.academic_years order by year desc limit 1;
  select id into v_plan from public.pme_plans limit 1;

  begin
    -- ---- Datos de prueba (como administrador; se deshacen al final) ----
    insert into public.roles (code, name) values ('psicologo', 'Psicólogo') on conflict (code) do nothing;
    insert into public.user_roles (user_id, role_id) select v_conv, id from public.roles where code = 'convivencia';
    insert into public.user_roles (user_id, role_id) select v_insp, id from public.roles where code = 'inspectoria_general';
    insert into public.user_roles (user_id, role_id) select v_psi_a, id from public.roles where code = 'psicologo';
    insert into public.user_roles (user_id, role_id) select v_psi_b, id from public.roles where code = 'psicologo';
    insert into public.user_roles (user_id, role_id) select v_utp, id from public.roles where code = 'utp';

    insert into public.convivencia_cases (folio, academic_year_id, case_type_id, title, responsible_id, created_by)
      values ('PRUEBA-0032-A', v_year, v_type, 'PRUEBA', v_conv, v_conv) returning id into v_case;
    insert into public.convivencia_cases (folio, academic_year_id, case_type_id, title, responsible_id, created_by)
      values ('PRUEBA-0032-B', v_year, v_type, 'PRUEBA', v_conv, v_conv) returning id into v_case2;
    insert into public.convivencia_case_assignments (case_id, profile_id, assigned_by) values (v_case, v_insp, v_conv);

    insert into public.case_minutes (case_id, module, created_by) values (v_case, 'convivencia', v_conv) returning id into v_m1;
    insert into public.case_minutes (case_id, module, created_by) values (v_case, 'inspectoria', v_insp) returning id into v_m2;
    insert into public.case_minutes (case_id, module, created_by) values (v_case2, 'inspectoria', v_insp) returning id into v_m3;

    insert into public.psychologist_reports (report_type_id, student_id, case_id, professional_id, created_by)
      select t.id, v_student, null, v_psi_a, v_psi_a from public.psychologist_report_types t order by t.order_index limit 1 returning id into v_r1;
    insert into public.psychologist_reports (report_type_id, student_id, case_id, professional_id, created_by)
      select t.id, v_student, v_case, v_psi_a, v_psi_a from public.psychologist_report_types t order by t.order_index limit 1 returning id into v_r2;
    insert into public.psychologist_reports (report_type_id, student_id, case_id, professional_id, created_by)
      select t.id, v_student, null, v_psi_b, v_psi_b from public.psychologist_report_types t order by t.order_index limit 1 returning id into v_r3;

    -- ---- ACTAS ----
    perform pg_temp.act_as(v_conv);
    select count(*) into n from public.case_minutes where id in (v_m1, v_m2, v_m3);
    v := array_append(v, case when n = 3 then 'OK: Convivencia ve las actas de ambos módulos' else 'FALLA: Convivencia ve ' || n || ' de 3 actas' end);
    execute 'reset role';

    perform pg_temp.act_as(v_insp);
    select count(*) into n from public.case_minutes where id = v_m2;
    v := array_append(v, case when n = 1 then 'OK: Inspectoría ve el acta propia de un caso asignado' else 'FALLA: Inspectoría no ve su acta' end);
    select count(*) into n from public.case_minutes where id in (v_m1, v_m3);
    v := array_append(v, case when n = 0 then 'OK: Inspectoría NO ve actas de Convivencia ni de casos no asignados' else 'FALLA: Inspectoría ve ' || n || ' actas ajenas' end);
    execute 'reset role';

    perform pg_temp.act_as(v_utp);
    select count(*) into n from public.case_minutes where id in (v_m1, v_m2, v_m3);
    v := array_append(v, case when n = 0 then 'OK: UTP no ve actas' else 'FALLA: UTP ve actas' end);
    execute 'reset role';
    perform pg_temp.act_as(v_doc);
    select count(*) into n from public.case_minutes where id in (v_m1, v_m2, v_m3);
    v := array_append(v, case when n = 0 then 'OK: un docente no ve actas' else 'FALLA: un docente ve actas' end);
    execute 'reset role';

    -- Redactar: cada módulo solo escribe en el suyo.
    begin
      perform pg_temp.act_as(v_conv);
      insert into public.case_minutes (case_id, module, created_by) values (v_case, 'inspectoria', v_conv);
      v := array_append(v, 'FALLA: Convivencia pudo redactar un acta de Inspectoría');
    exception when others then
      v := array_append(v, case when sqlstate = '42501' then 'OK: Convivencia no puede redactar actas de Inspectoría' else 'FALLA inesperada: ' || sqlerrm end);
    end;
    execute 'reset role';
    begin
      perform pg_temp.act_as(v_insp);
      insert into public.case_minutes (case_id, module, created_by) values (v_case, 'convivencia', v_insp);
      v := array_append(v, 'FALLA: Inspectoría pudo redactar un acta de Convivencia');
    exception when others then
      v := array_append(v, case when sqlstate = '42501' then 'OK: Inspectoría no puede redactar actas de Convivencia' else 'FALLA inesperada: ' || sqlerrm end);
    end;
    execute 'reset role';
    begin
      perform pg_temp.act_as(v_insp);
      insert into public.case_minutes (case_id, module, created_by) values (v_case2, 'inspectoria', v_insp);
      v := array_append(v, 'FALLA: Inspectoría pudo redactar un acta en un caso no asignado');
    exception when others then
      v := array_append(v, case when sqlstate = '42501' then 'OK: Inspectoría no puede redactar en un caso no asignado' else 'FALLA inesperada: ' || sqlerrm end);
    end;
    execute 'reset role';

    -- Una acta finalizada ya no la edita su autor.
    update public.case_minutes set status = 'finalizada' where id = v_m1;
    perform pg_temp.act_as(v_conv);
    update public.case_minutes set reason = 'cambio' where id = v_m1;
    get diagnostics n = row_count;
    v := array_append(v, case when n = 0 then 'OK: un acta finalizada no se puede editar' else 'FALLA: se editó un acta finalizada' end);
    execute 'reset role';

    -- ---- INFORMES DEL PSICÓLOGO ----
    perform pg_temp.act_as(v_psi_a);
    select count(*) into n from public.psychologist_reports where id in (v_r1, v_r2);
    v := array_append(v, case when n = 2 then 'OK: el psicólogo ve sus propios informes' else 'FALLA: el psicólogo ve ' || n || ' de sus 2 informes' end);
    select count(*) into n from public.psychologist_reports where id = v_r3;
    v := array_append(v, case when n = 0 then 'OK: el psicólogo NO ve informes de otro psicólogo' else 'FALLA: el psicólogo ve informes ajenos' end);
    execute 'reset role';

    perform pg_temp.act_as(v_conv);
    select count(*) into n from public.psychologist_reports where id = v_r2;
    v := array_append(v, case when n = 1 then 'OK: Convivencia ve el informe vinculado a un caso' else 'FALLA: Convivencia no ve el informe con caso' end);
    select count(*) into n from public.psychologist_reports where id in (v_r1, v_r3);
    v := array_append(v, case when n = 0 then 'OK: Convivencia NO ve informes sin caso' else 'FALLA: Convivencia ve informes sin caso' end);
    execute 'reset role';

    foreach n in array array[1, 2, 3] loop
      perform pg_temp.act_as(case n when 1 then v_insp when 2 then v_utp else v_doc end);
      if (select count(*) from public.psychologist_reports where id in (v_r1, v_r2, v_r3)) = 0 then
        v := array_append(v, 'OK: ' || case n when 1 then 'Inspectoría' when 2 then 'UTP' else 'un docente' end || ' no ve informes del psicólogo');
      else
        v := array_append(v, 'FALLA: ' || case n when 1 then 'Inspectoría' when 2 then 'UTP' else 'un docente' end || ' ve informes del psicólogo');
      end if;
      execute 'reset role';
    end loop;

    begin
      perform pg_temp.act_as(v_psi_a);
      insert into public.psychologist_reports (report_type_id, student_id, professional_id, created_by)
        select t.id, v_student, v_psi_b, v_psi_a from public.psychologist_report_types t limit 1;
      v := array_append(v, 'FALLA: un psicólogo pudo crear un informe a nombre de otro');
    exception when others then
      v := array_append(v, case when sqlstate = '42501' then 'OK: un psicólogo no puede crear informes a nombre de otro' else 'FALLA inesperada: ' || sqlerrm end);
    end;
    execute 'reset role';

    update public.psychologist_reports set status = 'finalizada' where id = v_r1;
    perform pg_temp.act_as(v_psi_a);
    update public.psychologist_reports set reason = 'cambio' where id = v_r1;
    get diagnostics n = row_count;
    v := array_append(v, case when n = 0 then 'OK: un informe finalizado no se puede editar' else 'FALLA: se editó un informe finalizado' end);
    execute 'reset role';

    -- ---- PME ----
    if v_plan is null then
      v := array_append(v, 'OMITIDO: no hay un PME cargado para probar sus permisos');
    else
      perform pg_temp.act_as(v_utp);
      select count(*) into n from public.pme_plans where id = v_plan;
      v := array_append(v, case when n = 1 then 'OK: UTP puede ver el PME' else 'FALLA: UTP no ve el PME' end);
      begin
        insert into public.pme_actions (pme_plan_id, dimension, name, created_by) values (v_plan, 'PRUEBA', 'PRUEBA', v_utp);
        v := array_append(v, 'FALLA: UTP pudo crear una acción del PME');
      exception when others then
        v := array_append(v, case when sqlstate = '42501' then 'OK: UTP no puede crear ni editar el PME' else 'FALLA inesperada: ' || sqlerrm end);
      end;
      execute 'reset role';
      perform pg_temp.act_as(v_doc);
      select count(*) into n from public.pme_plans where id = v_plan;
      v := array_append(v, case when n = 0 then 'OK: un docente no ve el PME' else 'FALLA: un docente ve el PME' end);
      execute 'reset role';
    end if;

    raise exception 'FIN_PRUEBA';
  exception when others then
    if sqlerrm <> 'FIN_PRUEBA' then
      v := array_append(v, 'FALLA inesperada en la prueba: ' || sqlerrm);
    end if;
  end;
  execute 'reset role';

  select count(*) into n from public.convivencia_cases where folio like 'PRUEBA-0032-%';
  v := array_append(v, case when n = 0 then 'OK: no quedó ningún dato de prueba' else 'FALLA: quedaron datos de prueba' end);
  insert into _prueba_actas (resultado) select unnest(v);
end;
$$;

select resultado from _prueba_actas order by n;
