-- 0064 · Documentación de matrícula: compromisos, autorizaciones, firmas y versiones
--
-- Solo AGREGA tablas, funciones y permisos nuevos. No borra ni modifica
-- estudiantes, matrículas, pre-matrículas, notas, asistencia ni cursos.
-- Se puede ejecutar más de una vez.

begin;

-- 1) Decisiones del apoderado/a, una fila por matrícula (y por tanto por año) ---
-- NULL = pendiente de respuesta. Nunca se marca nada por defecto.
create table if not exists public.enrollment_commitments (
  enrollment_id uuid primary key references public.enrollments(id) on delete cascade,
  signer text not null default 'titular' check (signer in ('titular', 'suplente')),
  signature_date date,
  regulation_delivery text check (regulation_delivery in ('impresa', 'digital', 'pendiente')),
  regulation_delivered_on date,
  image_internal text check (image_internal in ('autorizo', 'no_autorizo')),
  image_public text check (image_public in ('autorizo', 'no_autorizo')),
  religion text check (religion in ('opta', 'no_opta', 'no_aplica')),
  religion_creed text,
  outings text check (outings in ('autorizo', 'no_autorizo')),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Historial de cambios y revocaciones: solo se agrega, nunca se edita.
create table if not exists public.enrollment_commitment_history (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  snapshot jsonb not null,
  note text,
  changed_by uuid references public.profiles(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists idx_commitment_history_enrollment
  on public.enrollment_commitment_history (enrollment_id, changed_at desc);

-- 2) Archivos de la matrícula: versiones emitidas y documentos escaneados -------
create table if not exists public.enrollment_files (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  doc_type text not null check (doc_type in ('ficha', 'compromisos', 'identificacion', 'complementarios')),
  source text not null check (source in ('generado', 'escaneado')),
  storage_path text not null unique,
  content_hash text,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (source = 'escaneado' or (doc_type in ('ficha', 'compromisos') and content_hash is not null))
);
create index if not exists idx_enrollment_files_enrollment on public.enrollment_files (enrollment_id, created_at desc);
-- Reimprimir sin cambios no crea una versión nueva.
create unique index if not exists uq_enrollment_files_version
  on public.enrollment_files (enrollment_id, doc_type, content_hash) where source = 'generado';

-- 3) Firma y archivo físico de los dos documentos que firma el apoderado/a -----
create table if not exists public.enrollment_signatures (
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  doc_type text not null check (doc_type in ('ficha', 'compromisos')),
  signed_at timestamptz,
  signed_by uuid references public.profiles(id) on delete set null,
  signed_file_id uuid references public.enrollment_files(id) on delete set null,
  archived_at timestamptz,
  archived_by uuid references public.profiles(id) on delete set null,
  primary key (enrollment_id, doc_type)
);

-- 4) Permisos: antecedentes reservados (incluye preferencia religiosa) ----------
alter table public.enrollment_commitments enable row level security;
alter table public.enrollment_commitment_history enable row level security;
alter table public.enrollment_files enable row level security;
alter table public.enrollment_signatures enable row level security;

revoke all on public.enrollment_commitments, public.enrollment_commitment_history,
  public.enrollment_files, public.enrollment_signatures from anon, authenticated;
grant select on public.enrollment_commitments, public.enrollment_commitment_history,
  public.enrollment_files, public.enrollment_signatures to authenticated;
grant insert on public.enrollment_files to authenticated;

drop policy if exists "enrollment_commitments_select" on public.enrollment_commitments;
create policy "enrollment_commitments_select" on public.enrollment_commitments
  for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']));

drop policy if exists "commitment_history_select" on public.enrollment_commitment_history;
create policy "commitment_history_select" on public.enrollment_commitment_history
  for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']));

drop policy if exists "enrollment_files_select" on public.enrollment_files;
create policy "enrollment_files_select" on public.enrollment_files
  for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']));

drop policy if exists "enrollment_files_insert" on public.enrollment_files;
create policy "enrollment_files_insert" on public.enrollment_files
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo'])
  );

drop policy if exists "enrollment_signatures_select" on public.enrollment_signatures;
create policy "enrollment_signatures_select" on public.enrollment_signatures
  for select to authenticated
  using (public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']));

-- Almacenamiento privado: se puede leer y agregar; nunca sobrescribir ni borrar.
drop policy if exists "archivos_internos_matricula_select" on storage.objects;
create policy "archivos_internos_matricula_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'matricula'
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo'])
  );

drop policy if exists "archivos_internos_matricula_insert" on storage.objects;
create policy "archivos_internos_matricula_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'archivos-internos'
    and (storage.foldername(name))[1] = 'matricula'
    and public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo'])
  );

-- 5) Registrar decisiones (única vía de escritura: así el historial es completo)
create or replace function public.save_enrollment_commitments(p_enrollment_id uuid, p jsonb, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/Santiago')::date;
  v_old public.enrollment_commitments%rowtype;
  v_new public.enrollment_commitments%rowtype;
begin
  if not public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']) then
    raise exception 'No autorizado';
  end if;
  if not exists (select 1 from public.enrollments where id = p_enrollment_id) then
    raise exception 'Matrícula no encontrada';
  end if;

  select * into v_old from public.enrollment_commitments where enrollment_id = p_enrollment_id;

  v_new.enrollment_id := p_enrollment_id;
  v_new.signer := coalesce(nullif(p->>'signer', ''), 'titular');
  v_new.signature_date := nullif(p->>'signature_date', '')::date;
  v_new.regulation_delivery := nullif(p->>'regulation_delivery', '');
  v_new.regulation_delivered_on := case
    when v_new.regulation_delivery in ('impresa', 'digital') then
      case when v_old.regulation_delivery = v_new.regulation_delivery
           then coalesce(v_old.regulation_delivered_on, v_today)
           else v_today end
  end;
  v_new.image_internal := nullif(p->>'image_internal', '');
  v_new.image_public := nullif(p->>'image_public', '');
  v_new.religion := nullif(p->>'religion', '');
  v_new.religion_creed := case when v_new.religion = 'opta' then nullif(left(trim(coalesce(p->>'religion_creed', '')), 80), '') end;
  v_new.outings := nullif(p->>'outings', '');
  v_new.updated_by := auth.uid();
  v_new.updated_at := now();

  -- Sin cambios: no se agrega historial.
  if v_old.enrollment_id is not null
     and (to_jsonb(v_old) - 'updated_by' - 'updated_at') = (to_jsonb(v_new) - 'updated_by' - 'updated_at') then
    return;
  end if;

  insert into public.enrollment_commitments
  values (v_new.*)
  on conflict (enrollment_id) do update set
    signer = excluded.signer,
    signature_date = excluded.signature_date,
    regulation_delivery = excluded.regulation_delivery,
    regulation_delivered_on = excluded.regulation_delivered_on,
    image_internal = excluded.image_internal,
    image_public = excluded.image_public,
    religion = excluded.religion,
    religion_creed = excluded.religion_creed,
    outings = excluded.outings,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at;

  insert into public.enrollment_commitment_history (enrollment_id, snapshot, note, changed_by)
  values (p_enrollment_id, to_jsonb(v_new) - 'enrollment_id' - 'updated_by' - 'updated_at',
          nullif(trim(coalesce(p_note, '')), ''), auth.uid());

  -- El registro general no guarda las respuestas, solo que hubo un cambio.
  perform public.log_audit('registrar_compromisos', 'matricula', 'enrollments', p_enrollment_id::text);
end;
$$;

revoke execute on function public.save_enrollment_commitments(uuid, jsonb, text) from public, anon;
grant execute on function public.save_enrollment_commitments(uuid, jsonb, text) to authenticated;

-- 6) Registrar firma y archivo físico ------------------------------------------
create or replace function public.set_enrollment_signature(p_enrollment_id uuid, p_doc_type text, p_step text, p_done boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_file uuid;
begin
  if not public.has_any_role(array['director','utp','superadmin','inspectoria_general','administrativo']) then
    raise exception 'No autorizado';
  end if;
  if p_doc_type not in ('ficha', 'compromisos') or p_step not in ('firmado', 'archivado') then
    raise exception 'Datos inválidos';
  end if;
  if not exists (select 1 from public.enrollments where id = p_enrollment_id) then
    raise exception 'Matrícula no encontrada';
  end if;

  insert into public.enrollment_signatures (enrollment_id, doc_type)
  values (p_enrollment_id, p_doc_type)
  on conflict (enrollment_id, doc_type) do nothing;

  if p_step = 'firmado' and p_done then
    -- Queda asociada la última versión emitida: es la que se firmó.
    select id into v_file from public.enrollment_files
    where enrollment_id = p_enrollment_id and doc_type = p_doc_type and source = 'generado'
    order by created_at desc limit 1;
    update public.enrollment_signatures set signed_at = now(), signed_by = auth.uid(), signed_file_id = v_file
    where enrollment_id = p_enrollment_id and doc_type = p_doc_type;
  elsif p_step = 'firmado' then
    update public.enrollment_signatures
    set signed_at = null, signed_by = null, signed_file_id = null, archived_at = null, archived_by = null
    where enrollment_id = p_enrollment_id and doc_type = p_doc_type;
  elsif p_done then
    update public.enrollment_signatures set archived_at = now(), archived_by = auth.uid()
    where enrollment_id = p_enrollment_id and doc_type = p_doc_type and signed_at is not null;
    if not found then
      raise exception 'Registre primero la firma del documento';
    end if;
  else
    update public.enrollment_signatures set archived_at = null, archived_by = null
    where enrollment_id = p_enrollment_id and doc_type = p_doc_type;
  end if;

  perform public.log_audit(
    case when p_done then 'registrar_documento_' else 'anular_documento_' end || p_step,
    'matricula', 'enrollments', p_enrollment_id::text, jsonb_build_object('documento', p_doc_type));
end;
$$;

revoke execute on function public.set_enrollment_signature(uuid, text, text, boolean) from public, anon;
grant execute on function public.set_enrollment_signature(uuid, text, text, boolean) to authenticated;

-- 7) Conserva las fichas ya marcadas como "firmadas y archivadas" (0063) -------
insert into public.enrollment_signatures (enrollment_id, doc_type, signed_at, signed_by, archived_at, archived_by)
select id, 'ficha', signed_record_filed_at, signed_record_filed_by, signed_record_filed_at, signed_record_filed_by
from public.enrollments
where signed_record_filed_at is not null
on conflict (enrollment_id, doc_type) do nothing;

commit;

-- Verificación: deben salir 4 tablas, 2 funciones y 2 políticas de almacenamiento.
select 'tablas nuevas' as control, count(*)::text as resultado from pg_tables
  where schemaname = 'public' and tablename in ('enrollment_commitments','enrollment_commitment_history','enrollment_files','enrollment_signatures')
union all
select 'funciones nuevas', count(*)::text from pg_proc
  where proname in ('save_enrollment_commitments','set_enrollment_signature')
union all
select 'políticas de almacenamiento', count(*)::text from pg_policies
  where schemaname = 'storage' and policyname in ('archivos_internos_matricula_select','archivos_internos_matricula_insert')
union all
select 'bucket privado (debe ser false)', public::text from storage.buckets where id = 'archivos-internos';
