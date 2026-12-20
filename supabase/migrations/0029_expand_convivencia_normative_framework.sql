-- 0029_expand_convivencia_normative_framework.sql
-- Amplía el Marco Normativo (0027/0028, ya ejecutadas) para cubrir de
-- forma sistemática las principales normas aplicables a un establecimiento
-- de educación parvularia y básica en Chile.
--
-- Auditoría previa (0027/0028): convivencia_normative_sources ya soporta
-- code/title/reference_name/source_type/official_url/published_date/
-- in_force_date/materia/relation_to_rice_summary/display_priority. NO
-- soporta: aplicabilidad, ámbito, estado normativo, última verificación,
-- ni el tipo 'politica_publica', ni el estado 'parcialmente_contemplado'
-- en la correspondencia con el RICE. Por eso se requiere esta migración.
--
-- Todas las fuentes nuevas fueron verificadas EN VIVO contra bcn.cl
-- (Biblioteca del Congreso Nacional / LeyChile) navegando cada norma por
-- su idNorma real -- no se usaron blogs, fundaciones ni noticias como
-- fuente de las reglas. La Política Nacional de Convivencia Educativa se
-- verificó contra el sitio oficial de Mineduc. idNorma verificados en
-- esta sesión:
--   LGE consolidada (DFL 2/2010): idNorma=1014974
--   Ley 20.536:                   idNorma=1030087
--   Ley 20.609:                   idNorma=1042092
--   Ley 20.845:                   idNorma=1078172
--   Ley 21.128:                   idNorma=1127100
--   Ley 21.430:                   idNorma=1173643
--   Ley 21.545:                   idNorma=1190123
--   Ley 21.801:                   idNorma=1221284
--   Ley 21.369:                   idNorma=1165023
--   (Ley 21.809 idNorma=1222799 y Ley 21.827 idNorma=1226950 ya estaban
--    verificadas y cargadas desde 0027/0028 -- no se duplican.)
--
-- NO EJECUTAR TODAVÍA. No modifica 0027 ni 0028. Migración no destructiva
-- e idempotente: ADD COLUMN IF NOT EXISTS, ALTER de constraints vía
-- DROP CONSTRAINT IF EXISTS + ADD CONSTRAINT (redefine solo la regla, no
-- borra filas), y todos los seeds usan ON CONFLICT / UPDATE dirigido para
-- no duplicar ni pisar datos que no correspondan.

-- =========================================================================
-- 1) Nuevos campos de clasificación en fuentes normativas y disposiciones.
-- =========================================================================
-- El incidente de disposition_id (ver sección 4-bis más abajo) mostró que
-- no se puede asumir con certeza qué columnas de 0027/0028 llegaron a
-- crearse en el estado real de Supabase. Por eso, además de las columnas
-- nuevas de esta migración, se reafirman aquí -- con IF NOT EXISTS, sin
-- costo si ya existen -- las columnas de 0027/0028 que los INSERT de esta
-- misma migración (sección 3) necesitan sobre convivencia_normative_sources.
alter table public.convivencia_normative_sources
  add column if not exists reference_name text,
  add column if not exists published_date date,
  add column if not exists in_force_date date,
  add column if not exists materia text,
  add column if not exists relation_to_rice_summary text,
  add column if not exists display_priority int not null default 100,
  add column if not exists aplicabilidad text,
  add column if not exists ambito text,
  add column if not exists estado_normativo text,
  add column if not exists last_verified_at timestamptz,
  add column if not exists consolidated_in_source_id uuid references public.convivencia_normative_sources(id) on delete set null;

alter table public.convivencia_normative_dispositions
  add column if not exists aplicabilidad text;

-- Amplía el tipo de fuente para admitir políticas públicas (orientadoras,
-- nunca "ley") sin perder el check existente para los demás valores.
alter table public.convivencia_normative_sources drop constraint if exists convivencia_normative_sources_source_type_check;
alter table public.convivencia_normative_sources
  add constraint convivencia_normative_sources_source_type_check
  check (source_type in ('reglamento_interno','ley','decreto','circular','politica_publica','otro'));

alter table public.convivencia_normative_sources drop constraint if exists convivencia_normative_sources_aplicabilidad_check;
alter table public.convivencia_normative_sources
  add constraint convivencia_normative_sources_aplicabilidad_check
  check (aplicabilidad is null or aplicabilidad in
    ('directamente_aplicable','complementaria','orientadora','requiere_incorporacion_rice','no_aplica'));

alter table public.convivencia_normative_dispositions drop constraint if exists convivencia_normative_dispositions_aplicabilidad_check;
alter table public.convivencia_normative_dispositions
  add constraint convivencia_normative_dispositions_aplicabilidad_check
  check (aplicabilidad is null or aplicabilidad in
    ('directamente_aplicable','complementaria','orientadora','requiere_incorporacion_rice','no_aplica'));

alter table public.convivencia_normative_sources drop constraint if exists convivencia_normative_sources_estado_normativo_check;
alter table public.convivencia_normative_sources
  add constraint convivencia_normative_sources_estado_normativo_check
  check (estado_normativo is null or estado_normativo in ('vigente','modificada','derogada','pendiente_revision'));

-- La correspondencia con el RICE gana un cuarto estado intermedio
-- ("parcialmente contemplado") -- no declara incumplimiento, solo matiza
-- entre "sí" / "en parte" / "no todavía" / "no aplica".
alter table public.convivencia_normative_correspondence drop constraint if exists convivencia_normative_correspondence_status_check;
alter table public.convivencia_normative_correspondence
  add constraint convivencia_normative_correspondence_status_check
  check (status in ('contemplado_rice','parcialmente_contemplado','requiere_revision_rice','no_aplica'));

-- =========================================================================
-- 2) Actualiza las fuentes ya cargadas (0027/0028) con la clasificación
--    nueva, sin tocar título/fechas/urls ya correctos.
-- =========================================================================
update public.convivencia_normative_sources set
  aplicabilidad = 'directamente_aplicable',
  ambito = 'parvularia_basica_media',
  estado_normativo = 'vigente',
  last_verified_at = now(),
  official_url = coalesce(official_url, 'https://www.bcn.cl/leychile/navegar?idNorma=1221284')
where code = 'LEY_21801';

update public.convivencia_normative_sources set
  aplicabilidad = 'directamente_aplicable',
  ambito = 'parvularia_basica_media',
  estado_normativo = 'vigente',
  last_verified_at = now(),
  official_url = coalesce(official_url, 'https://www.bcn.cl/leychile/navegar?idNorma=1127100'),
  published_date = coalesce(published_date, date '2018-12-27')
where code = 'LEY_21128';

update public.convivencia_normative_sources set
  aplicabilidad = 'directamente_aplicable',
  ambito = 'parvularia_basica_media',
  estado_normativo = 'vigente',
  last_verified_at = now()
where code in ('LEY_21809','LEY_21827');

-- =========================================================================
-- 3) Fuentes nuevas -- núcleo legal, marco orientador y ley excluida.
-- =========================================================================
insert into public.convivencia_normative_sources
  (id, code, title, reference_name, source_type, official_url, published_date, in_force_date,
   materia, relation_to_rice_summary, display_priority, aplicabilidad, ambito, estado_normativo, last_verified_at) values

  ('00000000-0000-4000-a000-000000000006', 'LGE_DFL2_2010',
   'DFL N° 2, de 2010, del Ministerio de Educación -- fija texto refundido, coordinado y sistematizado de la Ley N° 20.370 con las normas no derogadas del DFL N° 1, de 2005 (Ley General de Educación, texto consolidado)',
   'Ley General de Educación (LGE, texto consolidado)', 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1014974', date '2010-07-02', date '2010-07-02',
   'Marco general del sistema educativo chileno: niveles y modalidades, principios de convivencia educativa (Título Preliminar, Párrafo 3°), reglamento interno, y las materias que las leyes modificatorias (20.536, 21.809, 21.827) van incorporando directamente a este mismo texto.',
   'Es el texto consolidado que el RICE debe seguir en materia de contenidos mínimos del reglamento interno (art. 16 E) -- ver disposiciones ya cargadas bajo Ley 21.809 y Ley 21.827, que modifican este mismo DFL.',
   2, 'directamente_aplicable', 'parvularia_basica_media', 'vigente', now()),

  ('00000000-0000-4000-a000-000000000007', 'LEY_20536',
   'Ley N° 20.536 -- Sobre Violencia Escolar', null, 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1030087', date '2011-09-17', date '2011-09-17',
   'Modificó por primera vez la LGE para introducir el concepto de convivencia escolar, la figura del encargado de convivencia y el reglamento interno con protocolos de actuación frente a la violencia escolar.',
   'Norma histórica: sus modificaciones a la LGE fueron sucesivamente reemplazadas por la Ley 21.809 (2026). Para la operación actual del establecimiento debe priorizarse el texto consolidado de la LGE, no el articulado original de esta ley.',
   2, 'complementaria', 'parvularia_basica_media', 'modificada', now()),

  ('00000000-0000-4000-a000-000000000008', 'LEY_20609',
   'Ley N° 20.609 -- Establece Medidas contra la Discriminación', null, 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1042092', date '2012-07-24', date '2012-07-24',
   'Establece la acción judicial de no discriminación arbitraria y define las categorías de discriminación arbitraria (raza, sexo, orientación sexual, discapacidad, apariencia personal, entre otras), aplicable transversalmente, no exclusiva del ámbito educacional.',
   'El RICE no tiene un protocolo específico de discriminación (ver disposición y correspondencia cargadas más abajo) -- esta ley es el fundamento legal complementario mientras esa revisión no se realice.',
   3, 'complementaria', 'general', 'vigente', now()),

  ('00000000-0000-4000-a000-000000000009', 'LEY_20845',
   'Ley N° 20.845 -- de Inclusión Escolar que Regula la Admisión de los y las Estudiantes, Elimina el Financiamiento Compartido y Prohíbe el Lucro en Establecimientos Educacionales que Reciben Aportes del Estado', 'Ley de Inclusión Escolar', 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1078172', date '2015-06-08', date '2015-06-08',
   'Regula los procesos de admisión escolar (prohíbe la selección arbitraria), elimina el financiamiento compartido y prohíbe el lucro en establecimientos que reciben aportes del Estado.',
   'Incide principalmente en procesos de admisión/matrícula, no en la gestión de casos de convivencia -- se registra como marco complementario, sin correspondencia directa con protocolos de actuación del RICE.',
   3, 'complementaria', 'parvularia_basica_media', 'vigente', now()),

  ('00000000-0000-4000-a000-00000000000a', 'LEY_21430',
   'Ley N° 21.430 -- Sobre Garantías y Protección Integral de los Derechos de la Niñez y Adolescencia', null, 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1173643', date '2022-03-15', date '2022-03-15',
   'Crea el Sistema de Garantías y Protección Integral de los Derechos de la Niñez y Adolescencia; establece principios, derechos y el deber general de denunciar vulneraciones de derechos.',
   'Ya es el fundamento jurídico citado por el protocolo real "Obligación de denunciar vulneraciones de derechos de estudiantes" del RICE (p. 64) -- ver correspondencia cargada más abajo.',
   2, 'directamente_aplicable', 'parvularia_basica_media', 'vigente', now()),

  ('00000000-0000-4000-a000-00000000000b', 'LEY_21545',
   'Ley N° 21.545 -- Establece la Promoción de la Inclusión, la Atención Integral, y la Protección de los Derechos de las Personas con Trastorno del Espectro Autista en el Ámbito Social, de Salud y Educación', 'Ley TEA', 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1190123', date '2023-03-10', date '2023-03-10',
   'Su Título IV regula expresamente los derechos de niños, niñas, adolescentes y personas adultas con TEA en el ámbito educacional.',
   'Ya es el fundamento jurídico citado por el protocolo real "Protocolo de Respuesta y Atención de Desregulación Emocional y Conductual con NNA en el Espectro Autista (TEA)" del RICE (p. 70-73) -- ver correspondencia cargada más abajo.',
   2, 'directamente_aplicable', 'parvularia_basica_media', 'vigente', now()),

  ('00000000-0000-4000-a000-00000000000c', 'PNCE_2024_2030',
   'Política Nacional de Convivencia Educativa 2024-2030', 'PNCE 2024-2030', 'politica_publica',
   'https://convivenciaparaciudadania.mineduc.cl/pnce2024-2030/', date '2024-05-01', date '2024-05-01',
   'Marco orientador del Ministerio de Educación para la promoción de la buena convivencia, el buen trato, la prevención, la inclusión, la participación y la gestión colaborativa de conflictos en toda la comunidad educativa, con un Plan de Acción hasta 2030.',
   'Es un instrumento orientador, no normativo -- puede inspirar acciones preventivas y formativas del RICE, pero NUNCA debe usarse por sí sola como fundamento de una sanción o medida disciplinaria (ver aplicabilidad = orientadora).',
   4, 'orientadora', 'parvularia_basica_media', 'vigente', now()),

  ('00000000-0000-4000-a000-00000000000d', 'LEY_21369',
   'Ley N° 21.369 -- Regula el Acoso Sexual, la Violencia y la Discriminación de Género en el Ámbito de la Educación Superior', null, 'ley',
   'https://www.bcn.cl/leychile/navegar?idNorma=1165023', date '2021-09-15', date '2021-09-15',
   'Obliga a las instituciones de educación superior a contar con una política integral contra el acoso sexual, la violencia y la discriminación de género.',
   'NO aplica a este establecimiento (educación parvularia y básica). Se mantiene en el catálogo únicamente como referencia normativa externa -- no debe generar sugerencias, activar protocolos, justificar medidas ni aparecer como fundamento legal de un caso escolar.',
   99, 'no_aplica', 'educacion_superior', 'vigente', now())
on conflict (id) do nothing;

-- Encadena las leyes modificatorias históricas de la LGE con el texto
-- consolidado vigente, para que el motor priorice siempre este último.
update public.convivencia_normative_sources
set consolidated_in_source_id = '00000000-0000-4000-a000-000000000006'
where code in ('LEY_20536','LEY_21809','LEY_21827');

-- =========================================================================
-- 4) Disposiciones y correspondencia nuevas -- solo donde hay
--    correspondencia real ya verificada en el texto del RICE. No se
--    inventan relaciones para tipos de caso sin sustento textual.
-- =========================================================================
insert into public.convivencia_normative_dispositions (id, source_id, article_ref, materia, summary, aplicabilidad) values
  ('00000000-0000-4000-c000-000000000016', '00000000-0000-4000-a000-00000000000a', 'Arts. 13-14', 'Deber de denunciar vulneraciones de derechos',
   'Fundamenta el deber de todo funcionario de denunciar hechos que constituyan vulneración de derechos o delito contra un NNA.', 'directamente_aplicable'),
  ('00000000-0000-4000-c000-000000000017', '00000000-0000-4000-a000-00000000000b', 'Título IV', 'Derechos de NNA con TEA en el ámbito educacional',
   'Regula los derechos de estudiantes con TEA y obliga a los establecimientos a incorporar instrumentos de gestión como el Plan de Acompañamiento Emocional y Conductual.', 'directamente_aplicable'),
  ('00000000-0000-4000-c000-000000000018', '00000000-0000-4000-a000-000000000008', 'Art. 2', 'Categorías de discriminación arbitraria',
   'Define las categorías de discriminación arbitraria (raza, sexo, orientación sexual, discapacidad, apariencia personal, entre otras) aplicables como fundamento legal general.', 'complementaria')
on conflict (id) do nothing;

insert into public.convivencia_normative_correspondence (disposition_id, protocol_id, status, notes)
select v.disposition_id::uuid, v.protocol_id::uuid, v.status, v.notes
from (values
  ('00000000-0000-4000-c000-000000000016', '00000000-0000-4000-b000-000000000001', 'contemplado_rice', 'Correspondencia directa: el protocolo "Obligación de denunciar" del RICE (p. 64) cita expresamente estos artículos.'),
  ('00000000-0000-4000-c000-000000000017', '00000000-0000-4000-b000-000000000008', 'contemplado_rice', 'Correspondencia directa: el RICE menciona expresamente la Ley 21.545 como fundamento del Protocolo de Desregulación Emocional y Conductual TEA (p. 70).'),
  ('00000000-0000-4000-c000-000000000018', null, 'requiere_revision_rice', 'El RICE no tiene un protocolo específico de discriminación (mismo hallazgo ya registrado para el case_type "discriminacion" en la matriz de 0027/0028); esta ley es su fundamento legal complementario mientras esa revisión no se realice.')
) as v(disposition_id, protocol_id, status, notes)
where not exists (
  select 1 from public.convivencia_normative_correspondence c where c.disposition_id = v.disposition_id::uuid
);

-- =========================================================================
-- 4-bis) Blindaje de convivencia_normative_rules.disposition_id.
--
-- 0028 ya debía haber agregado esta columna (ALTER ... ADD COLUMN IF NOT
-- EXISTS disposition_id), pero la ejecución en vivo mostró
-- "column disposition_id ... does not exist" justo en el seed de más
-- abajo -- es decir, en el estado real de Supabase esa columna no llegó a
-- crearse (sea cual sea la causa exacta). En vez de asumir qué versión de
-- 0028 quedó aplicada, 0029 se vuelve autosuficiente: agrega la columna y
-- su FK aquí mismo, de forma idempotente, ANTES de cualquier INSERT que
-- la use. No depende de que 0028 la haya creado.
--
-- Orden aplicado: fuentes (secciones 1-3, ya completas arriba) ->
-- disposiciones (sección 4, ya completa arriba) -> disposition_id + FK en
-- rules (aquí) -> seeds de reglas (justo debajo).
-- =========================================================================

-- Columna nullable -- una regla puede basarse solo en RICE/protocolo
-- (protocol_id con valor, disposition_id NULL) o solo en una disposición
-- legal sin protocolo equivalente todavía (protocol_id NULL, disposition_id
-- con valor). Nunca se declara NOT NULL.
alter table public.convivencia_normative_rules
  add column if not exists disposition_id uuid;

-- FK hacia la tabla real de disposiciones, agregada por nombre explícito
-- y verificada por existencia -- así funciona igual sin importar si la
-- columna ya existía (de una ejecución previa) o se acaba de crear arriba.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'convivencia_normative_rules_disposition_id_fkey'
  ) then
    alter table public.convivencia_normative_rules
      add constraint convivencia_normative_rules_disposition_id_fkey
      foreign key (disposition_id) references public.convivencia_normative_dispositions(id) on delete cascade;
  end if;
end $$;

-- Confirma también que protocol_id siga siendo nullable (ya corregido en
-- 0028): no-op seguro si ya lo era.
alter table public.convivencia_normative_rules
  alter column protocol_id drop not null;

-- Re-verifica el check "al menos uno de los dos" (protocolo o
-- disposición). Si en el estado real disposition_id tampoco tenía esta
-- constraint todavía, se agrega ahora que la columna ya existe con
-- certeza.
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

-- Índice de apoyo para el motor de sugerencias al filtrar por disposición.
create index if not exists convivencia_normative_rules_disposition_idx
  on public.convivencia_normative_rules (disposition_id) where disposition_id is not null;

-- Regla adicional de la matriz: vincula el case_type "discriminacion" con
-- el fundamento legal de la Ley 20.609, complementando (sin reemplazar)
-- la regla ya existente que apunta al Protocolo de Maltrato Escolar.
insert into public.convivencia_normative_rules (case_type_id, protocol_id, disposition_id, priority, rationale, created_by)
select ct.id, null, '00000000-0000-4000-c000-000000000018'::uuid, 2,
       'Fundamento legal complementario: Ley 20.609 define las categorías de discriminación arbitraria. El RICE no tiene protocolo específico -- requiere revisión del RICE antes de usarse como procedimiento propio.',
       (select id from public.profiles order by created_at limit 1)
from public.convivencia_case_types ct
where ct.code = 'discriminacion'
and not exists (
  select 1 from public.convivencia_normative_rules r
  where r.case_type_id = ct.id and r.disposition_id = '00000000-0000-4000-c000-000000000018'::uuid
);
