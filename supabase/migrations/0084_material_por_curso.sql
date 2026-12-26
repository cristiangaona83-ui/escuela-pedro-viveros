-- 0084 · Espacio público por curso: profesor/a jefe, lista de útiles y avisos
--
-- Agrega:
--   1) La tabla course_resources (lo que se publica en cada curso).
--   2) Una función que entrega los cursos del año con el nombre de su profesor/a
--      jefe (el sitio público no puede leer las cuentas de usuario).
--   3) Permiso para subir archivos a la carpeta pública "cursos".
--
-- Publican Dirección, UTP y Superadministrador. No modifica datos existentes.
-- Se puede ejecutar más de una vez. Ejecutar después de 0083.

create table if not exists public.course_resources (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  category text not null check (category in ('utiles','horario','lectura','aviso','otro')),
  title text not null,
  description text,
  file_url text,
  published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists idx_course_resources_course on public.course_resources(course_id);

alter table public.course_resources enable row level security;

drop policy if exists "course_resources_select_public" on public.course_resources;
create policy "course_resources_select_public" on public.course_resources
  for select to anon using (
    published and exists (select 1 from public.courses c where c.id = course_id and c.public_visible and c.active)
  );
drop policy if exists "course_resources_select_staff" on public.course_resources;
create policy "course_resources_select_staff" on public.course_resources
  for select to authenticated using (true);
drop policy if exists "course_resources_write_admin" on public.course_resources;
create policy "course_resources_write_admin" on public.course_resources
  for all to authenticated
  using (public.has_any_role(array['director','utp','superadmin']))
  with check (public.has_any_role(array['director','utp','superadmin']));

grant select on public.course_resources to anon;
grant select, insert, update, delete on public.course_resources to authenticated;

-- Cursos del año con su jefatura (solo nombre del curso y del docente).
create or replace function public.public_courses(p_year int)
returns table (id uuid, level text, letter text, homeroom text)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.level, c.letter, coalesce(p.full_name, c.homeroom_name)
    from public.courses c
    join public.academic_years a on a.id = c.academic_year_id
    left join public.profiles p on p.id = c.homeroom_teacher_id
   where a.year = p_year and c.active and c.public_visible
$$;

revoke all on function public.public_courses(int) from public;
grant execute on function public.public_courses(int) to anon, authenticated;

-- Archivos: carpeta "cursos" del almacenamiento público.
drop policy if exists "archivos_publicos_insert_cursos" on storage.objects;
create policy "archivos_publicos_insert_cursos" on storage.objects for insert to authenticated
with check (
  bucket_id = 'archivos-publicos' and (storage.foldername(name))[1] = 'cursos'
  and public.has_any_role(array['director','utp','superadmin'])
);
drop policy if exists "archivos_publicos_delete_cursos" on storage.objects;
create policy "archivos_publicos_delete_cursos" on storage.objects for delete to authenticated
using (
  bucket_id = 'archivos-publicos' and (storage.foldername(name))[1] = 'cursos'
  and public.has_any_role(array['director','utp','superadmin'])
);

-- Verificación: cursos 2027 y la jefatura que se publicará. Revisa los nombres.
select level as curso, letter as letra, coalesce(homeroom, 'SIN JEFATURA') as profesor_jefe
  from public.public_courses(2027)
 order by array_position(array['Prekínder','Kínder','1° Básico','2° Básico','3° Básico','4° Básico','5° Básico','6° Básico','7° Básico','8° Básico'], level), letter;
