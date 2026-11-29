-- =============================================================================
-- Informe de Personalidad -- Prekínder y Kínder
-- =============================================================================
-- Informe a la familia, distinto del Informe Pedagógico (0057). Escala
-- L / ML / NL / NO, por período (1.er semestre, 2.º semestre o anual).
--
--   early_personality_groups      Secciones y grupos del informe (editables).
--   early_personality_indicators  Indicadores de cada grupo, para ambos niveles o
--                                 solo uno (editables desde la plataforma).
--   early_personality_reports     Lo registrado por niño(a), año y período.
--
-- Grupos e indicadores se DESACTIVAN, nunca se borran (no hay permiso de
-- delete): así los informes ya registrados conservan lo evaluado.
--
-- Permisos: indicadores -- los edita Dirección/UTP/Superadmin. Informes --
-- registran Dirección/UTP/Superadmin y la educadora a cargo (profesora jefe del
-- curso); Administrativo solo lee.
--
-- Ejecutar después de 0060 (usa is_homeroom_teacher_of_student).
-- Es segura de volver a ejecutar: no duplica los indicadores iniciales.
-- =============================================================================

create table if not exists public.early_personality_groups (
  id uuid primary key default gen_random_uuid(),
  section text not null check (btrim(section) <> ''),
  title text not null default '',
  has_observations boolean not null default false,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.early_personality_indicators (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.early_personality_groups(id) on delete restrict,
  level text not null default 'Ambos' check (level in ('Ambos', 'Prekínder', 'Kínder')),
  text text not null check (btrim(text) <> ''),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_early_personality_indicators_group on public.early_personality_indicators (group_id, sort_order);

create table if not exists public.early_personality_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  period text not null check (period in ('sem1', 'sem2', 'anual')),
  ratings jsonb not null default '{}'::jsonb check (jsonb_typeof(ratings) = 'object'),
  group_observations jsonb not null default '{}'::jsonb check (jsonb_typeof(group_observations) = 'object'),
  description text,
  strengths text,
  support_areas text,
  family_suggestions text,
  family_agreements text,
  report_date date,
  delivery_date date,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, academic_year_id, period)
);

drop trigger if exists trg_early_personality_groups_updated_at on public.early_personality_groups;
create trigger trg_early_personality_groups_updated_at before update on public.early_personality_groups
  for each row execute function public.set_updated_at();
drop trigger if exists trg_early_personality_indicators_updated_at on public.early_personality_indicators;
create trigger trg_early_personality_indicators_updated_at before update on public.early_personality_indicators
  for each row execute function public.set_updated_at();
drop trigger if exists trg_early_personality_reports_updated_at on public.early_personality_reports;
create trigger trg_early_personality_reports_updated_at before update on public.early_personality_reports
  for each row execute function public.set_updated_at();

alter table public.early_personality_groups enable row level security;
alter table public.early_personality_indicators enable row level security;
alter table public.early_personality_reports enable row level security;

-- Catálogo: lo lee todo el personal (no son datos sensibles).
drop policy if exists "early_personality_groups_select_staff" on public.early_personality_groups;
create policy "early_personality_groups_select_staff" on public.early_personality_groups
  for select to authenticated using (true);
drop policy if exists "early_personality_groups_write_admin" on public.early_personality_groups;
create policy "early_personality_groups_write_admin" on public.early_personality_groups
  for all to authenticated
  using (public.has_any_role(array['director','utp','superadmin']))
  with check (public.has_any_role(array['director','utp','superadmin']));

drop policy if exists "early_personality_indicators_select_staff" on public.early_personality_indicators;
create policy "early_personality_indicators_select_staff" on public.early_personality_indicators
  for select to authenticated using (true);
drop policy if exists "early_personality_indicators_write_admin" on public.early_personality_indicators;
create policy "early_personality_indicators_write_admin" on public.early_personality_indicators
  for all to authenticated
  using (public.has_any_role(array['director','utp','superadmin']))
  with check (public.has_any_role(array['director','utp','superadmin']));

drop policy if exists "early_personality_reports_select_scope" on public.early_personality_reports;
create policy "early_personality_reports_select_scope" on public.early_personality_reports
  for select to authenticated
  using (
    public.has_any_role(array['director','utp','superadmin','administrativo'])
    or public.is_homeroom_teacher_of_student(student_id, academic_year_id)
  );
drop policy if exists "early_personality_reports_write_scope" on public.early_personality_reports;
create policy "early_personality_reports_write_scope" on public.early_personality_reports
  for all to authenticated
  using (
    public.has_any_role(array['director','utp','superadmin'])
    or public.is_homeroom_teacher_of_student(student_id, academic_year_id)
  )
  with check (
    public.has_any_role(array['director','utp','superadmin'])
    or public.is_homeroom_teacher_of_student(student_id, academic_year_id)
  );

revoke all on public.early_personality_groups from anon, authenticated;
revoke all on public.early_personality_indicators from anon, authenticated;
revoke all on public.early_personality_reports from anon, authenticated;
grant select, insert, update on public.early_personality_groups to authenticated;
grant select, insert, update on public.early_personality_indicators to authenticated;
grant select, insert, update, delete on public.early_personality_reports to authenticated;

-- ---------------------------------------------------------------------------
-- Contenido inicial, tomado del formulario Word oficial (solo si está vacío).
-- ---------------------------------------------------------------------------
insert into public.early_personality_groups (id, section, title, has_observations, sort_order)
select * from (values
  ('61000000-0000-4000-8000-000000000001'::uuid, '1. Desarrollo personal y social', 'Identidad y autonomía', true, 1000),
  ('61000000-0000-4000-8000-000000000002'::uuid, '1. Desarrollo personal y social', 'Convivencia y ciudadanía', true, 2000),
  ('61000000-0000-4000-8000-000000000003'::uuid, '2. Aspectos emocionales y actitud hacia el aprendizaje', '', true, 3000),
  ('61000000-0000-4000-8000-000000000004'::uuid, '3. Corporalidad, movimiento y comunicación', 'Corporalidad y movimiento', false, 4000),
  ('61000000-0000-4000-8000-000000000005'::uuid, '3. Corporalidad, movimiento y comunicación', 'Comunicación integral', true, 5000),
  ('61000000-0000-4000-8000-000000000006'::uuid, '4. Indicadores diferenciados por nivel', 'Solo Prekínder (NT1)', false, 6000),
  ('61000000-0000-4000-8000-000000000007'::uuid, '4. Indicadores diferenciados por nivel', 'Solo Kínder (NT2)', false, 7000)
) as v(id, section, title, has_observations, sort_order)
where not exists (select 1 from public.early_personality_groups);

insert into public.early_personality_indicators (group_id, level, text, sort_order)
select ('61000000-0000-4000-8000-00000000000' || v.g)::uuid, v.level, v.text, v.sort_order
from (values
  (1, 'Ambos', 'Se reconoce y expresa sus gustos, intereses y características personales', 1000),
  (1, 'Ambos', 'Se separa de su familia sin angustia prolongada', 2000),
  (1, 'Ambos', 'Realiza solo/a su higiene, alimentación y cuidado de sus pertenencias', 3000),
  (1, 'Ambos', 'Toma decisiones sencillas y asume pequeñas responsabilidades en la sala', 4000),
  (1, 'Ambos', 'Confianza en sí mismo/a: se atreve a probar actividades nuevas', 5000),
  (1, 'Ambos', 'Persevera ante dificultades antes de pedir ayuda', 6000),
  (2, 'Ambos', 'Respeta normas y rutinas de la sala', 1000),
  (2, 'Ambos', 'Comparte materiales y espacios con sus compañeros', 2000),
  (2, 'Ambos', 'Juega y colabora en grupo, esperando turnos', 3000),
  (2, 'Ambos', 'Resuelve conflictos dialogando o pidiendo ayuda a un adulto', 4000),
  (2, 'Ambos', 'Muestra empatía y respeto hacia los demás y sus diferencias', 5000),
  (2, 'Ambos', 'Se relaciona de forma afectuosa con adultos y pares', 6000),
  (3, 'Ambos', 'Reconoce y nombra sus emociones (alegría, enojo, miedo, tristeza)', 1000),
  (3, 'Ambos', 'Regula sus emociones con apoyo del adulto o por sí mismo/a', 2000),
  (3, 'Ambos', 'Tolera la frustración y acepta límites', 3000),
  (3, 'Ambos', 'Muestra curiosidad e interés por aprender', 4000),
  (3, 'Ambos', 'Mantiene la atención en actividades acordes a su edad', 5000),
  (3, 'Ambos', 'Participa con entusiasmo en las experiencias de aprendizaje', 6000),
  (3, 'Ambos', 'Sigue instrucciones de uno o más pasos', 7000),
  (4, 'Ambos', 'Coordina movimientos gruesos: correr, saltar, trepar, lanzar', 1000),
  (4, 'Ambos', 'Coordina movimientos finos: recortar, pintar, abrochar, tomar el lápiz', 2000),
  (4, 'Ambos', 'Reconoce hábitos de cuidado, descanso y alimentación saludable', 3000),
  (4, 'Ambos', 'Se orienta en el espacio y respeta el espacio de los demás', 4000),
  (5, 'Ambos', 'Se expresa oralmente con claridad y vocabulario variado', 1000),
  (5, 'Ambos', 'Escucha a los demás y respeta turnos para hablar', 2000),
  (5, 'Ambos', 'Comenta cuentos, relatos y experiencias propias', 3000),
  (5, 'Ambos', 'Expresa ideas y sentimientos a través del dibujo, la música o el juego', 4000),
  (6, 'Prekínder', 'Se adapta a la rutina escolar y a los adultos de la sala', 1000),
  (6, 'Prekínder', 'Expresa sus necesidades básicas (baño, sed, hambre, malestar)', 2000),
  (6, 'Prekínder', 'Participa en juegos en paralelo y comienza a jugar con otros', 3000),
  (6, 'Prekínder', 'Reconoce su nombre y el de sus compañeros', 4000),
  (7, 'Kínder', 'Organiza sus materiales y completa tareas simples sin ayuda constante', 1000),
  (7, 'Kínder', 'Mantiene la atención y el trabajo por periodos más prolongados', 2000),
  (7, 'Kínder', 'Cumple roles y responsabilidades dentro del grupo', 3000),
  (7, 'Kínder', 'Muestra interés por la lectura y la escritura inicial', 4000),
  (7, 'Kínder', 'Maneja conceptos básicos de convivencia y respeto a las normas sin recordatorios', 5000),
  (7, 'Kínder', 'Muestra madurez emocional y social para el paso a 1.º básico', 6000)
) as v(g, level, text, sort_order)
where not exists (select 1 from public.early_personality_indicators);
