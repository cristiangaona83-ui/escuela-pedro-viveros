-- 0070 · UTP también deshace resoluciones y edita los textos del Informe de Cierre
--
-- Solo cambia permisos. No modifica datos.

begin;

create or replace function public.reopen_promotion_case(p_case_id uuid, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.promotion_cases%rowtype;
  v_since timestamptz;
  v_folios text;
begin
  if not public.has_any_role(array['director','utp','superadmin']) then
    raise exception 'Solo Dirección o UTP pueden deshacer una resolución';
  end if;
  if coalesce(btrim(p_note), '') = '' then
    raise exception 'Indica el motivo';
  end if;
  select * into c from public.promotion_cases where id = p_case_id for update;
  if c.id is null then
    raise exception 'Expediente no encontrado';
  end if;
  select coalesce(c.confirmed_at, x.created_at) into v_since
  from (select 1) uno left join public.year_end_results x on x.student_id = c.student_id and x.academic_year_id = c.academic_year_id;
  if v_since is null then
    raise exception 'No hay una resolución que deshacer';
  end if;

  perform public._promotion_version(p_case_id, 'resolución deshecha: ' || btrim(p_note));

  with anulados as (
    update public.certificates set status = 'anulado'
    where student_id = c.student_id and academic_year_id = c.academic_year_id and cert_type = 'cierre_anio'
      and status = 'vigente' and issued_at >= v_since
    returning folio
  )
  select string_agg(folio, ', ') into v_folios from anulados;

  update public.promotion_files set label = 'ANULADO · ' || label
  where case_id = p_case_id and kind = 'informe' and label not like 'ANULADO%';

  update public.promotion_cases set
    status = 'en_analisis', decision = null, snapshot = null, fields = fields - 'confirmacion',
    confirmed_by = null, confirmed_at = null, updated_at = now()
  where id = p_case_id;

  perform set_config('app.promotion_confirm', '1', true);
  delete from public.year_end_results where student_id = c.student_id and academic_year_id = c.academic_year_id;
  perform set_config('app.promotion_confirm', '', true);

  perform public.log_audit('deshacer_resolucion_promocion', 'informes', 'promotion_cases', p_case_id::text,
    jsonb_build_object('motivo', btrim(p_note), 'informes_anulados', v_folios));
end;
$$;

-- UTP puede escribir únicamente la configuración de esos textos, ninguna otra.
drop policy if exists "config_write_textos_promocion" on public.school_config;
create policy "config_write_textos_promocion" on public.school_config for all to authenticated
  using (key = 'promotion_texts' and public.has_any_role(array['utp']))
  with check (key = 'promotion_texts' and is_public = false and public.has_any_role(array['utp']));

notify pgrst, 'reload schema';

commit;

select case when prosrc like '%''utp''%' then 'OK: permisos actualizados' else 'FALLA' end as resultado
from pg_proc where pronamespace = 'public'::regnamespace and proname = 'reopen_promotion_case';
