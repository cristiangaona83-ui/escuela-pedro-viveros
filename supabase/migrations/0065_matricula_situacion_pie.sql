-- 0065 · Situación PIE por matrícula (un estudiante y un año escolar)
--
-- Solo AGREGA una tabla, tres funciones y sus permisos. No borra ni modifica
-- pie_records (historial PIE), estudiantes, matrículas, pre-matrículas ni notas.
-- La tabla guarda únicamente la situación: sin diagnósticos ni tipo de apoyo.
-- Se puede ejecutar más de una vez.

begin;

create table if not exists public.enrollment_pie_status (
  enrollment_id uuid primary key references public.enrollments(id) on delete cascade,
  status text not null check (status in ('pertenece', 'no_pertenece', 'pendiente')),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.enrollment_pie_status enable row level security;
revoke all on public.enrollment_pie_status from anon, authenticated;
grant select on public.enrollment_pie_status to authenticated;

drop policy if exists "enrollment_pie_status_select" on public.enrollment_pie_status;
create policy "enrollment_pie_status_select" on public.enrollment_pie_status
  for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','pie']));

-- Registrar o confirmar la situación (única vía de escritura, con auditoría).
-- Solo desde 2027: los años anteriores no se tocan.
create or replace function public.set_enrollment_pie_status(p_enrollment_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year int;
  v_old text;
begin
  if not public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','pie']) then
    raise exception 'No autorizado';
  end if;
  if p_status is null or p_status not in ('pertenece', 'no_pertenece', 'pendiente') then
    raise exception 'Situación PIE no válida';
  end if;
  select y.year into v_year
  from public.enrollments e join public.academic_years y on y.id = e.academic_year_id
  where e.id = p_enrollment_id;
  if v_year is null then
    raise exception 'Matrícula no encontrada';
  end if;
  if v_year < 2027 then
    raise exception 'La situación PIE se registra desde el año escolar 2027';
  end if;

  select status into v_old from public.enrollment_pie_status where enrollment_id = p_enrollment_id;
  if v_old is not distinct from p_status then
    return;
  end if;

  insert into public.enrollment_pie_status (enrollment_id, status, updated_by, updated_at)
  values (p_enrollment_id, p_status, auth.uid(), now())
  on conflict (enrollment_id) do update
    set status = excluded.status, updated_by = excluded.updated_by, updated_at = excluded.updated_at;

  perform public.log_audit(
    'registrar_situacion_pie', 'matricula', 'enrollments', p_enrollment_id::text,
    jsonb_build_object('año', v_year, 'situacion', p_status, 'anterior', v_old)
  );
end;
$$;

-- Antecedente del año anterior: solo el estado del registro PIE creado antes del
-- año consultado. No entrega diagnóstico ni apoyos.
create or replace function public.pie_background(p_student_id uuid, p_year int)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.status
  from public.pie_records r
  where public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','pie'])
    and r.student_id = p_student_id
    and r.created_at < make_timestamptz(p_year, 1, 1, 0, 0, 0, 'America/Santiago')
    and exists (
      select 1 from public.enrollments e join public.academic_years y on y.id = e.academic_year_id
      where e.student_id = p_student_id and y.year = p_year - 1
    )
  order by case r.status when 'activo' then 1 when 'en_evaluacion' then 2 else 3 end
  limit 1
$$;

-- Nómina de coordinación PIE: matrículas activas de un año con lo mínimo necesario.
create or replace function public.pie_enrollment_overview(p_academic_year_id uuid)
returns table (
  enrollment_id uuid,
  student_id uuid,
  first_names text,
  last_names text,
  course_id uuid,
  course_level text,
  course_letter text,
  support_coordination text,
  pie_status text,
  previous_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select e.id, s.id, s.first_names::text, s.last_names::text, c.id, c.level::text, c.letter::text,
         e.support_coordination::text, coalesce(p.status, 'pendiente')::text,
         public.pie_background(s.id, y.year)
  from public.enrollments e
  join public.academic_years y on y.id = e.academic_year_id
  join public.students s on s.id = e.student_id
  join public.courses c on c.id = e.course_id
  left join public.enrollment_pie_status p on p.enrollment_id = e.id
  where public.has_any_role(array['pie','director','utp','superadmin'])
    and e.academic_year_id = p_academic_year_id
    and y.year >= 2027
    and e.status = 'activa'
  order by s.last_names, s.first_names
$$;

revoke all on function public.set_enrollment_pie_status(uuid, text) from public, anon;
revoke all on function public.pie_background(uuid, int) from public, anon;
revoke all on function public.pie_enrollment_overview(uuid) from public, anon;
grant execute on function public.set_enrollment_pie_status(uuid, text) to authenticated;
grant execute on function public.pie_background(uuid, int) to authenticated;
grant execute on function public.pie_enrollment_overview(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

-- Verificación (solo conteos, sin nombres).
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'enrollment_pie_status') as tabla_nueva,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('set_enrollment_pie_status', 'pie_background', 'pie_enrollment_overview')) as funciones,
  (select count(*) from public.pie_records) as registros_pie,
  (select count(distinct r.student_id) from public.pie_records r
     join public.enrollments e on e.student_id = r.student_id
     join public.academic_years y on y.id = e.academic_year_id and y.year = 2026
     where r.status = 'activo') as estudiantes_2026_con_pie_activo;
