-- =============================================================================
-- Informe de Desarrollo Personal y Social (1° a 8° Básico)
-- =============================================================================
-- Un registro por estudiante, año académico y semestre. Los 12 indicadores y la
-- escala (L / ED / PL / NO) son los del formulario oficial y viven en
-- src/config/personality.ts; `ratings` guarda { clave del indicador: valor }.
--
-- Permisos: registran Dirección, UTP, Superadmin y el/la Profesor(a) Jefe del
-- curso del estudiante. Administrativo solo lee.
--
-- Ejecutar después de 0001-0059 (usa has_any_role y set_updated_at).
-- Es segura de volver a ejecutar.
-- =============================================================================

create table if not exists public.personality_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  semester smallint not null check (semester in (1, 2)),
  ratings jsonb not null default '{}'::jsonb check (jsonb_typeof(ratings) = 'object'),
  observations text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, academic_year_id, semester)
);

drop trigger if exists trg_personality_reports_updated_at on public.personality_reports;
create trigger trg_personality_reports_updated_at before update on public.personality_reports
  for each row execute function public.set_updated_at();

-- ¿El usuario actual es Profesor(a) Jefe del curso del estudiante ese año?
-- (teaches_student incluye a cualquier docente de asignatura: aquí no basta.)
create or replace function public.is_homeroom_teacher_of_student(p_student_id uuid, p_academic_year_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.enrollments en
    join public.courses c on c.id = en.course_id
    where en.student_id = p_student_id
      and en.academic_year_id = p_academic_year_id
      and en.status = 'activa'
      and c.homeroom_teacher_id = auth.uid()
  );
$$;
revoke execute on function public.is_homeroom_teacher_of_student(uuid, uuid) from public, anon;
grant execute on function public.is_homeroom_teacher_of_student(uuid, uuid) to authenticated;

alter table public.personality_reports enable row level security;

drop policy if exists "personality_reports_select_scope" on public.personality_reports;
create policy "personality_reports_select_scope" on public.personality_reports
  for select to authenticated
  using (
    public.has_any_role(array['director','utp','superadmin','administrativo'])
    or public.is_homeroom_teacher_of_student(student_id, academic_year_id)
  );

drop policy if exists "personality_reports_write_scope" on public.personality_reports;
create policy "personality_reports_write_scope" on public.personality_reports
  for all to authenticated
  using (
    public.has_any_role(array['director','utp','superadmin'])
    or public.is_homeroom_teacher_of_student(student_id, academic_year_id)
  )
  with check (
    public.has_any_role(array['director','utp','superadmin'])
    or public.is_homeroom_teacher_of_student(student_id, academic_year_id)
  );

revoke all on public.personality_reports from anon;
grant select, insert, update, delete on public.personality_reports to authenticated;
