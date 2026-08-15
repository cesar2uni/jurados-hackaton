-- Tabla de jurados (el admin los crea desde el panel, no hace falta password)
create table jurados (
  id bigint generated always as identity primary key,
  nombre text not null,
  created_at timestamptz default now()
);

-- Tabla de equipos
create table equipos (
  id bigint generated always as identity primary key,
  numero_expositor int4 not null,
  nombre text not null,
  ruta text not null check (ruta in ('Hematológica','Neuroalianza')),
  bloque int4 not null,
  created_at timestamptz default now()
);

-- Tabla de criterios (editable desde el panel de admin)
create table criterios (
  id bigint generated always as identity primary key,
  nombre text not null,
  peso float8 not null, -- decimal, ej. 0.20 = 20%
  orden int4 not null default 0,
  created_at timestamptz default now()
);

-- Tabla de calificaciones: una fila por (equipo, jurado, criterio)
create table calificaciones (
  id bigint generated always as identity primary key,
  equipo_id bigint references equipos(id) on delete cascade,
  jurado_id bigint references jurados(id) on delete cascade,
  criterio_id bigint references criterios(id) on delete cascade,
  puntaje int4 not null check (puntaje between 0 and 4),
  updated_at timestamptz default now(),
  unique (equipo_id, jurado_id, criterio_id)
);

-- Seed: criterios y pesos (foto del rubric)
insert into criterios (nombre, peso, orden) values
  ('Innovación', 0.20, 1),
  ('Impacto en salud', 0.25, 2),
  ('Viabilidad técnica y económica', 0.20, 3),
  ('Enfoque en el usuario', 0.20, 4),
  ('Calidad de la presentación (pitch)', 0.15, 5);

-- Seed: 20 equipos (mismo orden y N° de expositor que la ficha en Excel)
-- Nota: el N° de "Wiñay" no era visible en la foto (tapado por un post-it);
-- se asumió el 13 por ser el único número sin usar del 1 al 20. Verificar y
-- corregir con un UPDATE si es necesario.
insert into equipos (numero_expositor, nombre, ruta, bloque) values
  (9,  'BioBridge',      'Hematológica', 1),
  (2,  'Linfocitos',     'Hematológica', 1),
  (8,  'Qhali Wawa',     'Hematológica', 1),
  (5,  'BuiLDS',         'Hematológica', 1),
  (1,  'WawitaSana',     'Hematológica', 1),
  (6,  'CoderNautas',    'Hematológica', 2),
  (4,  'Steam',          'Hematológica', 2),
  (10, 'BioWinx',        'Hematológica', 2),
  (3,  'Bloodware',      'Hematológica', 2),
  (7,  'Illari',         'Hematológica', 2),
  (16, 'Axonova',        'Neuroalianza', 1),
  (11, 'Nexo Salud',     'Neuroalianza', 1),
  (19, 'NeuroAvengers',  'Neuroalianza', 1),
  (14, 'Lumi',           'Neuroalianza', 1),
  (17, 'Kus-IA',         'Neuroalianza', 1),
  (13, 'Wiñay',          'Neuroalianza', 2), -- N° asumido, verificar
  (18, 'ChuKids',        'Neuroalianza', 2),
  (12, 'Sensoria',       'Neuroalianza', 2),
  (20, 'Somatech',       'Neuroalianza', 2),
  (15, 'VitalTrace',     'Neuroalianza', 2);

-- RLS desactivado (app interna de un solo evento, igual que tus otras apps).
-- El acceso de admin se controla a nivel de app con Supabase Auth (ver prompt abajo).
alter table jurados disable row level security;
alter table equipos disable row level security;
alter table criterios disable row level security;
alter table calificaciones disable row level security;
