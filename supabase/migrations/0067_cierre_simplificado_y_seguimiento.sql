-- 0067 · Cierre 2026 simplificado y seguimiento preventivo (desde 2027)
--
-- Solo AGREGA columnas, funciones y permisos. No cambia ni borra notas,
-- asistencia, matrículas, situaciones finales ni resoluciones confirmadas.
-- Se puede ejecutar más de una vez.

begin;

-- 1) Forma en que se respaldó cada resolución ----------------------------------
alter table public.promotion_cases add column if not exists report_mode text not null default 'avanzado';
alter table public.promotion_cases drop constraint if exists promotion_cases_report_mode_check;
alter table public.promotion_cases add constraint promotion_cases_report_mode_check
  check (report_mode in ('avanzado', 'simplificado', 'externo'));

-- Informe individual elaborado fuera de la plataforma.
alter table public.promotion_files drop constraint if exists promotion_files_kind_check;
alter table public.promotion_files add constraint promotion_files_kind_check check (kind in ('respaldo', 'informe', 'externo'));

-- 2) Registro de la situación final (común a todas las vías) -------------------
create or replace function public._finish_promotion(p_case_id uuid, p_snapshot jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.promotion_cases%rowtype;
  v_year int;
  v_regulation jsonb;
begin
  select * into c from public.promotion_cases where id = p_case_id;
  select year into v_year from public.academic_years where id = c.academic_year_id;
  select to_jsonb(r) into v_regulation
  from public.evaluation_regulation_years ry join public.evaluation_regulations r on r.id = ry.regulation_id
  where ry.year = v_year;
  if v_regulation is null then
    raise exception 'El año % no tiene Reglamento de Evaluación asignado', v_year;
  end if;

  update public.promotion_cases set
    status = 'resuelto',
    snapshot = coalesce(p_snapshot, '{}'::jsonb) || jsonb_build_object('reglamento', v_regulation),
    confirmed_by = auth.uid(), confirmed_at = now(), updated_at = now()
  where id = p_case_id;

  perform set_config('app.promotion_confirm', '1', true);
  insert into public.year_end_results (student_id, academic_year_id, status, decided_by)
  values (c.student_id, c.academic_year_id, c.decision, auth.uid())
  on conflict (student_id, academic_year_id) do update set status = excluded.status, decided_by = excluded.decided_by;
  perform set_config('app.promotion_confirm', '', true);

  perform public._promotion_version(p_case_id, 'confirmacion');
  perform public.log_audit('confirmar_resolucion_promocion', 'informes', 'promotion_cases', p_case_id::text,
    jsonb_build_object('decision', c.decision, 'modalidad', c.report_mode));
end;
$$;

-- 3) Resolución directa: Dirección o UTP ---------------------------------------
-- p: { status: promovido|repitente|pendiente, mode: simplificado|externo,
--      fields: {...}, foundations, accompaniment, attested }
create or replace function public.register_promotion_resolution(p_case_id uuid, p jsonb, p_snapshot jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.promotion_cases%rowtype;
  v_status text := p->>'status';
  v_mode text := coalesce(p->>'mode', 'simplificado');
  v_plan text := btrim(coalesce(p->>'accompaniment', ''));
  v_reasons text[];
  v_key text;
begin
  if not public.has_any_role(array['director','utp','superadmin']) then
    raise exception 'Solo Dirección o UTP pueden registrar la resolución';
  end if;
  if v_status is null or v_status not in ('promovido','repitente','pendiente') then
    raise exception 'Indica la decisión';
  end if;
  if v_mode not in ('simplificado','externo') then
    raise exception 'Modalidad no válida';
  end if;
  select * into c from public.promotion_cases where id = p_case_id for update;
  if c.id is null then
    raise exception 'Expediente no encontrado';
  end if;
  if c.status = 'resuelto' then
    raise exception 'La resolución ya está confirmada: Dirección debe reabrirla para modificarla';
  end if;

  v_reasons := array(
    select distinct r from unnest(c.reasons || array(select jsonb_array_elements_text(coalesce(p_snapshot->'reasons', '[]'::jsonb)))) r
  );

  update public.promotion_cases set
    reasons = v_reasons,
    fields = c.fields || coalesce(p->'fields', '{}'::jsonb),
    foundations = coalesce(nullif(btrim(coalesce(p->>'foundations', '')), ''), c.foundations),
    decision = case when v_status = 'pendiente' then null else v_status end,
    report_mode = v_mode,
    status = 'pendiente_resolucion',
    updated_at = now()
  where id = p_case_id
  returning * into c;

  if v_plan <> '' then
    insert into public.promotion_accompaniments (case_id, plan, updated_by)
    values (p_case_id, jsonb_build_object('acciones', v_plan), auth.uid())
    on conflict (case_id) do update set
      plan = public.promotion_accompaniments.plan || excluded.plan, updated_by = excluded.updated_by, updated_at = now();
  end if;

  if v_status = 'pendiente' then
    perform public._promotion_version(p_case_id, 'pendiente de resolución');
    return;
  end if;

  if coalesce(array_length(v_reasons, 1), 0) = 0 then
    raise exception 'Falta el motivo del análisis';
  end if;
  -- Consulta al Consejo de Profesores (artículo 10): se exige siempre que el motivo sea la asistencia.
  if 'asistencia' = any(v_reasons) then
    foreach v_key in array array['consejo_fecha','consejo_acta'] loop
      if coalesce(btrim(c.fields->>v_key), '') = '' then
        raise exception 'Falta la fecha y constancia de la consulta al Consejo de Profesores';
      end if;
    end loop;
  end if;

  if v_mode = 'externo' then
    if not exists (select 1 from public.promotion_files where case_id = p_case_id and kind = 'externo') then
      raise exception 'Adjunta el informe individual ya elaborado';
    end if;
    if coalesce(p->>'attested', '') <> 'true' then
      raise exception 'Debes declarar que el informe adjunto respalda la decisión';
    end if;
  else
    foreach v_key in array array['progreso','brecha','socioemocional','perspectiva'] loop
      if coalesce(btrim(c.fields->>v_key), '') = '' then
        raise exception 'Faltan apartados del informe (%)', v_key;
      end if;
    end loop;
    if coalesce(char_length(btrim(c.foundations)), 0) < 40 then
      raise exception 'Faltan los fundamentos de la decisión';
    end if;
    if not exists (select 1 from public.promotion_accompaniments where case_id = p_case_id and coalesce(btrim(plan->>'acciones'), '') <> '') then
      raise exception 'Faltan las medidas de acompañamiento';
    end if;
  end if;

  perform public._finish_promotion(p_case_id, p_snapshot);
end;
$$;

-- 4) Módulo avanzado: UTP también puede confirmar ------------------------------
create or replace function public.confirm_promotion_case(p_case_id uuid, p_snapshot jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.promotion_cases%rowtype;
  v_plan jsonb;
  v_reasons text[];
  v_key text;
  v_required text[] := array['progreso','brecha','consecuencias','socioemocional','perspectiva_estudiante','perspectiva_apoderado','fecha_consulta','apoyos_recibidos','familia_informada'];
begin
  if not public.has_any_role(array['director','utp','superadmin']) then
    raise exception 'Solo Dirección o UTP pueden confirmar la resolución';
  end if;
  select * into c from public.promotion_cases where id = p_case_id for update;
  if c.id is null then
    raise exception 'Expediente no encontrado';
  end if;
  if c.status = 'resuelto' then
    raise exception 'La resolución ya está confirmada';
  end if;
  v_reasons := array(
    select distinct r from unnest(c.reasons || array(select jsonb_array_elements_text(coalesce(p_snapshot->'reasons', '[]'::jsonb)))) r
  );
  if c.decision is null then
    raise exception 'Falta registrar la decisión';
  end if;
  if coalesce(char_length(btrim(c.foundations)), 0) < 40 then
    raise exception 'Faltan los fundamentos pedagógicos de la decisión';
  end if;
  if 'asistencia' = any(v_reasons) then
    v_required := v_required || array['consejo_fecha','consejo_acta','consejo_participantes','consejo_opinion'];
  end if;
  foreach v_key in array v_required loop
    if coalesce(btrim(c.fields->>v_key), '') = '' then
      raise exception 'Faltan antecedentes obligatorios del informe (%)', v_key;
    end if;
  end loop;
  select plan into v_plan from public.promotion_accompaniments where case_id = p_case_id;
  foreach v_key in array array['objetivos','acciones','responsables'] loop
    if coalesce(btrim(v_plan->>v_key), '') = '' then
      raise exception 'Faltan las medidas de acompañamiento (%)', v_key;
    end if;
  end loop;

  update public.promotion_cases set reasons = v_reasons, report_mode = 'avanzado' where id = p_case_id;
  perform public._finish_promotion(p_case_id, p_snapshot);
end;
$$;

revoke all on function public._finish_promotion(uuid, jsonb), public.register_promotion_resolution(uuid, jsonb, jsonb),
  public.confirm_promotion_case(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.register_promotion_resolution(uuid, jsonb, jsonb), public.confirm_promotion_case(uuid, jsonb) to authenticated;

-- 5) Seguimiento preventivo: se amplía el Seguimiento Pedagógico existente ------
alter table public.student_support add column if not exists category text;
alter table public.student_support add column if not exists evidence_path text;
alter table public.student_support drop constraint if exists student_support_category_check;
alter table public.student_support add constraint student_support_category_check check (
  category is null or category in ('alerta_temprana','baja_asistencia','riesgo_repitencia','brecha_aprendizaje','entrevista_apoderado',
    'intervencion_pedagogica','acompanamiento_socioemocional','compromiso_asistencia','medida_apoyo','monitoreo_avance')
);

-- Lo socioemocional no queda a la vista de todos los docentes del curso.
drop policy if exists "student_support_socioemocional" on public.student_support;
create policy "student_support_socioemocional" on public.student_support as restrictive for select to authenticated
  using (
    category is distinct from 'acompanamiento_socioemocional'
    or public.has_any_role(array['director','utp','superadmin','convivencia'])
    or responsible_id = auth.uid()
  );

-- Inspectoría General registra asistencia, compromisos y entrevistas.
drop policy if exists "student_support_inspectoria" on public.student_support;
create policy "student_support_inspectoria" on public.student_support for all to authenticated
  using (public.has_any_role(array['inspectoria_general']) and category in ('alerta_temprana','baja_asistencia','compromiso_asistencia','entrevista_apoderado'))
  with check (public.has_any_role(array['inspectoria_general']) and category in ('alerta_temprana','baja_asistencia','compromiso_asistencia','entrevista_apoderado'));

-- Evidencias: las ve quien puede ver el registro al que pertenecen.
drop policy if exists "archivos_internos_seguimiento_select" on storage.objects;
create policy "archivos_internos_seguimiento_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'archivos-internos' and (storage.foldername(name))[1] = 'seguimiento'
    and (owner_id = auth.uid()::text or exists (select 1 from public.student_support s where s.evidence_path = objects.name))
  );
drop policy if exists "archivos_internos_seguimiento_insert" on storage.objects;
create policy "archivos_internos_seguimiento_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'archivos-internos' and (storage.foldername(name))[1] = 'seguimiento'
    and public.has_any_role(array['director','utp','superadmin','convivencia','docente','inspectoria_general'])
  );

notify pgrst, 'reload schema';

commit;

select
  (select count(*) from information_schema.columns where table_schema = 'public'
     and ((table_name = 'promotion_cases' and column_name = 'report_mode')
       or (table_name = 'student_support' and column_name in ('category','evidence_path')))) as columnas_nuevas,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('register_promotion_resolution','_finish_promotion')) as funciones_nuevas,
  (select count(*) from public.promotion_cases) as expedientes,
  (select count(*) from public.year_end_results x join public.academic_years y on y.id = x.academic_year_id where y.year = 2026) as situaciones_2026;
