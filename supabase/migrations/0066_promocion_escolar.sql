-- 0066 · Promoción escolar (Decreto 67/2018 y Reglamento de Evaluación)
--
-- Solo AGREGA tablas, funciones y permisos. No cambia ni borra notas,
-- asistencia, situaciones finales ya registradas, matrículas, pre-matrículas,
-- certificados, folios, PIE ni Convivencia.
-- Se puede ejecutar más de una vez.

begin;

-- 1) Reglamento de Evaluación versionado por año escolar -----------------------
create table if not exists public.evaluation_regulations (
  id uuid primary key default gen_random_uuid(),
  version_label text not null unique,
  file_path text,
  refs jsonb not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.evaluation_regulation_years (
  year int primary key check (year >= 2000),
  regulation_id uuid not null references public.evaluation_regulations(id) on delete restrict,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now()
);

insert into public.evaluation_regulations (version_label, file_path, refs)
values (
  'Actualización agosto 2025',
  '/documents/reglamento-evaluacion.pdf',
  '{"requisitos":"17","parvularia":"18","analisis":"19","acompanamiento":"20","certificacion":"21","asistencia":"24, letras K y O"}'::jsonb
)
on conflict (version_label) do nothing;

insert into public.evaluation_regulation_years (year, regulation_id)
select y, r.id from public.evaluation_regulations r, unnest(array[2025, 2026, 2027]) y
where r.version_label = 'Actualización agosto 2025'
on conflict (year) do nothing;

-- 2) Expediente de análisis: uno por estudiante y año --------------------------
create table if not exists public.promotion_cases (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  status text not null default 'en_analisis' check (status in ('en_analisis', 'pendiente_resolucion', 'resuelto')),
  reasons text[] not null default '{}',
  collaborators text[] not null default '{}',
  causes text[] not null default '{}',
  fields jsonb not null default '{}'::jsonb,
  decision text check (decision in ('promovido', 'repitente')),
  foundations text,
  snapshot jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles(id) on delete set null,
  confirmed_at timestamptz,
  unique (student_id, academic_year_id)
);

-- Historial: solo se agrega.
create table if not exists public.promotion_case_versions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.promotion_cases(id) on delete cascade,
  action text not null,
  snapshot jsonb not null,
  changed_by uuid references public.profiles(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists idx_promotion_versions_case on public.promotion_case_versions (case_id, changed_at desc);

-- Aportes de quienes colaboran: solo se agregan.
create table if not exists public.promotion_contributions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.promotion_cases(id) on delete cascade,
  area text not null check (area in ('asistencia', 'pedagogico', 'pie', 'convivencia')),
  content text not null check (btrim(content) <> '' and char_length(content) <= 3000),
  author_id uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists idx_promotion_contributions_case on public.promotion_contributions (case_id, created_at);

create table if not exists public.promotion_accompaniments (
  case_id uuid primary key references public.promotion_cases(id) on delete cascade,
  plan jsonb not null default '{}'::jsonb,
  guardian_authorization text not null default 'pendiente' check (guardian_authorization in ('pendiente', 'autorizado', 'no_autorizado')),
  authorization_date date,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Documentos de respaldo e informes individuales emitidos (almacenamiento privado).
create table if not exists public.promotion_files (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.promotion_cases(id) on delete cascade,
  kind text not null check (kind in ('respaldo', 'informe')),
  label text not null,
  storage_path text not null unique,
  folio text,
  content_hash text,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_promotion_files_case on public.promotion_files (case_id, created_at desc);

-- Recomendaciones para la familia en el Informe de Cierre.
create table if not exists public.year_end_recommendations (
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  recommendation text not null check (btrim(recommendation) <> '' and char_length(recommendation) <= 600),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (student_id, academic_year_id)
);

drop trigger if exists trg_year_end_recommendations_updated on public.year_end_recommendations;
create trigger trg_year_end_recommendations_updated before update on public.year_end_recommendations
  for each row execute function public.set_updated_at();

-- 3) Funciones de apoyo --------------------------------------------------------
create or replace function public.can_contribute_promotion(p_case_id uuid, p_area text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.promotion_cases c
    where c.id = p_case_id and (
      public.has_any_role(array['director','utp','superadmin'])
      or (p_area = 'asistencia' and public.has_any_role(array['inspectoria_general']))
      or (p_area = 'pedagogico' and public.is_homeroom_teacher_of_student(c.student_id, c.academic_year_id))
      or (p_area = 'pie' and public.has_any_role(array['pie']) and 'pie' = any(c.collaborators))
      or (p_area = 'convivencia' and public.has_any_role(array['convivencia']) and 'convivencia' = any(c.collaborators))
    )
  )
$$;

create or replace function public._promotion_version(p_case_id uuid, p_action text)
returns void
language sql security definer set search_path = public
as $$
  insert into public.promotion_case_versions (case_id, action, snapshot, changed_by)
  select c.id, p_action,
         to_jsonb(c) || jsonb_build_object('acompanamiento', (select to_jsonb(a) from public.promotion_accompaniments a where a.case_id = c.id)),
         auth.uid()
  from public.promotion_cases c where c.id = p_case_id
$$;

-- 4) Permisos ------------------------------------------------------------------
alter table public.evaluation_regulations enable row level security;
alter table public.evaluation_regulation_years enable row level security;
alter table public.promotion_cases enable row level security;
alter table public.promotion_case_versions enable row level security;
alter table public.promotion_contributions enable row level security;
alter table public.promotion_accompaniments enable row level security;
alter table public.promotion_files enable row level security;
alter table public.year_end_recommendations enable row level security;

revoke all on public.evaluation_regulations, public.evaluation_regulation_years, public.promotion_cases,
  public.promotion_case_versions, public.promotion_contributions, public.promotion_accompaniments,
  public.promotion_files, public.year_end_recommendations from anon, authenticated;
grant select on public.evaluation_regulations, public.evaluation_regulation_years, public.promotion_cases,
  public.promotion_case_versions, public.promotion_contributions, public.promotion_accompaniments,
  public.promotion_files, public.year_end_recommendations to authenticated;
grant insert on public.evaluation_regulations, public.promotion_contributions, public.promotion_files to authenticated;
grant insert, update on public.evaluation_regulation_years to authenticated;
grant insert, update, delete on public.year_end_recommendations to authenticated;

drop policy if exists "regulations_select" on public.evaluation_regulations;
create policy "regulations_select" on public.evaluation_regulations for select to authenticated using (true);
drop policy if exists "regulations_insert" on public.evaluation_regulations;
create policy "regulations_insert" on public.evaluation_regulations for insert to authenticated
  with check (public.has_any_role(array['director','superadmin']));
drop policy if exists "regulation_years_select" on public.evaluation_regulation_years;
create policy "regulation_years_select" on public.evaluation_regulation_years for select to authenticated using (true);
drop policy if exists "regulation_years_write" on public.evaluation_regulation_years;
create policy "regulation_years_write" on public.evaluation_regulation_years for all to authenticated
  using (public.has_any_role(array['director','superadmin'])) with check (public.has_any_role(array['director','superadmin']));

-- El expediente completo (incluye lo socioemocional) es solo de Dirección y UTP.
drop policy if exists "promotion_cases_select" on public.promotion_cases;
create policy "promotion_cases_select" on public.promotion_cases for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin']));
drop policy if exists "promotion_versions_select" on public.promotion_case_versions;
create policy "promotion_versions_select" on public.promotion_case_versions for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin']));

drop policy if exists "promotion_contributions_select" on public.promotion_contributions;
create policy "promotion_contributions_select" on public.promotion_contributions for select to authenticated
  using (
    public.has_any_role(array['director','utp','superadmin'])
    or author_id = auth.uid()
    or (area = 'asistencia' and public.has_any_role(array['inspectoria_general']))
  );
drop policy if exists "promotion_contributions_insert" on public.promotion_contributions;
create policy "promotion_contributions_insert" on public.promotion_contributions for insert to authenticated
  with check (author_id = auth.uid() and public.can_contribute_promotion(case_id, area));

-- Medidas de acompañamiento: las conocen quienes deben aplicarlas.
drop policy if exists "promotion_accompaniments_select" on public.promotion_accompaniments;
create policy "promotion_accompaniments_select" on public.promotion_accompaniments for select to authenticated
  using (
    public.has_any_role(array['director','utp','superadmin','convivencia'])
    or public.can_contribute_promotion(case_id, 'pedagogico')
  );

drop policy if exists "promotion_files_select" on public.promotion_files;
create policy "promotion_files_select" on public.promotion_files for select to authenticated
  using (
    public.has_any_role(array['director','utp','superadmin'])
    or (kind = 'respaldo' and public.has_any_role(array['inspectoria_general']))
  );
drop policy if exists "promotion_files_insert" on public.promotion_files;
create policy "promotion_files_insert" on public.promotion_files for insert to authenticated
  with check (
    created_by = auth.uid() and (
      public.has_any_role(array['director','utp','superadmin'])
      or (kind = 'respaldo' and public.has_any_role(array['inspectoria_general']))
    )
  );

drop policy if exists "year_end_recommendations_select" on public.year_end_recommendations;
create policy "year_end_recommendations_select" on public.year_end_recommendations for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin','administrativo']));
drop policy if exists "year_end_recommendations_write" on public.year_end_recommendations;
create policy "year_end_recommendations_write" on public.year_end_recommendations for all to authenticated
  using (public.has_any_role(array['director','utp','superadmin'])) with check (public.has_any_role(array['director','utp','superadmin']));

-- Almacenamiento privado: leer y agregar; nunca sobrescribir ni borrar.
drop policy if exists "archivos_internos_promocion_select" on storage.objects;
create policy "archivos_internos_promocion_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'archivos-internos' and (storage.foldername(name))[1] = 'promocion' and (
      public.has_any_role(array['director','utp','superadmin'])
      or ((storage.foldername(name))[2] = 'respaldos' and public.has_any_role(array['inspectoria_general']))
    )
  );
drop policy if exists "archivos_internos_promocion_insert" on storage.objects;
create policy "archivos_internos_promocion_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'archivos-internos' and (storage.foldername(name))[1] = 'promocion' and (
      public.has_any_role(array['director','utp','superadmin'])
      or ((storage.foldername(name))[2] = 'respaldos' and public.has_any_role(array['inspectoria_general']))
    )
  );
drop policy if exists "archivos_internos_reglamentos_select" on storage.objects;
create policy "archivos_internos_reglamentos_select" on storage.objects for select to authenticated
  using (bucket_id = 'archivos-internos' and (storage.foldername(name))[1] = 'reglamentos');
drop policy if exists "archivos_internos_reglamentos_insert" on storage.objects;
create policy "archivos_internos_reglamentos_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'archivos-internos' and (storage.foldername(name))[1] = 'reglamentos'
    and public.has_any_role(array['director','superadmin'])
  );

-- 5) Escritura del expediente (única vía, con historial y auditoría) -----------
create or replace function public.open_promotion_case(p_student_id uuid, p_year_id uuid, p_reasons text[])
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.has_any_role(array['director','utp','superadmin']) then
    raise exception 'No autorizado';
  end if;
  if not exists (select 1 from public.enrollments where student_id = p_student_id and academic_year_id = p_year_id) then
    raise exception 'El estudiante no tiene matrícula en ese año';
  end if;
  if exists (select 1 from unnest(coalesce(p_reasons, '{}')) r where r not in ('asistencia','rendimiento','riesgo')) then
    raise exception 'Motivo no válido';
  end if;
  select id into v_id from public.promotion_cases where student_id = p_student_id and academic_year_id = p_year_id;
  if v_id is not null then
    return v_id;
  end if;
  insert into public.promotion_cases (student_id, academic_year_id, reasons, created_by)
  values (p_student_id, p_year_id, coalesce(p_reasons, '{}'), auth.uid())
  returning id into v_id;
  perform public._promotion_version(v_id, 'apertura');
  perform public.log_audit('abrir_analisis_promocion', 'informes', 'promotion_cases', v_id::text, null);
  return v_id;
end;
$$;

create or replace function public.save_promotion_case(p_case_id uuid, p jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_status text;
  v_decision text := nullif(p->>'decision', '');
begin
  if not public.has_any_role(array['director','utp','superadmin']) then
    raise exception 'No autorizado';
  end if;
  select status into v_status from public.promotion_cases where id = p_case_id for update;
  if v_status is null then
    raise exception 'Expediente no encontrado';
  end if;
  if v_status = 'resuelto' then
    raise exception 'La resolución ya fue confirmada: Dirección debe reabrirla para modificarla';
  end if;
  update public.promotion_cases set
    reasons = array(select jsonb_array_elements_text(coalesce(p->'reasons', '[]'::jsonb))),
    collaborators = array(select jsonb_array_elements_text(coalesce(p->'collaborators', '[]'::jsonb))),
    causes = array(select jsonb_array_elements_text(coalesce(p->'causes', '[]'::jsonb))),
    fields = coalesce(p->'fields', '{}'::jsonb),
    decision = v_decision,
    foundations = nullif(btrim(coalesce(p->>'foundations', '')), ''),
    status = case when v_decision is null then 'en_analisis' else 'pendiente_resolucion' end,
    updated_at = now()
  where id = p_case_id;
  perform public._promotion_version(p_case_id, 'guardado');
end;
$$;

create or replace function public.save_promotion_accompaniment(p_case_id uuid, p_plan jsonb, p_authorization text, p_date date)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_any_role(array['director','utp','superadmin','convivencia']) then
    raise exception 'No autorizado';
  end if;
  if not exists (select 1 from public.promotion_cases where id = p_case_id) then
    raise exception 'Expediente no encontrado';
  end if;
  insert into public.promotion_accompaniments (case_id, plan, guardian_authorization, authorization_date, updated_by)
  values (p_case_id, coalesce(p_plan, '{}'::jsonb), p_authorization, p_date, auth.uid())
  on conflict (case_id) do update set
    plan = excluded.plan, guardian_authorization = excluded.guardian_authorization,
    authorization_date = excluded.authorization_date, updated_by = excluded.updated_by, updated_at = now();
  perform public._promotion_version(p_case_id, 'acompanamiento');
end;
$$;

-- Confirmación: solo Dirección. Valida el procedimiento y recién entonces
-- registra la situación final.
create or replace function public.confirm_promotion_case(p_case_id uuid, p_snapshot jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.promotion_cases%rowtype;
  v_plan jsonb;
  v_year int;
  v_regulation jsonb;
  v_reasons text[];
  v_key text;
  v_required text[] := array['progreso','brecha','consecuencias','socioemocional','perspectiva_estudiante','perspectiva_apoderado','fecha_consulta','apoyos_recibidos','familia_informada'];
begin
  if not public.has_any_role(array['director','superadmin']) then
    raise exception 'Solo Dirección puede confirmar la resolución';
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

  select year into v_year from public.academic_years where id = c.academic_year_id;
  select to_jsonb(r) into v_regulation
  from public.evaluation_regulation_years ry join public.evaluation_regulations r on r.id = ry.regulation_id
  where ry.year = v_year;
  if v_regulation is null then
    raise exception 'El año % no tiene Reglamento de Evaluación asignado', v_year;
  end if;

  update public.promotion_cases set
    status = 'resuelto', reasons = v_reasons,
    snapshot = coalesce(p_snapshot, '{}'::jsonb) || jsonb_build_object('reglamento', v_regulation),
    confirmed_by = auth.uid(), confirmed_at = now(), updated_at = now()
  where id = p_case_id;

  perform set_config('app.promotion_confirm', '1', true);
  insert into public.year_end_results (student_id, academic_year_id, status, decided_by)
  values (c.student_id, c.academic_year_id, c.decision, auth.uid())
  on conflict (student_id, academic_year_id) do update set status = excluded.status, decided_by = excluded.decided_by;
  perform set_config('app.promotion_confirm', '', true);

  perform public._promotion_version(p_case_id, 'confirmacion');
  perform public.log_audit('confirmar_resolucion_promocion', 'informes', 'promotion_cases', p_case_id::text, jsonb_build_object('decision', c.decision));
end;
$$;

create or replace function public.reopen_promotion_case(p_case_id uuid, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_any_role(array['director','superadmin']) then
    raise exception 'Solo Dirección puede reabrir una resolución';
  end if;
  if coalesce(btrim(p_note), '') = '' then
    raise exception 'Indica el motivo de la reapertura';
  end if;
  perform public._promotion_version(p_case_id, 'reapertura: ' || btrim(p_note));
  update public.promotion_cases set status = 'pendiente_resolucion', confirmed_by = null, confirmed_at = null, updated_at = now()
  where id = p_case_id and status = 'resuelto';
  perform public.log_audit('reabrir_resolucion_promocion', 'informes', 'promotion_cases', p_case_id::text, jsonb_build_object('motivo', btrim(p_note)));
end;
$$;

-- Con expediente abierto, la situación final solo cambia al confirmar la resolución.
create or replace function public.guard_year_end_result()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_student uuid := coalesce(new.student_id, old.student_id);
  v_year uuid := coalesce(new.academic_year_id, old.academic_year_id);
begin
  if coalesce(current_setting('app.promotion_confirm', true), '') <> '1'
     and exists (select 1 from public.promotion_cases where student_id = v_student and academic_year_id = v_year) then
    raise exception 'Este estudiante tiene un análisis de promoción: la situación final se confirma desde su expediente';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists trg_year_end_results_guard on public.year_end_results;
create trigger trg_year_end_results_guard before insert or update or delete on public.year_end_results
  for each row execute function public.guard_year_end_result();

-- 6) Listas con lo mínimo necesario para quienes colaboran ---------------------
create or replace function public.promotion_cases_for_me(p_year_id uuid)
returns table (case_id uuid, student_id uuid, first_names text, last_names text, course_level text, course_letter text, status text, reasons text[])
language sql stable security definer set search_path = public
as $$
  select c.id, s.id, s.first_names::text, s.last_names::text, co.level::text, co.letter::text, c.status, c.reasons
  from public.promotion_cases c
  join public.students s on s.id = c.student_id
  join public.enrollments e on e.student_id = c.student_id and e.academic_year_id = c.academic_year_id
  join public.courses co on co.id = e.course_id
  where c.academic_year_id = p_year_id and (
    public.has_any_role(array['director','utp','superadmin','convivencia'])
    or (public.has_any_role(array['inspectoria_general']) and 'asistencia' = any(c.reasons))
    or (public.has_any_role(array['pie']) and 'pie' = any(c.collaborators))
    or public.is_homeroom_teacher_of_student(c.student_id, c.academic_year_id)
  )
  order by s.last_names, s.first_names
$$;

-- Para matrículas: solo quiénes tienen la situación aún sin resolver, sin motivos.
create or replace function public.promotion_pending_students(p_year_id uuid)
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select student_id from public.promotion_cases
  where academic_year_id = p_year_id and status <> 'resuelto'
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo'])
$$;

-- Para emitir el Informe de Cierre: estado, decisión y motivos; nada reservado.
create or replace function public.promotion_closure_status(p_year_id uuid)
returns table (student_id uuid, status text, decision text, reasons text[], regulation_refs jsonb)
language sql stable security definer set search_path = public
as $$
  select c.student_id, c.status, c.decision, c.reasons, c.snapshot->'reglamento'->'refs'
  from public.promotion_cases c
  where c.academic_year_id = p_year_id
    and public.has_any_role(array['director','utp','superadmin','administrativo'])
$$;

revoke all on function public.promotion_closure_status(uuid), public.can_contribute_promotion(uuid, text), public._promotion_version(uuid, text),
  public.open_promotion_case(uuid, uuid, text[]), public.save_promotion_case(uuid, jsonb),
  public.save_promotion_accompaniment(uuid, jsonb, text, date), public.confirm_promotion_case(uuid, jsonb),
  public.reopen_promotion_case(uuid, text), public.guard_year_end_result(),
  public.promotion_cases_for_me(uuid), public.promotion_pending_students(uuid) from public, anon, authenticated;
grant execute on function public.can_contribute_promotion(uuid, text),
  public.open_promotion_case(uuid, uuid, text[]), public.save_promotion_case(uuid, jsonb),
  public.save_promotion_accompaniment(uuid, jsonb, text, date), public.confirm_promotion_case(uuid, jsonb),
  public.reopen_promotion_case(uuid, text), public.promotion_cases_for_me(uuid),
  public.promotion_pending_students(uuid), public.promotion_closure_status(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

-- Verificación y auditoría inicial 2026 (solo conteos, sin nombres).
with asistencia as (
  select e.student_id, e.academic_year_id,
         100.0 * count(*) filter (where a.status in ('presente', 'atraso')) / count(*) as porcentaje
  from public.enrollments e
  join public.academic_years y on y.id = e.academic_year_id and y.year = 2026
  join public.attendance a on a.student_id = e.student_id and a.course_id = e.course_id
    and a.date between date '2026-01-01' and date '2026-12-31'
  join public.courses c on c.id = e.course_id and c.level like '%Básico'
  where e.status = 'activa'
  group by e.student_id, e.academic_year_id
)
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in
    ('evaluation_regulations','evaluation_regulation_years','promotion_cases','promotion_case_versions',
     'promotion_contributions','promotion_accompaniments','promotion_files','year_end_recommendations')) as tablas_nuevas,
  (select count(*) from public.evaluation_regulation_years) as anios_con_reglamento,
  count(*) as basica_con_asistencia,
  count(*) filter (where asistencia.porcentaje < 85) as bajo_85,
  count(*) filter (where asistencia.porcentaje < 85 and r.status = 'promovido') as promovidos_bajo_85,
  (select count(*) from public.year_end_results x join public.academic_years y on y.id = x.academic_year_id where y.year = 2026) as situaciones_2026
from asistencia
left join public.year_end_results r using (student_id, academic_year_id);
