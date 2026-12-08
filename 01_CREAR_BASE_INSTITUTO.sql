-- Instituto JLOPEZ. Ejecutar UNA vez en una base Supabase destinada al instituto.
begin;
create table public.jl_users (
 id uuid primary key references auth.users(id) on delete restrict,
 name text not null, email text not null, role text not null default 'consulta' check(role in ('admin','secretaria','caja','consulta')), active boolean not null default false
);
insert into public.jl_users(id,name,email) select id,coalesce(raw_user_meta_data->>'full_name',email,''),coalesce(email,'') from auth.users;
create function public.jl_new_user() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.jl_users(id,name,email) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.email,''),coalesce(new.email,'')); return new; end $$;
create trigger jl_create_profile after insert on auth.users for each row execute function public.jl_new_user();
create function public.jl_role() returns text language sql stable security definer set search_path='' as $$select role from public.jl_users where id=auth.uid() and active$$;
create table public.jl_students(id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0), dni text unique, phone text, email text, address text, notes text, active boolean not null default true, created_at timestamptz default now());
create table public.jl_teachers(id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0), dni text unique, phone text, email text, specialty text, notes text, active boolean default true);
create table public.jl_courses(id uuid primary key default gen_random_uuid(), name text not null unique, description text, active boolean default true);
create table public.jl_editions(id uuid primary key default gen_random_uuid(), course_id uuid not null references public.jl_courses, teacher_id uuid not null references public.jl_teachers, name text not null, start_date date not null, end_date date, schedule text, capacity int check(capacity>0), status text not null default 'Inscripción' check(status in ('Inscripción','En curso','Finalizada','Cancelada')), fee numeric(12,2) not null check(fee>=0), installments int not null check(installments between 1 and 60), enrollment_fee numeric(12,2) not null default 0 check(enrollment_fee>=0), teacher_fee numeric(12,2) not null default 0 check(teacher_fee>=0), unique(course_id,name),check(end_date is null or end_date>=start_date));
create table public.jl_enrollments(id uuid primary key default gen_random_uuid(), student_id uuid not null references public.jl_students, edition_id uuid not null references public.jl_editions, enrolled_at date not null, status text not null default 'Activa' check(status in ('Activa','Finalizada','Baja')), unique(student_id,edition_id));
create table public.jl_installments(id uuid primary key default gen_random_uuid(), enrollment_id uuid not null references public.jl_enrollments, number int not null, due_date date not null, amount numeric(12,2) not null check(amount>0), unique(enrollment_id,number));
create table public.jl_expenses(id uuid primary key default gen_random_uuid(), name text not null, amount numeric(12,2) not null check(amount>=0), due_day int not null check(due_day between 1 and 31), active boolean default true);
create table public.jl_cash_sessions(id uuid primary key default gen_random_uuid(), opened_at timestamptz not null default now(), opened_by uuid not null references public.jl_users, opening numeric(12,2) not null check(opening>=0), closed_at timestamptz, closed_by uuid references public.jl_users, expected numeric(12,2), declared numeric(12,2), notes text);
create unique index jl_one_open on public.jl_cash_sessions ((true)) where closed_at is null;
create table public.jl_movements(id uuid primary key default gen_random_uuid(), request_id uuid not null unique, cash_session_id uuid references public.jl_cash_sessions, date date not null, direction text not null check(direction in ('in','out')), category text not null check(category in ('Cuota','Honorarios','Gasto fijo','Otro ingreso','Otro gasto')), description text not null, amount numeric(12,2) not null check(amount>0), method text not null check(method in ('Efectivo','Transferencia','Débito','Crédito','Mercado Pago','Otro')), installment_id uuid references public.jl_installments, edition_id uuid references public.jl_editions, expense_id uuid references public.jl_expenses, period text, actor_id uuid not null references public.jl_users, created_at timestamptz default now(), voided_at timestamptz, voided_by uuid references public.jl_users, void_reason text);
create index jl_movement_dates on public.jl_movements(date);
create function public.jl_enroll(p_student uuid,p_edition uuid,p_date date,p_due date) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.jl_editions; eid uuid; n int;
begin
 if coalesce(public.jl_role(),'') not in ('admin','secretaria') then raise exception 'Sin permiso'; end if;
 select * into e from public.jl_editions where id=p_edition for update;
 if not found or e.status not in ('Inscripción','En curso') then raise exception 'Edición no disponible'; end if;
 if not exists(select 1 from public.jl_students where id=p_student and active) then raise exception 'Alumno no activo'; end if;
 if e.capacity is not null and (select count(*) from public.jl_enrollments where edition_id=e.id and status='Activa')>=e.capacity then raise exception 'Cupo completo'; end if;
 insert into public.jl_enrollments(student_id,edition_id,enrolled_at) values(p_student,p_edition,p_date) returning id into eid;
 if e.enrollment_fee>0 then insert into public.jl_installments(enrollment_id,number,due_date,amount) values(eid,0,p_date,e.enrollment_fee); end if;
 if e.fee>0 then for n in 1..e.installments loop insert into public.jl_installments(enrollment_id,number,due_date,amount) values(eid,n,(p_due+make_interval(months=>n-1))::date,e.fee); end loop; end if;
 return eid;
end $$;
create function public.jl_open(p_opening numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin if coalesce(public.jl_role(),'') not in ('admin','caja') then raise exception 'Sin permiso'; end if;
 insert into public.jl_cash_sessions(opened_by,opening) values(auth.uid(),p_opening) returning id into sid; return sid; end $$;
create function public.jl_close(p_id uuid,p_declared numeric,p_notes text) returns numeric language plpgsql security definer set search_path='' as $$
declare s public.jl_cash_sessions; total numeric;
begin if coalesce(public.jl_role(),'') not in ('admin','caja') then raise exception 'Sin permiso'; end if;
 if p_declared<0 then raise exception 'Importe inválido'; end if;
 select * into s from public.jl_cash_sessions where id=p_id and closed_at is null for update;
 if not found then raise exception 'Caja cerrada'; end if;
 select s.opening+coalesce(sum(case when direction='in' then amount else -amount end),0) into total from public.jl_movements where cash_session_id=p_id and method='Efectivo' and voided_at is null;
 update public.jl_cash_sessions set closed_at=now(),closed_by=auth.uid(),expected=total,declared=p_declared,notes=p_notes where id=p_id; return total; end $$;
create function public.jl_post(p_request uuid,p_category text,p_description text,p_amount numeric,p_method text,p_date date,p_installment uuid default null,p_edition uuid default null,p_expense uuid default null,p_period text default null,p_historical boolean default false) returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid; mid uuid; target public.jl_installments; due numeric; ed uuid; dir text;
begin
 if coalesce(public.jl_role(),'') not in ('admin','caja') then raise exception 'Sin permiso'; end if;
 select id into mid from public.jl_movements where request_id=p_request; if found then return mid; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) then raise exception 'Importe inválido'; end if;
 if p_date>(now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'Fecha futura no permitida'; end if;
 if p_historical then if public.jl_role()<>'admin' then raise exception 'Solo administrador puede cargar históricos'; end if;
 else select id into sid from public.jl_cash_sessions where closed_at is null for update; if not found then raise exception 'Abrí la caja primero'; end if;
 if p_date<>(now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'Usá carga histórica para otra fecha'; end if; end if;
 dir:=case when p_category in ('Cuota','Otro ingreso') then 'in' else 'out' end;
 if p_category='Cuota' then
 select * into target from public.jl_installments where id=p_installment for update; if not found then raise exception 'Cuota inexistente'; end if;
 select target.amount-coalesce(sum(amount),0) into due from public.jl_movements where installment_id=p_installment and voided_at is null;
 if p_amount>due then raise exception 'El cobro supera el saldo pendiente'; end if;
 select edition_id into ed from public.jl_enrollments where id=target.enrollment_id;
 elsif p_category='Honorarios' then
 select id into ed from public.jl_editions where id=p_edition; if not found then raise exception 'Edición inexistente'; end if;
 elsif p_category='Gasto fijo' then
 if not exists(select 1 from public.jl_expenses where id=p_expense) or p_period is null or p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Gasto/período inválido'; end if;
 end if;
 insert into public.jl_movements(request_id,cash_session_id,date,direction,category,description,amount,method,installment_id,edition_id,expense_id,period,actor_id)
 values(p_request,sid,p_date,dir,p_category,p_description,p_amount,p_method,case when p_category='Cuota' then p_installment end,ed,case when p_category='Gasto fijo' then p_expense end,case when p_category='Gasto fijo' then p_period end,auth.uid()) returning id into mid;
 return mid;
exception when unique_violation then select id into mid from public.jl_movements where request_id=p_request; if found then return mid; end if; raise;
end $$;
create function public.jl_void(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare m public.jl_movements;
begin if coalesce(public.jl_role(),'')<>'admin' then raise exception 'Solo administración puede anular'; end if;
 if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Indicá el motivo'; end if;
 select * into m from public.jl_movements where id=p_id and voided_at is null for update; if not found then raise exception 'Movimiento no disponible'; end if;
 if m.cash_session_id is not null then perform 1 from public.jl_cash_sessions where id=m.cash_session_id and closed_at is null for update; if not found then raise exception 'Caja cerrada: no se puede anular; registrar ajuste documentado'; end if; end if;
 update public.jl_movements set voided_at=now(),voided_by=auth.uid(),void_reason=p_reason where id=p_id;
end $$;
-- RLS: únicamente usuarios activos; ningún acceso anónimo.
do $$ declare t text; begin
foreach t in array array['jl_users','jl_students','jl_teachers','jl_courses','jl_editions','jl_enrollments','jl_installments','jl_expenses','jl_cash_sessions','jl_movements'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
end loop;
foreach t in array array['jl_students','jl_teachers','jl_courses','jl_editions','jl_enrollments','jl_installments'] loop
 execute format('create policy jl_read on public.%I for select to authenticated using (public.jl_role() in (''admin'',''secretaria'',''caja''))',t);
end loop;
foreach t in array array['jl_students','jl_teachers','jl_courses','jl_editions'] loop
 execute format('grant insert,update on public.%I to authenticated',t);
 execute format('create policy jl_write on public.%I for all to authenticated using (public.jl_role() in (''admin'',''secretaria'')) with check (public.jl_role() in (''admin'',''secretaria''))',t);
end loop;
foreach t in array array['jl_expenses','jl_cash_sessions','jl_movements'] loop
 execute format('create policy jl_read on public.%I for select to authenticated using (public.jl_role() in (''admin'',''caja''))',t);
end loop;
end $$;
create policy jl_secretaria_cuotas on public.jl_movements for select to authenticated using(public.jl_role()='secretaria' and category='Cuota');
grant insert,update on public.jl_expenses to authenticated;
create policy jl_exp_write on public.jl_expenses for all to authenticated using(public.jl_role() in ('admin','caja')) with check(public.jl_role() in ('admin','caja'));
grant update(name,role,active) on public.jl_users to authenticated;
create policy jl_self on public.jl_users for select to authenticated using(id=auth.uid() or public.jl_role()='admin');
create policy jl_user_update on public.jl_users for update to authenticated using(public.jl_role()='admin' and id<>auth.uid()) with check(public.jl_role()='admin' and id<>auth.uid());
revoke execute on function public.jl_new_user() from public,anon,authenticated;
do $$ declare f record; begin for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and proname in ('jl_role','jl_enroll','jl_open','jl_close','jl_post','jl_void') loop execute format('revoke execute on function %s from public,anon',f.signature); execute format('grant execute on function %s to authenticated',f.signature); end loop; end $$;
commit;
-- Después de crear el usuario en Authentication > Users, ejecutar por separado:
-- update public.jl_users set role='admin', active=true where email='TU_CORREO_REAL';
