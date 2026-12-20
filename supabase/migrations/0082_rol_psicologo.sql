-- 0082 · Crea el rol "Psicólogo"
--
-- Los Informes profesionales del psicólogo (migración 0032) y las pantallas de
-- Convivencia ya reconocen el rol con código 'psicologo', pero en la base no
-- existe la fila, así que no se puede asignar a nadie en Administración →
-- Usuarios y roles.
--
-- Solo agrega el rol: no lo asigna a nadie, no cambia permisos y no toca datos.
-- Una vez creado, se asigna desde Usuarios y roles. Se puede ejecutar más de
-- una vez. Ejecutar después de 0081.

insert into public.roles (code, name) values ('psicologo', 'Psicólogo')
on conflict (code) do nothing;

-- Verificación: debe aparecer la fila 'psicologo'.
select code, name from public.roles order by name;
