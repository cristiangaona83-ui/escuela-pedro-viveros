-- 0083 · Cupos disponibles para la página pública
--
-- La página /vacantes muestra cuántos cupos quedan por curso. El sitio público
-- no puede leer matrículas ni estudiantes, así que se agrega una función que
-- entrega SOLO un número por curso (cuántas matrículas activas tiene): sin
-- nombres, sin RUN, sin ningún dato personal.
--
-- No cambia permisos sobre las tablas y no modifica datos. Se puede ejecutar
-- más de una vez. Ejecutar después de 0082.

create or replace function public.public_course_enrollment(p_year int)
returns table (level text, letter text, combined_group text, enrolled int)
language sql
stable
security definer
set search_path = public
as $$
  select c.level, c.letter, c.combined_group,
         (select count(*)::int from public.enrollments e
           where e.course_id = c.id and e.status = 'activa')
    from public.courses c
    join public.academic_years a on a.id = c.academic_year_id
   where a.year = p_year and c.active and c.public_visible
$$;

revoke all on function public.public_course_enrollment(int) from public;
grant execute on function public.public_course_enrollment(int) to anon, authenticated;

-- Verificación: matrícula registrada en la plataforma por curso 2027.
select level as curso, letter as letra, combined_group as combinado, enrolled as matriculados
  from public.public_course_enrollment(2027)
 order by array_position(array['Prekínder','Kínder','1° Básico','2° Básico','3° Básico','4° Básico','5° Básico','6° Básico','7° Básico','8° Básico'], level), letter;
