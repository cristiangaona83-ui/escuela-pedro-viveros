-- Verificación del año 2027 (solo lectura: es un único SELECT).
-- Compara cada tabla con el respaldo que dejó la migración 0063 y resume el estado.
with t as (
  select tablename, left('pre2027_' || tablename, 63) as respaldo
  from pg_tables
  where schemaname = 'public' and tablename <> 'audit_logs'
),
d as (
  select tablename,
    ((xpath('/row/c/text()', query_to_xml(format(
      'select count(*) as c from (
         select (to_jsonb(b) - array[''homeroom_name'',''combined_group'',''signed_record_filed_at'',''signed_record_filed_by''])::text from respaldos.%I b
         except all
         select (to_jsonb(p) - array[''homeroom_name'',''combined_group'',''signed_record_filed_at'',''signed_record_filed_by''])::text from public.%I p
       ) x', respaldo, tablename), false, true, '')))[1])::text::bigint as cambios
  from t
  where to_regclass('respaldos.' || quote_ident(respaldo)) is not null
),
y as (select id from public.academic_years where year = 2027),
pre as (
  select r.* from public.prematricula_requests r
  join public.prematricula_campaigns c on c.id = r.campaign_id
  join y on y.id = c.academic_year_id
)
select seccion, detalle, resultado from (
  select 1 as orden, 'Respaldo' as seccion, 'Tablas comparadas' as detalle, count(*)::text as resultado from d
  union all
  select 2, 'Cambió desde el respaldo', tablename, cambios::text from d where cambios > 0
  union all
  select 3, 'Matrículas', a.year::text || ' activas', count(*)::text
    from public.enrollments e join public.academic_years a on a.id = e.academic_year_id
    where e.status = 'activa' and a.year in (2026, 2027) group by a.year
  union all
  select 4, 'Pre-matrículas 2027', coalesce(level_requested, 'Sin curso') || ' · ' || status, count(*)::text
    from pre group by level_requested, status
  union all
  select 5, 'Pre-matrículas 2027', 'TOTAL solicitudes (RUN distintos)',
    count(*)::text || ' (' || count(distinct upper(regexp_replace(coalesce(student_run, ''), '[.\s-]', '', 'g')))::text || ')'
    from pre
  union all
  select 6, 'Permisos', p.full_name,
    (case when p.active then 'activa · ' else 'INACTIVA · ' end) || coalesce(string_agg(r.code, ', '), 'SIN ROLES')
    from public.profiles p
    left join public.user_roles ur on ur.user_id = p.id
    left join public.roles r on r.id = ur.role_id
    where lower(p.full_name) like '%acevedo%'
    group by p.id, p.full_name, p.active
) q
order by orden, detalle;
