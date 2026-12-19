-- =============================================================================
-- Retiro de estudiantes: Constancia de retiro y Certificado de traslado
-- =============================================================================
-- Al registrar un retiro se emiten automáticamente dos documentos con folio,
-- código de verificación y QR (igual que los certificados existentes):
--   * Constancia de retiro      (cert_type 'constancia_retiro',    folio PVO-CR-año-n)
--   * Certificado de traslado   (cert_type 'certificado_traslado', folio PVO-CT-año-n)
--
-- 1) student_withdrawals: el REGISTRO DE RETIRO. Una fila por cada retiro (si
--    el estudiante se reincorpora y vuelve a retirarse, es otra fila). Guarda
--    la fecha efectiva, el establecimiento de destino (opcional) y una copia
--    de los datos que van en los documentos (nombre, RUN, curso, año), para
--    que los documentos no cambien si después se edita la ficha.
-- 2) certificates.withdrawal_id: cada documento queda vinculado a su retiro.
--    Índice único (withdrawal_id, cert_type): un reintento nunca duplica.
--    certificates.storage_path: el PDF archivado en archivos-internos.
-- 3) withdraw_student(): ahora recibe la fecha efectiva y el destino, crea el
--    registro de retiro y emite los documentos. La emisión va en un bloque
--    aparte: si falla, el retiro queda registrado igual y los documentos se
--    emiten después con issue_withdrawal_documents(), sin repetir el retiro
--    ni tocar la matrícula.
-- 4) Permisos: registrar el retiro, los mismos roles de siempre. Ver y
--    descargar los documentos, los mismos que ven certificados (director,
--    UTP, administrativo, superadmin) más Inspectoría General, que hace el
--    retiro (igual que con el Certificado de Matrícula, 0074).
-- 5) Inspectoría General puede leer la firma y el timbre del Director, que
--    van en los documentos que emite.
--
-- Ejecutar después de 0001-0077. No borra ni cambia datos existentes.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Registro de retiro
-- ---------------------------------------------------------------------------
create table if not exists public.student_withdrawals (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  enrollment_id uuid references public.enrollments(id) on delete set null,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  course_id uuid references public.courses(id) on delete set null,
  effective_date date not null,
  destination_school text,
  reason text,
  -- Copia de los datos que van en los documentos (no cambian si se edita la ficha).
  student_name text not null,
  student_run text not null,
  course_label text not null,
  school_year int not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_student_withdrawals_student on public.student_withdrawals (student_id, created_at desc);
create index if not exists idx_student_withdrawals_created on public.student_withdrawals (created_at desc);

alter table public.student_withdrawals enable row level security;

drop policy if exists "student_withdrawals_select" on public.student_withdrawals;
create policy "student_withdrawals_select" on public.student_withdrawals
  for select to authenticated
  using (public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general']));
-- Sin políticas de escritura: solo se crea a través de withdraw_student().
grant select on public.student_withdrawals to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Certificados: tipos nuevos, vínculo al retiro y PDF archivado
-- ---------------------------------------------------------------------------
do $$
declare
  v_name text;
begin
  for v_name in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.certificates'::regclass and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%cert_type%'
  loop
    execute format('alter table public.certificates drop constraint %I', v_name);
  end loop;
end;
$$;

alter table public.certificates
  add constraint certificates_cert_type_check
  check (cert_type in ('alumno_regular', 'informe_semestral', 'informe_anual', 'cierre_anio',
                       'certificado_matricula', 'constancia_retiro', 'certificado_traslado'));

alter table public.certificates
  add column if not exists withdrawal_id uuid references public.student_withdrawals(id) on delete restrict,
  add column if not exists storage_path text;

create unique index if not exists certificates_withdrawal_type_unique
  on public.certificates (withdrawal_id, cert_type) where withdrawal_id is not null;

-- Un documento emitido no cambia: su retiro y su PDF archivado quedan fijos.
create or replace function public._certificates_lock_withdrawal_fields()
returns trigger language plpgsql as $$
begin
  if old.withdrawal_id is distinct from new.withdrawal_id then
    raise exception 'No se puede cambiar el retiro de un documento emitido';
  end if;
  if old.storage_path is not null and old.storage_path is distinct from new.storage_path then
    raise exception 'No se puede reemplazar el PDF de un documento emitido';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_certificates_lock_withdrawal_fields on public.certificates;
create trigger trg_certificates_lock_withdrawal_fields before update on public.certificates
  for each row execute function public._certificates_lock_withdrawal_fields();

create or replace function public.next_certificate_folio(p_cert_type text, p_year int)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_number int;
  v_prefix text := 'PVO';
  v_type_code text;
begin
  v_type_code := case p_cert_type
    when 'alumno_regular' then 'AR'
    when 'informe_semestral' then 'IS'
    when 'informe_anual' then 'IA'
    when 'cierre_anio' then 'CA'
    when 'matricula' then 'MA'
    when 'certificado_matricula' then 'CM'
    when 'constancia_retiro' then 'CR'
    when 'certificado_traslado' then 'CT'
    else upper(left(regexp_replace(p_cert_type, '[^a-zA-Z]', '', 'g') || 'XX', 2))
  end;

  insert into public.certificate_sequences (cert_type, year, last_number)
  values (p_cert_type, p_year, 1)
  on conflict (cert_type, year)
  do update set last_number = public.certificate_sequences.last_number + 1
  returning last_number into v_number;

  return v_prefix || '-' || v_type_code || '-' || p_year::text || '-' || lpad(v_number::text, 6, '0');
end;
$$;

-- Inspectoría General ve los documentos de retiro (además del Certificado de Matrícula, 0074).
drop policy if exists "certificates_select_retiro_inspectoria" on public.certificates;
create policy "certificates_select_retiro_inspectoria" on public.certificates
  for select to authenticated
  using (public.has_role('inspectoria_general') and cert_type in ('constancia_retiro', 'certificado_traslado'));

-- ---------------------------------------------------------------------------
-- 3a) Emisión (interna, idempotente): crea los documentos que falten de un retiro
-- ---------------------------------------------------------------------------
create or replace function public._issue_withdrawal_certificates(p_withdrawal_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.student_withdrawals%rowtype;
  v_type text;
  v_folio text;
  v_created int := 0;
begin
  select * into w from public.student_withdrawals where id = p_withdrawal_id;
  if w.id is null then
    raise exception 'Retiro no encontrado';
  end if;

  foreach v_type in array array['constancia_retiro', 'certificado_traslado'] loop
    if exists (select 1 from public.certificates where withdrawal_id = w.id and cert_type = v_type) then
      continue;
    end if;
    v_folio := public.next_certificate_folio(v_type, w.school_year);
    begin
      insert into public.certificates (folio, cert_type, student_id, academic_year_id, issued_by, withdrawal_id, payload)
      values (
        v_folio, v_type, w.student_id, w.academic_year_id, coalesce(auth.uid(), w.created_by), w.id,
        jsonb_build_object(
          'studentName', w.student_name,
          'studentRun', w.student_run,
          'courseLabel', w.course_label,
          'year', w.school_year,
          'effectiveDate', w.effective_date,
          'destinationSchool', case when v_type = 'certificado_traslado' then w.destination_school end
        )
      );
      v_created := v_created + 1;
      perform public.log_audit('emitir_certificado', 'certificados', 'certificates', w.id::text,
        jsonb_build_object('folio', v_folio, 'cert_type', v_type, 'student_id', w.student_id, 'withdrawal_id', w.id));
    exception when unique_violation then
      null; -- otro reintento simultáneo ya lo emitió
    end;
  end loop;

  return v_created;
end;
$$;
revoke execute on function public._issue_withdrawal_certificates(uuid) from public;

-- Documentos de un retiro, con lo necesario para generar su PDF (lo usa el
-- servidor justo después de registrar el retiro o de reintentar la emisión).
create or replace function public._withdrawal_certificates_json(p_withdrawal_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'cert_type', c.cert_type, 'folio', c.folio, 'issued_at', c.issued_at,
    'verification_code', c.verification_code, 'payload', c.payload, 'storage_path', c.storage_path,
    'withdrawal_id', c.withdrawal_id
  ) order by c.cert_type desc), '[]'::jsonb)
  from public.certificates c where c.withdrawal_id = p_withdrawal_id;
$$;
revoke execute on function public._withdrawal_certificates_json(uuid) from public;

-- ---------------------------------------------------------------------------
-- 3b) Registrar el retiro (reemplaza la versión de 0020)
-- ---------------------------------------------------------------------------
drop function if exists public.withdraw_student(uuid, uuid, text);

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
  if not public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia']) then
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

-- ---------------------------------------------------------------------------
-- 3c) Reintentar la emisión de un retiro ya registrado (no toca la matrícula)
-- ---------------------------------------------------------------------------
create or replace function public.issue_withdrawal_documents(p_withdrawal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia']) then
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

-- ---------------------------------------------------------------------------
-- 3d) Registrar el PDF archivado de un documento de retiro (una sola vez)
-- ---------------------------------------------------------------------------
create or replace function public.set_withdrawal_certificate_pdf(p_certificate_id uuid, p_storage_path text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text;
begin
  if not public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia']) then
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

-- ---------------------------------------------------------------------------
-- 4) Storage: archivos-internos/certificados/retiros/{withdrawal_id}/...
--    Leer: quienes ven los documentos. Subir: quienes registran retiros (la
--    generación automática corre con la sesión de quien retira). Sin borrar
--    ni reemplazar: un documento emitido no se modifica.
-- ---------------------------------------------------------------------------
drop policy if exists "archivos_internos_certificados_retiros_select" on storage.objects;
create policy "archivos_internos_certificados_retiros_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'certificados'
    and (storage.foldername(name))[2] = 'retiros'
    and public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general'])
  );

drop policy if exists "archivos_internos_certificados_retiros_insert" on storage.objects;
create policy "archivos_internos_certificados_retiros_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'certificados'
    and (storage.foldername(name))[2] = 'retiros'
    and public.has_any_role(array['director','utp','administrativo','superadmin','inspectoria_general','convivencia'])
  );

-- ---------------------------------------------------------------------------
-- 5) Firma y timbre del Director: Inspectoría General puede LEERLOS (no
--    cambiarlos), porque emite documentos que los llevan (Certificado de
--    Matrícula, 0074, y ahora los de retiro). Sin esto sus documentos salían
--    sin firma. Se agregan políticas nuevas; las existentes no cambian.
-- ---------------------------------------------------------------------------
drop policy if exists "institutional_signatures_select_inspectoria" on public.institutional_signatures;
create policy "institutional_signatures_select_inspectoria" on public.institutional_signatures
  for select to authenticated
  using (public.has_role('inspectoria_general'));

drop policy if exists "archivos_internos_firmas_select_inspectoria" on storage.objects;
create policy "archivos_internos_firmas_select_inspectoria" on storage.objects for select to authenticated
  using (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'firmas'
    and public.has_role('inspectoria_general')
  );

-- ---------------------------------------------------------------------------
-- 6) Inspectoría General también emite el Certificado de Alumno Regular, con
--    la firma y el timbre del Director (sección 5). Igual que en 0074 para el
--    de matrícula: solo puede insertar y ver ese tipo; no anula ni modifica.
-- ---------------------------------------------------------------------------
drop policy if exists "certificates_insert_alumno_regular_inspectoria" on public.certificates;
create policy "certificates_insert_alumno_regular_inspectoria" on public.certificates
  for insert to authenticated
  with check (public.has_role('inspectoria_general') and cert_type = 'alumno_regular');

drop policy if exists "certificates_select_alumno_regular_inspectoria" on public.certificates;
create policy "certificates_select_alumno_regular_inspectoria" on public.certificates
  for select to authenticated
  using (public.has_role('inspectoria_general') and cert_type = 'alumno_regular');
