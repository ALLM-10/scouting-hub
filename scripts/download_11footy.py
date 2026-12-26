from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

DEFAULT_REPO = os.environ.get("FOOTY_11_REPO", "11footy/data")
LEAGUE_ASSETS: dict[str, str] = {
    "ligue1": "france.ligue-1.csv.zip",
    "epl": "england.premier-league.csv.zip",
    "laliga": "spain.la-liga.csv.zip",
    "seriea": "italy.serie-a.csv.zip",
    "bundesliga": "germany.bundesliga.csv.zip",
}


def fetch_json(url: str, token: str = "") -> object:
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "scoutim-ci"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_release(repo: str, token: str = "") -> dict:
    latest_url = f"https://api.github.com/repos/{repo}/releases/latest"
    try:
        data = fetch_json(latest_url, token=token)
        if isinstance(data, dict):
            return data
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            body = exc.read().decode("utf-8", errors="replace")[:400]
            raise RuntimeError(f"API {exc.code} sur {latest_url} : {body}") from exc

    list_url = f"https://api.github.com/repos/{repo}/releases?per_page=10"
    releases = fetch_json(list_url, token=token)
    if isinstance(releases, list):
        for rel in releases:
            if isinstance(rel, dict) and not rel.get("draft") and rel.get("assets"):
                return rel
    raise RuntimeError(f"Aucune release exploitable trouvée pour {repo}")


def download_file(url: str, dest: Path, token: str = "") -> None:
    headers = {"User-Agent": "scoutim-ci"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=180) as resp, dest.open("wb") as out:
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            out.write(chunk)


def safe_extract_zip(zip_path: Path, dest_dir: Path) -> None:
    dest_dir.mkdir(parents=True, exist_ok=True)
    root_resolved = dest_dir.resolve()
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            target = (dest_dir / member.filename).resolve()
            if not str(target).startswith(str(root_resolved)):
                raise RuntimeError(f"Chemin zip invalide : {member.filename}")
        zf.extractall(dest_dir)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--leagues", nargs="*", default=list(LEAGUE_ASSETS.keys()))
    parser.add_argument("--repo", default=DEFAULT_REPO)
    parser.add_argument("--out-dir", default="")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    token = os.environ.get("GITHUB_TOKEN", "") or os.environ.get("GH_TOKEN", "")

    try:
        release = get_release(args.repo, token=token)
    except Exception as exc:
        print(f"[11footy] ERREUR release ({args.repo}) : {exc}", file=sys.stderr, flush=True)
        sys.exit(1)

    tag = str(release.get("tag_name") or "11footy-latest")
    assets = {str(a.get("name", "")): str(a.get("browser_download_url", "")) for a in release.get("assets", [])}
    if not assets:
        print(f"[11footy] Aucun asset dans la release {tag} de {args.repo}", file=sys.stderr, flush=True)
        sys.exit(1)

    dest_root = Path(args.out_dir) if args.out_dir else (root / "data" / "external" / tag)
    tmp_dir = dest_root / "_zips"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    wanted_names: list[str] = []
    for lg in args.leagues:
        asset_name = LEAGUE_ASSETS.get(lg.lower())
        if asset_name and asset_name in assets:
            wanted_names.append(asset_name)
        else:
            print(f"[11footy] Asset introuvable pour {lg}: {asset_name}", file=sys.stderr, flush=True)
    if "players.csv.zip" in assets:
        wanted_names.append("players.csv.zip")

    if not wanted_names:
        print(f"[11footy] Assets disponibles: {sorted(assets.keys())}", file=sys.stderr, flush=True)
        sys.exit(1)

    for name in wanted_names:
        url_asset = assets[name]
        print(f"[11footy] Téléchargement {name} ({tag})...", file=sys.stderr, flush=True)
        zip_path = tmp_dir / name
        download_file(url_asset, zip_path, token=token)
        extract_dir = dest_root / name[:-4]
        safe_extract_zip(zip_path, extract_dir)

    (dest_root / ".release_ok").write_text(tag + "\n", encoding="utf-8")
    print(f"[11footy] Prêt -> {dest_root}", file=sys.stderr, flush=True)
    print(str(dest_root), flush=True)


if __name__ == "__main__":
    main()
