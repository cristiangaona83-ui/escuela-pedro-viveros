-- 0076 · Convivencia Educativa y PIE también pueden eliminar una matrícula ingresada por error
--
-- Solo cambia un PERMISO: amplía la lista de roles de delete_enrollment_by_error
-- (0073). No borra ni modifica datos. La función conserva sus resguardos: no
-- elimina si ya hay asistencia o notas, y cada eliminación queda en la bitácora.
-- Ejecutar después de 0073 y 0075. Se puede ejecutar más de una vez.

begin;

do $$
declare
  v_oid oid;
  v_def text;
  v_new text := $lista$array['director','utp','superadmin','inspectoria_general','administrativo','convivencia','pie']$lista$;
begin
  select p.oid into v_oid from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname = 'delete_enrollment_by_error';
  if v_oid is null then
    raise exception 'Falta ejecutar antes la migración 0073 (eliminar matrícula por error)';
  end if;
  v_def := pg_get_functiondef(v_oid);
  if position(v_new in v_def) > 0 then
    return; -- ya actualizada
  end if;
  v_def := replace(v_def, $lista$array['director','utp','superadmin','inspectoria_general','administrativo']$lista$, v_new);
  if position(v_new in v_def) = 0 then
    raise exception 'No se encontró la lista de roles en delete_enrollment_by_error';
  end if;
  execute v_def;
end;
$$;

commit;

-- Verificación: debe decir "actualizada".
select case when pg_get_functiondef(p.oid) like '%''administrativo'',''convivencia'',''pie''%'
  then 'actualizada' else 'SIN actualizar' end as eliminar_matricula
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.proname = 'delete_enrollment_by_error';
