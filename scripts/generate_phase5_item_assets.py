"""Generate Phase 5 WebP assets: 13 Activatable Item Icons for Expedition, Auction, Black Market & Quests."""
import subprocess
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets"
GEMINI_API = r"C:\Users\trand\AppData\Local\Programs\gemini-api\gemini-api.exe"

SUFFIX = (
    "dark sci-fi space opera game item icon, moody rim lighting, deep navy and obsidian background, "
    "clean focal silhouette legible at 64x64px mobile thumbnail, centered composition, "
    "no text, no letters, no numbers, no watermark, no logo"
)

ASSETS = [
    ("item_fleet_slot_plus_2", f"Glowing cyan holographic fleet command module chip with dual miniature starship holo-icons floating above, {SUFFIX}"),
    ("item_expedition_slot_plus_1", f"Futuristic brass-and-cyan galactic star-compass beacon emitting a golden nebula trajectory arc, {SUFFIX}"),
    ("item_safe_expedition_beacon", f"Glowing emerald-cyan quantum navigation buoy with protective geometric rings stabilizing a dark wormhole vortex, {SUFFIX}"),
    ("item_emergency_shield_capacitor", f"Heavy sci-fi armored energy capacitor core radiating an intense glowing blue-gold hexagonal forcefield barrier, {SUFFIX}"),
    ("item_hyperdrive_overcharger", f"Sleek glowing plasma hyperdrive turbine core pulsing with violet-cyan warp lightning coils, {SUFFIX}"),
    ("item_truce_jammer", f"Stealth dark-chrome radar jammer satellite pod emitting silent purple-blue cloaking interference waves, {SUFFIX}"),
    ("item_nanite_repair_kit", f"High-tech metallic containment canister filled with shimmering silver-cyan nanite swarm drones assembling gears, {SUFFIX}"),
    ("item_ancient_artifact_core", f"Mysterious floating alien golden-violet geometric relic octahedron glowing with ancient cosmic energy runes, {SUFFIX}"),
    ("item_lost_fleet_blueprint", f"Luminous cyan holographic starship blueprint data-crystal projecting a glowing warship wireframe, {SUFFIX}"),
    ("item_lifeform_growth_serum", f"Glowing bioluminescent emerald-teal glass bio-vial containing luminous cellular spirals inside a sci-fi metal frame, {SUFFIX}"),
    ("item_debris_magnet", f"Industrial dark-steel electromagnetic salvage core pulling glowing metallic asteroid fragments into an amber gravity beam, {SUFFIX}"),
    ("item_supply_crate", f"Armored futuristic galactic military supply crate with glowing gold-cyan locking latches slightly cracked open with golden light, {SUFFIX}"),
    ("item_galactic_festival_pass", f"Radiant golden-cyan galactic celebration emblem medal surrounded by soft holographic fireworks and starlight, {SUFFIX}"),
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
