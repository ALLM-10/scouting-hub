from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

LEAGUES = ["ligue1", "epl", "laliga", "seriea", "bundesliga", "ucl", "uel", "uecl"]
FOOTY_11_LEAGUES = {"ligue1", "epl", "laliga", "seriea", "bundesliga"}
ESPN_LEAGUES = {"ucl", "uel", "uecl"}


def run_step(cmd: list[str], cwd: Path, dry_run: bool, timeout: int = 300) -> str:
    print("->", " ".join(cmd), flush=True)
    if dry_run:
        return ""
    try:
        res = subprocess.run(cmd, cwd=cwd, check=True, text=True, capture_output=True, timeout=timeout)
    except subprocess.CalledProcessError as exc:
        if exc.stdout:
            print(exc.stdout.strip(), flush=True)
        if exc.stderr:
            print(exc.stderr.strip(), file=sys.stderr, flush=True)
        raise
    if res.stdout:
        print(res.stdout.strip(), flush=True)
    if res.stderr:
        print(res.stderr.strip(), file=sys.stderr, flush=True)
    return res.stdout or ""


def find_latest_local_dataset(root: Path) -> str:
    ext_dir = root / "data" / "external"
    if not ext_dir.exists():
        return ""
    candidates = [p for p in ext_dir.iterdir() if p.is_dir() and not p.name.startswith("_")]
    if not candidates:
        return ""
    candidates.sort(key=lambda p: p.name, reverse=True)
    return str(candidates[0])


def has_scouting_sources(dataset_dir: str) -> bool:
    if not dataset_dir:
        return False
    base = Path(dataset_dir)
    if not base.exists():
        return False
    return any(base.rglob("player_season_totals.csv"))


def validate_outputs(root: Path, leagues: list[str]) -> None:
    for lg in leagues:
        for folder in ("players", "leaderboards", "matches"):
            path = root / "data" / "public" / folder / f"{lg}.json"
            if not path.exists():
                raise RuntimeError(f"Fichier manquant : {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            if not data:
                raise RuntimeError(f"JSON vide : {path}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--leagues", nargs="*", default=LEAGUES)
    parser.add_argument("--dataset-dir", default="")
    parser.add_argument("--skip-ingest", action="store_true")
    parser.add_argument("--skip-11footy", action="store_true")
    parser.add_argument("--skip-espn", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    py = sys.executable

    dataset_dir = args.dataset_dir
    domestic_targets = [lg for lg in args.leagues if lg in FOOTY_11_LEAGUES]
    if not dataset_dir and not args.skip_11footy and domestic_targets:
        dl_script = root / "scripts" / "download_11footy.py"
        if dl_script.exists():
            try:
                out = run_step([py, str(dl_script), "--leagues", *domestic_targets], root, args.dry_run, timeout=600)
                if out.strip():
                    dataset_dir = out.strip().splitlines()[-1]
            except Exception as exc:
                print(f"[11footy] Avertissement téléchargement auto : {exc}", flush=True)

    if not dataset_dir:
        dataset_dir = find_latest_local_dataset(root)
        if dataset_dir:
            print(f"[11footy] Repli dataset local -> {dataset_dir}", flush=True)

    scouting_ready = has_scouting_sources(dataset_dir)
    if not scouting_ready:
        print("[11footy] Aucun dataset exploitable : conservation des JSON scouting existants.", flush=True)

    for lg in args.leagues:
        if not args.skip_ingest:
            run_step([py, str(root / "scripts" / "fetch_matches.py"), "--league", lg], root, args.dry_run, timeout=180)
            if lg in ESPN_LEAGUES and not args.skip_espn:
                try:
                    run_step([py, str(root / "scripts" / "fetch_espn_europe.py"), "--league", lg], root, args.dry_run, timeout=120)
                except Exception as exc:
                    print(f"[espn] Ignoré ({lg}) : {exc}", flush=True)

        build_standings = root / "scripts" / "build_standings.py"
        if build_standings.exists():
            run_step([py, str(build_standings), "--league", lg], root, args.dry_run, timeout=180)

        run_step([py, str(root / "scripts" / "build_players.py"), "--league", lg], root, args.dry_run, timeout=180)

        if lg in FOOTY_11_LEAGUES and scouting_ready:
            cmd = [py, str(root / "scripts" / "build_11footy_scouting.py"), "--league", lg, "--dataset-dir", dataset_dir]
            run_step(cmd, root, args.dry_run, timeout=300)

    if not args.dry_run:
        validate_outputs(root, args.leagues)
    print("OK mise à jour terminée.", flush=True)


if __name__ == "__main__":
    main()
