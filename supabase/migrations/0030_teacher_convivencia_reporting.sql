-- 0030_teacher_convivencia_reporting.sql
-- Acceso docente a Convivencia Educativa: SOLO "Informar situación" +
-- "Mis reportes" (sus propios reportes). Nada más del módulo.
--
-- Auditoría previa (0026-0029):
--  - convivencia_situations (0026) no tiene columnas para el estado
--    docente-facing (Recibido/En revisión/En gestión/Cerrado), ni
--    "atención prioritaria", ni curso -- se agregan aquí.
--  - convivencia_case_types_select (0026) está restringida a
--    director/superadmin/convivencia; docente necesita leerla (solo
--    lectura) para poblar el selector "tipo de situación" al informar.
--  - convivencia_situations_insert/select (0026) solo contemplan
--    director/superadmin/convivencia e inspectoria_general -- se agrega
--    docente con el mismo patrón ya usado para inspectoria_general
--    (reported_by = auth.uid()), sin tocar el acceso de inspectoria.
--  - convivencia_situation_students (0026) necesita una vía de
--    insert/select para docente, acotada a sus propias situaciones,
--    separada de la policy "write" (FOR ALL) ya existente para no darle
--    UPDATE/DELETE.
--  - convivencia_cases y el resto de tablas del expediente (medidas,
--    derivaciones, entrevistas, comunicaciones, adjuntos, motor
--    normativo, catálogo de protocolos) NO se tocan: docente sigue sin
--    ninguna policy ahí, por lo tanto sin ningún acceso (RLS deniega por
--    defecto). Así se cumple "no expedientes, no protocolos, no motor
--    normativo, no derivaciones/entrevistas/comunicaciones/documentos".
--  - inspectoria_general: ninguna de sus policies existentes se modifica
--    en este archivo -- se mantiene exactamente el acceso operacional ya
--    definido en 0026.
--
-- NO EJECUTAR TODAVÍA. Migración no destructiva e idempotente: ADD COLUMN
-- IF NOT EXISTS, y las policies se redefinen vía DROP POLICY IF EXISTS +
-- CREATE POLICY (solo cambia el predicado, nunca borra filas).

-- =========================================================================
-- 1) Columnas nuevas en convivencia_situations para el flujo docente.
-- =========================================================================
alter table public.convivencia_situations
  add column if not exists status text not null default 'recibido',
  add column if not exists priority_attention boolean not null default false,
  add column if not exists course_id uuid references public.courses(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'convivencia_situations_status_check'
  ) then
    alter table public.convivencia_situations
      add constraint convivencia_situations_status_check
      check (status in ('recibido','en_revision','en_gestion','cerrado'));
  end if;
end $$;

create index if not exists idx_convivencia_situations_reported_by on public.convivencia_situations (reported_by);
create index if not exists idx_convivencia_situations_status on public.convivencia_situations (status);

-- =========================================================================
-- 2) Catálogo de tipos de situación -- solo lectura para docente (para
--    poblar el selector "tipo de situación" al informar). No se toca el
--    acceso de escritura (sigue exclusivo de director/superadmin/
--    convivencia) ni se amplía el acceso de inspectoria_general.
-- =========================================================================
drop policy if exists "convivencia_case_types_select" on public.convivencia_case_types;
create policy "convivencia_case_types_select" on public.convivencia_case_types
  for select to authenticated
  using (public.has_any_role(array['director','superadmin','convivencia','docente']));

-- =========================================================================
-- 3) Situaciones: docente puede crear e insertar sus propios reportes, y
--    ver solo los que él mismo reportó. Mismo patrón ya usado para
--    inspectoria_general (reported_by = auth.uid()), sin modificar la
--    rama de inspectoria_general existente.
-- =========================================================================
drop policy if exists "convivencia_situations_select" on public.convivencia_situations;
create policy "convivencia_situations_select" on public.convivencia_situations
  for select to authenticated
  using (
    public.has_any_role(array['director','superadmin','convivencia'])
    or (
      public.has_role('inspectoria_general')
      and (reported_by = auth.uid() or (case_id is not null and public.convivencia_case_assigned(case_id)))
    )
    or (public.has_role('docente') and reported_by = auth.uid())
  );

drop policy if exists "convivencia_situations_insert" on public.convivencia_situations;
create policy "convivencia_situations_insert" on public.convivencia_situations
  for insert to authenticated
  with check (
    public.has_any_role(array['director','superadmin','convivencia','inspectoria_general','docente'])
    and (
      public.has_any_role(array['director','superadmin','convivencia'])
      or reported_by = auth.uid()
    )
  );

-- La policy de UPDATE (0026) ya cubre solo director/superadmin/convivencia
-- e inspectoria_general (reported_by = auth.uid()) -- no se modifica: el
-- docente NO puede editar su reporte después de enviarlo, solo verlo, tal
-- como pediste ("enviar el reporte", sin mención de edición posterior).
-- Tampoco hay ninguna policy de DELETE para nadie desde 0026 -- se
-- mantiene así: nadie puede eliminar reportes, ni siquiera el docente.

-- =========================================================================
-- 4) Estudiantes vinculados a la situación -- vía dedicada para docente
--    (insert + select), acotada a sus propias situaciones. La policy
--    "write" (FOR ALL) ya existente para director/superadmin/convivencia/
--    inspectoria_general no se toca -- así el docente nunca obtiene
--    UPDATE ni DELETE sobre esta tabla, solo lo estrictamente necesario
--    para registrar a los estudiantes de su propio reporte.
-- =========================================================================
drop policy if exists "convivencia_situation_students_select" on public.convivencia_situation_students;
create policy "convivencia_situation_students_select" on public.convivencia_situation_students
  for select to authenticated
  using (
    public.has_any_role(array['director','superadmin','convivencia'])
    or (
      public.has_role('inspectoria_general')
      and exists (
        select 1 from public.convivencia_situations s
        where s.id = situation_id
          and (s.reported_by = auth.uid() or (s.case_id is not null and public.convivencia_case_assigned(s.case_id)))
      )
    )
    or (
      public.has_role('docente')
      and exists (select 1 from public.convivencia_situations s where s.id = situation_id and s.reported_by = auth.uid())
    )
  );

drop policy if exists "convivencia_situation_students_docente_insert" on public.convivencia_situation_students;
create policy "convivencia_situation_students_docente_insert" on public.convivencia_situation_students
  for insert to authenticated
  with check (
    public.has_role('docente')
    and exists (select 1 from public.convivencia_situations s where s.id = situation_id and s.reported_by = auth.uid())
  );

grant select, insert on public.convivencia_situation_students to authenticated;
