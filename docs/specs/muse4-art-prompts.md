---
request_id: req-muse4-ogame-art-prompts-20261209
status: done
---

# Unified Sci-Fi Art Direction & Image Generation Prompt Pack

## 1. Unified Visual Style Guide

### 1.1 Global style suffix (append to every prompt)

> `dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo`

- **Medium:** digital matte-painting / stylised game-icon illustration, crisp edges, restrained detail.
- **Lighting:** single strong rim/key light, soft volumetric glow, subtle bloom only on energy elements.
- **Background:** deep navy `#0A1128` → obsidian `#05070F` gradient, faint stars / nebula haze, never busy.
- **Legibility rule:** one focal object, occupying 60–75% of the frame, high contrast against background; avoid thin wires, tiny parts, or cluttered crowds.
- **Colour discipline:** base palette is desaturated steel/navy; colour comes mainly from the category or race accent (below). Max 2 accent colours per asset.
- **Originality rule:** all designs are original sci-fi; no trademarked names, logos, franchise ships, or real-world insignia. No embedded text in any image.
- **Output spec:** square icons `1:1` (WebP, 512×512 master, downscaled to 64/128/256px); planet banners `16:9` (WebP, 1024×576 master).

### 1.2 Accent palettes by Lifeforms race

| Race | Accent palette | Mood / materials | Use in |
|---|---|---|---|
| **Humans** | Cyan `#22D3EE` / steel blue `#5B8DEF`, white-grey hull | Clean angular hulls, glass canopies, blue engine glow | Emblem, portrait, architecture |
| **Rock'tal** | Molten amber `#F59E0B` / ember orange `#EA580C`, obsidian rock `#1C1917` | Craggy crystalline stone, glowing lava veins, heavy mass | Emblem, portrait, architecture |
| **Mechas** | Crimson `#DC2626` / gunmetal chrome `#9CA3AF`, dark iron | Sharp chrome plates, red optics, exposed pistons, industrial | Emblem, portrait, architecture |
| **Kaelesh** | Violet `#A78BFA` / bioluminescent teal `#2DD4BF`, deep purple | Organic curves, glowing membranes, spires, living light | Emblem, portrait, architecture |

### 1.3 Category accents (non-race assets)

| Category | Accent | Notes |
|---|---|---|
| Planets & Moon | Planet's own biome colours on navy space | Banner format, horizon or full-disc composition |
| Core Buildings | Warm amber industrial light `#FBBF24` + cyan screens | Grounded, isometric-ish front view, readable silhouette |
| Ships | Cyan engine glow `#22D3EE`, steel hull | Side 3/4 view, nose pointing right, dark space |
| Defenses | Red/orange warning glow `#F97316` on gunmetal | Front/slightly elevated view, barrel as focal line |
| PWA App Icon | Cyan-violet galactic glow | Single emblem, perfectly centred, works at 48px |

### 1.4 Prompt construction rules

1. Start with the subject + its defining shape/material.
2. Add 1–2 distinctive details only (readable at small size).
3. Add the race/category accent palette where applicable.
4. End with the global style suffix (section 1.1).
5. Never include text, letters, numbers, watermarks, logos, or franchise names.

## 2. JSON Prompt Manifest (49 assets)

Single valid JSON array, consumable directly by the asset pipeline. `aspect`: `1:1` = square icon, `16:9` = planet banner.

```json
[
  {
    "id": "planet_temperate",
    "category": "planets",
    "filename": "planet_temperate.webp",
    "aspect": "16:9",
    "prompt": "Lush temperate Earth-like planet, blue oceans and green continents with soft white clouds, seen from orbit against deep space, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "planet_desert",
    "category": "planets",
    "filename": "planet_desert.webp",
    "aspect": "16:9",
    "prompt": "Arid desert planet, vast ochre dunes and rust-red canyons under a pale sun, thin dusty atmosphere, seen from orbit, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "planet_ice",
    "category": "planets",
    "filename": "planet_ice.webp",
    "aspect": "16:9",
    "prompt": "Frozen ice planet, pale blue glaciers and cracked white ice fields glowing under aurora light, seen from orbit, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "planet_volcanic",
    "category": "planets",
    "filename": "planet_volcanic.webp",
    "aspect": "16:9",
    "prompt": "Volcanic planet, black basalt surface split by glowing molten amber lava rivers and erupting volcanoes, seen from orbit, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "planet_gas_jungle",
    "category": "planets",
    "filename": "planet_gas_jungle.webp",
    "aspect": "16:9",
    "prompt": "Massive gas giant planet with swirling teal and violet storm bands, small lush jungle moon in foreground, seen from orbit, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "moon",
    "category": "planets",
    "filename": "moon.webp",
    "aspect": "16:9",
    "prompt": "Grey cratered moon, stark pale surface with deep shadowed craters, small glowing outpost lights on the dark side, seen from orbit, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_metal_mine",
    "category": "buildings",
    "filename": "building_metal_mine.webp",
    "aspect": "1:1",
    "prompt": "Industrial metal mine facility, dark steel drill tower and conveyor rig over a rocky open pit, warm amber work lights, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_crystal_mine",
    "category": "buildings",
    "filename": "building_crystal_mine.webp",
    "aspect": "1:1",
    "prompt": "Crystal mine facility, large glowing cyan crystal shards rising from a dark metal extraction rig, soft blue glow, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_deuterium_synthesizer",
    "category": "buildings",
    "filename": "building_deuterium_synthesizer.webp",
    "aspect": "1:1",
    "prompt": "Deuterium synthesizer plant, row of dark cylindrical tanks with glowing teal pipes and a central reactor dome, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_solar_plant",
    "category": "buildings",
    "filename": "building_solar_plant.webp",
    "aspect": "1:1",
    "prompt": "Solar power plant, wide field of dark blue solar panel arrays angled toward a bright sun, glowing energy lines, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_fusion_reactor",
    "category": "buildings",
    "filename": "building_fusion_reactor.webp",
    "aspect": "1:1",
    "prompt": "Fusion reactor complex, massive dark spherical reactor core glowing bright cyan-white at its center, ringed by steel support arms, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_robotics_factory",
    "category": "buildings",
    "filename": "building_robotics_factory.webp",
    "aspect": "1:1",
    "prompt": "Robotics factory, angular dark steel hangar with glowing amber assembly arms and a half-built machine frame inside, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_shipyard",
    "category": "buildings",
    "filename": "building_shipyard.webp",
    "aspect": "1:1",
    "prompt": "Orbital shipyard, huge dark steel gantry frame holding a skeletal starship under construction, cyan welding sparks, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_research_lab",
    "category": "buildings",
    "filename": "building_research_lab.webp",
    "aspect": "1:1",
    "prompt": "Research laboratory, sleek dark dome with glowing cyan windows and a tall antenna spire, holographic rings above the roof, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_nanite_factory",
    "category": "buildings",
    "filename": "building_nanite_factory.webp",
    "aspect": "1:1",
    "prompt": "Nanite factory, compact hexagonal dark metal structure covered in glowing violet micro-circuit patterns, swirling nanite swarm glow above, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_missile_silo",
    "category": "buildings",
    "filename": "building_missile_silo.webp",
    "aspect": "1:1",
    "prompt": "Missile silo complex, dark armored bunker with an open launch hatch and a tall missile rising, orange warning lights, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_storage_complex",
    "category": "buildings",
    "filename": "building_storage_complex.webp",
    "aspect": "1:1",
    "prompt": "Storage complex, cluster of dark cylindrical silos and stacked cargo containers with amber marker lights, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "building_space_dock",
    "category": "buildings",
    "filename": "building_space_dock.webp",
    "aspect": "1:1",
    "prompt": "Space dock station, ring-shaped dark orbital platform with docking arms and a small ship moored, cyan navigation lights, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_small_cargo",
    "category": "ships",
    "filename": "ship_small_cargo.webp",
    "aspect": "1:1",
    "prompt": "Small cargo spaceship, compact boxy freighter with a single cargo pod and small cyan engine glow, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_large_cargo",
    "category": "ships",
    "filename": "ship_large_cargo.webp",
    "aspect": "1:1",
    "prompt": "Large cargo spaceship, long heavy hauler with multiple stacked container pods and twin cyan engines, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_light_fighter",
    "category": "ships",
    "filename": "ship_light_fighter.webp",
    "aspect": "1:1",
    "prompt": "Light fighter spaceship, sleek agile dart-shaped interceptor with swept wings and bright cyan engine trail, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_heavy_fighter",
    "category": "ships",
    "filename": "ship_heavy_fighter.webp",
    "aspect": "1:1",
    "prompt": "Heavy fighter spaceship, bulky armored gunship with twin forward cannons and thick steel plating, cyan engine glow, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_cruiser",
    "category": "ships",
    "filename": "ship_cruiser.webp",
    "aspect": "1:1",
    "prompt": "Cruiser spaceship, mid-size warship with a long armored hull, broadside turrets and a glowing cyan command bridge, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_battleship",
    "category": "ships",
    "filename": "ship_battleship.webp",
    "aspect": "1:1",
    "prompt": "Battleship spaceship, massive heavily armored capital ship with heavy gun batteries and glowing engine banks, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_battlecruiser",
    "category": "ships",
    "filename": "ship_battlecruiser.webp",
    "aspect": "1:1",
    "prompt": "Battlecruiser spaceship, fast capital ship blending battleship armor with sleek cruiser lines, large forward cannon and cyan engines, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_bomber",
    "category": "ships",
    "filename": "ship_bomber.webp",
    "aspect": "1:1",
    "prompt": "Bomber spaceship, wide heavy assault craft with a large bomb bay and thick armored wings, orange thruster glow, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_destroyer",
    "category": "ships",
    "filename": "ship_destroyer.webp",
    "aspect": "1:1",
    "prompt": "Destroyer spaceship, long angular warship with a sharp prow and rows of missile pods, cyan engine glow, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_deathstar",
    "category": "ships",
    "filename": "ship_deathstar.webp",
    "aspect": "1:1",
    "prompt": "Colossal spherical battle station, dark grey moon-sized sphere with a glowing central superlaser dish and surface trenches, original design, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_recycler",
    "category": "ships",
    "filename": "ship_recycler.webp",
    "aspect": "1:1",
    "prompt": "Recycler salvage spaceship, rugged industrial ship with a large claw arm and magnetic collector dish towing debris, amber work lights, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_espionage_probe",
    "category": "ships",
    "filename": "ship_espionage_probe.webp",
    "aspect": "1:1",
    "prompt": "Espionage probe, tiny stealth drone with a dark faceted hull, single glowing violet sensor eye and thin antenna array, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_colony_ship",
    "category": "ships",
    "filename": "ship_colony_ship.webp",
    "aspect": "1:1",
    "prompt": "Colony ship, huge ark vessel with a glowing green habitat dome and ring sections carrying settlers, cyan engines, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "ship_pathfinder",
    "category": "ships",
    "filename": "ship_pathfinder.webp",
    "aspect": "1:1",
    "prompt": "Pathfinder explorer ship, elegant long-range scout with a curved sensor dish, glowing teal scanner arrays and slender hull, side three-quarter view nose pointing right, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_rocket_launcher",
    "category": "defenses",
    "filename": "defense_rocket_launcher.webp",
    "aspect": "1:1",
    "prompt": "Rocket launcher defense turret, compact dark gunmetal base with a cluster of angled launch tubes, orange warning lights, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_light_laser",
    "category": "defenses",
    "filename": "defense_light_laser.webp",
    "aspect": "1:1",
    "prompt": "Light laser turret, slim dark metal cannon on a rotating mount, glowing red focusing lens at the barrel tip, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_heavy_laser",
    "category": "defenses",
    "filename": "defense_heavy_laser.webp",
    "aspect": "1:1",
    "prompt": "Heavy laser cannon, massive twin-barrel energy weapon on a fortified armored base, bright red-orange glowing core, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_gauss_cannon",
    "category": "defenses",
    "filename": "defense_gauss_cannon.webp",
    "aspect": "1:1",
    "prompt": "Gauss cannon, long electromagnetic railgun with segmented accelerator coils glowing electric blue, heavy gunmetal housing, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_ion_cannon",
    "category": "defenses",
    "filename": "defense_ion_cannon.webp",
    "aspect": "1:1",
    "prompt": "Ion cannon, tall dark spire weapon with a glowing violet orb at its apex crackling with energy arcs, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_plasma_turret",
    "category": "defenses",
    "filename": "defense_plasma_turret.webp",
    "aspect": "1:1",
    "prompt": "Plasma turret, squat armored dome weapon with a glowing orange plasma sphere charging between twin prongs, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_shield_dome",
    "category": "defenses",
    "filename": "defense_shield_dome.webp",
    "aspect": "1:1",
    "prompt": "Shield dome generator, low hexagonal dark base projecting a translucent glowing cyan energy dome above it, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "defense_missile_silo",
    "category": "defenses",
    "filename": "defense_missile_silo.webp",
    "aspect": "1:1",
    "prompt": "Missile silo defense, armored underground launcher with an open blast door and a missile on a raised launch rail, red alert lights, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_humans_emblem",
    "category": "lifeforms",
    "filename": "lifeform_humans_emblem.webp",
    "aspect": "1:1",
    "prompt": "Humans faction emblem, original circular insignia of a stylized star and orbital ring in cyan and steel blue on dark metal, portrait-style centered emblem, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_humans_architecture",
    "category": "lifeforms",
    "filename": "lifeform_humans_architecture.webp",
    "aspect": "1:1",
    "prompt": "Humans architecture motif, clean angular white-grey space station module with cyan glass windows and blue engine glow, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_rocktal_emblem",
    "category": "lifeforms",
    "filename": "lifeform_rocktal_emblem.webp",
    "aspect": "1:1",
    "prompt": "Rock'tal faction emblem, original circular insignia of a faceted obsidian stone shard with molten amber veins, portrait-style centered emblem, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_rocktal_architecture",
    "category": "lifeforms",
    "filename": "lifeform_rocktal_architecture.webp",
    "aspect": "1:1",
    "prompt": "Rock'tal architecture motif, massive craggy obsidian fortress carved from dark rock with glowing molten amber lava veins and crystal spires, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_mechas_emblem",
    "category": "lifeforms",
    "filename": "lifeform_mechas_emblem.webp",
    "aspect": "1:1",
    "prompt": "Mechas faction emblem, original circular insignia of a chrome gear and angular machine eye with a glowing crimson optic, portrait-style centered emblem, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_mechas_architecture",
    "category": "lifeforms",
    "filename": "lifeform_mechas_architecture.webp",
    "aspect": "1:1",
    "prompt": "Mechas architecture motif, sharp gunmetal chrome industrial citadel with crimson glowing optics, exposed pistons and angular plates, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_kaelesh_emblem",
    "category": "lifeforms",
    "filename": "lifeform_kaelesh_emblem.webp",
    "aspect": "1:1",
    "prompt": "Kaelesh faction emblem, original circular insignia of an elegant organic crescent and glowing bioluminescent teal eye in violet, portrait-style centered emblem, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "lifeform_kaelesh_architecture",
    "category": "lifeforms",
    "filename": "lifeform_kaelesh_architecture.webp",
    "aspect": "1:1",
    "prompt": "Kaelesh architecture motif, organic violet spire city with curved living structures and glowing bioluminescent teal membranes, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  },
  {
    "id": "pwa_app_icon",
    "category": "app_icon",
    "filename": "pwa_app_icon.webp",
    "aspect": "1:1",
    "prompt": "Iconic glowing galactic emblem for a mobile app icon, stylized spiral galaxy with a bright cyan-violet core inside a clean circular ring, perfectly centered, bold simple shape readable at 48px, dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, no text, no letters, no numbers, no watermark, no logo"
  }
]
```

## 3. Asset Count Check

| Category | Count |
|---|---|
| Planets & Moon | 6 |
| Core Buildings | 12 |
| Key Ships | 14 |
| Key Defenses | 8 |
| Lifeforms (4 emblems + 4 architecture) | 8 |
| PWA App Icon | 1 |
| **Total** | **49** |

## Summary

- Style guide thống nhất: dark sci-fi, rim lighting, nền navy/obsidian, silhouette rõ ở 64×64px, cấm text/watermark/logo.
- Palette riêng cho 4 race: Humans cyan/steel blue, Rock'tal molten amber/obsidian, Mechas crimson/gunmetal, Kaelesh violet/bioluminescent teal.
- Manifest JSON hợp lệ gồm 49 assets (6 hành tinh + 12 công trình + 14 tàu + 8 phòng thủ + 8 lifeforms + 1 app icon), mỗi entry có `id`, `category`, `filename`, `aspect`, `prompt`; tất cả prompt mô tả thiết kế sci-fi gốc, không tên thương hiệu.
