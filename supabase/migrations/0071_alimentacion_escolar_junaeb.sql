-- 0071 · Alimentación Escolar – JUNAEB por matrícula (un estudiante y un año escolar)
--
-- Solo AGREGA una tabla, una función y sus permisos. No borra ni modifica
-- estudiantes, matrículas, pre-matrículas, notas ni nada del año 2026.
-- Las matrículas existentes NO reciben ninguna fila: sin registro significa
-- "sin información" (nunca "No"). Se registra lo que declara la familia; no es
-- una asignación ni una confirmación oficial del beneficio JUNAEB.
-- Se puede ejecutar más de una vez.

begin;

create table if not exists public.enrollment_school_meals (
  enrollment_id uuid primary key references public.enrollments(id) on delete cascade,
  breakfast text check (breakfast in ('si', 'no')),
  lunch text check (lunch in ('si', 'no')),
  special_need text check (special_need in ('ninguna', 'selectividad', 'alergia', 'intolerancia', 'otra')),
  special_need_detail text check (char_length(special_need_detail) <= 500),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.enrollment_school_meals enable row level security;
revoke all on public.enrollment_school_meals from anon, authenticated;
grant select on public.enrollment_school_meals to authenticated;

-- Información sensible (alergias, intolerancias): solo quienes matriculan.
drop policy if exists "enrollment_school_meals_select" on public.enrollment_school_meals;
create policy "enrollment_school_meals_select" on public.enrollment_school_meals
  for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']));

-- Registrar o corregir la información (única vía de escritura, con auditoría).
-- Solo desde 2027: los años anteriores no se tocan.
-- p: { breakfast, lunch, special_need, special_need_detail }; '' equivale a "sin responder".
create or replace function public.set_enrollment_school_meals(p_enrollment_id uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year int;
  v_breakfast text := nullif(trim(coalesce(p->>'breakfast', '')), '');
  v_lunch text := nullif(trim(coalesce(p->>'lunch', '')), '');
  v_need text := nullif(trim(coalesce(p->>'special_need', '')), '');
  v_detail text := nullif(trim(coalesce(p->>'special_need_detail', '')), '');
  v_old public.enrollment_school_meals;
begin
  if not public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']) then
    raise exception 'No autorizado';
  end if;
  if v_breakfast is not null and v_breakfast not in ('si', 'no') then
    raise exception 'Respuesta de desayuno no válida';
  end if;
  if v_lunch is not null and v_lunch not in ('si', 'no') then
    raise exception 'Respuesta de almuerzo no válida';
  end if;
  if v_need is not null and v_need not in ('ninguna', 'selectividad', 'alergia', 'intolerancia', 'otra') then
    raise exception 'Necesidad alimentaria no válida';
  end if;
  if v_detail is not null and char_length(v_detail) > 500 then
    raise exception 'La especificación es demasiado larga (máximo 500 caracteres)';
  end if;
  -- Sin necesidad especial no hay nada que especificar.
  if v_need is null or v_need = 'ninguna' then
    v_detail := null;
  end if;

  select y.year into v_year
  from public.enrollments e join public.academic_years y on y.id = e.academic_year_id
  where e.id = p_enrollment_id;
  if v_year is null then
    raise exception 'Matrícula no encontrada';
  end if;
  if v_year < 2027 then
    raise exception 'La alimentación escolar se registra desde el año escolar 2027';
  end if;

  select * into v_old from public.enrollment_school_meals where enrollment_id = p_enrollment_id;
  if found
     and v_old.breakfast is not distinct from v_breakfast
     and v_old.lunch is not distinct from v_lunch
     and v_old.special_need is not distinct from v_need
     and v_old.special_need_detail is not distinct from v_detail then
    return;
  end if;

  insert into public.enrollment_school_meals (enrollment_id, breakfast, lunch, special_need, special_need_detail, updated_by, updated_at)
  values (p_enrollment_id, v_breakfast, v_lunch, v_need, v_detail, auth.uid(), now())
  on conflict (enrollment_id) do update
    set breakfast = excluded.breakfast, lunch = excluded.lunch, special_need = excluded.special_need,
        special_need_detail = excluded.special_need_detail, updated_by = excluded.updated_by, updated_at = excluded.updated_at;

  -- La auditoría no copia el texto libre (puede contener información de salud).
  perform public.log_audit(
    'registrar_alimentacion_escolar', 'matricula', 'enrollments', p_enrollment_id::text,
    jsonb_build_object('año', v_year, 'desayuno', v_breakfast, 'almuerzo', v_lunch, 'necesidad', v_need)
  );
end;
$$;

revoke all on function public.set_enrollment_school_meals(uuid, jsonb) from public, anon;
grant execute on function public.set_enrollment_school_meals(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;

-- Verificación (solo conteos, sin nombres).
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'enrollment_school_meals') as tabla_nueva,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'set_enrollment_school_meals') as funcion_nueva,
  (select count(*) from public.enrollment_school_meals) as registros_alimentacion,
  (select count(*) from public.enrollments) as matriculas_sin_cambios;
