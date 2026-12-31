-- 0085 · Equipos de Aula 2027 (página pública «Nuestros Equipos de Aula»)
--
-- Reemplaza los equipos de aula 2026 por los de 2027:
--   Prekínder y Kínder (curso combinado): Claudia Galarce, con Fernanda Camilla Pereira (Técnico en Educación Parvularia)
--   1° Básico: Carmen Miranda, con María Patricia Ortiz (Asistente de Aula)
--   2° Básico: Leyla Flores          3° Básico: Ximena Ormazábal
--   4° Básico: María Soledad Cienfuegos   5° Básico: Claudia Hernández
--   6° Básico: Sebastián Vergara     7° Básico: Pamela Urtubia     8° Básico: Evelyn Carrasco
--
-- Qué hace:
--   * Borra los cursos de la página (course_teams y sus integrantes) y crea los de 2027.
--   * Carolina Gómez y Jennifer Campos dejan de aparecer en la página: no tienen curso en 2027
--     y se quitan de cualquier otra sección pública (Asistentes, Docentes de asignatura).
--   * Las fichas del personal (staff_members, con sus fotos) NO se borran: se reutilizan.
--     Si una persona no tiene ficha, se crea sin foto (se ven sus iniciales).
--
-- No toca estudiantes, notas, cursos de la plataforma ni usuarios. Se puede ejecutar más de una vez.

do $$
declare
  t record;
  v_team uuid;
  v_staff uuid;
  v_order int := 0;
begin
  -- 1) Quitar los equipos 2026
  delete from public.course_team_members;
  delete from public.course_teams;

  -- 2) Crear los equipos 2027
  for t in
    select * from (values
      -- curso, regex jefatura, nombre jefatura (si no existe), cargo, regex asistente, nombre asistente, cargo asistente
      ('Prekínder y Kínder', 'claudia.*galarce',    'Claudia Marcela Galarce Bustos',       'Educadora de Párvulos', 'fernanda.*camilla', 'Fernanda Camilla Pereira',      'Técnico en Educación Parvularia'),
      ('1° Básico',          'carmen.*miranda',     'Carmen Paulina Miranda Valdés',        'Profesora Jefe',        'maria.*ortiz',      'María Patricia Ortiz Martínez', 'Asistente de Aula'),
      ('2° Básico',          'le[yi]la.*flores',    'Leyla del Alba Flores Jorquera',       'Profesora Jefe',        null, null, null),
      ('3° Básico',          'ximena.*ormaza',      'Ximena del Pilar Ormazábal Jeria',     'Profesora Jefe',        null, null, null),
      ('4° Básico',          'soledad.*cienfuegos', 'María Soledad Cienfuegos Marín',       'Profesora Jefe',        null, null, null),
      ('5° Básico',          'claudia.*hernandez',  'Claudia Lorena Hernández Henríquez',   'Profesora Jefe',        null, null, null),
      ('6° Básico',          'sebastian.*vergara',  'Sebastián Antonio Vergara Moraga',     'Profesor Jefe',         null, null, null),
      ('7° Básico',          'pamela.*urtubia',     'Pamela Alejandra Urtubia Echeverría',  'Profesora Jefe',        null, null, null),
      ('8° Básico',          'evel[iy]n.*carrasco', 'Evelyn Ivonne Carrasco Oyanedel',      'Profesora Jefe',        null, null, null)
    ) as x(course_name, jefe_re, jefe_name, jefe_title, asist_re, asist_name, asist_title)
  loop
    insert into public.course_teams (course_name, order_index, active)
    values (t.course_name, v_order, true)
    returning id into v_team;

    -- Jefatura: se reutiliza la ficha existente; si no hay, se crea sin foto.
    select id into v_staff from public.staff_members
     where translate(lower(full_name), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu') ~ t.jefe_re
     order by (photo_url is null), created_at limit 1;
    if v_staff is null then
      insert into public.staff_members (full_name, initials)
      values (t.jefe_name, upper(left(split_part(t.jefe_name, ' ', 1), 1) || left(split_part(t.jefe_name, ' ', array_length(string_to_array(t.jefe_name, ' '), 1) - 1), 1)))
      returning id into v_staff;
    end if;
    insert into public.course_team_members (course_team_id, staff_member_id, role, role_title, order_index)
    values (v_team, v_staff, 'jefe', t.jefe_title, 0);

    -- Asistente de aula (solo donde corresponde)
    if t.asist_re is not null then
      v_staff := null;
      select id into v_staff from public.staff_members
       where translate(lower(full_name), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu') ~ t.asist_re
       order by (photo_url is null), created_at limit 1;
      if v_staff is null then
        insert into public.staff_members (full_name) values (t.asist_name) returning id into v_staff;
      end if;
      insert into public.course_team_members (course_team_id, staff_member_id, role, role_title, order_index)
      values (v_team, v_staff, 'asistente', t.asist_title, 0);
    end if;

    v_staff := null;
    v_order := v_order + 1;
  end loop;

  -- 3) Carolina Gómez y Jennifer Campos no continúan: fuera de toda sección pública.
  delete from public.staff_section_memberships
   where staff_member_id in (
     select id from public.staff_members
      where translate(lower(full_name), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu') ~ '(carolina.*gomez|jennifer.*campos)'
   );
  delete from public.subject_teachers
   where staff_member_id in (
     select id from public.staff_members
      where translate(lower(full_name), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu') ~ '(carolina.*gomez|jennifer.*campos)'
   );
end $$;

-- Verificación: deben aparecer 9 cursos, con asistente solo en Prekínder y Kínder y en 1° Básico.
select ct.order_index + 1 as n, ct.course_name as curso,
       max(case when m.role = 'jefe' then s.full_name end) as jefatura,
       max(case when m.role = 'asistente' then s.full_name || ' (' || m.role_title || ')' end) as asistente
  from public.course_teams ct
  join public.course_team_members m on m.course_team_id = ct.id
  join public.staff_members s on s.id = m.staff_member_id
 group by ct.id, ct.order_index, ct.course_name
 order by ct.order_index;
