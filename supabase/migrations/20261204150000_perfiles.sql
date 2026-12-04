begin;

create table public.app_perfiles (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  usuario text not null unique,
  rol text not null check (rol in ('ADMIN', 'VENDEDOR', 'REPARTO')),
  id_sucursal text,
  activo boolean not null default true
);

alter table public.app_perfiles enable row level security;
revoke all on public.app_perfiles from public, anon, authenticated;
grant select on public.app_perfiles to authenticated;

create policy "Usuarios leen solo su perfil activo"
  on public.app_perfiles for select to authenticated
  using (auth_user_id = (select auth.uid()) and activo);

do $$
begin
  if (select count(*) from public.app_login_aliases a
      join auth.users u on u.id = a.auth_user_id and u.deleted_at is null
      where a.username = 'admin') <> 1 then
    raise exception 'Se requiere una cuenta admin vinculada y activa';
  end if;
end
$$;

insert into public.app_perfiles (auth_user_id, usuario, rol)
select auth_user_id, username, 'ADMIN'
from public.app_login_aliases
where username = 'admin';

commit;
