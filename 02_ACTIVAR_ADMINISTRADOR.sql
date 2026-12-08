-- Después de ejecutar 01_CREAR_BASE_INSTITUTO.sql:
-- Creá tu usuario desde Supabase > Authentication > Users > Add user > Create new user.
-- Usá el correo interno admin@instituto-jlopez.example, una contraseña segura y Auto Confirm User.
-- El administrador ingresará con el usuario admin, sin escribir el correo.
begin;
do $$
declare
  v_email text := 'admin@instituto-jlopez.example';
  v_id uuid;
begin
  select id into v_id from auth.users where lower(email)=lower(v_email) and email_confirmed_at is not null;
  if v_id is null then
    raise exception 'No se encontró un usuario con ese correo confirmado en Authentication.';
  end if;
  update public.jl_users set role='admin', active=true where id=v_id;
  if not found then
    raise exception 'El perfil no existe. Verificá que la instalación de tablas haya finalizado.';
  end if;
  raise notice 'Administrador habilitado.';
end $$;
commit;
select email,role,active from public.jl_users where role='admin' and active;
