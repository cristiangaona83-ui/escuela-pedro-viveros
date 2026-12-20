-- 0028_repair_convivencia_normative_engine.sql
-- Reparación segura e idempotente de 0027_convivencia_normative_engine.sql.
--
-- Contexto: al ejecutar 0027 se obtuvo "relation convivencia_normative_
-- sources already exists", lo que indica que 0027 ya se aplicó total o
-- parcialmente (posiblemente una versión anterior del archivo, con menos
-- columnas que la versión final). Como no hay forma de verificar el
-- estado real de Supabase desde este entorno (sin SUPABASE_SERVICE_ROLE_KEY
-- ni conexión directa a la base), este archivo NO asume un estado
-- específico: cada sentencia está escrita para ser segura sin importar
-- si el objeto ya existe, ya existe con menos columnas, o no existe.
--
-- Garantías:
--  - Nunca DROP TABLE, nunca DELETE, nunca TRUNCATE.
--  - CREATE TABLE IF NOT EXISTS + ALTER TABLE ... ADD COLUMN IF NOT EXISTS
--    para cubrir tanto "la tabla no existe" como "existe con columnas de
--    una versión anterior del archivo".
--  - Los únicos DROP son DROP CONSTRAINT IF EXISTS / DROP POLICY IF EXISTS,
--    seguidos siempre de su recreación -- no borran filas, solo redefinen
--    metadatos (constraints/policies) a la versión final.
--  - Todo INSERT usa ON CONFLICT DO NOTHING o un NOT EXISTS explícito, así
--    que nunca duplica ni sobreescribe una fila ya cargada (RICE,
--    protocolos, Ley 21.809, Ley 21.827, matriz, disposiciones).
--
-- Ejecutar completo una sola vez. Es seguro volver a ejecutarlo si algo
-- se interrumpe a mitad de camino.

-- =========================================================================
-- 1) Fuentes normativas
-- =========================================================================
create table if not exists public.convivencia_normative_sources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  source_type text not null check (source_type in ('reglamento_interno','ley','decreto','circular','otro')),
  official_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.convivencia_normative_sources
  add column if not exists reference_name text,
  add column if not exists published_date date,
  add column if not exists in_force_date date,
  add column if not exists materia text,
  add column if not exists relation_to_rice_summary text,
  add column if not exists display_priority int not null default 100;

create table if not exists public.convivencia_normative_source_versions (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.convivencia_normative_sources(id) on delete cascade,
  version_label text not null,
  document_id uuid references public.documents(id) on delete set null,
  effective_from date not null,
  effective_to date,
  notes text,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create unique index if not exists convivencia_normative_source_versions_current_uidx
  on public.convivencia_normative_source_versions (source_id)
  where effective_to is null;

insert into public.convivencia_normative_sources
  (id, code, title, reference_name, source_type, official_url, published_date, in_force_date, materia, relation_to_rice_summary, display_priority) values
  ('00000000-0000-4000-a000-000000000001', 'RICE',
   'Reglamento Interno de Convivencia Escolar -- Escuela Profesor Pedro Viveros Ormeño', null, 'reglamento_interno', null,
   null, null,
   'Regula la convivencia escolar del establecimiento mediante protocolos de actuación por tipo de situación.',
   'Fuente institucional primaria: todo protocolo real cargado en convivencia_protocols referencia esta fuente.', 1),
  ('00000000-0000-4000-a000-000000000002', 'LEY_21801',
   'Ley N° 21.801 -- Prohíbe y regula el uso de dispositivos móviles electrónicos de comunicación personal en establecimientos educacionales', null, 'ley', null,
   null, null,
   'Uso de dispositivos móviles en establecimientos educacionales.',
   'Citada expresamente por el RICE como fundamento del protocolo de dispositivos móviles (p. 99-100, 107-110).', 4),
  ('00000000-0000-4000-a000-000000000003', 'LEY_21128',
   'Ley N° 21.128 -- Aula Segura', null, 'ley', null,
   null, null,
   'Facultades del establecimiento ante hechos graves que afectan la convivencia escolar.',
   'Citada como marco de la activación del protocolo de expulsión/cancelación de matrícula del RICE (p. 49).', 4),
  ('00000000-0000-4000-a000-000000000004', 'LEY_21809',
   'Ley N° 21.809 -- Sobre Convivencia, Buen Trato y Bienestar de las Comunidades Educativas, con el objetivo de prevenir y erradicar el acoso escolar, la discriminación y todo tipo de violencia en los establecimientos educacionales', null, 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1222799', date '2026-04-01', date '2026-07-01',
   'Marco general de convivencia, buen trato y bienestar de las comunidades educativas: coordinación de convivencia, Plan de Gestión de Convivencia Educativa, contenidos mínimos del reglamento interno, medidas de protección y gestión colaborativa de conflictos.',
   'Varias de sus exigencias no se identificaron en el RICE revisado -- ver convivencia_normative_correspondence.', 2),
  ('00000000-0000-4000-a000-000000000005', 'LEY_21827',
   'Ley N° 21.827 -- Establece medidas de seguridad, orden y respeto para la comunidad educativa', 'Escuelas Protegidas', 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1226950', date '2026-08-12', date '2026-08-12',
   'Seguridad, orden y respeto en la comunidad educativa: revisión de mochilas, comparecencia obligatoria de apoderados citados, prohibición de vestimentas que impidan identificación facial, suspensión de ingreso a apoderados agresores.',
   'Las facultades de los artículos 1, 4 y 7 requieren incorporación previa al RICE por disposición de la propia ley (artículo transitorio) -- ver convivencia_normative_correspondence.', 3)
on conflict (id) do nothing;

insert into public.convivencia_normative_source_versions (source_id, version_label, effective_from, notes, uploaded_by)
select '00000000-0000-4000-a000-000000000004', 'Ley 21.809 -- versión única', date '2026-07-01',
       'Promulgada 25-mar-2026, publicada 01-abr-2026, vigente desde 01-jul-2026. Verificada en bcn.cl/leychile/navegar?idNorma=1222799.',
       p.id
from public.profiles p
where p.id = (select id from public.profiles order by created_at limit 1)
on conflict (source_id) where effective_to is null do nothing;

insert into public.convivencia_normative_source_versions (source_id, version_label, effective_from, notes, uploaded_by)
select '00000000-0000-4000-a000-000000000005', 'Ley 21.827 -- versión única', date '2026-08-12',
       'Promulgada 09-jul-2026, publicada 12-ago-2026. Verificada en bcn.cl/leychile/navegar?idNorma=1226950. Arts. 2 y 3 rigen desde la vigencia de la ley 21.809 (ya vigente); arts. 1, 4 y 7 solo aplicables una vez incorporados al Reglamento Interno.',
       p.id
from public.profiles p
where p.id = (select id from public.profiles order by created_at limit 1)
on conflict (source_id) where effective_to is null do nothing;

-- =========================================================================
-- 2) Catálogo de protocolos reales del RICE
-- =========================================================================
alter table public.convivencia_protocols
  add column if not exists source_id uuid references public.convivencia_normative_sources(id) on delete set null,
  add column if not exists source_reference text;

insert into public.convivencia_protocols (id, name, description, source_id, source_reference, order_index) values
  ('00000000-0000-4000-b000-000000000001', 'Obligación de denunciar vulneraciones de derechos de estudiantes',
   'Todo funcionario debe denunciar hechos que constituyan vulneración de derechos o delito contra un NNA dentro de 24 horas ante Ministerio Público, PDI/Carabineros o Superintendencia de Educación. Fundamento: Ley 21.430 arts. 13-14, Ley 18.834 art. 61 letra k), Ley 21.592.',
   '00000000-0000-4000-a000-000000000001', 'p. 64', 1),
  ('00000000-0000-4000-b000-000000000002', 'Protocolo de Maltrato Escolar',
   'Reporte al encargado de convivencia escolar (24 h), investigación preliminar con entrevistas (5 días hábiles), reunión con apoderados, graduación de falta y medidas (3 días hábiles). Responsables: encargado de convivencia, equipo psicosocial, director/a.',
   '00000000-0000-4000-a000-000000000001', 'p. 64-65', 2),
  ('00000000-0000-4000-b000-000000000003', 'Protocolo de Maltrato y/o Vulneración de Derechos de Adulto a Estudiante',
   'Notificación al encargado de convivencia y equipo psicosocial (24 h), evaluación multidisciplinaria, denuncia formal ante Tribunal de Familia/Fiscalía/Carabineros/PDI si se confirma (24 h), plan de apoyo a la víctima con seguimiento quincenal el primer mes.',
   '00000000-0000-4000-a000-000000000001', 'p. 65-66', 3),
  ('00000000-0000-4000-b000-000000000004', 'Protocolo de Abuso Sexual',
   'Aviso inmediato a director/a y encargado de convivencia, denuncia formal ante Carabineros/PDI/Fiscalía dentro de 24 h, separación inmediata del presunto agresor, apoyo psicológico a la víctima, expediente confidencial, seguimiento semanal el primer mes.',
   '00000000-0000-4000-a000-000000000001', 'p. 66', 4),
  ('00000000-0000-4000-b000-000000000005', 'Protocolo de Actuación en Caso de Maltrato de un Estudiante a un Adulto',
   'Intervención inmediata y entrevistas dentro de 24 h; constatación de lesiones si corresponde; posible denuncia según Ley 20.084 (responsabilidad penal adolescente, mayores de 14) o Ley 18.834; citación a apoderado (24 h); resolución en máximo dos semanas.',
   '00000000-0000-4000-a000-000000000001', 'p. 66-67', 5),
  ('00000000-0000-4000-b000-000000000006', 'Protocolo de Actuación ante Maltrato entre Adultos',
   'Aviso a Inspectoría General y/o Encargado de Convivencia (24 h), entrevistas individuales (3 días hábiles), plan remedial de la Inspectora General y Equipo de Convivencia (1 semana), denuncia a Carabineros si hay agresión física. Si el denunciado es directivo, interviene la oficina de Convivencia del DAEM.',
   '00000000-0000-4000-a000-000000000001', 'p. 67-68', 6),
  ('00000000-0000-4000-b000-000000000007', 'Protocolo de Control de Acceso de Personas Ajenas al Establecimiento',
   'Regula el ingreso de personas externas conforme a la LGE (Ley 20.370) y normativa de seguridad escolar. Menciona expresamente la Ley 21.545 (Ley TEA) como norma que obliga a incorporar instrumentos de gestión para estudiantes del espectro autista.',
   '00000000-0000-4000-a000-000000000001', 'p. 69-70', 7),
  ('00000000-0000-4000-b000-000000000008', 'Protocolo de Respuesta y Atención de Desregulación Emocional y Conductual con NNA en el Espectro Autista (TEA)',
   'Deriva de la Ley 21.545 (Ley de Autismo). Incorpora Plan de Acompañamiento Emocional y Conductual como instrumento de gestión obligatorio.',
   '00000000-0000-4000-a000-000000000001', 'p. 70-73', 8),
  ('00000000-0000-4000-b000-000000000009', 'Protocolo de Actuación en Caso de Porte o Consumo de Drogas',
   'Procedimiento diferenciado por sustancia (drogas ilegales, psicofármacos, alcohol, tabaco), con intervención de dirección/convivencia y comunicación a la familia.',
   '00000000-0000-4000-a000-000000000001', 'p. 90-91', 9),
  ('00000000-0000-4000-b000-000000000010', 'Protocolo de Retención en el Sistema Escolar de Estudiantes Embarazadas o en Situación de Paternidad Adolescente',
   'Garantiza la continuidad de estudios y adecuaciones necesarias durante el embarazo, maternidad o paternidad adolescente.',
   '00000000-0000-4000-a000-000000000001', 'p. 91-93', 10),
  ('00000000-0000-4000-b000-000000000011', 'Protocolo de Actuación de Accidente Escolar',
   'Clasifica el accidente en leve/menos grave/grave, con responsables y plazos en minutos según gravedad. Fundamento: Ley 16.744, Seguro Escolar.',
   '00000000-0000-4000-a000-000000000001', 'p. 94-98', 11),
  ('00000000-0000-4000-b000-000000000012', 'Protocolo de Actuación frente a la Presencia de Pediculosis', 'Procedimiento sanitario y de comunicación a la familia ante casos de pediculosis.',
   '00000000-0000-4000-a000-000000000001', 'p. 98', 12),
  ('00000000-0000-4000-b000-000000000013', 'Protocolo de Uso de Teléfonos Celulares',
   'Regula el uso de celulares durante la jornada, con procedimiento de tres faltas ante incumplimiento. Cita expresamente la Ley N° 21.801.',
   '00000000-0000-4000-a000-000000000001', 'p. 99-100', 13),
  ('00000000-0000-4000-b000-000000000014', 'Protocolo de Muda, Higiene y Control de Esfínteres',
   'Regula condiciones del espacio físico, materiales y procedimiento de muda en niveles de educación parvularia, resguardando dignidad y privacidad del niño/a. Responsables: educadora de párvulos, técnico/a en educación parvularia, encargada/o de Convivencia.',
   '00000000-0000-4000-a000-000000000001', 'p. 100-102', 14),
  ('00000000-0000-4000-b000-000000000015', 'Protocolo de Conductas de Autolesión',
   'Fases: detección y primera acogida, evaluación de riesgo por dupla psicosocial, comunicación a la familia, derivación a red de salud (CESFAM/COSAM u hospital si hay riesgo vital). Expresamente no sancionable.',
   '00000000-0000-4000-a000-000000000001', 'p. 103-104', 15),
  ('00000000-0000-4000-b000-000000000016', 'Protocolo de Actuación ante Extravío o Posible Hurto de Objetos Personales de Estudiantes',
   'Recepción del caso, indagación inicial sin acusar directamente, comunicación con la familia, resguardo de presunción de inocencia, denuncia externa solo ante sospecha fundada de delito, cierre con constancia escrita.',
   '00000000-0000-4000-a000-000000000001', 'p. 105-107', 16),
  ('00000000-0000-4000-b000-000000000017', 'Protocolo que Prohíbe y Regula el Uso de Dispositivos Móviles Electrónicos de Comunicación Personal',
   'Regula el uso de dispositivos en concordancia con la Ley N° 21.801, con normas de funcionamiento, excepciones (NEE, salud, emergencias) y procedimiento de tres faltas ante incumplimiento.',
   '00000000-0000-4000-a000-000000000001', 'p. 107-110', 17),
  ('00000000-0000-4000-b000-000000000018', 'Procedimiento para el Abordaje de Conflictos, Agresiones y Faltas de Respeto entre Apoderados y/o hacia Integrantes de la Comunidad Educativa',
   'Aplica a agresión verbal, amenazas, hostigamiento y agresión física entre apoderados o hacia funcionarios, dentro o fuera del establecimiento, incluido medios digitales. Principios: respeto, debido proceso, imparcialidad.',
   '00000000-0000-4000-a000-000000000001', 'p. 111-113', 18)
on conflict (id) do nothing;

-- =========================================================================
-- 3) Disposiciones legales concretas y su correspondencia con el RICE
-- =========================================================================
create table if not exists public.convivencia_normative_dispositions (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.convivencia_normative_sources(id) on delete cascade,
  article_ref text not null,
  materia text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.convivencia_normative_correspondence (
  id uuid primary key default gen_random_uuid(),
  disposition_id uuid not null references public.convivencia_normative_dispositions(id) on delete cascade,
  protocol_id uuid references public.convivencia_protocols(id) on delete set null,
  status text not null check (status in ('contemplado_rice','requiere_revision_rice','no_aplica')),
  notes text,
  assessed_by uuid references public.profiles(id) on delete set null,
  assessed_at timestamptz not null default now()
);
create index if not exists convivencia_normative_correspondence_disposition_idx on public.convivencia_normative_correspondence (disposition_id);

insert into public.convivencia_normative_dispositions (id, source_id, article_ref, materia, summary) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000004', 'Art. 15 (reemplazado)', 'Coordinación de la Convivencia Educativa',
   'Reemplaza al "encargado de convivencia" único por un equipo liderado por un/a Coordinador/a de Convivencia Educativa de jornada completa y dedicación exclusiva, con perfil aprobado por el sostenedor.'),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-000000000004', 'Art. 16 D (reemplazado)', 'Plan de Gestión de Convivencia Educativa',
   'Exige un Plan de Gestión de Convivencia Educativa con 7 contenidos mínimos, aprobado por el director.'),
  ('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-a000-000000000004', 'Art. 16 E letra e)', 'Canal confidencial de denuncias',
   'El reglamento interno debe contemplar un canal seguro y confidencial para recibir denuncias con reserva de identidad del denunciante.'),
  ('00000000-0000-4000-c000-000000000004', '00000000-0000-4000-a000-000000000004', 'Art. 16 E letra g)', 'Plazo máximo de investigación',
   'Los procedimientos de investigación deben regirse por imparcialidad, proporcionalidad, confidencialidad y celeridad; en el caso de estudiantes, el plazo máximo de investigación es de dos meses.'),
  ('00000000-0000-4000-c000-000000000005', '00000000-0000-4000-a000-000000000004', 'Art. 16 E letra j)', 'Medida cautelar de suspensión',
   'Las medidas de protección pueden incluir separación de aula o suspensión; la suspensión no podrá extenderse por más de quince días hábiles.'),
  ('00000000-0000-4000-c000-000000000006', '00000000-0000-4000-a000-000000000004', 'Art. 16 H', 'Actualización participativa del Plan y el reglamento',
   'El Plan de Gestión de Convivencia y el reglamento interno deben actualizarse mediante proceso participativo al menos cada cuatro años.'),
  ('00000000-0000-4000-c000-000000000007', '00000000-0000-4000-a000-000000000005', 'Art. 1 (16 J)', 'Revisión de mochilas y pertenencias',
   'Permite regular en el reglamento interno la revisión de mochilas/bolsos para prevenir el ingreso de elementos peligrosos, con resguardos estrictos.'),
  ('00000000-0000-4000-c000-000000000008', '00000000-0000-4000-a000-000000000005', 'Art. 1 (16 K)', 'Deber de asistencia de apoderados a reuniones',
   'Los establecimientos deben programar y citar periódicamente a reuniones de apoderados conforme lo establezca el reglamento interno.'),
  ('00000000-0000-4000-c000-000000000009', '00000000-0000-4000-a000-000000000005', 'Art. 3', 'Comparecencia obligatoria del apoderado citado',
   'El apoderado citado por hechos de violencia escolar debe comparecer obligatoriamente; el relato escrito del profesional afectado constituye antecedente suficiente para medidas inmediatas de resguardo.'),
  ('00000000-0000-4000-c000-000000000010', '00000000-0000-4000-a000-000000000005', 'Art. 4', 'Prohibición de vestimentas que impidan identificación facial',
   'El reglamento interno debe contener prohibiciones de vestimentas o accesorios que impidan la identificación facial dentro del establecimiento, salvo razones de salud o religiosas debidamente justificadas.'),
  ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-a000-000000000005', 'Art. 7', 'Suspensión de ingreso a apoderados agresores',
   'Permite que el reglamento interno establezca un procedimiento administrativo para suspender el derecho de ingreso al establecimiento de apoderados que hayan agredido física, verbal o digitalmente a un funcionario o estudiante.'),
  ('00000000-0000-4000-c000-000000000012', '00000000-0000-4000-a000-000000000002', 'Protocolo institucional', 'Uso de dispositivos móviles',
   'El RICE regula el uso de celulares y dispositivos móviles citando expresamente la Ley N° 21.801 como fundamento (p. 99-100 y 107-110).'),
  ('00000000-0000-4000-c000-000000000013', '00000000-0000-4000-a000-000000000003', 'Protocolo institucional', 'Activación de expulsión / Aula Segura',
   'El procedimiento de activación del protocolo de expulsión y/o cancelación de matrícula del RICE (p.49) se enmarca en las facultades de la Ley N° 21.128 (Aula Segura).'),
  ('00000000-0000-4000-c000-000000000014', '00000000-0000-4000-a000-000000000005', 'Art. 1 (nuevo inciso final art. 10 LGE)', 'Derecho a entorno de seguridad y medidas inmediatas',
   'La comunidad educativa tiene derecho a un entorno de respeto y seguridad; la violencia contra docentes, asistentes o estudiantes habilita a la autoridad del establecimiento a adoptar medidas inmediatas, proporcionales y fundadas.'),
  ('00000000-0000-4000-c000-000000000015', '00000000-0000-4000-a000-000000000005', 'Art. 4 (párrafo final)', 'Amenazas que interrumpen el funcionamiento educativo',
   'Se consideran amenazas realizadas por cualquier miembro de la comunidad educativa, por cualquier medio, que interrumpan total o parcialmente las clases o alteren sustancialmente la jornada.')
on conflict (id) do nothing;

insert into public.convivencia_normative_correspondence (disposition_id, protocol_id, status, notes)
select v.disposition_id::uuid, v.protocol_id::uuid, v.status, v.notes
from (values
  ('00000000-0000-4000-c000-000000000001', null, 'requiere_revision_rice', 'El RICE usa mayoritariamente "Encargado(a) de Convivencia Escolar" (p.ej. p.64-68) y una vez "Coordinador de Convivencia Escolar" (p.69), pero no define un equipo con dedicación exclusiva ni perfil aprobado por el sostenedor como exige la ley.'),
  ('00000000-0000-4000-c000-000000000002', null, 'requiere_revision_rice', 'No se identificó un "Plan de Gestión de Convivencia Educativa" como instrumento propio dentro del RICE revisado.'),
  ('00000000-0000-4000-c000-000000000003', null, 'requiere_revision_rice', 'No se identificó explícitamente un canal de denuncia con reserva de identidad garantizada en el texto revisado.'),
  ('00000000-0000-4000-c000-000000000004', '00000000-0000-4000-b000-000000000002', 'requiere_revision_rice', 'El Protocolo de Maltrato Escolar define plazos internos (reporte 24h, investigación 5 días hábiles) pero no un tope máximo de 2 meses explícito como exige la ley.'),
  ('00000000-0000-4000-c000-000000000005', '00000000-0000-4000-b000-000000000002', 'requiere_revision_rice', 'DISCREPANCIA DETECTADA: el RICE, en el procedimiento de activación de expulsión (p.49), fija un plazo máximo de suspensión cautelar de 10 días hábiles; la Ley 21.809 permite hasta 15 días hábiles. No es un incumplimiento (el RICE es más restrictivo), pero debe revisarse para uniformar criterios.'),
  ('00000000-0000-4000-c000-000000000006', null, 'requiere_revision_rice', 'Consecuencia directa de no existir aún un Plan de Gestión de Convivencia formal.'),
  ('00000000-0000-4000-c000-000000000007', null, 'requiere_revision_rice', 'El RICE no contempla un procedimiento de revisión de mochilas/pertenencias. La propia Ley 21.827 (artículo transitorio) exige incorporarlo al reglamento interno antes de poder aplicarlo.'),
  ('00000000-0000-4000-c000-000000000008', null, 'requiere_revision_rice', 'No se identificó una regulación explícita del deber de asistencia de apoderados a reuniones periódicas en el texto revisado.'),
  ('00000000-0000-4000-c000-000000000009', '00000000-0000-4000-b000-000000000005', 'requiere_revision_rice', 'El Protocolo de Maltrato de Estudiante a Adulto contempla citación al apoderado (24h) pero no la obligatoriedad de comparecencia ni el valor de "antecedente suficiente" del relato del profesional.'),
  ('00000000-0000-4000-c000-000000000010', null, 'requiere_revision_rice', 'El RICE no contempla una prohibición de vestimentas/accesorios que impidan la identificación facial. La propia Ley 21.827 (artículo transitorio) exige incorporarlo al reglamento interno antes de poder aplicarlo.'),
  ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-b000-000000000018', 'requiere_revision_rice', 'El Procedimiento para el Abordaje de Conflictos con Apoderados (p.111-113) regula medidas formativas y reparatorias, pero no se confirmó una facultad de suspensión del derecho de ingreso al establecimiento.'),
  ('00000000-0000-4000-c000-000000000012', '00000000-0000-4000-b000-000000000017', 'contemplado_rice', 'Correspondencia directa confirmada en el texto del RICE.'),
  ('00000000-0000-4000-c000-000000000013', null, 'contemplado_rice', 'Correspondencia directa confirmada en el texto del RICE.'),
  ('00000000-0000-4000-c000-000000000014', '00000000-0000-4000-b000-000000000002', 'contemplado_rice', 'El Protocolo de Maltrato Escolar y el de Maltrato de Estudiante a Adulto ya contemplan "intervención inmediata" y "medidas iniciales de resguardo" ante agresiones, en línea con esta disposición general.'),
  ('00000000-0000-4000-c000-000000000015', null, 'requiere_revision_rice', 'No se identificó en el RICE una calificación explícita de "amenaza" vinculada a la interrupción de clases o alteración sustancial de la jornada, como sí lo hace ahora la Ley 21.827.')
) as v(disposition_id, protocol_id, status, notes)
where not exists (
  select 1 from public.convivencia_normative_correspondence c where c.disposition_id = v.disposition_id::uuid
);

-- =========================================================================
-- 4) Matriz de decisión normativa
-- =========================================================================
create table if not exists public.convivencia_normative_rules (
  id uuid primary key default gen_random_uuid(),
  case_type_id uuid not null references public.convivencia_case_types(id) on delete cascade,
  protocol_id uuid references public.convivencia_protocols(id) on delete cascade,
  disposition_id uuid references public.convivencia_normative_dispositions(id) on delete cascade,
  priority int not null default 0,
  rationale text not null,
  active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.convivencia_normative_rules
  add column if not exists disposition_id uuid references public.convivencia_normative_dispositions(id) on delete cascade;

-- Caso B del motor normativo: una regla puede citar una disposición legal
-- (Ley 21.809 / Ley 21.827) que todavía no tiene protocolo equivalente en
-- el RICE ("requiere revisión del RICE"), sin inventar un protocolo solo
-- para satisfacer una constraint. protocol_id debe poder quedar NULL en
-- ese caso -- la FK hacia convivencia_protocols se mantiene intacta para
-- cuando sí tenga valor. DROP NOT NULL es un no-op seguro si la columna
-- ya era nullable (por ejemplo, en una ejecución de 0028 ya corregida).
alter table public.convivencia_normative_rules
  alter column protocol_id drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'convivencia_normative_rules_target_chk'
  ) then
    alter table public.convivencia_normative_rules
      add constraint convivencia_normative_rules_target_chk
      check (protocol_id is not null or disposition_id is not null);
  end if;
end $$;

create index if not exists convivencia_normative_rules_case_type_idx on public.convivencia_normative_rules (case_type_id) where active;

insert into public.convivencia_normative_rules (case_type_id, protocol_id, disposition_id, priority, rationale, created_by)
select ct.id, pr.protocol_id::uuid, pr.disposition_id::uuid, pr.prio, pr.rationale, (select id from public.profiles order by created_at limit 1)
from (values
  ('agresion_fisica', '00000000-0000-4000-b000-000000000002', null, 0, 'Agresión física entre estudiantes corresponde al Protocolo de Maltrato Escolar (p. 64-65).'),
  ('agresion_fisica', '00000000-0000-4000-b000-000000000005', null, 1, 'Si la agresión física es de un estudiante hacia un adulto, aplica este protocolo específico (p. 66-67).'),
  ('agresion_fisica', null, '00000000-0000-4000-c000-000000000014', 2, 'Respaldo adicional: Ley 21.827 habilita medidas inmediatas, proporcionales y fundadas ante violencia física (Art. 1, nuevo inciso final art. 10 LGE).'),
  ('agresion_verbal', '00000000-0000-4000-b000-000000000002', null, 0, 'Agresión verbal entre estudiantes corresponde al Protocolo de Maltrato Escolar (p. 64-65).'),
  ('acoso_escolar', '00000000-0000-4000-b000-000000000002', null, 0, 'El RICE no tiene un protocolo específico de "acoso escolar"; el Maltrato Escolar es el más cercano por hostigamiento reiterado (p. 64-65). Revisar si corresponde protocolo específico.'),
  ('ciberacoso', '00000000-0000-4000-b000-000000000002', null, 0, 'Mismo criterio que acoso escolar -- sin protocolo específico de ciberacoso en el RICE actual (p. 64-65).'),
  ('discriminacion', '00000000-0000-4000-b000-000000000002', null, 0, 'Sin protocolo específico de discriminación en el RICE; se sugiere Maltrato Escolar como punto de partida (p. 64-65).'),
  ('situacion_adulto_estudiante', '00000000-0000-4000-b000-000000000003', null, 0, 'Corresponde directamente al Protocolo de Maltrato y/o Vulneración de Derechos de Adulto a Estudiante (p. 65-66).'),
  ('situacion_adulto_estudiante', '00000000-0000-4000-b000-000000000004', null, 1, 'Si los hechos son de connotación sexual, activar además el Protocolo de Abuso Sexual (p. 66).'),
  ('situacion_entre_adultos', '00000000-0000-4000-b000-000000000006', null, 0, 'Corresponde al Protocolo de Actuación ante Maltrato entre Adultos (p. 67-68).'),
  ('situacion_entre_adultos', '00000000-0000-4000-b000-000000000018', null, 1, 'Si involucra apoderados, aplica además el Procedimiento para el Abordaje de Conflictos con Apoderados (p. 111-113).'),
  ('situacion_entre_adultos', null, '00000000-0000-4000-c000-000000000011', 2, 'Si un apoderado agredió a un funcionario o estudiante, revisar la facultad de suspensión de ingreso de la Ley 21.827 (Art. 7) -- requiere revisión del RICE antes de aplicarla.'),
  ('situacion_fuera_establecimiento', '00000000-0000-4000-b000-000000000018', null, 0, 'El Procedimiento con Apoderados contempla expresamente hechos fuera del establecimiento cuando hay vínculo con la comunidad educativa (p. 111-113).'),
  ('incumplimiento_normas', '00000000-0000-4000-b000-000000000013', null, 0, 'Uso indebido de celular durante la jornada corresponde al Protocolo de Uso de Teléfonos Celulares (p. 99-100).'),
  ('incumplimiento_normas', '00000000-0000-4000-b000-000000000017', null, 1, 'Alternativamente, el Protocolo de Dispositivos Móviles Electrónicos (p. 107-110), según el dispositivo involucrado.'),
  ('incumplimiento_normas', null, '00000000-0000-4000-c000-000000000007', 2, 'Si el incumplimiento involucra el ingreso de un elemento peligroso, revisar la facultad de revisión de mochilas de la Ley 21.827 (Art. 1, 16 J) -- requiere revisión del RICE antes de aplicarla.'),
  ('situacion_aula', null, '00000000-0000-4000-c000-000000000015', 0, 'Si la situación implica una amenaza que interrumpe o altera sustancialmente la jornada, revisar la Ley 21.827 (Art. 4) -- requiere revisión del RICE antes de aplicarla como procedimiento propio.')
) as pr(case_type_code, protocol_id, disposition_id, prio, rationale)
join public.convivencia_case_types ct on ct.code = pr.case_type_code
where not exists (
  select 1 from public.convivencia_normative_rules r
  where r.case_type_id = ct.id and r.rationale = pr.rationale
);

-- =========================================================================
-- 5) Trazabilidad de sugerencias
-- =========================================================================
create table if not exists public.convivencia_normative_suggestions (
  id uuid primary key default gen_random_uuid(),
  situation_id uuid references public.convivencia_situations(id) on delete cascade,
  case_id uuid references public.convivencia_cases(id) on delete cascade,
  generated_at timestamptz not null default now(),
  rules_snapshot jsonb not null,
  suggested_protocol_ids uuid[] not null default '{}',
  decision text not null default 'pendiente',
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_notes text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

alter table public.convivencia_normative_suggestions
  add column if not exists matrix_version text not null default 'v1',
  add column if not exists rice_version_id uuid references public.convivencia_normative_source_versions(id) on delete set null,
  add column if not exists final_protocol_id uuid references public.convivencia_protocols(id) on delete set null;

-- Reemplaza el check de "decision" por la versión final (4 acciones del
-- panel humano) sin importar si existía la versión antigua del enum o
-- ninguna todavía. Seguro: solo falla si ya hay filas con un valor fuera
-- de las 4 permitidas, lo cual no debería ocurrir (FASE 2 aún no está
-- publicada, no hay filas reales todavía).
alter table public.convivencia_normative_suggestions drop constraint if exists convivencia_normative_suggestions_decision_check;
alter table public.convivencia_normative_suggestions
  add constraint convivencia_normative_suggestions_decision_check
  check (decision in ('pendiente','protocolo_confirmado','protocolo_alternativo','sin_protocolo'));

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'convivencia_normative_suggestions_target_chk'
  ) then
    alter table public.convivencia_normative_suggestions
      add constraint convivencia_normative_suggestions_target_chk
      check (situation_id is not null or case_id is not null);
  end if;
end $$;

create index if not exists convivencia_normative_suggestions_situation_idx on public.convivencia_normative_suggestions (situation_id);
create index if not exists convivencia_normative_suggestions_case_idx on public.convivencia_normative_suggestions (case_id);

-- =========================================================================
-- RLS y policies -- recreadas de forma idempotente (drop if exists +
-- create), sin tocar ninguna fila. Mismo criterio que 0027: el motor
-- normativo completo queda fuera del alcance de inspectoria_general,
-- salvo la única excepción ya vigente para convivencia_situations (ver
-- sugerencias más abajo).
-- =========================================================================
alter table public.convivencia_normative_sources enable row level security;
alter table public.convivencia_normative_source_versions enable row level security;
alter table public.convivencia_normative_rules enable row level security;
alter table public.convivencia_normative_suggestions enable row level security;
alter table public.convivencia_normative_dispositions enable row level security;
alter table public.convivencia_normative_correspondence enable row level security;

drop policy if exists "convivencia_normative_sources_select" on public.convivencia_normative_sources;
create policy "convivencia_normative_sources_select" on public.convivencia_normative_sources
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_normative_sources_write" on public.convivencia_normative_sources;
create policy "convivencia_normative_sources_write" on public.convivencia_normative_sources
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "convivencia_normative_source_versions_select" on public.convivencia_normative_source_versions;
create policy "convivencia_normative_source_versions_select" on public.convivencia_normative_source_versions
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_normative_source_versions_write" on public.convivencia_normative_source_versions;
create policy "convivencia_normative_source_versions_write" on public.convivencia_normative_source_versions
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "convivencia_normative_rules_select" on public.convivencia_normative_rules;
create policy "convivencia_normative_rules_select" on public.convivencia_normative_rules
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_normative_rules_write" on public.convivencia_normative_rules;
create policy "convivencia_normative_rules_write" on public.convivencia_normative_rules
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "convivencia_normative_dispositions_select" on public.convivencia_normative_dispositions;
create policy "convivencia_normative_dispositions_select" on public.convivencia_normative_dispositions
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_normative_dispositions_write" on public.convivencia_normative_dispositions;
create policy "convivencia_normative_dispositions_write" on public.convivencia_normative_dispositions
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "convivencia_normative_correspondence_select" on public.convivencia_normative_correspondence;
create policy "convivencia_normative_correspondence_select" on public.convivencia_normative_correspondence
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']));
drop policy if exists "convivencia_normative_correspondence_write" on public.convivencia_normative_correspondence;
create policy "convivencia_normative_correspondence_write" on public.convivencia_normative_correspondence
  for all to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

drop policy if exists "convivencia_normative_suggestions_select" on public.convivencia_normative_suggestions;
create policy "convivencia_normative_suggestions_select" on public.convivencia_normative_suggestions
  for select to authenticated
  using (
    public.has_any_role(array['director','superadmin','convivencia'])
    or (
      situation_id is not null
      and exists (
        select 1 from public.convivencia_situations s
        where s.id = situation_id and s.reported_by = auth.uid()
      )
    )
  );
drop policy if exists "convivencia_normative_suggestions_insert" on public.convivencia_normative_suggestions;
create policy "convivencia_normative_suggestions_insert" on public.convivencia_normative_suggestions
  for insert to authenticated
  with check (
    public.has_any_role(array['director','superadmin','convivencia'])
    or (
      situation_id is not null
      and exists (
        select 1 from public.convivencia_situations s
        where s.id = situation_id and s.reported_by = auth.uid()
      )
    )
  );
drop policy if exists "convivencia_normative_suggestions_update" on public.convivencia_normative_suggestions;
create policy "convivencia_normative_suggestions_update" on public.convivencia_normative_suggestions
  for update to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia']))
  with check (public.has_any_role(array['director','superadmin','convivencia']));

grant select, insert, update, delete on public.convivencia_normative_sources to authenticated;
grant select, insert, update, delete on public.convivencia_normative_source_versions to authenticated;
grant select, insert, update, delete on public.convivencia_normative_rules to authenticated;
grant select, insert, update on public.convivencia_normative_suggestions to authenticated;
grant select, insert, update, delete on public.convivencia_normative_dispositions to authenticated;
grant select, insert, update, delete on public.convivencia_normative_correspondence to authenticated;
