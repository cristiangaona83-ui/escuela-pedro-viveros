-- 0032_case_minutes_and_psychologist_reports.sql
-- Actas de Caso (Convivencia Educativa + Inspectoría General) e Informes
-- Profesionales del Psicólogo (Convivencia Educativa).
--
-- Auditoría previa (resumen; ver detalle en la conversación):
--  - No existe un sistema de "casos" propio de Inspectoría General: su
--    único vínculo con un caso es la asignación operativa ya existente
--    (convivencia_case_assignments / convivencia_case_assigned()). Por lo
--    tanto las Actas de Inspectoría son filas de la MISMA tabla
--    case_minutes, atadas a convivencia_cases.id, con una columna
--    `module` que registra en qué módulo se redactaron -- así "Inspectoría
--    puede redactar actas propias de su gestión" sin duplicar el sistema
--    de casos ni exponerle las actas de Convivencia (module = 'convivencia').
--  - convivencia_attachments (0026) ya existe pero su RLS es exclusiva de
--    director/superadmin/convivencia (sin inspectoria_general) y su CHECK
--    de "al menos un padre" no encaja con el control por módulo que
--    necesita el acta firmada. Se crea case_minute_attachments aparte,
--    con RLS calcada de case_minutes (mismo criterio de módulo), en vez
--    de forzar inspectoria_general dentro de una tabla que
--    deliberadamente no la incluye.
--  - DocumentHeader, pdfStyles (incluye ya un bloque de firma reutilizable:
--    footerRow/signatureBlock/signatureLine/signatureName/signatureTitle)
--    y el patrón de ruta API de PDF (src/app/plataforma/api/convivencia/
--    entrevistas/[id]/pdf/route.ts) se reutilizan tal cual -- no se toca
--    nada de src/lib/pdf ni de esa ruta en esta migración (es código, no
--    SQL; se implementa en la fase siguiente).
--  - El folio del acta es el folio del CASO (convivencia_cases.folio, ya
--    generado por next_convivencia_folio()) -- no se crea una secuencia
--    de folios nueva para las actas.
--  - psicologo (0016) hoy solo tiene acceso a pie_records/students propios
--    (professional_id = auth.uid()), sin ninguna relación con Convivencia.
--    Se replica exactamente ese mismo criterio de alcance (profesional
--    dueño de su propio registro) para psychologist_reports, en vez de
--    inventar un mecanismo de asignación nuevo.
--  - Se prescinde deliberadamente de "case_minute_versions" y
--    "psychologist_report_versions" (mencionadas como posibles nombres en
--    el pedido): en toda la arquitectura existente (convivencia_interviews,
--    convivencia_measures, etc.) el historial de cambios se resuelve con
--    log_audit + updated_at, nunca con una tabla de versiones paralela.
--    Se sigue ese mismo patrón: cada escritura relevante se registra en
--    log_audit (creación/edición/finalización/generación de PDF/carga de
--    firmada), y una vez `status = 'finalizada'` el acta/informe deja de
--    poder editarse por su autor (solo director/superadmin conservan esa
--    facultad correctiva, igual que en el resto del módulo) -- así se
--    preserva el historial sin duplicar la tabla de contenido.
--  - No se registran diagnósticos clínicos en psychologist_reports (no
--    existe ese campo) y no hay ninguna referencia a pie_records desde
--    esta migración -- cumple "no obligar a diagnósticos" y "no mezclar
--    con PIE sin autorización" por diseño, no por política de acceso.
--
-- NO EJECUTAR TODAVÍA. Migración no destructiva: CREATE TABLE, ALTER
-- TABLE ADD COLUMN, políticas RLS nuevas. No hay DELETE ordinario sobre
-- actas/informes finalizados (sin policy de DELETE para nadie salvo
-- superadmin, igual que convivencia_cases).

-- =========================================================================
-- 1) Actas de Caso -- Convivencia Educativa e Inspectoría General.
-- =========================================================================
create table public.case_minutes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.convivencia_cases(id) on delete cascade,
  module text not null check (module in ('convivencia', 'inspectoria')),
  minute_type text not null default 'entrevista' check (minute_type in ('entrevista', 'reunion')),
  status text not null default 'borrador' check (status in ('borrador', 'finalizada')),

  occurred_on date not null default current_date,
  occurred_time time,
  location text,

  guardian_id uuid references public.guardians(id) on delete set null,
  staff_present text,

  reason text,
  background text,
  facts_description text,
  guardian_version text,
  agreements text,
  school_commitments text,
  guardian_commitments text,
  measures text,
  responsible_id uuid references public.profiles(id) on delete set null,
  followup_date date,
  observations text,

  finalized_at timestamptz,
  finalized_by uuid references public.profiles(id) on delete set null,

  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_case_minutes_case on public.case_minutes (case_id);
create index idx_case_minutes_module on public.case_minutes (module);

create table public.case_minute_students (
  id uuid primary key default gen_random_uuid(),
  minute_id uuid not null references public.case_minutes(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  unique (minute_id, student_id)
);
create index idx_case_minute_students_minute on public.case_minute_students (minute_id);

-- Acta firmada (escaneada) -- solo se sube DESPUÉS de firmarse físicamente
-- (punto 4/5 del pedido: el PDF en sí se genera bajo demanda y no se
-- guarda). No sobrescribe versiones anteriores: cada carga es una fila
-- nueva, nunca un update sobre storage_path.
create table public.case_minute_attachments (
  id uuid primary key default gen_random_uuid(),
  minute_id uuid not null references public.case_minutes(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  content_type text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index idx_case_minute_attachments_minute on public.case_minute_attachments (minute_id);

create trigger trg_case_minutes_updated_at before update on public.case_minutes
  for each row execute function public.set_updated_at();

-- =========================================================================
-- 2) Informes Profesionales del Psicólogo -- Convivencia Educativa.
--    Catálogo editable de tipos (punto 9: "tipos administrativos
--    editables", no plantillas clínicas fijas).
-- =========================================================================
create table public.psychologist_report_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  order_index int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.psychologist_report_types (code, label, order_index) values
  ('intervencion', 'Informe de intervención', 1),
  ('seguimiento', 'Informe de seguimiento', 2),
  ('observacion', 'Informe de observación', 3),
  ('acompanamiento', 'Informe de acompañamiento', 4),
  ('derivacion', 'Informe para derivación', 5),
  ('otro', 'Otro', 6);

create table public.psychologist_reports (
  id uuid primary key default gen_random_uuid(),
  report_type_id uuid not null references public.psychologist_report_types(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  case_id uuid references public.convivencia_cases(id) on delete set null,
  professional_id uuid not null references public.profiles(id) on delete restrict,
  report_date date not null default current_date,

  reason text,
  background text,
  actions_taken text,
  professional_observations text,
  agreements text,
  institutional_recommendations text,
  followup text,
  next_review_date date,

  status text not null default 'borrador' check (status in ('borrador', 'finalizada')),
  finalized_at timestamptz,
  finalized_by uuid references public.profiles(id) on delete set null,

  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_psychologist_reports_student on public.psychologist_reports (student_id);
create index idx_psychologist_reports_case on public.psychologist_reports (case_id);
create index idx_psychologist_reports_professional on public.psychologist_reports (professional_id);

create trigger trg_psychologist_reports_updated_at before update on public.psychologist_reports
  for each row execute function public.set_updated_at();

-- =========================================================================
-- 3) RLS -- case_minutes / case_minute_students / case_minute_attachments.
--
--    Convivencia (director/superadmin/convivencia): ve y gestiona TODAS
--    las actas del caso, sea cual sea el módulo -- son quienes "poseen"
--    el caso completo, igual que ya ocurre con el resto de sus tablas.
--    Solo pueden REDACTAR actas module='convivencia' -- convivencia no
--    escribe actas a nombre de Inspectoría.
--
--    inspectoria_general: SOLO actas module='inspectoria' de casos donde
--    tiene asignación operativa vigente (convivencia_case_assigned). Cero
--    acceso (ni SELECT) a actas module='convivencia' -- así se cumple
--    "NO darle acceso... a información reservada de Convivencia".
-- =========================================================================
alter table public.case_minutes enable row level security;
alter table public.case_minute_students enable row level security;
alter table public.case_minute_attachments enable row level security;

create policy "case_minutes_select" on public.case_minutes
  for select to authenticated
  using (
    public.has_any_role(array['director', 'superadmin', 'convivencia'])
    or (
      public.has_role('inspectoria_general')
      and module = 'inspectoria'
      and public.convivencia_case_assigned(case_id)
    )
  );

create policy "case_minutes_insert" on public.case_minutes
  for insert to authenticated
  with check (
    public.has_any_role(array['director', 'superadmin'])
    or (public.has_role('convivencia') and module = 'convivencia')
    or (
      public.has_role('inspectoria_general')
      and module = 'inspectoria'
      and public.convivencia_case_assigned(case_id)
    )
  );

-- Edición: libre mientras está en borrador, para quien puede verla y
-- escribir en ese módulo. Una vez finalizada, solo director/superadmin
-- pueden seguir corrigiéndola (mismo criterio "corrección excepcional"
-- que el resto de la plataforma) -- así se preserva el historial sin
-- necesitar una tabla de versiones aparte.
create policy "case_minutes_update" on public.case_minutes
  for update to authenticated
  using (
    public.has_any_role(array['director', 'superadmin'])
    or (
      status = 'borrador'
      and (
        (public.has_role('convivencia') and module = 'convivencia')
        or (
          public.has_role('inspectoria_general')
          and module = 'inspectoria'
          and public.convivencia_case_assigned(case_id)
        )
      )
    )
  )
  with check (
    public.has_any_role(array['director', 'superadmin'])
    or (public.has_role('convivencia') and module = 'convivencia')
    or (
      public.has_role('inspectoria_general')
      and module = 'inspectoria'
      and public.convivencia_case_assigned(case_id)
    )
  );

-- Sin policy de DELETE para nadie salvo superadmin -- igual que
-- convivencia_cases, un acta no se elimina, solo se conserva.
create policy "case_minutes_delete_superadmin" on public.case_minutes
  for delete to authenticated
  using (public.has_role('superadmin'));

create policy "case_minute_students_select" on public.case_minute_students
  for select to authenticated
  using (exists (select 1 from public.case_minutes m where m.id = minute_id));
create policy "case_minute_students_write" on public.case_minute_students
  for all to authenticated
  using (
    exists (
      select 1 from public.case_minutes m
      where m.id = minute_id
        and (
          public.has_any_role(array['director', 'superadmin'])
          or (public.has_role('convivencia') and m.module = 'convivencia')
          or (public.has_role('inspectoria_general') and m.module = 'inspectoria' and public.convivencia_case_assigned(m.case_id))
        )
    )
  )
  with check (
    exists (
      select 1 from public.case_minutes m
      where m.id = minute_id
        and (
          public.has_any_role(array['director', 'superadmin'])
          or (public.has_role('convivencia') and m.module = 'convivencia')
          or (public.has_role('inspectoria_general') and m.module = 'inspectoria' and public.convivencia_case_assigned(m.case_id))
        )
    )
  );

-- Actas firmadas: mismo criterio que la escritura del acta -- quien puede
-- redactar/gestionar el acta puede subir su copia firmada. Sin UPDATE
-- (nunca se sobreescribe una carga anterior) ni DELETE por defecto (solo
-- superadmin, ante un error real de carga).
create policy "case_minute_attachments_select" on public.case_minute_attachments
  for select to authenticated
  using (
    exists (
      select 1 from public.case_minutes m
      where m.id = minute_id
        and (
          public.has_any_role(array['director', 'superadmin', 'convivencia'])
          or (public.has_role('inspectoria_general') and m.module = 'inspectoria' and public.convivencia_case_assigned(m.case_id))
        )
    )
  );
create policy "case_minute_attachments_insert" on public.case_minute_attachments
  for insert to authenticated
  with check (
    exists (
      select 1 from public.case_minutes m
      where m.id = minute_id
        and (
          public.has_any_role(array['director', 'superadmin'])
          or (public.has_role('convivencia') and m.module = 'convivencia')
          or (public.has_role('inspectoria_general') and m.module = 'inspectoria' and public.convivencia_case_assigned(m.case_id))
        )
    )
  );
create policy "case_minute_attachments_delete_superadmin" on public.case_minute_attachments
  for delete to authenticated
  using (public.has_role('superadmin'));

grant select, insert, update, delete on public.case_minutes to authenticated;
grant select, insert, update, delete on public.case_minute_students to authenticated;
grant select, insert, delete on public.case_minute_attachments to authenticated;

-- =========================================================================
-- 4) RLS -- psychologist_report_types / psychologist_reports.
--
--    psicologo: crea/edita/finaliza/consulta únicamente SUS PROPIOS
--    informes (professional_id = auth.uid()) -- mismo criterio exacto ya
--    usado en 0016 para pie_records, sin requerir una asignación formal
--    de caso adicional.
--    director/superadmin: acceso completo.
--    convivencia: solo lectura, y solo de informes vinculados a un caso
--    (case_id is not null) -- nunca de informes sueltos ligados solo a un
--    estudiante sin caso asociado.
--    Cualquier otro rol (incluido docente): sin policy -> sin acceso.
-- =========================================================================
alter table public.psychologist_report_types enable row level security;
alter table public.psychologist_reports enable row level security;

create policy "psychologist_report_types_select" on public.psychologist_report_types
  for select to authenticated
  using (public.has_any_role(array['director', 'superadmin', 'convivencia', 'psicologo']));
create policy "psychologist_report_types_write" on public.psychologist_report_types
  for all to authenticated
  using (public.has_any_role(array['director', 'superadmin']))
  with check (public.has_any_role(array['director', 'superadmin']));

create policy "psychologist_reports_select" on public.psychologist_reports
  for select to authenticated
  using (
    public.has_any_role(array['director', 'superadmin'])
    or (public.has_role('psicologo') and professional_id = auth.uid())
    or (public.has_role('convivencia') and case_id is not null)
  );

create policy "psychologist_reports_insert" on public.psychologist_reports
  for insert to authenticated
  with check (
    public.has_any_role(array['director', 'superadmin'])
    or (public.has_role('psicologo') and professional_id = auth.uid())
  );

-- Edición: libre mientras es borrador, del propio profesional (o
-- director/superadmin en cualquier estado, para corrección excepcional).
create policy "psychologist_reports_update" on public.psychologist_reports
  for update to authenticated
  using (
    public.has_any_role(array['director', 'superadmin'])
    or (public.has_role('psicologo') and professional_id = auth.uid() and status = 'borrador')
  )
  with check (
    public.has_any_role(array['director', 'superadmin'])
    or (public.has_role('psicologo') and professional_id = auth.uid())
  );

-- Sin DELETE para nadie salvo superadmin -- un informe finalizado no se
-- elimina.
create policy "psychologist_reports_delete_superadmin" on public.psychologist_reports
  for delete to authenticated
  using (public.has_role('superadmin'));

grant select on public.psychologist_report_types to authenticated;
grant insert, update, delete on public.psychologist_report_types to authenticated;
grant select, insert, update, delete on public.psychologist_reports to authenticated;

-- =========================================================================
-- 5) Storage -- carpeta nueva archivos-internos/actas-caso/ (bucket
--    privado ya existente, mismo patrón exacto que 0026). Convención de
--    ruta: actas-caso/{minute_id}/{archivo} -- así la policy puede
--    resolver a qué acta (y por lo tanto a qué módulo/caso) pertenece
--    cada archivo sin necesitar una tabla de metadatos aparte para la
--    autorización. Nunca lectura pública ni anónima.
-- =========================================================================
create policy "archivos_internos_actas_caso_select"
on storage.objects for select to authenticated
using (
  bucket_id = 'archivos-internos'
  and (storage.foldername(name))[1] = 'actas-caso'
  and exists (
    select 1 from public.case_minutes m
    where m.id::text = (storage.foldername(name))[2]
      and (
        public.has_any_role(array['director', 'superadmin', 'convivencia'])
        or (public.has_role('inspectoria_general') and m.module = 'inspectoria' and public.convivencia_case_assigned(m.case_id))
      )
  )
);

create policy "archivos_internos_actas_caso_insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'archivos-internos'
  and (storage.foldername(name))[1] = 'actas-caso'
  and exists (
    select 1 from public.case_minutes m
    where m.id::text = (storage.foldername(name))[2]
      and (
        public.has_any_role(array['director', 'superadmin'])
        or (public.has_role('convivencia') and m.module = 'convivencia')
        or (public.has_role('inspectoria_general') and m.module = 'inspectoria' and public.convivencia_case_assigned(m.case_id))
      )
  )
);

-- Sin policy de update/delete: una vez subida, un acta firmada no se
-- reemplaza ni se borra desde la app (coincide con "no sobrescribir
-- versiones anteriores silenciosamente" -- una corrección real requiere
-- intervención directa en Supabase, no un botón en la UI).
