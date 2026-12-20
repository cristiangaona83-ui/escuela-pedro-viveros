-- 0081 · Rol "Matrícula y agenda": matricular, ver la agenda de contactos y
--        eliminar una matrícula ingresada por error pasan a depender de un rol
--        propio, no de ser Convivencia o PIE.
--
-- Por qué: 0075/0076 dieron esos permisos a TODO el que tenga el rol
-- 'convivencia' o 'pie'. Eso alcanzaba también a Cristian Saavedra Berrueta,
-- que debe seguir en Convivencia pero SIN matrícula ni agenda.
--
-- Qué hace:
--   1) Crea el rol 'matricula' ("Matrícula y agenda").
--   2) Se lo asigna a quienes hoy tienen 'convivencia' o 'pie', EXCEPTO a
--      Cristian Saavedra Berrueta (quien conserva su rol de Convivencia).
--   3) Cambia las listas de las funciones y políticas de 0075/0076: donde
--      decía 'convivencia','pie' ahora dice 'matricula'. Lo que Convivencia y
--      PIE ya tenían ANTES de 0075 (documentos, autorizaciones, situación PIE)
--      se conserva.
-- Desde ahora, dar o quitar este permiso a cualquiera es solo asignar o quitar
-- el rol "Matrícula y agenda" en Administración → Usuarios y roles.
--
-- No borra ni modifica datos; no toca 2026. Ejecutar después de 0080.
-- Se puede ejecutar más de una vez.

begin;

-- 1) Rol nuevo ---------------------------------------------------------------
alter table public.roles drop constraint roles_code_check;
alter table public.roles add constraint roles_code_check check (code in
  ('director','utp','docente','pie','convivencia','administrativo','superadmin',
   'inspectoria_general','educadora_diferencial','psicopedagoga','fonoaudiologa','psicologo',
   'matricula'));

insert into public.roles (code, name) values ('matricula', 'Matrícula y agenda')
on conflict (code) do nothing;

-- 2) Quién lo recibe: los que hoy tienen Convivencia o PIE, menos la excepción -
insert into public.user_roles (user_id, role_id)
select distinct ur.user_id, (select id from public.roles where code = 'matricula')
from public.user_roles ur
join public.roles r on r.id = ur.role_id
join public.profiles p on p.id = ur.user_id
where r.code in ('convivencia', 'pie')
  and p.full_name not ilike '%Saavedra Berrueta%'
on conflict (user_id, role_id) do nothing;

-- 3) Funciones: la lista de 0075/0076 se reemplaza ---------------------------
do $$
declare
  v_name text;
  v_oid oid;
  v_def text;
  v_old text := $lista$array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']$lista$;
  v_new text;
begin
  foreach v_name in array array[
    'register_student_enrollment',
    'save_enrollment_commitments',
    'set_enrollment_signature',
    'set_enrollment_school_meals',
    'set_enrollment_pie_status',
    'pie_background',
    'promotion_pending_students',
    'delete_enrollment_by_error'
  ] loop
    select p.oid into strict v_oid from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = v_name;
    v_def := pg_get_functiondef(v_oid);
    -- La coordinación PIE ya podía registrar la situación PIE antes de 0075.
    v_new := case when v_name in ('set_enrollment_pie_status', 'pie_background')
      then $lista$array['director','utp','superadmin','inspectoria_general','administrativo','pie','matricula']$lista$
      else $lista$array['director','utp','superadmin','inspectoria_general','administrativo','matricula']$lista$ end;
    if position(v_old in v_def) = 0 then
      continue; -- ya actualizada
    end if;
    v_def := replace(v_def, v_old, v_new);
    if position(v_old in v_def) > 0 then
      raise exception 'No se pudo reemplazar la lista de roles en %', v_name;
    end if;
    execute v_def;
  end loop;
end;
$$;

-- 4) Lectura: lo que 0075 amplió pasa al rol 'matricula' ---------------------
alter policy "enrollments_select_scope" on public.enrollments
  using (
    public.is_academic_management()
    or public.has_any_role(array['administrativo','inspectoria_general','matricula'])
    or public.teaches_course(course_id)
  );

-- Estas tres ya las leía Convivencia antes de 0075: se conserva.
alter policy "pickup_authorizations_select_scope" on public.student_pickup_authorizations
  using (public.has_any_role(array['director','utp','administrativo','convivencia','inspectoria_general','superadmin','matricula']));

alter policy "student_authorizations_select_scope" on public.student_authorizations
  using (public.has_any_role(array['director','utp','administrativo','convivencia','inspectoria_general','superadmin','matricula']));

alter policy "enrollment_documents_select_scope" on public.student_enrollment_documents
  using (public.has_any_role(array['director','utp','administrativo','convivencia','inspectoria_general','superadmin','matricula']));

alter policy "year_end_results_select_reports" on public.year_end_results
  using (public.has_any_role(array['director','utp','superadmin','administrativo','matricula']));

-- Pre-matrícula (ver enlaces y revisar solicitudes).
alter policy "prematricula_campaigns_select_staff" on public.prematricula_campaigns
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']));

alter policy "prematricula_requests_staff" on public.prematricula_requests
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']))
  with check (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']));

-- Documentación, firmas, situación PIE y alimentación.
alter policy "enrollment_commitments_select" on public.enrollment_commitments
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']));

alter policy "commitment_history_select" on public.enrollment_commitment_history
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']));

alter policy "enrollment_files_select" on public.enrollment_files
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']));

alter policy "enrollment_files_insert" on public.enrollment_files
  with check (
    created_by = auth.uid()
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula'])
  );

alter policy "enrollment_signatures_select" on public.enrollment_signatures
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']));

-- La coordinación PIE ya leía la situación PIE antes de 0075: se conserva.
alter policy "enrollment_pie_status_select" on public.enrollment_pie_status
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','pie','matricula']));

alter policy "enrollment_school_meals_select" on public.enrollment_school_meals
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula']));

alter policy "archivos_internos_matricula_select" on storage.objects
  using (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'matricula'
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula'])
  );

alter policy "archivos_internos_matricula_insert" on storage.objects
  with check (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'matricula'
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','matricula'])
  );

notify pgrst, 'reload schema';

commit;

-- Verificación: quién tiene "Matrícula y agenda" y quién tiene Convivencia/PIE.
-- Cristian Saavedra Berrueta debe aparecer en Convivencia y NO en Matrícula.
select r.code as rol, p.full_name as persona
from public.user_roles ur
join public.roles r on r.id = ur.role_id
join public.profiles p on p.id = ur.user_id
where r.code in ('matricula', 'convivencia', 'pie')
order by 1, 2;
