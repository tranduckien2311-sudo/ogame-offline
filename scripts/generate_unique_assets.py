"""Generate unique WebP assets for all previously shared buildings, ships, and defenses."""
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
    ("building_metal_storage", f"Massive armored industrial steel warehouse and stacked raw metal ingot silos with heavy overhead gantry crane, warm amber warning lights and metallic grey steel plates, {SUFFIX}"),
    ("building_crystal_storage", f"Futuristic crystal vault facility with translucent glowing cyan glass containment domes filled with luminous blue crystal clusters, bright cyan accents, {SUFFIX}"),
    ("building_deuterium_tank", f"Pressurized spherical cryogenic deuterium storage tanks connected by glowing emerald-teal fuel pipelines and frost vents, emerald green accents, {SUFFIX}"),
    ("building_alliance_depot", f"Orbital supply relay station and fleet resupply depot with glowing blue docking beacons and fuel transfer arms, steel blue and cyan accents, {SUFFIX}"),
    ("building_terraformer", f"Colossal planetary terraforming spire projecting an upward emerald-cyan atmospheric energy beam into clouds, glowing green-blue core, {SUFFIX}"),
    ("ship_solar_satellite", f"Sleek orbital solar satellite with wide unfolding hexagonal golden-blue photovoltaic wings floating in deep space, bright amber-cyan rim light, {SUFFIX}"),
    ("ship_reaper", f"Menacing heavy sci-fi dreadnought warship with sharp angular dark armor, crimson-cyan plasma cannons and forward salvage prongs, side 3/4 view, {SUFFIX}"),
    ("ship_crawler", f"Heavy tracked sci-fi industrial mining crawler vehicle with glowing amber laser drills and armored treads on rocky surface, warm orange accents, {SUFFIX}"),
    ("defense_large_shield_dome", f"Colossal double-layered planetary forcefield dome projecting a bright glowing cyan-gold hexagonal energy barrier over a fortress core, {SUFFIX}"),
    ("defense_anti_ballistic_missile", f"High-tech planetary defense interceptor battery with sleek white-cyan anti-ballistic missiles angled skyward with blue radar glow, {SUFFIX}"),
    ("defense_interplanetary_missile", f"Massive heavy interplanetary nuclear warhead rocket standing in an armored launch gantry with glowing crimson-orange thrusters, {SUFFIX}"),
]

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for asset_id, prompt in ASSETS:
        tmp_png = OUT_DIR / f"{asset_id}.png"
        dst_webp = OUT_DIR / f"{asset_id}.webp"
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
