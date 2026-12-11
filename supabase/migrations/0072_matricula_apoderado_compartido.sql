-- =============================================================================
-- Matrícula: un mismo apoderado para varios estudiantes (hermanos)
-- =============================================================================
-- Problema: al matricular a un segundo hijo con el mismo apoderado, la función
-- _matricula_upsert_guardian intentaba CREAR un apoderado nuevo con el mismo
-- RUN y el índice único guardians_run_unique rechazaba la matrícula
-- ("duplicate key value violates unique constraint").
--
-- Ahora, si el RUN ya existe en guardians, se REUTILIZA ese apoderado: se
-- actualizan sus datos y se vincula al estudiante en student_guardians.
-- No borra datos. Ejecutar después de 0001-0071.
-- =============================================================================

create or replace function public._matricula_upsert_guardian(p_student_id uuid, p_data jsonb, p_kind text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guardian_id uuid;
  v_linked_id uuid;   -- apoderado que el estudiante ya tiene con este papel
  v_by_run_id uuid;   -- apoderado que ya existe con este RUN (puede ser de otro estudiante)
  v_name text := nullif(trim(coalesce(p_data->>'full_name', '')), '');
  v_run text := nullif(upper(regexp_replace(coalesce(p_data->>'run', ''), '[.\s]', '', 'g')), '');
  v_rel text := nullif(trim(coalesce(p_data->>'relationship', '')), '');
  v_phone text := nullif(trim(coalesce(p_data->>'phone', '')), '');
  v_phone_alt text := nullif(trim(coalesce(p_data->>'phone_alt', '')), '');
  v_email text := nullif(trim(coalesce(p_data->>'email', '')), '');
  v_address text := nullif(trim(coalesce(p_data->>'address', '')), '');
begin
  if v_name is null then
    return null;
  end if;

  select sg.guardian_id into v_linked_id
  from public.student_guardians sg
  where sg.student_id = p_student_id
    and ((p_kind = 'primary' and sg.is_primary)
      or (p_kind = 'substitute' and sg.is_substitute)
      or (p_kind = 'emergency' and sg.is_emergency_contact and not sg.is_primary and not sg.is_substitute))
  limit 1;

  if v_run is not null then
    select id into v_by_run_id from public.guardians where run = v_run;
  end if;

  if v_by_run_id is not null and v_by_run_id is distinct from v_linked_id then
    -- El RUN pertenece a un apoderado ya registrado (p. ej. de un hermano): se reutiliza.
    v_guardian_id := v_by_run_id;

    -- Si el estudiante tenía otra persona con este papel, se le quita el papel.
    if v_linked_id is not null then
      update public.student_guardians set
        is_primary = case when p_kind = 'primary' then false else is_primary end,
        is_substitute = case when p_kind = 'substitute' then false else is_substitute end,
        is_emergency_contact = case when p_kind = 'emergency' then false else is_emergency_contact end
      where student_id = p_student_id and guardian_id = v_linked_id;
      delete from public.student_guardians
      where student_id = p_student_id and guardian_id = v_linked_id
        and not is_primary and not is_substitute and not is_emergency_contact;
    end if;

    update public.guardians set
      full_name = v_name,
      phone = coalesce(v_phone, phone),
      phone_alt = coalesce(v_phone_alt, phone_alt),
      email = coalesce(v_email, email),
      address = coalesce(v_address, address),
      relationship = coalesce(v_rel, relationship)
    where id = v_guardian_id;

    insert into public.student_guardians (student_id, guardian_id, relationship, is_primary, is_emergency_contact, is_substitute)
    values (p_student_id, v_guardian_id, v_rel, p_kind = 'primary', p_kind = 'emergency', p_kind = 'substitute')
    on conflict (student_id, guardian_id) do update set
      relationship = coalesce(excluded.relationship, student_guardians.relationship),
      is_primary = student_guardians.is_primary or excluded.is_primary,
      is_substitute = student_guardians.is_substitute or excluded.is_substitute,
      is_emergency_contact = student_guardians.is_emergency_contact or excluded.is_emergency_contact;

  elsif v_linked_id is not null then
    -- El estudiante ya tiene a esta persona con este papel: se actualizan sus datos.
    v_guardian_id := v_linked_id;
    update public.guardians set
      full_name = v_name,
      run = coalesce(v_run, run),
      phone = coalesce(v_phone, phone),
      phone_alt = coalesce(v_phone_alt, phone_alt),
      email = coalesce(v_email, email),
      address = coalesce(v_address, address),
      relationship = coalesce(v_rel, relationship)
    where id = v_guardian_id;
    update public.student_guardians set relationship = coalesce(v_rel, relationship)
    where student_id = p_student_id and guardian_id = v_guardian_id;

  else
    -- Persona nueva.
    insert into public.guardians (full_name, run, phone, phone_alt, email, address, relationship)
    values (v_name, v_run, v_phone, v_phone_alt, v_email, v_address, v_rel)
    returning id into v_guardian_id;

    insert into public.student_guardians (student_id, guardian_id, relationship, is_primary, is_emergency_contact, is_substitute)
    values (p_student_id, v_guardian_id, v_rel, p_kind = 'primary', p_kind = 'emergency', p_kind = 'substitute');
  end if;

  if p_kind = 'primary' then
    update public.students set guardian_id = v_guardian_id
    where id = p_student_id
      and (guardian_id is null or guardian_id is not distinct from v_linked_id);
  end if;

  return v_guardian_id;
end;
$$;

revoke execute on function public._matricula_upsert_guardian(uuid, jsonb, text) from public;
