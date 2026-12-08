-- 0068 · Promover no exige completar el informe en la plataforma
--
-- Solo reemplaza la función que registra la resolución. No cambia datos.
-- La repitencia sigue exigiendo su respaldo.

begin;

create or replace function public.register_promotion_resolution(p_case_id uuid, p jsonb, p_snapshot jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c public.promotion_cases%rowtype;
  v_status text := p->>'status';
  v_mode text := coalesce(p->>'mode', 'simplificado');
  v_plan text := btrim(coalesce(p->>'accompaniment', ''));
  v_reasons text[];
  v_key text;
begin
  if not public.has_any_role(array['director','utp','superadmin']) then
    raise exception 'Solo Dirección o UTP pueden registrar la resolución';
  end if;
  if v_status is null or v_status not in ('promovido','repitente','pendiente') then
    raise exception 'Indica la decisión';
  end if;
  if v_mode not in ('simplificado','externo') then
    raise exception 'Modalidad no válida';
  end if;
  select * into c from public.promotion_cases where id = p_case_id for update;
  if c.id is null then
    raise exception 'Expediente no encontrado';
  end if;
  if c.status = 'resuelto' then
    raise exception 'La resolución ya está confirmada: Dirección debe reabrirla para modificarla';
  end if;

  v_reasons := array(
    select distinct r from unnest(c.reasons || array(select jsonb_array_elements_text(coalesce(p_snapshot->'reasons', '[]'::jsonb)))) r
  );

  update public.promotion_cases set
    reasons = v_reasons,
    fields = c.fields || coalesce(p->'fields', '{}'::jsonb),
    foundations = coalesce(nullif(btrim(coalesce(p->>'foundations', '')), ''), c.foundations),
    decision = case when v_status = 'pendiente' then null else v_status end,
    report_mode = v_mode,
    status = 'pendiente_resolucion',
    updated_at = now()
  where id = p_case_id
  returning * into c;

  if v_plan <> '' then
    insert into public.promotion_accompaniments (case_id, plan, updated_by)
    values (p_case_id, jsonb_build_object('acciones', v_plan), auth.uid())
    on conflict (case_id) do update set
      plan = public.promotion_accompaniments.plan || excluded.plan, updated_by = excluded.updated_by, updated_at = now();
  end if;

  if v_status = 'pendiente' then
    perform public._promotion_version(p_case_id, 'pendiente de resolución');
    return;
  end if;

  if coalesce(array_length(v_reasons, 1), 0) = 0 then
    raise exception 'Falta el motivo del análisis';
  end if;
  if v_status = 'promovido' then
    -- Promoción: basta la confirmación de quien resuelve. El informe es opcional en la plataforma.
    if v_reasons && array['asistencia','rendimiento'] and coalesce(p->'fields'->>'confirmacion', '') <> 'si' then
      raise exception 'Falta la confirmación de Dirección y UTP';
    end if;
  elsif 'asistencia' = any(v_reasons) then
    foreach v_key in array array['consejo_fecha','consejo_acta'] loop
      if coalesce(btrim(c.fields->>v_key), '') = '' then
        raise exception 'Falta la fecha y constancia de la consulta al Consejo de Profesores';
      end if;
    end loop;
  end if;

  if v_mode = 'externo' then
    if not exists (select 1 from public.promotion_files where case_id = p_case_id and kind = 'externo') then
      raise exception 'Adjunta el informe individual ya elaborado';
    end if;
    if coalesce(p->>'attested', '') <> 'true' then
      raise exception 'Debes declarar que el informe adjunto respalda la decisión';
    end if;
  elsif v_status = 'repitente' then
    foreach v_key in array array['progreso','brecha','socioemocional','perspectiva'] loop
      if coalesce(btrim(c.fields->>v_key), '') = '' then
        raise exception 'Faltan apartados del informe (%)', v_key;
      end if;
    end loop;
    if coalesce(char_length(btrim(c.foundations)), 0) < 40 then
      raise exception 'Faltan los fundamentos de la decisión';
    end if;
    if not exists (select 1 from public.promotion_accompaniments where case_id = p_case_id and coalesce(btrim(plan->>'acciones'), '') <> '') then
      raise exception 'Faltan las medidas de acompañamiento';
    end if;
  end if;

  perform public._finish_promotion(p_case_id, p_snapshot);
end;
$$;

notify pgrst, 'reload schema';

commit;

select case when prosrc like '%confirmacion%' then 'OK: función actualizada' else 'FALLA' end as resultado
from pg_proc where pronamespace = 'public'::regnamespace and proname = 'register_promotion_resolution';
