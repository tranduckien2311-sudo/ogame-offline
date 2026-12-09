"""Generate Phase 4 WebP assets: 4 Race-Exclusive Special Defense Towers + 4 Race Defense Turret Themes."""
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
    # 4 Race-Exclusive Special Defense Towers
    ("defense_human_orbital_railgun", f"Massive futuristic human twin-barrel electromagnetic orbital railgun fortress turret with steel-blue armor and glowing cyan accelerator coils aimed skyward, {SUFFIX}"),
    ("defense_rocktal_magma_monolith", f"Colossal volcanic Rock'tal obsidian stone defense monolith tower split by glowing molten amber lava conduits firing a superheated magma beam upward, {SUFFIX}"),
    ("defense_mecha_tesla_coil", f"Menacing cybernetic Mecha defense tesla spire made of dark gunmetal chrome rings crackling with fierce crimson-red lightning arcs and red optic core, {SUFFIX}"),
    ("defense_kaelesh_void_prism", f"Ethereal alien Kaelesh crystalline void prism defense spire floating above a glowing violet pedestal projecting a shimmering bioluminescent teal energy lattice, {SUFFIX}"),

    # 4 Race-Themed Core Turret Styles (for visually differentiating standard defenses per race)
    ("defense_race_humans_turret", f"Clean high-tech human planetary defense battery turret with white-steel plating and glowing cyan laser barrels, elevated front view, {SUFFIX}"),
    ("defense_race_rocktal_turret", f"Heavy monolithic Rock'tal basalt fortress turret armored in dark volcanic stone with glowing molten orange thermal cannons, elevated front view, {SUFFIX}"),
    ("defense_race_mechas_turret", f"Sharp cybernetic Mecha automated defense gun emplacement made of dark chrome blades and glowing crimson plasma barrels, elevated front view, {SUFFIX}"),
    ("defense_race_kaelesh_turret", f"Graceful organic alien Kaelesh defense crystal spire with curved violet shell and glowing bioluminescent teal energy emitter, elevated front view, {SUFFIX}"),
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
