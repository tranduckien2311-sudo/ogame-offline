"""Generate Phase 2 WebP assets: Moon Buildings, 5 VIP Officers, and Race-specific Ship/Building styles."""
import subprocess
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets"
GEMINI_API = r"C:\Users\trand\AppData\Local\Programs\gemini-api\gemini-api.exe"

SUFFIX = (
    "dark sci-fi space opera illustration, moody rim lighting, deep navy and obsidian background, "
    "clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, "
    "no text, no letters, no numbers, no watermark, no logo"
)

ASSETS = [
    # 3 Moon Buildings
    ("building_lunar_base", f"Armored lunar moonbase dome complex built on grey cratered moon surface with glowing cyan biodomes and landing pads, {SUFFIX}"),
    ("building_sensor_phalanx", f"Giant parabolic deep-space radar sensor phalanx array on a dark moon crater emitting glowing cyan scanning waves into space, {SUFFIX}"),
    ("building_jump_gate", f"Colossal circular wormhole jump gate ring floating above a moon surface with swirling violet-cyan hyperspace portal energy inside, {SUFFIX}"),

    # 5 VIP Officers
    ("officer_commander", f"Sci-fi galactic fleet commander portrait in dark navy tactical uniform with glowing cyan holographic visor and gold shoulder insignia, {SUFFIX}"),
    ("officer_admiral", f"Veteran sci-fi grand admiral portrait in armored black-and-gold dress uniform with crimson tactical cape and star map glow, {SUFFIX}"),
    ("officer_engineer", f"Sci-fi chief starship engineer portrait in heavy industrial exosuit with glowing amber plasma wrench and welding visor, {SUFFIX}"),
    ("officer_geologist", f"Sci-fi planetary geologist portrait holding a glowing cyan crystal core sample in an armored mining suit with amber headlamp, {SUFFIX}"),
    ("officer_technocrat", f"Sci-fi cybernetic technocrat scientist portrait with glowing violet neural implants and floating holographic data spheres, {SUFFIX}"),

    # Race-specific Ship & Building Themes (4 races x 4 iconic visual variants = 16 assets)
    # Humans (Cyan / Steel Blue sleek angular hulls)
    ("race_humans_building_housing", f"Sleek futuristic human orbital megacity spire with glass domes, white-steel towers and glowing cyan skybridges, {SUFFIX}"),
    ("race_humans_building_industry", f"Clean high-tech human fusion research & production complex with steel-blue panels and bright cyan energy conduits, {SUFFIX}"),
    ("race_humans_ship_fighter", f"Sleek angular human sci-fi interceptor starfighter with white-steel fuselage, glass cockpit and bright cyan ion thrusters, side 3/4 view, {SUFFIX}"),
    ("race_humans_ship_capital", f"Majestic human sci-fi dreadnought battleship with sleek white-blue armored hull, railgun turrets and glowing cyan bridge, side 3/4 view, {SUFFIX}"),

    # Rock'tal (Molten Amber / Obsidian monolithic stone)
    ("race_rocktal_building_housing", f"Colossal monolithic obsidian stone citadel with glowing molten amber lava channels and carved geometric arches, {SUFFIX}"),
    ("race_rocktal_building_industry", f"Volcanic Rock'tal magma forge and crystal smelter built from craggy black basalt and glowing orange magma cores, {SUFFIX}"),
    ("race_rocktal_ship_fighter", f"Heavy angular obsidian stone-armored sci-fi strike craft with glowing molten amber plasma engines and magma veins, side 3/4 view, {SUFFIX}"),
    ("race_rocktal_ship_capital", f"Massive fortress-like dark basalt dreadnought warship cracked with glowing molten orange energy veins and heavy forge cannons, side 3/4 view, {SUFFIX}"),

    # Mechas (Crimson / Gunmetal Chrome cybernetic industrial)
    ("race_mechas_building_housing", f"Cybernetic Mecha assembly hive tower of dark gunmetal chrome plates, exposed hydraulic pistons and glowing crimson sensor eyes, {SUFFIX}"),
    ("race_mechas_building_industry", f"Automated Mecha robotic foundry with sharp dark chrome gantries, red laser welders and glowing crimson reactor core, {SUFFIX}"),
    ("race_mechas_ship_fighter", f"Razor-sharp cybernetic Mecha drone fighter made of dark chrome blades with glowing crimson optic core and red thrusters, side 3/4 view, {SUFFIX}"),
    ("race_mechas_ship_capital", f"Terrifying cybernetic Mecha dreadnought warship of jagged black-chrome armor plates, exposed red plasma coils and crimson cannons, side 3/4 view, {SUFFIX}"),

    # Kaelesh (Violet / Bioluminescent Teal organic alien)
    ("race_kaelesh_building_housing", f"Graceful organic alien Kaelesh bio-spire city with curved translucent violet membranes and bioluminescent teal glowing pods, {SUFFIX}"),
    ("race_kaelesh_building_industry", f"Ethereal Kaelesh psionic observatory and bio-crystal nexus with floating violet energy rings and glowing teal filaments, {SUFFIX}"),
    ("race_kaelesh_ship_fighter", f"Graceful curved organic alien Kaelesh void-skimmer starfighter with violet shell and bioluminescent teal energy wings, side 3/4 view, {SUFFIX}"),
    ("race_kaelesh_ship_capital", f"Majestic organic alien Kaelesh leviathan mothership with flowing violet crystalline hull and glowing bioluminescent teal aura, side 3/4 view, {SUFFIX}"),
]

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for asset_id, prompt in ASSETS:
        dst_webp = OUT_DIR / f"{asset_id}.webp"
        if dst_webp.exists():
            print(f"[skip] {asset_id}", flush=True)
            continue
        tmp_png = OUT_DIR / f"{asset_id}.png"
        cmd = [
            GEMINI_API,
            "image",
            prompt,
            "-m", "gemini-3.1-flash-lite-image",
            "--aspect-ratio", "1:1",
            "--image-size", "512",
            "--out", str(tmp_png),
        ]
        print(f"[gen] {asset_id} ...", flush=True)
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(f"  [err] {asset_id}: {res.stderr.strip()[:200]}", flush=True)
            continue
        actual = Path(res.stdout.strip().splitlines()[-1]) if res.stdout.strip() else tmp_png
        if actual.exists():
            with Image.open(actual) as img:
                img.thumbnail((256, 256), Image.Resampling.LANCZOS)
                img.save(dst_webp, "WEBP", quality=84, method=6)
            if actual != dst_webp and actual.exists():
                actual.unlink()
            print(f"  [ok] {dst_webp.name} ({dst_webp.stat().st_size // 1024} KB)", flush=True)

if __name__ == "__main__":
    main()
