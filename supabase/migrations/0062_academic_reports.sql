-- =============================================================================
-- Informes académicos: situación final, observaciones y asignaturas con concepto
-- =============================================================================
--   subjects.report_mode    'nota' (promedia) o 'concepto' (MB/B/S/I, no incide
--                           en el promedio general ni en la promoción).
--   year_end_results        Situación final oficial de cada estudiante por año
--                           (promovido / repitente), registrada por UTP o
--                           Dirección. El Informe de Cierre de Año sale de aquí.
--   semester_report_notes   Observación del Informe Semestral por estudiante.
--
-- No modifica notas, evaluaciones ni asistencia.
-- Es segura de volver a ejecutar.
-- =============================================================================

-- Solo al crear la columna se marca Religión como concepto: así, volver a
-- ejecutar no deshace un cambio hecho después en Asignaturas.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'subjects' and column_name = 'report_mode'
  ) then
    alter table public.subjects
      add column report_mode text not null default 'nota' check (report_mode in ('nota', 'concepto'));
    update public.subjects set report_mode = 'concepto' where name ilike 'religi%';
  end if;
end $$;

create table if not exists public.year_end_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  status text not null check (status in ('promovido', 'repitente')),
  decided_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, academic_year_id)
);

create table if not exists public.semester_report_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  period_id uuid not null references public.academic_periods(id) on delete cascade,
  observation text not null check (btrim(observation) <> '' and char_length(observation) <= 600),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, period_id)
);

drop trigger if exists trg_year_end_results_updated_at on public.year_end_results;
create trigger trg_year_end_results_updated_at before update on public.year_end_results
  for each row execute function public.set_updated_at();
drop trigger if exists trg_semester_report_notes_updated_at on public.semester_report_notes;
create trigger trg_semester_report_notes_updated_at before update on public.semester_report_notes
  for each row execute function public.set_updated_at();

alter table public.year_end_results enable row level security;
alter table public.semester_report_notes enable row level security;

-- Leen quienes emiten informes; registran Dirección, UTP y Superadmin.
drop policy if exists "year_end_results_select_reports" on public.year_end_results;
create policy "year_end_results_select_reports" on public.year_end_results
  for select to authenticated using (public.has_any_role(array['director','utp','superadmin','administrativo']));
drop policy if exists "year_end_results_write_admin" on public.year_end_results;
create policy "year_end_results_write_admin" on public.year_end_results
  for all to authenticated
  using (public.has_any_role(array['director','utp','superadmin']))
  with check (public.has_any_role(array['director','utp','superadmin']));

drop policy if exists "semester_report_notes_select_reports" on public.semester_report_notes;
create policy "semester_report_notes_select_reports" on public.semester_report_notes
  for select to authenticated using (public.has_any_role(array['director','utp','superadmin','administrativo']));
drop policy if exists "semester_report_notes_write_admin" on public.semester_report_notes;
create policy "semester_report_notes_write_admin" on public.semester_report_notes
  for all to authenticated
  using (public.has_any_role(array['director','utp','superadmin']))
  with check (public.has_any_role(array['director','utp','superadmin']));

revoke all on public.year_end_results from anon, authenticated;
revoke all on public.semester_report_notes from anon, authenticated;
grant select, insert, update, delete on public.year_end_results to authenticated;
grant select, insert, update, delete on public.semester_report_notes to authenticated;
