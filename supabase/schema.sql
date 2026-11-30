-- =====================================================================
--  Academia Formativa de Fútbol Concón — Base de datos (Supabase)
--  Pegar completo en: Supabase > SQL Editor > New query > Run
--  Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. PERFILES (una fila por cada usuario que se registra)
--    rol: apoderado (por defecto) | profe | admin
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nombre      text not null default '',
  telefono    text,
  email       text,
  rol         text not null default 'apoderado' check (rol in ('apoderado','profe','admin')),
  created_at  timestamptz not null default now()
);

-- Funciones de ayuda para las reglas de seguridad
create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol in ('profe','admin'));
$$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin');
$$;

-- Crea el perfil automáticamente al registrarse
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nombre, telefono, email)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'nombre', ''),
          new.raw_user_meta_data->>'telefono',
          new.email)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- Nadie puede subirse de rol solo (salvo un admin o el SQL Editor)
create or replace function public.proteger_rol() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rol is distinct from old.rol and auth.uid() is not null and not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar roles';
  end if;
  return new;
end $$;

drop trigger if exists proteger_rol on public.profiles;
create trigger proteger_rol before update on public.profiles
  for each row execute function public.proteger_rol();

-- ---------------------------------------------------------------------
-- 2. CATEGORÍAS (por año de nacimiento)
-- ---------------------------------------------------------------------
create table if not exists public.categorias (
  id          bigint generated always as identity primary key,
  nombre      text not null unique,
  descripcion text,
  anio_desde  int not null,   -- año de nacimiento más antiguo
  anio_hasta  int not null,   -- año de nacimiento más reciente
  orden       int not null default 0,
  activa      boolean not null default true
);

-- Temporada 2027: Sub-10 (8 a 10 años) y Sub-12 (10 a 12 años). Editables en la app.
insert into public.categorias (nombre, descripcion, anio_desde, anio_hasta, orden) values
  ('Sub-10', '8 a 10 años', 2017, 2019, 1),
  ('Sub-12', '10 a 12 años', 2015, 2016, 2)
on conflict (nombre) do nothing;

-- ---------------------------------------------------------------------
-- 3. ALUMNOS (fichas)
-- ---------------------------------------------------------------------
create table if not exists public.alumnos (
  id                    uuid primary key default gen_random_uuid(),
  apoderado_id          uuid references public.profiles(id) on delete set null default auth.uid(),
  nombres               text not null,
  apellidos             text not null,
  rut                   text,
  fecha_nacimiento      date not null,
  sexo                  text check (sexo in ('F','M','Otro')),
  categoria_id          bigint references public.categorias(id) on delete set null,
  colegio               text,
  direccion             text,
  prevision             text,
  condiciones_salud     text,
  apoderado_nombre      text,
  apoderado_telefono    text,
  apoderado_email       text,
  emergencia_nombre     text,
  emergencia_telefono   text,
  autoriza_imagen       boolean not null default false,
  acepta_datos          boolean not null default false,
  estado                text not null default 'activo' check (estado in ('activo','inactivo')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create unique index if not exists alumnos_rut_unico on public.alumnos (rut) where rut is not null and rut <> '';

-- ---------------------------------------------------------------------
-- 4. PLANIFICACIONES (archivos PDF/Word/Excel/imagen)
-- ---------------------------------------------------------------------
create table if not exists public.planificaciones (
  id              uuid primary key default gen_random_uuid(),
  titulo          text not null,
  tipo            text not null default 'mensual' check (tipo in ('anual','mensual','semanal','sesion','otro')),
  mes             text,               -- formato AAAA-MM
  categoria_id    bigint references public.categorias(id) on delete set null,
  descripcion     text,
  path            text not null,      -- ruta en el bucket 'planificaciones'
  nombre_archivo  text,
  subida_por      uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. SESIONES DE ENTRENAMIENTO
-- ---------------------------------------------------------------------
create table if not exists public.sesiones (
  id                uuid primary key default gen_random_uuid(),
  categoria_id      bigint not null references public.categorias(id) on delete cascade,
  fecha             date not null,
  hora_inicio       time not null default '16:30',
  hora_fin          time not null default '18:30',
  lugar             text not null default 'Estadio Atlético de Concón',
  profe_id          uuid references public.profiles(id) on delete set null,
  objetivo          text,
  contenidos        text,
  planificacion_id  uuid references public.planificaciones(id) on delete set null,
  estado            text not null default 'programada' check (estado in ('programada','realizada','suspendida')),
  cerrada_en        timestamptz,
  created_by        uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now()
);
create index if not exists sesiones_fecha_idx on public.sesiones (fecha, categoria_id);

-- ---------------------------------------------------------------------
-- 6. ASISTENCIA (una marca por alumno y sesión, con hora exacta)
-- ---------------------------------------------------------------------
create table if not exists public.asistencias (
  id              uuid primary key default gen_random_uuid(),
  sesion_id       uuid not null references public.sesiones(id) on delete cascade,
  alumno_id       uuid not null references public.alumnos(id) on delete cascade,
  estado          text not null check (estado in ('presente','atraso','ausente','justificado')),
  hora_registro   timestamptz not null default now(),
  registrado_por  uuid references public.profiles(id) on delete set null default auth.uid(),
  nota            text,
  unique (sesion_id, alumno_id)
);
create index if not exists asistencias_alumno_idx on public.asistencias (alumno_id);

-- ---------------------------------------------------------------------
-- 7. FOTOS DE SESIÓN (respaldo / medio de verificación)
-- ---------------------------------------------------------------------
create table if not exists public.fotos_sesion (
  id          uuid primary key default gen_random_uuid(),
  sesion_id   uuid not null references public.sesiones(id) on delete cascade,
  path        text not null,
  subida_por  uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 8. OBSERVACIONES / EVALUACIONES EN LA FICHA
-- ---------------------------------------------------------------------
create table if not exists public.observaciones (
  id                 uuid primary key default gen_random_uuid(),
  alumno_id          uuid not null references public.alumnos(id) on delete cascade,
  autor_id           uuid references public.profiles(id) on delete set null default auth.uid(),
  fecha              date not null default current_date,
  tipo               text not null default 'general' check (tipo in ('tecnica','tactica','fisica','actitud','general')),
  texto              text not null,
  visible_apoderado  boolean not null default false,
  created_at         timestamptz not null default now()
);

-- updated_at automático en alumnos
create or replace function public.tocar_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists alumnos_updated on public.alumnos;
create trigger alumnos_updated before update on public.alumnos
  for each row execute function public.tocar_updated_at();

-- Resúmenes (respetan las reglas de seguridad de quien consulta)
create or replace view public.resumen_asistencia with (security_invoker = true) as
select alumno_id,
       count(*) filter (where estado in ('presente','atraso'))::int as asistidas,
       count(*) filter (where estado = 'atraso')::int      as atrasos,
       count(*) filter (where estado = 'ausente')::int     as ausencias,
       count(*) filter (where estado = 'justificado')::int as justificadas,
       count(*)::int as total
from public.asistencias
group by alumno_id;

create or replace view public.resumen_sesion with (security_invoker = true) as
select s.id as sesion_id,
       (select count(*) from public.asistencias a where a.sesion_id = s.id and a.estado in ('presente','atraso'))::int as presentes,
       (select count(*) from public.asistencias a where a.sesion_id = s.id)::int as marcados,
       (select count(*) from public.fotos_sesion f where f.sesion_id = s.id)::int as fotos
from public.sesiones s;

grant select on public.resumen_asistencia, public.resumen_sesion to authenticated;

-- =====================================================================
-- SEGURIDAD (Row Level Security): cada uno ve solo lo que le corresponde
-- =====================================================================
alter table public.profiles        enable row level security;
alter table public.categorias      enable row level security;
alter table public.alumnos         enable row level security;
alter table public.planificaciones enable row level security;
alter table public.sesiones        enable row level security;
alter table public.asistencias     enable row level security;
alter table public.fotos_sesion    enable row level security;
alter table public.observaciones   enable row level security;

-- Perfiles
drop policy if exists perfiles_ver on public.profiles;
create policy perfiles_ver on public.profiles for select to authenticated
  using (id = auth.uid() or public.es_staff());
drop policy if exists perfiles_editar on public.profiles;
create policy perfiles_editar on public.profiles for update to authenticated
  using (id = auth.uid() or public.es_admin()) with check (id = auth.uid() or public.es_admin());

-- Categorías: todos los usuarios las ven, solo admin las cambia
drop policy if exists categorias_ver on public.categorias;
create policy categorias_ver on public.categorias for select to authenticated using (true);
drop policy if exists categorias_admin on public.categorias;
create policy categorias_admin on public.categorias for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- Alumnos: el apoderado ve y edita a sus hijos; profes y admin ven todos
drop policy if exists alumnos_ver on public.alumnos;
create policy alumnos_ver on public.alumnos for select to authenticated
  using (apoderado_id = auth.uid() or public.es_staff());
drop policy if exists alumnos_crear on public.alumnos;
create policy alumnos_crear on public.alumnos for insert to authenticated
  with check (apoderado_id = auth.uid() or public.es_staff());
drop policy if exists alumnos_editar on public.alumnos;
create policy alumnos_editar on public.alumnos for update to authenticated
  using (apoderado_id = auth.uid() or public.es_staff())
  with check (apoderado_id = auth.uid() or public.es_staff());
drop policy if exists alumnos_borrar on public.alumnos;
create policy alumnos_borrar on public.alumnos for delete to authenticated using (public.es_admin());

-- Planificaciones: solo staff
drop policy if exists planif_staff on public.planificaciones;
create policy planif_staff on public.planificaciones for all to authenticated
  using (public.es_staff()) with check (public.es_staff());

-- Sesiones: staff todo; apoderado ve las de la categoría de sus hijos
drop policy if exists sesiones_ver on public.sesiones;
create policy sesiones_ver on public.sesiones for select to authenticated
  using (public.es_staff() or exists (
    select 1 from public.alumnos a where a.apoderado_id = auth.uid() and a.categoria_id = sesiones.categoria_id));
drop policy if exists sesiones_staff on public.sesiones;
create policy sesiones_staff on public.sesiones for all to authenticated
  using (public.es_staff()) with check (public.es_staff());

-- Asistencias: staff registra; apoderado ve la de sus hijos
drop policy if exists asist_ver on public.asistencias;
create policy asist_ver on public.asistencias for select to authenticated
  using (public.es_staff() or exists (
    select 1 from public.alumnos a where a.id = asistencias.alumno_id and a.apoderado_id = auth.uid()));
drop policy if exists asist_staff on public.asistencias;
create policy asist_staff on public.asistencias for all to authenticated
  using (public.es_staff()) with check (public.es_staff());

-- Fotos: solo staff (protege la imagen de los menores)
drop policy if exists fotos_staff on public.fotos_sesion;
create policy fotos_staff on public.fotos_sesion for all to authenticated
  using (public.es_staff()) with check (public.es_staff());

-- Observaciones: staff; el apoderado ve solo las marcadas como visibles
drop policy if exists obs_ver on public.observaciones;
create policy obs_ver on public.observaciones for select to authenticated
  using (public.es_staff() or (visible_apoderado and exists (
    select 1 from public.alumnos a where a.id = observaciones.alumno_id and a.apoderado_id = auth.uid())));
drop policy if exists obs_staff on public.observaciones;
create policy obs_staff on public.observaciones for all to authenticated
  using (public.es_staff()) with check (public.es_staff());

-- =====================================================================
-- ALMACENAMIENTO DE ARCHIVOS (privado, solo staff)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('fotos-sesiones', 'fotos-sesiones', false, 5242880),
       ('planificaciones', 'planificaciones', false, 20971520)
on conflict (id) do nothing;

drop policy if exists academia_archivos_ver on storage.objects;
create policy academia_archivos_ver on storage.objects for select to authenticated
  using (bucket_id in ('fotos-sesiones','planificaciones') and public.es_staff());
drop policy if exists academia_archivos_subir on storage.objects;
create policy academia_archivos_subir on storage.objects for insert to authenticated
  with check (bucket_id in ('fotos-sesiones','planificaciones') and public.es_staff());
drop policy if exists academia_archivos_borrar on storage.objects;
create policy academia_archivos_borrar on storage.objects for delete to authenticated
  using (bucket_id in ('fotos-sesiones','planificaciones') and public.es_staff());

-- =====================================================================
-- PRIMER ADMINISTRADOR
-- Después de crear tu cuenta en la app, ejecuta (con tu correo):
--   update public.profiles set rol = 'admin' where email = 'tu-correo@ejemplo.cl';
-- =====================================================================
