-- DB-controlled local media and surveyed wayfinding data.
create table if not exists media_assets (
  asset_key text primary key,
  kind text not null check (kind in ('stadium', 'player', 'team', 'banner', 'hero', 'other')),
  subject_key text,
  relative_path text not null,
  alt_text text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists media_assets_kind_subject_idx on media_assets(kind, subject_key) where active;

create table if not exists content_items (
  id text primary key,
  category text not null check (category in ('player', 'team')),
  title text not null,
  subtitle text not null default '',
  media_asset_key text references media_assets(asset_key) on update cascade,
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists content_items_category_idx on content_items(category, sort_order) where active;

create table if not exists venue_nodes (
  id text primary key,
  venue_id text not null references venues(id) on delete cascade,
  label text not null,
  kind text not null check (kind in ('entrance', 'junction', 'section', 'amenity', 'transport', 'emergency')),
  latitude double precision,
  longitude double precision,
  level text,
  accessible boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (venue_id, id)
);
create index if not exists venue_nodes_venue_kind_idx on venue_nodes(venue_id, kind);

create table if not exists venue_edges (
  id text primary key,
  venue_id text not null references venues(id) on delete cascade,
  from_node_id text not null references venue_nodes(id) on delete cascade,
  to_node_id text not null references venue_nodes(id) on delete cascade,
  distance_m double precision not null check (distance_m > 0),
  bidirectional boolean not null default true,
  accessible boolean not null default true,
  stairs boolean not null default false,
  indoor boolean not null default true,
  status text not null default 'open' check (status in ('open', 'restricted', 'closed')),
  geometry_geojson jsonb,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists venue_edges_venue_idx on venue_edges(venue_id);
create index if not exists venue_edges_from_idx on venue_edges(from_node_id);
create index if not exists venue_edges_to_idx on venue_edges(to_node_id);

insert into media_assets(asset_key, kind, subject_key, relative_path, alt_text, mime_type) values
  ('stadium-metlife', 'stadium', 'metlife', 'stadiums/MetLife Stadium, New Jersey.jpg', 'MetLife Stadium in New Jersey', 'image/jpeg'),
  ('stadium-sofi', 'stadium', 'sofi', 'stadiums/SoFi Stadium, Los Angeles, California.jpg', 'SoFi Stadium in Los Angeles', 'image/jpeg'),
  ('stadium-att', 'stadium', 'at t', 'stadiums/AT&T Stadium, Dallas, Texas.jpg', 'AT&T Stadium in Dallas', 'image/jpeg'),
  ('stadium-nrg', 'stadium', 'nrg', 'stadiums/NRG Stadium, Houston, Texas.jpg', 'NRG Stadium in Houston', 'image/jpeg'),
  ('stadium-arrowhead', 'stadium', 'arrowhead', 'stadiums/Arrowhead Stadium, Kansas City, Missouri.jpg', 'Arrowhead Stadium in Kansas City', 'image/jpeg'),
  ('stadium-mercedes-benz', 'stadium', 'mercedes benz', 'stadiums/Mercedes-Benz Stadium, Atlanta, Georgia.jpg', 'Mercedes-Benz Stadium in Atlanta', 'image/jpeg'),
  ('stadium-hard-rock', 'stadium', 'hard rock', 'stadiums/Hard Rock Stadium, Miami, Florida.jpg', 'Hard Rock Stadium in Miami', 'image/jpeg'),
  ('stadium-gillette', 'stadium', 'gillette', 'stadiums/Gillette Stadium, Boston, Massachusetts.jpg', 'Gillette Stadium near Boston', 'image/jpeg'),
  ('stadium-levis', 'stadium', 'levis', 'stadiums/Levi’s Stadium, San Francisco Bay Area, California.jpg', 'Levi’s Stadium in the San Francisco Bay Area', 'image/jpeg'),
  ('stadium-lumen', 'stadium', 'lumen field', 'stadiums/Lumen Field, Seattle, Washington.jpg', 'Lumen Field in Seattle', 'image/jpeg'),
  ('stadium-azteca', 'stadium', 'azteca', 'stadiums/Estadio Azteca, Mexico City.jpg', 'Estadio Azteca in Mexico City', 'image/jpeg'),
  ('stadium-bbva', 'stadium', 'bbva', 'stadiums/Estadio BBVA, Monterrey.jpg', 'Estadio BBVA in Monterrey', 'image/jpeg'),
  ('stadium-akron', 'stadium', 'akron', 'stadiums/Estadio Akron, Guadalajara.jpg', 'Estadio Akron in Guadalajara', 'image/jpeg'),
  ('stadium-bc-place', 'stadium', 'bc place', 'stadiums/BC Place, Vancouver, British Columbia.jpg', 'BC Place in Vancouver', 'image/jpeg'),
  ('stadium-bmo', 'stadium', 'bmo field', 'stadiums/BMO Field, Toronto, Ontario.jpg', 'BMO Field in Toronto', 'image/jpeg')
on conflict (asset_key) do nothing;

-- Content rows are editable; the UI contains no player/team image list.
insert into media_assets(asset_key, kind, subject_key, relative_path, alt_text, mime_type) values
  ('player-ronaldo', 'player', 'cristiano ronaldo', 'players/Cristiano Ronaldo.png', 'Cristiano Ronaldo', 'image/png'),
  ('player-messi', 'player', 'lionel messi', 'players/Lionel Messi.png', 'Lionel Messi', 'image/png'),
  ('player-mbappe', 'player', 'kylian mbappe', 'players/Kylian Mbappé.png', 'Kylian Mbappé', 'image/png'),
  ('player-haaland', 'player', 'erling haaland', 'players/Erling Haaland.png', 'Erling Haaland', 'image/png')
on conflict (asset_key) do nothing;

insert into media_assets(asset_key, kind, subject_key, relative_path, alt_text, mime_type) values
  ('hero-ronaldo', 'hero', 'homepage', 'hero/ronaldo.png', 'Footballer under stadium floodlights', 'image/png'),
  ('team-real-madrid', 'team', 'real madrid', 'banners/RMFC.png', 'Real Madrid banner', 'image/png'),
  ('team-barcelona', 'team', 'fc barcelona', 'banners/FCB.png', 'FC Barcelona banner', 'image/png'),
  ('team-manchester-city', 'team', 'manchester city', 'banners/MCFC.png', 'Manchester City banner', 'image/png'),
  ('team-liverpool', 'team', 'liverpool', 'banners/LFC.png', 'Liverpool banner', 'image/png'),
  ('team-bayern', 'team', 'bayern munich', 'banners/FCBM.png', 'Bayern Munich banner', 'image/png'),
  ('team-psg', 'team', 'paris saint germain', 'banners/PSG.png', 'Paris Saint-Germain banner', 'image/png'),
  ('team-manchester-united', 'team', 'manchester united', 'banners/MUFC.png', 'Manchester United banner', 'image/png'),
  ('team-arsenal', 'team', 'arsenal', 'banners/AFC.png', 'Arsenal banner', 'image/png')
on conflict (asset_key) do nothing;

insert into content_items(id, category, title, subtitle, media_asset_key, sort_order) values
  ('player-ronaldo', 'player', 'Cristiano Ronaldo', 'Portugal · 7', 'player-ronaldo', 10),
  ('player-messi', 'player', 'Lionel Messi', 'Argentina · 10', 'player-messi', 20),
  ('player-mbappe', 'player', 'Kylian Mbappé', 'France · 10', 'player-mbappe', 30),
  ('player-haaland', 'player', 'Erling Haaland', 'Norway · 9', 'player-haaland', 40)
on conflict (id) do nothing;

insert into content_items(id, category, title, subtitle, media_asset_key, sort_order) values
  ('team-real-madrid', 'team', 'Real Madrid', 'Spain', 'team-real-madrid', 10),
  ('team-barcelona', 'team', 'FC Barcelona', 'Spain', 'team-barcelona', 20),
  ('team-manchester-city', 'team', 'Manchester City', 'England', 'team-manchester-city', 30),
  ('team-liverpool', 'team', 'Liverpool FC', 'England', 'team-liverpool', 40),
  ('team-bayern', 'team', 'Bayern Munich', 'Germany', 'team-bayern', 50),
  ('team-psg', 'team', 'Paris Saint-Germain', 'France', 'team-psg', 60),
  ('team-manchester-united', 'team', 'Manchester United', 'England', 'team-manchester-united', 70),
  ('team-arsenal', 'team', 'Arsenal', 'England', 'team-arsenal', 80)
on conflict (id) do nothing;
