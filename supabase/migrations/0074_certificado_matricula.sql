-- =============================================================================
-- Certificado de Matrícula
-- =============================================================================
-- Nuevo tipo de certificado: 'certificado_matricula'. Acredita que el
-- estudiante tiene matrícula vigente en el establecimiento para un año escolar
-- (p. ej. 2027), con su curso y su número de matrícula. Usa el mismo folio,
-- código de verificación y QR que el resto de los certificados.
--
--   1) Se agrega el tipo a la restricción de certificates.cert_type.
--   2) Su folio tiene código propio: PVO-CM-<año>-<número> (secuencia aparte,
--      no se mezcla con los folios de matrícula 'MA').
--   3) Inspectoría General, que hace la matrícula, puede emitir y ver SOLO
--      este tipo de certificado. Los demás roles no cambian.
--
-- Ejecutar después de 0001-0073. No borra ni cambia datos existentes.
-- =============================================================================

-- 1) Tipo de certificado permitido
do $$
declare
  v_name text;
begin
  for v_name in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.certificates'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%cert_type%'
  loop
    execute format('alter table public.certificates drop constraint %I', v_name);
  end loop;
end;
$$;

alter table public.certificates
  add constraint certificates_cert_type_check
  check (cert_type in ('alumno_regular', 'informe_semestral', 'informe_anual', 'cierre_anio', 'certificado_matricula'));

-- 2) Folio con código propio (CM)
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

-- 3) Inspectoría General: emitir y ver certificados de matrícula
drop policy if exists "certificates_insert_matricula_inspectoria" on public.certificates;
create policy "certificates_insert_matricula_inspectoria" on public.certificates
  for insert to authenticated
  with check (public.has_role('inspectoria_general') and cert_type = 'certificado_matricula');

drop policy if exists "certificates_select_matricula_inspectoria" on public.certificates;
create policy "certificates_select_matricula_inspectoria" on public.certificates
  for select to authenticated
  using (public.has_role('inspectoria_general') and cert_type = 'certificado_matricula');
