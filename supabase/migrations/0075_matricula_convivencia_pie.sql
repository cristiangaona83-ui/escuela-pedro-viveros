-- 0075 · Matrícula y agenda de contactos para Convivencia Educativa y Coordinación PIE
--
-- Los roles 'convivencia' y 'pie' pasan a poder matricular igual que UTP.
-- Solo cambia PERMISOS: no crea, modifica ni borra ningún dato, y no quita
-- acceso a nadie. No agrega escritura directa sobre estudiantes ni matrículas:
-- se registra por las mismas funciones con auditoría que usa el resto.
-- Se puede ejecutar más de una vez.

begin;

-- 1) Funciones: solo se amplía la lista de roles autorizados ------------------
do $$
declare
  v_name text;
  v_oid oid;
  v_def text;
  v_new text := $lista$array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']$lista$;
begin
  foreach v_name in array array[
    'register_student_enrollment',
    'save_enrollment_commitments',
    'set_enrollment_signature',
    'set_enrollment_school_meals',
    'set_enrollment_pie_status',
    'pie_background',
    'promotion_pending_students'
  ] loop
    select p.oid into strict v_oid from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = v_name;
    v_def := pg_get_functiondef(v_oid);
    if position(v_new in v_def) > 0 then
      continue; -- ya actualizada
    end if;
    v_def := regexp_replace(
      v_def,
      $patron$array\['director','utp','superadmin','inspectoria_general','administrativo'(,'pie')?\]$patron$,
      v_new, 'g');
    if position(v_new in v_def) = 0 then
      raise exception 'No se encontró la lista de roles en la función %', v_name;
    end if;
    execute v_def;
  end loop;
end;
$$;

-- 2) Lectura de lo que necesitan las pantallas de matrícula y la agenda -------
alter policy "enrollments_select_scope" on public.enrollments
  using (
    public.is_academic_management()
    or public.has_any_role(array['administrativo','inspectoria_general','convivencia','pie'])
    or public.teaches_course(course_id)
  );

alter policy "pickup_authorizations_select_scope" on public.student_pickup_authorizations
  using (public.has_any_role(array['director','utp','administrativo','convivencia','inspectoria_general','superadmin','pie']));

drop policy if exists "pickup_restrictions_select_pie" on public.student_pickup_restrictions;
create policy "pickup_restrictions_select_pie" on public.student_pickup_restrictions
  for select to authenticated using (public.has_role('pie'));

alter policy "student_authorizations_select_scope" on public.student_authorizations
  using (public.has_any_role(array['director','utp','administrativo','convivencia','inspectoria_general','superadmin','pie']));

alter policy "enrollment_documents_select_scope" on public.student_enrollment_documents
  using (public.has_any_role(array['director','utp','administrativo','convivencia','inspectoria_general','superadmin','pie']));

alter policy "year_end_results_select_reports" on public.year_end_results
  using (public.has_any_role(array['director','utp','superadmin','administrativo','convivencia','pie']));

-- 3) Pre-matrícula: ver los enlaces y revisar las solicitudes. Crear o cerrar
--    el enlace sigue igual que antes.
alter policy "prematricula_campaigns_select_staff" on public.prematricula_campaigns
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

alter policy "prematricula_requests_staff" on public.prematricula_requests
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']))
  with check (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

-- 4) Documentación y firmas, situación PIE y alimentación ---------------------
alter policy "enrollment_commitments_select" on public.enrollment_commitments
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

alter policy "commitment_history_select" on public.enrollment_commitment_history
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

alter policy "enrollment_files_select" on public.enrollment_files
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

alter policy "enrollment_files_insert" on public.enrollment_files
  with check (
    created_by = auth.uid()
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie'])
  );

alter policy "enrollment_signatures_select" on public.enrollment_signatures
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

alter policy "enrollment_pie_status_select" on public.enrollment_pie_status
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

alter policy "enrollment_school_meals_select" on public.enrollment_school_meals
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']));

alter policy "archivos_internos_matricula_select" on storage.objects
  using (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'matricula'
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie'])
  );

alter policy "archivos_internos_matricula_insert" on storage.objects
  with check (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'matricula'
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie'])
  );

notify pgrst, 'reload schema';

commit;

-- Verificación: quiénes reciben el permiso. Revise que sean las personas correctas.
select r.code as rol, p.full_name as persona
from public.user_roles ur
join public.roles r on r.id = ur.role_id
join public.profiles p on p.id = ur.user_id
where r.code in ('convivencia', 'pie')
order by 1, 2;
