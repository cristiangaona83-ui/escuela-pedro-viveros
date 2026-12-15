-- =============================================================================
-- Matrícula: eliminar una matrícula registrada por error
-- =============================================================================
-- Hasta ahora solo se podía "retirar" a un estudiante, lo que deja su matrícula
-- y su ficha en la plataforma. Esta función borra una matrícula ingresada por
-- error (curso equivocado, estudiante duplicado, datos de otra persona, etc.).
--
--   * Borra la matrícula del año y sus datos propios (documentación, firmas,
--     situación PIE, alimentación escolar): ya se borraban en cascada.
--   * Si el estudiante NO tiene otra matrícula ni historial en la escuela
--     (notas, asistencia, certificados, convivencia, seguro escolar, PIE,
--     informes), borra también su ficha (fue creada por esta matrícula) y los
--     apoderados que solo estaban vinculados a él.
--   * Si el estudiante tiene historial (por ejemplo, continuidad desde el año
--     anterior), se conserva su ficha y solo se borra la matrícula de este año.
--   * Si ya tiene asistencia o notas registradas en el curso de esa matrícula,
--     NO se elimina: en ese caso corresponde registrar el retiro.
--   * Si venía de una pre-matrícula, la solicitud vuelve a "pendiente".
--   * Queda registro en la bitácora (auditoría).
--
-- Ejecutar después de 0001-0072. Solo borra lo que se pide eliminar.
-- =============================================================================

create or replace function public.delete_enrollment_by_error(p_enrollment_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enr record;
  v_student record;
  v_guardian_ids uuid[];
  v_gid uuid;
  v_has_history boolean;
  v_student_deleted boolean := false;
begin
  if not public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']) then
    raise exception 'No autorizado';
  end if;

  select e.id, e.student_id, e.course_id, e.academic_year_id, e.enrollment_number
    into v_enr
  from public.enrollments e
  where e.id = p_enrollment_id
  for update;
  if v_enr.id is null then
    raise exception 'La matrícula no existe o ya fue eliminada';
  end if;

  select id, run, first_names, last_names into v_student from public.students where id = v_enr.student_id;

  -- Si ya hubo clases con este estudiante en el curso, no es un error de digitación: es un retiro.
  if exists (select 1 from public.attendance a where a.student_id = v_enr.student_id and a.course_id = v_enr.course_id)
     or exists (
       select 1 from public.grades g
       join public.evaluations ev on ev.id = g.evaluation_id
       where g.student_id = v_enr.student_id and ev.course_id = v_enr.course_id
     ) then
    raise exception 'El estudiante ya tiene asistencia o notas en este curso. En vez de eliminar la matrícula, registra su retiro.';
  end if;

  -- La pre-matrícula que originó esta matrícula vuelve a quedar por revisar.
  update public.prematricula_requests set status = 'pendiente', enrollment_id = null
  where enrollment_id = v_enr.id;

  delete from public.enrollments where id = v_enr.id;

  -- ¿El estudiante existía antes de esta matrícula (otra matrícula o historial)?
  v_has_history :=
       exists (select 1 from public.enrollments where student_id = v_enr.student_id)
    or exists (select 1 from public.attendance where student_id = v_enr.student_id)
    or exists (select 1 from public.grades where student_id = v_enr.student_id)
    or exists (select 1 from public.certificates where student_id = v_enr.student_id)
    or exists (select 1 from public.pie_records where student_id = v_enr.student_id)
    or exists (select 1 from public.student_support where student_id = v_enr.student_id)
    or exists (select 1 from public.convivencia_situation_students where student_id = v_enr.student_id)
    or exists (select 1 from public.convivencia_case_students where student_id = v_enr.student_id)
    or exists (select 1 from public.seguro_escolar_declarations where student_id = v_enr.student_id)
    or exists (select 1 from public.promotion_cases where student_id = v_enr.student_id)
    or exists (select 1 from public.year_end_results where student_id = v_enr.student_id)
    or exists (select 1 from public.personality_reports where student_id = v_enr.student_id)
    or exists (select 1 from public.early_personality_reports where student_id = v_enr.student_id)
    or exists (select 1 from public.parvularia_evaluations where student_id = v_enr.student_id);

  if not v_has_history then
    select coalesce(array_agg(guardian_id), '{}') into v_guardian_ids
    from public.student_guardians where student_id = v_enr.student_id;

    delete from public.students where id = v_enr.student_id;
    v_student_deleted := true;

    -- Apoderados que quedaron sin ningún estudiante (los compartidos con hermanos se conservan).
    foreach v_gid in array v_guardian_ids loop
      if not exists (select 1 from public.student_guardians where guardian_id = v_gid)
         and not exists (select 1 from public.students where guardian_id = v_gid) then
        begin
          delete from public.guardians where id = v_gid;
        exception when foreign_key_violation then
          null; -- está referenciado en otro módulo (p. ej. convivencia): se conserva
        end;
      end if;
    end loop;
  end if;

  perform public.log_audit('delete_enrollment_by_error', 'matricula', 'enrollments', v_enr.id::text,
    jsonb_build_object(
      'student_id', v_enr.student_id,
      'student_run', v_student.run,
      'student_name', trim(coalesce(v_student.first_names, '') || ' ' || coalesce(v_student.last_names, '')),
      'course_id', v_enr.course_id,
      'academic_year_id', v_enr.academic_year_id,
      'enrollment_number', v_enr.enrollment_number,
      'student_deleted', v_student_deleted,
      'reason', nullif(trim(coalesce(p_reason, '')), '')
    ));

  return jsonb_build_object('student_deleted', v_student_deleted);
end;
$$;

revoke execute on function public.delete_enrollment_by_error(uuid, text) from public;
grant execute on function public.delete_enrollment_by_error(uuid, text) to authenticated;
