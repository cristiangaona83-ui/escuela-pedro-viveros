-- 0063 · Habilitación del año escolar 2027 (cursos, jefaturas y matrícula)
--
-- Solo AGREGA: no borra ni modifica ningún registro de 2026.
-- 1) Respalda todas las tablas en el esquema privado "respaldos".
-- 2) Agrega columnas nuevas (nombre de jefatura sin cuenta, curso combinado,
--    constancia de ficha firmada y archivada).
-- 3) Crea los 10 cursos 2027 con sus jefaturas (Prekínder y Kínder combinados).
-- 4) La matrícula ya no sobrescribe nombres ni identidad de estudiantes existentes.
-- 5) El "Traspaso de año" deja de matricular, egresar o copiar carga docente.
-- Se puede ejecutar más de una vez sin duplicar nada.

begin;

-- 1) Respaldo (copia de cada tabla antes de cualquier cambio) -----------------
create schema if not exists respaldos;
revoke all on schema respaldos from public, anon, authenticated;

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create table if not exists respaldos.%I as table public.%I', left('pre2027_' || t.tablename, 63), t.tablename);
  end loop;
end $$;

-- 2) Columnas nuevas ----------------------------------------------------------
alter table public.courses add column if not exists homeroom_name text;
alter table public.courses add column if not exists combined_group text;
alter table public.enrollments add column if not exists signed_record_filed_at timestamptz;
alter table public.enrollments add column if not exists signed_record_filed_by uuid references public.profiles(id) on delete set null;

comment on column public.courses.homeroom_name is 'Profesor/a jefe que aún no tiene cuenta en la plataforma (se usa solo si homeroom_teacher_id está vacío).';
comment on column public.courses.combined_group is 'Cursos con el mismo valor (y año) funcionan como curso combinado; cada nivel conserva su nómina y matrículas.';

-- 3) Cursos y jefaturas 2027 --------------------------------------------------
do $$
declare
  v_year uuid;
  c record;
  v_teacher uuid;
  v_matches int;
begin
  select id into v_year from public.academic_years where year = 2027;
  if v_year is null then
    raise exception 'No existe el año académico 2027';
  end if;

  for c in
    select * from (values
      ('Prekínder', 'Claudia Galarce',          'claudia',   'galarce',    'parvularia'),
      ('Kínder',    'Claudia Galarce',          'claudia',   'galarce',    'parvularia'),
      ('1° Básico', 'Carmen Miranda',           'carmen',    'miranda',    null),
      ('2° Básico', 'Leyla Flores',             'le[yi]la',  'flores',     null),
      ('3° Básico', 'Ximena Ormazabal',         'ximena',    'ormaza',     null),
      ('4° Básico', 'María Soledad Cienfuegos', 'soledad',   'cienfuegos', null),
      ('5° Básico', 'Claudia Hernández',        'claudia',   'hernandez',  null),
      ('6° Básico', 'Sebastián Vergara',        'sebastian', 'vergara',    null),
      ('7° Básico', 'Pamela Urtubia',           'pamela',    'urtubia',    null),
      ('8° Básico', 'Evelyn Carrasco',          'evel[iy]n', 'carrasco',   null)
    ) as x(level, teacher, first_re, last_re, grp)
  loop
    insert into public.courses (academic_year_id, level, letter, combined_group, public_visible, active)
    values (v_year, c.level, 'A', c.grp, true, true)
    on conflict (academic_year_id, level, letter) do nothing;

    -- Solo se vincula una cuenta si el nombre coincide con exactamente una.
    select count(*), min(id::text)::uuid into v_matches, v_teacher
    from public.profiles
    where active
      and translate(lower(full_name), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu') ~ ('\m' || c.first_re || '\M')
      and translate(lower(full_name), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu') ~ ('\m' || c.last_re);

    -- No se pisa una jefatura 2027 que ya se haya definido.
    update public.courses set
      homeroom_teacher_id = case when v_matches = 1 then v_teacher end,
      homeroom_name = case when v_matches = 1 then null else c.teacher end
    where academic_year_id = v_year and level = c.level and letter = 'A'
      and homeroom_teacher_id is null and homeroom_name is null;
  end loop;

  -- Ficha docente de quien aún no la tiene (solo el nombre). No aparece en el sitio
  -- público mientras no se agregue a un curso o sección en "Equipo institucional".
  insert into public.staff_members (full_name)
  select 'Ximena Ormazabal'
  where not exists (
    select 1 from public.staff_members
    where translate(lower(full_name), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu') ~ 'ximena.*ormaza'
  );

  perform public.log_audit('habilitar_anio', 'administracion', 'academic_years', v_year::text,
    jsonb_build_object('year', 2027, 'origen', 'migracion 0063', 'matriculas_creadas', 0));
end $$;

-- 4) Matrícula: misma función de 0059, sin sobrescribir la identidad ----------
create or replace function public.register_student_enrollment(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year_id uuid := nullif(p->>'academic_year_id', '')::uuid;
  v_course_id uuid := nullif(p->>'course_id', '')::uuid;
  v_year int;
  s jsonb := coalesce(p->'student', '{}'::jsonb);
  v_run text := upper(regexp_replace(coalesce(s->>'run', ''), '[.\s]', '', 'g'));
  v_first text := nullif(trim(coalesce(s->>'first_names', '')), '');
  v_last text := nullif(trim(coalesce(s->>'paternal_last_name', '') || ' ' || coalesce(s->>'maternal_last_name', '')), '');
  v_sex text := nullif(upper(trim(coalesce(s->>'sex', ''))), '');
  v_birth date := nullif(s->>'birth_date', '')::date;
  v_student_id uuid;
  v_created boolean := false;
  v_primary uuid;
  v_enrollment_id uuid;
  v_folio text;
  v_existing record;
  v_item jsonb;
  v_doc text;
  v_restriction text := nullif(trim(coalesce(p->>'pickup_restriction', '')), '');
  v_image text := nullif(p->>'image_authorization', '');
  v_enrolled_at date := coalesce(nullif(p->>'enrolled_at', '')::date, current_date);
  v_admission text := nullif(trim(coalesce(p->>'admission_type', '')), '');
begin
  if not public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']) then
    raise exception 'No autorizado';
  end if;
  if v_run = '' or v_first is null or v_last is null then
    raise exception 'Faltan los nombres, los apellidos o el RUN del estudiante';
  end if;
  if v_year_id is null or v_course_id is null then
    raise exception 'Falta el año o el curso de la matrícula';
  end if;
  select year into v_year from public.academic_years where id = v_year_id;
  if v_year is null then
    raise exception 'Año académico no encontrado';
  end if;
  if not exists (select 1 from public.courses where id = v_course_id and academic_year_id = v_year_id) then
    raise exception 'El curso indicado no corresponde a ese año académico';
  end if;
  if v_sex is not null and v_sex not in ('M', 'F') then
    v_sex := null;
  end if;

  -- Estudiante: se reutiliza si el RUN ya existe
  select id into v_student_id from public.students where run = v_run;
  if v_student_id is null then
    insert into public.students (
      first_names, last_names, run, birth_date, nationality, sex, ipe, social_name,
      address_street, address_commune, address_sector, status, active, first_enrollment_date
    ) values (
      v_first, v_last, v_run, v_birth,
      nullif(trim(coalesce(s->>'nationality', '')), ''), v_sex,
      nullif(trim(coalesce(s->>'ipe', '')), ''), nullif(trim(coalesce(s->>'social_name', '')), ''),
      nullif(trim(coalesce(s->>'address_street', '')), ''), nullif(trim(coalesce(s->>'address_commune', '')), ''),
      nullif(trim(coalesce(s->>'address_sector', '')), ''), 'matriculado', true, v_enrolled_at
    ) returning id into v_student_id;
    v_created := true;
  else
    update public.students set
      -- La identidad ya registrada NO se sobrescribe: con ella se emiten los
      -- certificados e informes de años anteriores. Se corrige desde la ficha.
      first_names = coalesce(nullif(trim(first_names), ''), v_first),
      last_names = coalesce(nullif(trim(last_names), ''), v_last),
      birth_date = coalesce(birth_date, v_birth),
      nationality = coalesce(nationality, nullif(trim(coalesce(s->>'nationality', '')), '')),
      sex = coalesce(sex, v_sex),
      ipe = coalesce(ipe, nullif(trim(coalesce(s->>'ipe', '')), '')),
      social_name = coalesce(nullif(trim(coalesce(s->>'social_name', '')), ''), social_name),
      address_street = coalesce(nullif(trim(coalesce(s->>'address_street', '')), ''), address_street),
      address_commune = coalesce(nullif(trim(coalesce(s->>'address_commune', '')), ''), address_commune),
      address_sector = coalesce(nullif(trim(coalesce(s->>'address_sector', '')), ''), address_sector),
      status = 'matriculado',
      active = true,
      first_enrollment_date = coalesce(first_enrollment_date, v_enrolled_at)
    where id = v_student_id;
  end if;

  -- Apoderados
  v_primary := public._matricula_upsert_guardian(v_student_id, coalesce(p->'guardian', '{}'::jsonb), 'primary');
  perform public._matricula_upsert_guardian(v_student_id, coalesce(p->'substitute', '{}'::jsonb), 'substitute');
  perform public._matricula_upsert_guardian(v_student_id, coalesce(p->'emergency', '{}'::jsonb), 'emergency');

  -- Personas autorizadas para retirar (no se duplican por nombre)
  for v_item in select * from jsonb_array_elements(coalesce(p->'pickup', '[]'::jsonb)) loop
    if nullif(trim(coalesce(v_item->>'full_name', '')), '') is not null
       and not exists (
         select 1 from public.student_pickup_authorizations a
         where a.student_id = v_student_id and lower(a.full_name) = lower(trim(v_item->>'full_name'))
       ) then
      insert into public.student_pickup_authorizations (student_id, full_name, relationship, phone, created_by)
      values (
        v_student_id, trim(v_item->>'full_name'),
        nullif(trim(coalesce(v_item->>'relationship', '')), ''), nullif(trim(coalesce(v_item->>'phone', '')), ''), auth.uid()
      );
    end if;
  end loop;

  -- Restricción de retiro (solo alerta mínima, igual que el resto de la plataforma)
  if v_restriction is not null then
    insert into public.student_pickup_restrictions (student_id, note, created_by)
    values (v_student_id, v_restriction, auth.uid())
    on conflict (student_id) do update set note = excluded.note;
    update public.students set pickup_restriction_flag = true where id = v_student_id;
  end if;

  -- Matrícula del año (una por estudiante y año): se crea con folio o se actualiza
  select id, status into v_existing from public.enrollments where student_id = v_student_id and academic_year_id = v_year_id;
  if v_existing.id is null then
    v_folio := public.next_certificate_folio('matricula', v_year);
    insert into public.enrollments (
      student_id, course_id, academic_year_id, status, enrolled_at, enrollment_number,
      origin_school, admission_condition, notes, emergency_alerts, support_coordination, transport_mode,
      rules_informed, evaluation_rules_informed, privacy_informed, outings_informed, received_by
    ) values (
      v_student_id, v_course_id, v_year_id, 'activa', v_enrolled_at, v_folio,
      nullif(trim(coalesce(p->>'origin_school', '')), ''), v_admission, nullif(trim(coalesce(p->>'notes', '')), ''),
      nullif(trim(coalesce(p->>'emergency_alerts', '')), ''), nullif(p->>'support_coordination', ''), nullif(p->>'transport_mode', ''),
      coalesce((p->>'rules_informed')::boolean, false), coalesce((p->>'evaluation_rules_informed')::boolean, false),
      coalesce((p->>'privacy_informed')::boolean, false), coalesce((p->>'outings_informed')::boolean, false),
      nullif(trim(coalesce(p->>'received_by', '')), '')
    ) returning id, enrollment_number into v_enrollment_id, v_folio;
  else
    update public.enrollments set
      course_id = v_course_id,
      status = 'activa',
      enrolled_at = v_enrolled_at,
      origin_school = coalesce(nullif(trim(coalesce(p->>'origin_school', '')), ''), origin_school),
      admission_condition = coalesce(v_admission, admission_condition),
      notes = coalesce(nullif(trim(coalesce(p->>'notes', '')), ''), notes),
      emergency_alerts = coalesce(nullif(trim(coalesce(p->>'emergency_alerts', '')), ''), emergency_alerts),
      support_coordination = coalesce(nullif(p->>'support_coordination', ''), support_coordination),
      transport_mode = coalesce(nullif(p->>'transport_mode', ''), transport_mode),
      rules_informed = coalesce((p->>'rules_informed')::boolean, rules_informed),
      evaluation_rules_informed = coalesce((p->>'evaluation_rules_informed')::boolean, evaluation_rules_informed),
      privacy_informed = coalesce((p->>'privacy_informed')::boolean, privacy_informed),
      outings_informed = coalesce((p->>'outings_informed')::boolean, outings_informed),
      received_by = coalesce(nullif(trim(coalesce(p->>'received_by', '')), ''), received_by)
    where id = v_existing.id
    returning id, enrollment_number into v_enrollment_id, v_folio;
  end if;

  -- Documentos recibidos (solo se marcan los entregados; nunca se baja uno ya entregado)
  for v_doc in select key from jsonb_each(coalesce(p->'documents', '{}'::jsonb)) where value = 'true'::jsonb loop
    insert into public.student_enrollment_documents (student_id, doc_type, status, doc_date, created_by)
    values (v_student_id, v_doc, 'entregado', current_date, auth.uid())
    on conflict (student_id, doc_type) do update set status = 'entregado', doc_date = current_date;
  end loop;

  -- Autorización de uso de imagen (voluntaria, no condiciona la matrícula)
  if v_image in ('autorizo', 'no_autorizo') then
    insert into public.student_authorizations (student_id, auth_type, authorized, guardian_id, created_by)
    values (v_student_id, 'uso_imagen', v_image = 'autorizo', v_primary, auth.uid())
    on conflict (student_id, auth_type) do update
      set authorized = excluded.authorized, authorized_at = current_date, guardian_id = excluded.guardian_id;
  end if;

  -- Si venía de una pre-matrícula, queda marcada como matriculada
  if nullif(p->>'prematricula_id', '') is not null then
    update public.prematricula_requests set
      status = 'matriculada',
      student_id = v_student_id,
      enrollment_id = v_enrollment_id,
      reviewed_by = auth.uid(),
      reviewed_at = now()
    where id = (p->>'prematricula_id')::uuid;
  end if;

  perform public.log_audit('registrar_matricula', 'matricula', 'enrollments', v_enrollment_id::text,
    jsonb_build_object('student_id', v_student_id, 'academic_year', v_year, 'course_id', v_course_id,
      'new_student', v_created, 'admission_type', v_admission, 'prematricula_id', p->>'prematricula_id'));

  return jsonb_build_object(
    'student_id', v_student_id,
    'enrollment_id', v_enrollment_id,
    'enrollment_number', v_folio,
    'created_student', v_created
  );
end;
$$;

-- 5) Traspaso de año: solo estructura (cursos, jefaturas y cursos combinados) --
create or replace function public.rollover_academic_year(
  p_from_year uuid,
  p_to_year uuid,
  p_courses jsonb,
  p_enrollments jsonb,
  p_graduates uuid[] default '{}',
  p_copy_homeroom boolean default false,
  p_copy_assignments boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from_num int;
  v_to_num int;
  c record;
  v_tmp int;
  n_courses int := 0;
  n_existing int := 0;
begin
  if not public.has_any_role(array['director','utp','superadmin']) then
    raise exception 'No autorizado';
  end if;
  if jsonb_array_length(coalesce(p_enrollments, '[]'::jsonb)) > 0
     or coalesce(array_length(p_graduates, 1), 0) > 0
     or coalesce(p_copy_assignments, false) then
    raise exception 'El traspaso ya no matricula, no egresa estudiantes ni copia la carga docente';
  end if;

  select year into v_from_num from public.academic_years where id = p_from_year;
  select year into v_to_num from public.academic_years where id = p_to_year;
  if v_from_num is null or v_to_num is null then
    raise exception 'Año académico no encontrado';
  end if;
  if v_to_num <= v_from_num then
    raise exception 'El año de destino debe ser posterior al de origen';
  end if;

  for c in
    select x->>'level' as level, coalesce(x->>'letter', '') as letter
    from jsonb_array_elements(coalesce(p_courses, '[]'::jsonb)) x
  loop
    insert into public.courses (academic_year_id, level, letter, homeroom_teacher_id, homeroom_name, combined_group, description, public_visible, active)
    select p_to_year, c.level, c.letter,
           case when p_copy_homeroom then s.homeroom_teacher_id end,
           case when p_copy_homeroom then s.homeroom_name end,
           s.combined_group, s.description, coalesce(s.public_visible, true), true
    from (select 1) d
    left join public.courses s
      on s.academic_year_id = p_from_year and s.level = c.level and s.letter = c.letter
    on conflict (academic_year_id, level, letter) do nothing;
    get diagnostics v_tmp = row_count;
    n_courses := n_courses + v_tmp;
    n_existing := n_existing + 1 - v_tmp;
  end loop;

  perform public.log_audit('traspaso_anio', 'administracion', 'academic_years', p_to_year::text,
    jsonb_build_object('from_year', v_from_num, 'to_year', v_to_num, 'courses_created', n_courses,
      'courses_existing', n_existing, 'copy_homeroom', p_copy_homeroom));

  return jsonb_build_object('from_year', v_from_num, 'to_year', v_to_num,
    'courses_created', n_courses, 'courses_existing', n_existing);
end;
$$;

-- Constancia de ficha firmada y archivada (Inspectoría no edita matrículas directamente).
create or replace function public.set_signed_record_filed(p_enrollment_id uuid, p_filed boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']) then
    raise exception 'No autorizado';
  end if;
  update public.enrollments set
    signed_record_filed_at = case when p_filed then now() end,
    signed_record_filed_by = case when p_filed then auth.uid() end
  where id = p_enrollment_id;
  if not found then
    raise exception 'Matrícula no encontrada';
  end if;
  perform public.log_audit(case when p_filed then 'archivar_ficha_firmada' else 'anular_archivo_ficha' end,
    'matricula', 'enrollments', p_enrollment_id::text);
end;
$$;

revoke execute on function public.set_signed_record_filed(uuid, boolean) from public;
grant execute on function public.set_signed_record_filed(uuid, boolean) to authenticated;

-- 6) Verificación: ninguna fila que ya existía cambió ni desapareció ----------
drop table if exists _verificacion;
create temporary table _verificacion (tabla text, alteradas bigint);

do $$
declare t record; v bigint;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'audit_logs' loop
    if to_regclass(format('respaldos.%I', left('pre2027_' || t.tablename, 63))) is null then continue; end if;
    execute format(
      'select count(*) from (
         select (to_jsonb(b) - $1)::text from respaldos.%I b
         except all
         select (to_jsonb(p) - $1)::text from public.%I p
       ) d', left('pre2027_' || t.tablename, 63), t.tablename)
    into v using array['homeroom_name','combined_group','signed_record_filed_at','signed_record_filed_by'];
    insert into _verificacion values (t.tablename, v);
  end loop;
end $$;

commit;

-- Resultado (esta tabla es la que debe aparecer al final)
with y as (select id from public.academic_years where year = 2027)
select seccion, detalle, resultado from (
  select 1 as orden, row_number() over (order by array_position(
           array['Prekínder','Kínder','1° Básico','2° Básico','3° Básico','4° Básico','5° Básico','6° Básico','7° Básico','8° Básico'], c.level)) as n,
         'Curso 2027' as seccion,
         c.level || ' ' || c.letter || case when c.combined_group is not null then ' (combinado)' else '' end as detalle,
         case
           when p.id is not null then p.full_name || ' · cuenta vinculada' ||
             case when exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = p.id and r.code = 'docente') then '' else ' (sin rol docente)' end
           else coalesce(c.homeroom_name, 'SIN JEFATURA') || ' · sin cuenta vinculada'
         end as resultado
  from public.courses c
  join y on y.id = c.academic_year_id
  left join public.profiles p on p.id = c.homeroom_teacher_id

  union all
  select 2, 1, 'Protección 2026', 'Tablas respaldadas y comparadas', count(*)::text from _verificacion
  union all
  select 2, 2, 'Protección 2026', 'Registros anteriores modificados o borrados', coalesce(sum(alteradas), 0)::text from _verificacion
  union all
  select 2, 3, 'Protección 2026', 'Matrículas 2026 (activas)', count(*)::text
    from public.enrollments e join public.academic_years a on a.id = e.academic_year_id where a.year = 2026 and e.status = 'activa'
  union all
  select 2, 4, 'Protección 2026', 'Matrículas 2027 (deben ser solo las hechas a mano)', count(*)::text
    from public.enrollments e join y on y.id = e.academic_year_id

  union all
  select 3, row_number() over (order by r.level_requested, r.status), 'Pre-matrículas 2027',
         coalesce(r.level_requested, 'Sin curso') || ' · ' || r.status, count(*)::text
    from public.prematricula_requests r
    join public.prematricula_campaigns pc on pc.id = r.campaign_id
    join y on y.id = pc.academic_year_id
    group by r.level_requested, r.status
  union all
  select 3, 999, 'Pre-matrículas 2027', 'TOTAL (RUN distintos)', count(*)::text || ' (' || count(distinct upper(regexp_replace(coalesce(r.student_run, ''), '[.\s]', '', 'g')))::text || ')'
    from public.prematricula_requests r
    join public.prematricula_campaigns pc on pc.id = r.campaign_id
    join y on y.id = pc.academic_year_id

  union all
  select 4, 1, 'Permisos', p.full_name,
         (case when p.active then 'activa · ' else 'INACTIVA · ' end) || coalesce(string_agg(r.code, ', '), 'SIN ROLES')
    from public.profiles p
    left join public.user_roles ur on ur.user_id = p.id
    left join public.roles r on r.id = ur.role_id
    where lower(p.full_name) like '%acevedo%'
    group by p.id, p.full_name, p.active
) q
order by orden, n;
