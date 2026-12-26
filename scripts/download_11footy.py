from __future__ import annotations

import argparse
import json
import shutil
import zipfile
from pathlib import Path

import requests

API_LATEST_URL = "https://api.github.com/repos/fm-devlab/11footy-dataset/releases/latest"

LEAGUE_HINTS: dict[str, tuple[str, ...]] = {
    "ligue1": ("france.ligue-1", "ligue-1", "ligue1"),
    "epl": ("england.premier-league", "premier-league", "epl"),
    "bundesliga": ("germany.bundesliga", "bundesliga"),
    "seriea": ("italy.serie-a", "serie-a", "seriea"),
    "laliga": ("spain.la-liga", "la-liga", "laliga"),
}


def fetch_latest_release() -> dict:
    resp = requests.get(
        API_LATEST_URL,
        timeout=30,
        headers={"Accept": "application/vnd.github+json", "User-Agent": "scoutim-updater/1.0"},
    )
    resp.raise_for_status()
    return resp.json()


def download_file(url: str, dest: Path) -> None:
    with requests.get(url, stream=True, timeout=120, headers={"User-Agent": "scoutim-updater/1.0"}) as r:
        r.raise_for_status()
        with dest.open("wb") as f:
            for chunk in r.iter_content(chunk_size=1024 * 256):
                if chunk:
                    f.write(chunk)


def find_asset(assets: list[dict], hints: tuple[str, ...]) -> dict | None:
    for asset in assets:
        name = str(asset.get("name") or "").lower()
        if name.endswith(".csv.zip") and any(h in name for h in hints):
            return asset
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Télécharge la dernière release 11footy-dataset.")
    parser.add_argument("--leagues", nargs="*", default=list(LEAGUE_HINTS.keys()))
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    ext_root = root / "data" / "external"
    ext_root.mkdir(parents=True, exist_ok=True)

    release = fetch_latest_release()
    tag = str(release.get("tag_name") or "").strip()
    if not tag:
        raise RuntimeError("Impossible de lire tag_name sur la release 11footy.")

    out_dir = ext_root / tag
    marker = out_dir / ".release_ok"
    if marker.exists() and not args.force:
        print(f"[11footy] Déjà à jour ({tag}) -> {out_dir}")
        print(out_dir)
        return

    assets = release.get("assets") or []
    tmp_dir = ext_root / f".tmp_{tag}"
    if tmp_dir.exists():
        shutil.rmtree(tmp_dir)
    tmp_dir.mkdir(parents=True, exist_ok=True)

    extracted_any = False
    for lg in args.leagues:
        hints = LEAGUE_HINTS.get(lg)
        if not hints:
            continue
        asset = find_asset(assets, hints)
        if not asset:
            print(f"[11footy] Asset non trouvé pour {lg} dans {tag}")
            continue
        zip_path = tmp_dir / asset["name"]
        print(f"[11footy] Téléchargement {asset['name']} ({tag})...")
        download_file(asset["browser_download_url"], zip_path)
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(tmp_dir / "extracted")
        extracted_any = True

    players_asset = find_asset(assets, ("players",))
    if players_asset:
        zip_path = tmp_dir / players_asset["name"]
        print(f"[11footy] Téléchargement {players_asset['name']} ({tag})...")
        download_file(players_asset["browser_download_url"], zip_path)
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(tmp_dir / "extracted")

    if not extracted_any:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise RuntimeError(f"Aucune archive CSV extraite pour {tag}.")

    if out_dir.exists():
        shutil.rmtree(out_dir)
    shutil.move(str(tmp_dir / "extracted"), str(out_dir))
    shutil.rmtree(tmp_dir, ignore_errors=True)
    marker.write_text(json.dumps({"tag": tag}), encoding="utf-8")
    print(f"[11footy] Prêt -> {out_dir}")
    print(out_dir)


if __name__ == "__main__":
    main()
