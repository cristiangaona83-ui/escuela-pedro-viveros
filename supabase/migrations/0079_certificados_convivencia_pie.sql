-- =============================================================================
-- 0079 · Certificados y documentos de retiro también para Convivencia Escolar
--        y Coordinación PIE (UTP ya los tenía)
-- =============================================================================
-- Convivencia ('convivencia') y PIE ('pie') pueden:
--   * Emitir el Certificado de Alumno Regular y el Certificado de Matrícula.
--   * Registrar retiros (PIE se suma; Convivencia ya podía) y ver, descargar y
--     emitir los pendientes de la Constancia de retiro y el Certificado de
--     traslado.
--   * LEER la firma y el timbre del Director para que sus documentos salgan
--     firmados (no pueden cambiarlos).
-- Solo agrega permisos; no borra ni cambia datos. Ejecutar después de 0078.
-- Se puede ejecutar más de una vez.
-- =============================================================================

-- 1) Certificados: insertar y ver esos tipos (sin anular ni modificar)
drop policy if exists "certificates_insert_convivencia_pie" on public.certificates;
create policy "certificates_insert_convivencia_pie" on public.certificates
  for insert to authenticated
  with check (
    public.has_any_role(array['convivencia','pie'])
    and cert_type in ('alumno_regular', 'certificado_matricula')
  );

drop policy if exists "certificates_select_convivencia_pie" on public.certificates;
create policy "certificates_select_convivencia_pie" on public.certificates
  for select to authenticated
  using (
    public.has_any_role(array['convivencia','pie'])
    and cert_type in ('alumno_regular', 'certificado_matricula', 'constancia_retiro', 'certificado_traslado')
  );

-- 2) Registros de retiro
drop policy if exists "student_withdrawals_select" on public.student_withdrawals;
create policy "student_withdrawals_select" on public.student_withdrawals
  for select to authenticated
  using (public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia','pie']));

-- 3) PDF archivados de retiros
drop policy if exists "archivos_internos_certificados_retiros_select" on storage.objects;
create policy "archivos_internos_certificados_retiros_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'certificados'
    and (storage.foldername(name))[2] = 'retiros'
    and public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia','pie'])
  );

drop policy if exists "archivos_internos_certificados_retiros_insert" on storage.objects;
create policy "archivos_internos_certificados_retiros_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'certificados'
    and (storage.foldername(name))[2] = 'retiros'
    and public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia','pie'])
  );

-- 4) Firma y timbre del Director: solo lectura
drop policy if exists "institutional_signatures_select_convivencia_pie" on public.institutional_signatures;
create policy "institutional_signatures_select_convivencia_pie" on public.institutional_signatures
  for select to authenticated
  using (public.has_any_role(array['convivencia','pie']));

drop policy if exists "archivos_internos_firmas_select_convivencia_pie" on storage.objects;
create policy "archivos_internos_firmas_select_convivencia_pie" on storage.objects for select to authenticated
  using (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'firmas'
    and public.has_any_role(array['convivencia','pie'])
  );

-- 5) Registrar retiros y emitir pendientes: se suma 'pie' (mismo código de 0078)
create or replace function public.withdraw_student(
  p_student_id uuid,
  p_academic_year_id uuid,
  p_reason text default null,
  p_effective_date date default null,
  p_destination_school text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date := coalesce(p_effective_date, current_date);
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_destination text := nullif(trim(coalesce(p_destination_school, '')), '');
  v_student record;
  v_enr record;
  v_withdrawal_id uuid;
  v_issue_error text;
begin
  if not public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia','pie']) then
    raise exception 'No autorizado';
  end if;

  select id, first_names, last_names, run into v_student from public.students where id = p_student_id;
  if v_student.id is null then
    raise exception 'Estudiante no encontrado';
  end if;

  select e.id, e.course_id, e.enrolled_at, c.level, c.letter, y.year
    into v_enr
  from public.enrollments e
  join public.academic_years y on y.id = e.academic_year_id
  left join public.courses c on c.id = e.course_id
  where e.student_id = p_student_id and e.academic_year_id = p_academic_year_id and e.status = 'activa'
  for update of e;
  if v_enr.id is null then
    raise exception 'El estudiante no tiene matrícula vigente en ese año';
  end if;

  if v_date > current_date then
    raise exception 'La fecha de retiro no puede ser posterior a hoy';
  end if;
  if v_enr.enrolled_at is not null and v_date < v_enr.enrolled_at then
    raise exception 'La fecha de retiro no puede ser anterior a la fecha de matrícula (%)', to_char(v_enr.enrolled_at, 'DD-MM-YYYY');
  end if;

  update public.students set status = 'retirado', active = false where id = p_student_id;

  update public.enrollments
     set status = 'retirada', withdrawal_reason = v_reason, withdrawn_at = v_date
   where id = v_enr.id;

  insert into public.student_withdrawals (
    student_id, enrollment_id, academic_year_id, course_id, effective_date, destination_school, reason,
    student_name, student_run, course_label, school_year, created_by
  ) values (
    p_student_id, v_enr.id, p_academic_year_id, v_enr.course_id, v_date, v_destination, v_reason,
    trim(coalesce(v_student.first_names, '') || ' ' || coalesce(v_student.last_names, '')),
    v_student.run,
    coalesce(nullif(trim(coalesce(v_enr.level, '') || ' ' || coalesce(v_enr.letter, '')), ''), '—'),
    v_enr.year,
    auth.uid()
  ) returning id into v_withdrawal_id;

  perform public.log_audit('withdraw_student', 'estudiantes', 'students', p_student_id::text,
    jsonb_build_object('academic_year_id', p_academic_year_id, 'reason', v_reason, 'effective_date', v_date,
                       'destination_school', v_destination, 'withdrawal_id', v_withdrawal_id));

  -- Emisión automática en un bloque aparte: si falla, solo se deshace la emisión,
  -- el retiro queda registrado y los documentos quedan pendientes.
  begin
    perform public._issue_withdrawal_certificates(v_withdrawal_id);
  exception when others then
    v_issue_error := sqlerrm;
  end;

  return jsonb_build_object(
    'withdrawal_id', v_withdrawal_id,
    'issue_error', v_issue_error,
    'certificates', public._withdrawal_certificates_json(v_withdrawal_id)
  );
end;
$$;

revoke execute on function public.withdraw_student(uuid, uuid, text, date, text) from public;
grant execute on function public.withdraw_student(uuid, uuid, text, date, text) to authenticated;

create or replace function public.issue_withdrawal_documents(p_withdrawal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia','pie']) then
    raise exception 'No autorizado';
  end if;

  perform public._issue_withdrawal_certificates(p_withdrawal_id);

  return jsonb_build_object(
    'withdrawal_id', p_withdrawal_id,
    'certificates', public._withdrawal_certificates_json(p_withdrawal_id)
  );
end;
$$;
revoke execute on function public.issue_withdrawal_documents(uuid) from public;
grant execute on function public.issue_withdrawal_documents(uuid) to authenticated;

create or replace function public.set_withdrawal_certificate_pdf(p_certificate_id uuid, p_storage_path text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text;
begin
  if not public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia','pie']) then
    raise exception 'No autorizado';
  end if;
  if p_storage_path is null or p_storage_path not like 'certificados/retiros/%' then
    raise exception 'Ruta de archivo no válida';
  end if;

  update public.certificates set storage_path = p_storage_path
  where id = p_certificate_id
    and withdrawal_id is not null
    and cert_type in ('constancia_retiro', 'certificado_traslado')
    and storage_path is null;

  select storage_path into v_path from public.certificates where id = p_certificate_id;
  return v_path;
end;
$$;
revoke execute on function public.set_withdrawal_certificate_pdf(uuid, text) from public;
grant execute on function public.set_withdrawal_certificate_pdf(uuid, text) to authenticated;
