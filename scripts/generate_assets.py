"""Batch generate cohesive sci-fi game assets from docs/specs/muse4-art-prompts.md using gemini-api CLI."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPEC_PATH = ROOT / "docs" / "specs" / "muse4-art-prompts.md"
OUT_DIR = ROOT / "public" / "assets"
GEMINI_API = r"C:\Users\trand\AppData\Local\Programs\gemini-api\gemini-api.exe"

STARTER_IDS = {
    "planet_temperate",
    "planet_volcanic",
    "planet_ice",
    "moon",
    "race_humans_emblem",
    "race_rocktal_emblem",
    "race_mechas_emblem",
    "race_kaelesh_emblem",
    "pwa_app_icon",
}

def extract_manifest():
    text = SPEC_PATH.read_text(encoding="utf-8")
    match = re.search(r"```json\s*(\[[\s\S]*?\])\s*```", text)
    if not match:
        raise RuntimeError("Could not find JSON manifest in muse4-art-prompts.md")
    return json.loads(match.group(1))

def convert_to_webp_if_possible(src_path: Path, dst_path: Path, is_banner: bool):
    try:
        from PIL import Image
        with Image.open(src_path) as img:
            size = (768, 432) if is_banner else (256, 256)
            img.thumbnail(size, Image.Resampling.LANCZOS)
            img.save(dst_path, "WEBP", quality=82, method=6)
        if src_path != dst_path and src_path.exists():
            src_path.unlink()
        return dst_path
    except Exception:
        # Keep generated png/jpg if Pillow is unavailable
        return src_path

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    items = extract_manifest()
    mode = sys.argv[1] if len(sys.argv) > 1 else "starter"
    if mode == "starter":
        selected = [it for it in items if it["id"] in STARTER_IDS or "emblem" in it["id"] or "icon" in it["id"]][:12]
    elif mode == "all":
        selected = items
    else:
        wanted = set(sys.argv[1:])
        selected = [it for it in items if it["id"] in wanted]

    print(f"Generating {len(selected)} assets (mode={mode}) into {OUT_DIR} ...")
    for item in selected:
        asset_id = item["id"]
        target_webp = OUT_DIR / f"{asset_id}.webp"
        target_png = OUT_DIR / f"{asset_id}.png"
        if target_webp.exists() or target_png.exists():
            print(f"[skip] {asset_id} already exists")
            continue
        aspect = item.get("aspect", "1:1")
        tmp_out = OUT_DIR / f"{asset_id}.png"
        cmd = [
            GEMINI_API,
            "image",
            item["prompt"],
            "-m", "gemini-3.1-flash-lite-image",
            "--aspect-ratio", aspect,
            "--image-size", "512",
            "--out", str(tmp_out),
        ]
        print(f"[gen] {asset_id} ({aspect}) ...")
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(f"  [err] {asset_id}: {res.stderr.strip()[:200]}")
            continue
        actual_path = Path(res.stdout.strip().splitlines()[-1]) if res.stdout.strip() else tmp_out
        if actual_path.exists():
            final_path = convert_to_webp_if_possible(actual_path, target_webp, aspect == "16:9")
            print(f"  [ok] {final_path.name} ({final_path.stat().st_size // 1024} KB)")

if __name__ == "__main__":
    main()
