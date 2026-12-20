-- 0031_pme_convivencia_articulacion.sql
-- Articulación PME <-> Convivencia Educativa.
--
-- Auditoría previa:
--  - El PME real del establecimiento está en
--    public/documents/PME Reporte Planificación Anual.pdf (extraído con
--    pdftotext -layout). No está aún registrado como documento
--    institucional navegable -- se agrega a
--    src/config/institutional-documents.ts (código, no migración) para
--    tener un "Ver PME original" estable, sin tocar el archivo físico.
--  - `documents` (0001) ya existe -- se reutiliza para adjuntar evidencia
--    (document_id), sin duplicar archivos.
--  - convivencia_management_plan (0026) YA modela el "Plan de Gestión de
--    Convivencia Educativa" -- action/objective/indicator/responsible_id/
--    fechas/status/evidence/progress_percent/observations. Se reutiliza
--    tal cual: no se crea una tabla paralela.
--  - convivencia_preventive_actions + convivencia_preventive_action_courses
--    (0026) YA modelan "Acciones preventivas o formativas" con
--    activity/objective/responsible_id/action_date/participants/evidence/
--    evaluation/result + cursos participantes. Se reutilizan tal cual.
--  - Ambas tablas hoy son de acceso exclusivo director/superadmin/
--    convivencia (FOR ALL). Este archivo separa cada una en SELECT/WRITE
--    para poder sumar a UTP en SELECT sin tocar quién puede escribir.
--  - No existe ninguna tabla de "PME" en el proyecto -- se crean
--    pme_plans/pme_actions/pme_indicators, deliberadamente SEPARADAS del
--    motor normativo (convivencia_normative_*, 0027-0029): el PME es
--    gestión estratégica, no fuente jurídica, y el Asistente Normativo no
--    debe citarlo como fundamento para activar un protocolo.
--
-- Contenido real cargado (extraído del PME, dimensión "Convivencia
-- Escolar" únicamente -- no se duplica el resto del PME, ajeno a este
-- módulo): 4 acciones reales y 6 indicadores reales con sus metas
-- textuales, con fechas/responsables/programa/medios de verificación tal
-- como aparecen en el documento. La alineación exacta indicador<->acción
-- no está explícita en el PDF (son dos listados paralelos bajo la misma
-- estrategia, con maquetación de tabla multi-columna); se cargan ambos
-- listados fielmente, sin inventar una correspondencia 1 a 1 que el
-- documento no declara. "Ver PME original" queda siempre disponible para
-- que Dirección/Convivencia verifiquen contra el documento fuente.
--
-- NO EJECUTAR TODAVÍA. Migración no destructiva e idempotente: CREATE
-- TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS, políticas vía DROP
-- POLICY IF EXISTS + CREATE POLICY, seeds vía ON CONFLICT DO NOTHING.

-- =========================================================================
-- 1) PME por año -- nunca se sobreescribe un año anterior al cargar uno
--    nuevo (unique en academic_year_id + solo INSERT, nunca UPDATE de
--    contenido histórico desde la UI de años ya cerrados).
-- =========================================================================
create table if not exists public.pme_plans (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null unique references public.academic_years(id) on delete restrict,
  title text not null default 'Plan de Mejoramiento Educativo',
  document_id uuid references public.documents(id) on delete set null,
  file_url text, -- fallback si el PME vive como documento estático (institutional-documents.ts)
  source_note text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.pme_actions (
  id uuid primary key default gen_random_uuid(),
  pme_plan_id uuid not null references public.pme_plans(id) on delete cascade,
  dimension text not null,
  subdimension text,
  objective text,      -- Objetivo Estratégico
  strategy text,        -- Estrategia
  name text not null,   -- Acción
  description text,
  start_date date,
  end_date date,
  program text,          -- Programa Asociado (ej. SEP)
  responsible text,      -- responsable tal como figura en el PME (texto libre, no siempre un cargo único)
  resources text,
  verification_means text,
  amount_total numeric,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists idx_pme_actions_plan on public.pme_actions (pme_plan_id);

create table if not exists public.pme_indicators (
  id uuid primary key default gen_random_uuid(),
  pme_plan_id uuid not null references public.pme_plans(id) on delete cascade,
  related_action_id uuid references public.pme_actions(id) on delete set null,
  dimension text not null,
  strategy text,
  name text not null,   -- Indicador
  goal text,             -- Meta / Descripción Indicador
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists idx_pme_indicators_plan on public.pme_indicators (pme_plan_id);

-- =========================================================================
-- 2) Vínculos opcionales -- una acción PME puede relacionarse con varias
--    acciones de Convivencia, y viceversa. Nunca duplica el PME: solo
--    guarda el par de IDs.
-- =========================================================================
create table if not exists public.convivencia_management_plan_pme_links (
  id uuid primary key default gen_random_uuid(),
  management_plan_id uuid not null references public.convivencia_management_plan(id) on delete cascade,
  pme_action_id uuid not null references public.pme_actions(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (management_plan_id, pme_action_id)
);

create table if not exists public.convivencia_preventive_action_pme_links (
  id uuid primary key default gen_random_uuid(),
  preventive_action_id uuid not null references public.convivencia_preventive_actions(id) on delete cascade,
  pme_action_id uuid not null references public.pme_actions(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (preventive_action_id, pme_action_id)
);

-- =========================================================================
-- 3) Evidencia -- documento asociado y n° de participantes, sin duplicar
--    archivos (reutiliza `documents`, ya con su propio Storage).
-- =========================================================================
alter table public.convivencia_preventive_actions
  add column if not exists participants_count int,
  add column if not exists document_id uuid references public.documents(id) on delete set null;

alter table public.convivencia_management_plan
  add column if not exists document_id uuid references public.documents(id) on delete set null;

-- =========================================================================
-- 4) RLS.
--    - pme_plans/pme_actions/pme_indicators: lectura para director/
--      superadmin/convivencia/utp (el PME es transversal); escritura del
--      catálogo PME solo director/superadmin/convivencia.
--    - Vínculos (articulación): lectura y gestión (insert/update/delete)
--      para director/superadmin/convivencia/utp -- es literalmente la
--      "gestión de la articulación" que puede hacer UTP, sin tocar el
--      contenido de convivencia_management_plan/convivencia_preventive_
--      actions en sí.
--    - convivencia_management_plan/convivencia_preventive_actions (0026):
--      se separan sus policies "_all" en SELECT (+utp) y WRITE (sin
--      cambios, mismos 3 roles de siempre). UTP nunca gana acceso a
--      convivencia_cases ni a ninguna tabla de expediente -- solo a estos
--      registros de planificación institucional, ya no ligados a casos
--      individuales por diseño desde 0026.
-- =========================================================================
alter table public.pme_plans enable row level security;
alter table public.pme_actions enable row level security;
alter table public.pme_indicators enable row level security;
alter table public.convivencia_management_plan_pme_links enable row level security;
alter table public.convivencia_preventive_action_pme_links enable row level security;

drop policy if exists "pme_plans_select" on public.pme_plans;
create policy "pme_plans_select" on public.pme_plans
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']));
drop policy if exists "pme_plans_write" on public.pme_plans;
create policy "pme_plans_write" on public.pme_plans
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "pme_actions_select" on public.pme_actions;
create policy "pme_actions_select" on public.pme_actions
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']));
drop policy if exists "pme_actions_write" on public.pme_actions;
create policy "pme_actions_write" on public.pme_actions
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "pme_indicators_select" on public.pme_indicators;
create policy "pme_indicators_select" on public.pme_indicators
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']));
drop policy if exists "pme_indicators_write" on public.pme_indicators;
create policy "pme_indicators_write" on public.pme_indicators
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "convivencia_management_plan_pme_links_all" on public.convivencia_management_plan_pme_links;
create policy "convivencia_management_plan_pme_links_all" on public.convivencia_management_plan_pme_links
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']))
  with check (public.has_any_role(array['director','superadmin','convivencia','utp']));

drop policy if exists "convivencia_preventive_action_pme_links_all" on public.convivencia_preventive_action_pme_links;
create policy "convivencia_preventive_action_pme_links_all" on public.convivencia_preventive_action_pme_links
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']))
  with check (public.has_any_role(array['director','superadmin','convivencia','utp']));

-- Separa las policies FOR ALL de 0026 en SELECT (+utp) / WRITE (sin
-- cambios) para convivencia_management_plan y convivencia_preventive_actions.
drop policy if exists "convivencia_management_plan_all" on public.convivencia_management_plan;
drop policy if exists "convivencia_management_plan_select" on public.convivencia_management_plan;
create policy "convivencia_management_plan_select" on public.convivencia_management_plan
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']));
drop policy if exists "convivencia_management_plan_write" on public.convivencia_management_plan;
create policy "convivencia_management_plan_write" on public.convivencia_management_plan
  for insert to authenticated
  with check (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_management_plan_update" on public.convivencia_management_plan;
create policy "convivencia_management_plan_update" on public.convivencia_management_plan
  for update to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_management_plan_delete" on public.convivencia_management_plan;
create policy "convivencia_management_plan_delete" on public.convivencia_management_plan
  for delete to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "convivencia_preventive_actions_all" on public.convivencia_preventive_actions;
drop policy if exists "convivencia_preventive_actions_select" on public.convivencia_preventive_actions;
create policy "convivencia_preventive_actions_select" on public.convivencia_preventive_actions
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']));
drop policy if exists "convivencia_preventive_actions_write" on public.convivencia_preventive_actions;
create policy "convivencia_preventive_actions_write" on public.convivencia_preventive_actions
  for insert to authenticated
  with check (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_preventive_actions_update" on public.convivencia_preventive_actions;
create policy "convivencia_preventive_actions_update" on public.convivencia_preventive_actions
  for update to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_preventive_actions_delete" on public.convivencia_preventive_actions;
create policy "convivencia_preventive_actions_delete" on public.convivencia_preventive_actions
  for delete to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']));

-- convivencia_preventive_action_courses (junta a cursos participantes):
-- mismo criterio -- lectura +utp, escritura sin cambios.
drop policy if exists "convivencia_preventive_action_courses_all" on public.convivencia_preventive_action_courses;
drop policy if exists "convivencia_preventive_action_courses_select" on public.convivencia_preventive_action_courses;
create policy "convivencia_preventive_action_courses_select" on public.convivencia_preventive_action_courses
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','utp']));
drop policy if exists "convivencia_preventive_action_courses_write" on public.convivencia_preventive_action_courses;
create policy "convivencia_preventive_action_courses_write" on public.convivencia_preventive_action_courses
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

grant select, insert, update, delete on public.pme_plans to authenticated;
grant select, insert, update, delete on public.pme_actions to authenticated;
grant select, insert, update, delete on public.pme_indicators to authenticated;
grant select, insert, update, delete on public.convivencia_management_plan_pme_links to authenticated;
grant select, insert, update, delete on public.convivencia_preventive_action_pme_links to authenticated;

-- =========================================================================
-- 5) Contenido real del PME vigente (año 2026), dimensión Convivencia
--    Escolar únicamente. Nada de esto se inventa: texto extraído
--    directamente de public/documents/PME Reporte Planificación Anual.pdf.
--    Si no existe fila en academic_years para 2026, este seed no inserta
--    nada (select ... where exists) en vez de fallar -- ejecútalo después
--    de confirmar que el año 2026 existe en academic_years.
-- =========================================================================
insert into public.pme_plans (id, academic_year_id, title, file_url, source_note, created_by)
select '00000000-0000-4000-d000-000000000001',
       ay.id,
       'Plan de Mejoramiento Educativo 2026',
       '/documents/PME%20Reporte%20Planificaci%C3%B3n%20Anual.pdf',
       'Reporte Planificación Anual, generado 23/08/2026. RBD 2024.',
       (select id from public.profiles order by created_at limit 1)
from public.academic_years ay
where ay.year = 2026
on conflict (id) do nothing;

-- Blindaje: pme_actions/pme_indicators referencian pme_plan_id con FK NOT
-- NULL. Si el año 2026 no existiera todavía en academic_years, el insert
-- de pme_plans de arriba no habría creado esa fila y estos inserts
-- fallarían por violación de FK. Se ejecutan solo si la fila realmente
-- existe -- así el archivo completo sigue siendo seguro de ejecutar tal
-- cual, sin depender de que el año 2026 esté cargado.
do $$
begin
if exists (select 1 from public.pme_plans where id = '00000000-0000-4000-d000-000000000001') then

insert into public.pme_actions
  (id, pme_plan_id, dimension, subdimension, objective, strategy, name, description,
   start_date, end_date, program, responsible, resources, verification_means, amount_total, created_by) values
  ('00000000-0000-4000-d000-000000000101', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Convivencia escolar / Participación y vida democrática',
   'Impulsar el desarrollo integral de los estudiantes mediante la implementación sistemática de acciones formativas que fortalezcan su bienestar personal y social, favoreciendo un ambiente educativo basado en el respeto, el buen trato y la participación, en coherencia con el Proyecto Educativo Institucional y el currículum vigente.',
   'Fortalecer la convivencia escolar mediante un sistema participativo y transparente que asegure la difusión, comprensión y cumplimiento de la normativa institucional, en coherencia con la normativa educacional vigente, promoviendo un ambiente respetuoso, seguro y basado en el buen trato.',
   'Actualización y Difusión Mensual del Reglamento de Convivencia Escolar',
   'La coordinadora de convivencia promueve la actualización y difusión del Reglamento Interno de Convivencia Escolar, incorporando sus contenidos y protocolos, de manera oportuna y mensual, mediante un enfoque participativo que responda al contexto para fortalecer un entorno inclusivo, seguro y respetuoso.',
   date '2026-03-01', date '2026-12-31', 'SEP', 'Encargado de convivencia', 'Encargada de convivencia escolar.',
   'Plan de Gestión de la Convivencia Escolar; Registro de retroalimentación y opiniones de estudiantes en jornada de actualización del reglamento; Acuerdos de consejos sobre actualización del reglamento y convivencia escolar.',
   5000000, (select id from public.profiles order by created_at limit 1)),

  ('00000000-0000-4000-d000-000000000102', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Convivencia escolar / Participación y vida democrática',
   'Impulsar el desarrollo integral de los estudiantes mediante la implementación sistemática de acciones formativas que fortalezcan su bienestar personal y social, favoreciendo un ambiente educativo basado en el respeto, el buen trato y la participación, en coherencia con el Proyecto Educativo Institucional y el currículum vigente.',
   'Fortalecer la convivencia escolar mediante un sistema participativo y transparente que asegure la difusión, comprensión y cumplimiento de la normativa institucional, en coherencia con la normativa educacional vigente, promoviendo un ambiente respetuoso, seguro y basado en el buen trato.',
   'Promoción de la Convivencia Escolar mediante Talleres y Ferias Participativas',
   'La coordinadora de convivencia escolar implementa semestralmente talleres y ferias de convivencia escolar, en colaboración con redes externas y estudiantes, para promover la convivencia escolar, el buen trato y la normativa institucional, de manera participativa.',
   date '2026-03-01', date '2026-12-31', 'SEP', 'Encargado de convivencia', 'Apoyo a la convivencia escolar mediante profesional de psicología con 15 horas semanales.',
   'Plan de Gestión de la Convivencia Escolar; Plan de Apoyo a la Inclusión; Plan de Formación Ciudadana; Encuesta de satisfacción con análisis; Bitácora de acciones realizadas en convivencia escolar.',
   5000000, (select id from public.profiles order by created_at limit 1)),

  ('00000000-0000-4000-d000-000000000103', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Formación / Convivencia escolar / Participación y vida democrática',
   'Impulsar el desarrollo integral de los estudiantes mediante la implementación sistemática de acciones formativas que fortalezcan su bienestar personal y social, favoreciendo un ambiente educativo basado en el respeto, el buen trato y la participación, en coherencia con el Proyecto Educativo Institucional y el currículum vigente.',
   'Afianzar acciones formativas sistemáticas que, a través de experiencias educativas diversas, promuevan el desarrollo integral de los estudiantes y fortalezcan un clima de respeto y sana convivencia.',
   'Espacios formativos para el desarrollo integral y bienestar estudiantil',
   'Los estudiantes desarrollan habilidades deportivas, sociales y culturales mediante talleres realizados en las horas de libre disposición, impartidos por docentes, asistentes de la educación y monitores del IND, promoviendo su desarrollo integral y una sana convivencia durante el año escolar.',
   date '2026-03-01', date '2026-12-31', 'SEP', 'Equipo de gestión',
   'Docentes y Asistentes, Monitor de futsal (IND), Monitora de basquetbol (IND), Profesor de ajedrez (DAEM), implementación deportiva, material de ajedrez, notebook, tablets.',
   'Plan de Gestión de la Convivencia Escolar; Plan de Apoyo a la Inclusión; Encuesta de satisfacción semestral con análisis y toma de decisiones.',
   500000, (select id from public.profiles order by created_at limit 1)),

  ('00000000-0000-4000-d000-000000000104', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Formación / Convivencia escolar / Participación y vida democrática',
   'Impulsar el desarrollo integral de los estudiantes mediante la implementación sistemática de acciones formativas que fortalezcan su bienestar personal y social, favoreciendo un ambiente educativo basado en el respeto, el buen trato y la participación, en coherencia con el Proyecto Educativo Institucional y el currículum vigente.',
   'Afianzar acciones formativas sistemáticas que, a través de experiencias educativas diversas, promuevan el desarrollo integral de los estudiantes y fortalezcan un clima de respeto y sana convivencia.',
   'Promoción de hábitos de vida saludable y prevención en salud escolar',
   'El establecimiento promueve hábitos de vida saludable, higiene y prevención en los estudiantes mediante la contratación de un Técnico en Enfermería de Nivel Superior (TENS) que ejecuta acciones de promoción y educación en salud, articuladas con el currículo y el Plan de Sexualidad, Afectividad y Género, durante el año escolar.',
   date '2026-03-01', date '2026-12-31', 'SEP', 'Director', 'Técnico en Enfermería de Nivel Superior con 44 horas.',
   'Plan de Gestión de la Convivencia Escolar; Plan de Sexualidad, Afectividad y Género; Informes trimestrales de la TENS con acciones ejecutadas y análisis de resultados; Planificación y registro de actividades de promoción y prevención en salud.',
   10107612, (select id from public.profiles order by created_at limit 1))
on conflict (id) do nothing;

insert into public.pme_indicators (id, pme_plan_id, dimension, strategy, name, goal, created_by) values
  ('00000000-0000-4000-d000-000000000201', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Fortalecer la convivencia escolar mediante un sistema participativo y transparente...',
   'Conocimiento del Reglamento de Convivencia Escolar',
   'El 85% de la comunidad educativa demuestra conocimiento del Reglamento de Convivencia Escolar, sus protocolos y procedimientos.',
   (select id from public.profiles order by created_at limit 1)),
  ('00000000-0000-4000-d000-000000000202', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Fortalecer la convivencia escolar mediante un sistema participativo y transparente...',
   'Talleres y ferias de convivencia escolar',
   'El 90% de los estudiantes participan en los talleres y ferias de convivencia escolar.',
   (select id from public.profiles order by created_at limit 1)),
  ('00000000-0000-4000-d000-000000000203', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Afianzar acciones formativas sistemáticas...',
   'Talleres deportivos, sociales y culturales',
   'El 90% de los estudiantes participan en espacios formativos de desarrollo integral.',
   (select id from public.profiles order by created_at limit 1)),
  ('00000000-0000-4000-d000-000000000204', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar', 'Afianzar acciones formativas sistemáticas...',
   'Talleres de hábitos de vida saludable por curso',
   'Se realiza al menos 1 taller semestral por curso de hábitos de vida saludable y prevención en salud escolar.',
   (select id from public.profiles order by created_at limit 1)),
  ('00000000-0000-4000-d000-000000000205', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar / Liderazgo', 'Instalar un sistema de gestión institucional con monitoreo y participación de la comunidad educativa...',
   'Representación en el Consejo Escolar',
   'El 100% de los estamentos cuenta con representación y participación en el Consejo Escolar.',
   (select id from public.profiles order by created_at limit 1)),
  ('00000000-0000-4000-d000-000000000206', '00000000-0000-4000-d000-000000000001',
   'Convivencia Escolar / Liderazgo', 'Instalar un sistema de gestión institucional con monitoreo y participación de la comunidad educativa...',
   'Asistencia escolar de estudiantes',
   'El 90% de los estudiantes alcanza una asistencia sobre el 85%.',
   (select id from public.profiles order by created_at limit 1))
on conflict (id) do nothing;

end if;
end $$;
