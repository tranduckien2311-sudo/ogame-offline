"""Generate Phase 3 WebP assets: 8 Race-Exclusive Special Ships + 4 Race Specialist Officer Portraits."""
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
    # 8 Race-Exclusive Special Ships
    ("ship_logistics_carrier", f"Sleek high-speed human sci-fi logistics carrier freighter with glowing cyan modular cargo pods and twin ion drives, white-steel hull, side 3/4 view, {SUFFIX}"),
    ("ship_aegis_frigate", f"Armored human sci-fi Aegis escort frigate projecting a glowing cyan hexagonal shield aura around sleek steel-blue hull with point-defense turrets, side 3/4 view, {SUFFIX}"),
    ("ship_seismic_driller", f"Massive industrial Rock'tal obsidian mining rig crawler with glowing molten amber plasma drill head and heavy basalt armor treads, warm orange glow, {SUFFIX}"),
    ("ship_magma_bastion", f"Colossal flying obsidian stone siege fortress warship cracked with glowing molten lava veins and giant magma siege cannons, Rock'tal style, side 3/4 view, {SUFFIX}"),
    ("ship_swarm_drone", f"Formation of three razor-sharp cybernetic Mecha attack drones in dark gunmetal chrome with glowing crimson optic cores and red thrusters, {SUFFIX}"),
    ("ship_apex_dreadnought", f"Terrifying cybernetic Mecha apex dreadnought super-battleship with jagged dark chrome blades, glowing crimson railguns and exposed red plasma reactor, side 3/4 view, {SUFFIX}"),
    ("ship_void_stalker", f"Sleek stealthy alien Kaelesh reconnaissance starship with curved translucent violet fins and bioluminescent teal warp trail, side 3/4 view, {SUFFIX}"),
    ("ship_psionic_leviathan", f"Majestic organic alien Kaelesh psionic mothership with luminous violet crystalline shell and swirling bioluminescent teal energy shields, side 3/4 view, {SUFFIX}"),

    # 4 Race Specialist VIP Officers
    ("officer_human_envoy", f"Charismatic human galactic governor diplomat woman portrait in sleek white-and-navy ceremonial armor with glowing cyan holographic collar, {SUFFIX}"),
    ("officer_rocktal_forgemaster", f"Imposing ancient Rock'tal crystalline stone golem forgemaster portrait with obsidian craggy armor and glowing molten amber eyes and runes, {SUFFIX}"),
    ("officer_mecha_overlord", f"Menacing cybernetic Mecha tactical overlord AI commander portrait with sleek dark gunmetal chrome skull-visor and glowing crimson sensor array, {SUFFIX}"),
    ("officer_kaelesh_oracle", f"Ethereal alien Kaelesh space oracle portrait with luminous violet robes, bioluminescent teal eyes and floating cosmic light rings, {SUFFIX}"),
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
