-- Adds the "stadium" content category so StadiumsSection can render real
-- host-venue photos through the same DB-editable pipeline as players/teams,
-- the missing 16th stadium photo, and the full roster of legend player
-- photos that shipped in assets/players/ but were never given content rows.

alter table content_items drop constraint if exists content_items_category_check;
alter table content_items add constraint content_items_category_check
  check (category in ('player', 'team', 'stadium'));

insert into media_assets(asset_key, kind, subject_key, relative_path, alt_text, mime_type) values
  ('stadium-superdome', 'stadium', 'caesars superdome', 'stadiums/Caesars Superdome, New Orleans, Louisiana.jpg', 'Caesars Superdome in New Orleans', 'image/jpeg')
on conflict (asset_key) do nothing;

insert into content_items(id, category, title, subtitle, media_asset_key, sort_order) values
  ('stadium-metlife', 'stadium', 'MetLife Stadium', 'New Jersey', 'stadium-metlife', 10),
  ('stadium-sofi', 'stadium', 'SoFi Stadium', 'Los Angeles, California', 'stadium-sofi', 20),
  ('stadium-att', 'stadium', 'AT&T Stadium', 'Dallas, Texas', 'stadium-att', 30),
  ('stadium-nrg', 'stadium', 'NRG Stadium', 'Houston, Texas', 'stadium-nrg', 40),
  ('stadium-arrowhead', 'stadium', 'Arrowhead Stadium', 'Kansas City, Missouri', 'stadium-arrowhead', 50),
  ('stadium-mercedes-benz', 'stadium', 'Mercedes-Benz Stadium', 'Atlanta, Georgia', 'stadium-mercedes-benz', 60),
  ('stadium-hard-rock', 'stadium', 'Hard Rock Stadium', 'Miami, Florida', 'stadium-hard-rock', 70),
  ('stadium-gillette', 'stadium', 'Gillette Stadium', 'Boston, Massachusetts', 'stadium-gillette', 80),
  ('stadium-levis', 'stadium', 'Levi''s Stadium', 'San Francisco Bay Area, California', 'stadium-levis', 90),
  ('stadium-lumen', 'stadium', 'Lumen Field', 'Seattle, Washington', 'stadium-lumen', 100),
  ('stadium-superdome', 'stadium', 'Caesars Superdome', 'New Orleans, Louisiana', 'stadium-superdome', 110),
  ('stadium-azteca', 'stadium', 'Estadio Azteca', 'Mexico City', 'stadium-azteca', 120),
  ('stadium-bbva', 'stadium', 'Estadio BBVA', 'Monterrey', 'stadium-bbva', 130),
  ('stadium-akron', 'stadium', 'Estadio Akron', 'Guadalajara', 'stadium-akron', 140),
  ('stadium-bc-place', 'stadium', 'BC Place', 'Vancouver, British Columbia', 'stadium-bc-place', 150),
  ('stadium-bmo', 'stadium', 'BMO Field', 'Toronto, Ontario', 'stadium-bmo', 160)
on conflict (id) do nothing;

insert into media_assets(asset_key, kind, subject_key, relative_path, alt_text, mime_type) values
  ('player-iniesta', 'player', 'andres iniesta', 'players/Andrés Iniesta.png', 'Andrés Iniesta', 'image/png'),
  ('player-di-maria', 'player', 'angel di maria', 'players/Ángel Fabián Di María.png', 'Ángel Di María', 'image/png'),
  ('player-beckham', 'player', 'david beckham', 'players/David Beckham.png', 'David Beckham', 'image/png'),
  ('player-forlan', 'player', 'diego forlan', 'players/Diego Forlán.png', 'Diego Forlán', 'image/png'),
  ('player-maradona', 'player', 'diego maradona', 'players/Diego Maradona.png', 'Diego Maradona', 'image/png'),
  ('player-martinez', 'player', 'emiliano martinez', 'players/Emiliano Martínez.png', 'Emiliano Martínez', 'image/png'),
  ('player-beckenbauer', 'player', 'franz beckenbauer', 'players/Franz Beckenbauer.png', 'Franz Beckenbauer', 'image/png'),
  ('player-muller', 'player', 'gerd muller', 'players/Gerd Müller.png', 'Gerd Müller', 'image/png'),
  ('player-kane', 'player', 'harry kane', 'players/Harry Kane.png', 'Harry Kane', 'image/png'),
  ('player-cruyff', 'player', 'johan cruyff', 'players/Johan Cruyff.png', 'Johan Cruyff', 'image/png'),
  ('player-kaka', 'player', 'kaka', 'players/Kaká.png', 'Kaká', 'image/png'),
  ('player-suarez', 'player', 'luis suarez', 'players/Luis Suárez.png', 'Luis Suárez', 'image/png'),
  ('player-modric', 'player', 'luka modric', 'players/Luka Modrić.png', 'Luka Modrić', 'image/png'),
  ('player-klose', 'player', 'miroslav klose', 'players/Miroslav Klose.png', 'Miroslav Klose', 'image/png'),
  ('player-neymar', 'player', 'neymar jr', 'players/Neymar JR.png', 'Neymar Jr', 'image/png'),
  ('player-pedri', 'player', 'pedri', 'players/Pedri.png', 'Pedri', 'image/png'),
  ('player-pele', 'player', 'pele', 'players/Pelé.png', 'Pelé', 'image/png'),
  ('player-baggio', 'player', 'roberto baggio', 'players/Roberto Baggio.png', 'Roberto Baggio', 'image/png'),
  ('player-ronaldo-nazario', 'player', 'ronaldo nazario', 'players/Ronaldo Luís Nazário de Lima.png', 'Ronaldo Nazário', 'image/png'),
  ('player-xavi', 'player', 'xavi hernandez', 'players/Xavier Hernández.png', 'Xavi Hernández', 'image/png'),
  ('player-zidane', 'player', 'zinedine zidane', 'players/Zinedine Zidane.png', 'Zinedine Zidane', 'image/png')
on conflict (asset_key) do nothing;

insert into content_items(id, category, title, subtitle, media_asset_key, sort_order) values
  ('player-iniesta', 'player', 'Andrés Iniesta', 'Spain', 'player-iniesta', 50),
  ('player-di-maria', 'player', 'Ángel Di María', 'Argentina', 'player-di-maria', 60),
  ('player-beckham', 'player', 'David Beckham', 'England', 'player-beckham', 70),
  ('player-forlan', 'player', 'Diego Forlán', 'Uruguay', 'player-forlan', 80),
  ('player-maradona', 'player', 'Diego Maradona', 'Argentina', 'player-maradona', 90),
  ('player-martinez', 'player', 'Emiliano Martínez', 'Argentina', 'player-martinez', 100),
  ('player-beckenbauer', 'player', 'Franz Beckenbauer', 'Germany', 'player-beckenbauer', 110),
  ('player-muller', 'player', 'Gerd Müller', 'Germany', 'player-muller', 120),
  ('player-kane', 'player', 'Harry Kane', 'England', 'player-kane', 130),
  ('player-cruyff', 'player', 'Johan Cruyff', 'Netherlands', 'player-cruyff', 140),
  ('player-kaka', 'player', 'Kaká', 'Brazil', 'player-kaka', 150),
  ('player-suarez', 'player', 'Luis Suárez', 'Uruguay', 'player-suarez', 160),
  ('player-modric', 'player', 'Luka Modrić', 'Croatia', 'player-modric', 170),
  ('player-klose', 'player', 'Miroslav Klose', 'Germany', 'player-klose', 180),
  ('player-neymar', 'player', 'Neymar Jr', 'Brazil', 'player-neymar', 190),
  ('player-pedri', 'player', 'Pedri', 'Spain', 'player-pedri', 200),
  ('player-pele', 'player', 'Pelé', 'Brazil', 'player-pele', 210),
  ('player-baggio', 'player', 'Roberto Baggio', 'Italy', 'player-baggio', 220),
  ('player-ronaldo-nazario', 'player', 'Ronaldo Nazário', 'Brazil', 'player-ronaldo-nazario', 230),
  ('player-xavi', 'player', 'Xavi Hernández', 'Spain', 'player-xavi', 240),
  ('player-zidane', 'player', 'Zinedine Zidane', 'France', 'player-zidane', 250)
on conflict (id) do nothing;
