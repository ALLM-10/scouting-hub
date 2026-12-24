from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

import pandas as pd
import requests

DEFAULT_HEADERS = {
    "User-Agent": "scouting-hub-bot/0.1 (+https://github.com)",
    "Accept": "text/csv,*/*;q=0.8",
}

LEAGUE_BASE_PATHS = {
    "ligue1": "FRA_1_ligue-1",
    "epl": "ENG_1_premier-league",
    "laliga": "ESP_1_la-liga",
    "seriea": "ITA_1_serie-a",
    "bundesliga": "GER_1_bundesliga",
}

COLUMN_ALIASES = {
    "Date": "date",
    "gw": "matchday",
    "Round": "matchday",
    "Matchday": "matchday",
    "home": "home_team",
    "away": "away_team",
    "HomeTeam": "home_team",
    "AwayTeam": "away_team",
    "ft_home": "home_goals",
    "ft_away": "away_goals",
    "FTHG": "home_goals",
    "FTAG": "away_goals",
}


def download_csv(url: str, timeout: int = 20) -> pd.DataFrame:
    resp = requests.get(url, headers=DEFAULT_HEADERS, timeout=timeout)
    resp.raise_for_status()
    from io import StringIO
    return pd.read_csv(StringIO(resp.text))


def normalize_part(df: pd.DataFrame, default_status: str) -> pd.DataFrame:
    df = df.rename(columns={k: v for k, v in COLUMN_ALIASES.items() if k in df.columns})
    for col in ("date", "home_team", "away_team"):
        if col not in df.columns:
            raise ValueError(f"Colonne manquante : {col}")

    if "matchday" not in df.columns:
        df["matchday"] = 0
    if "home_goals" not in df.columns:
        df["home_goals"] = None
    if "away_goals" not in df.columns:
        df["away_goals"] = None

    has_score = df["home_goals"].notna() & df["away_goals"].notna()
    df["status"] = [
        "finished" if ok else ("scheduled" if default_status == "scheduled" else "scheduled")
        for ok in has_score
    ]
    if default_status == "finished":
        df.loc[has_score, "status"] = "finished"

    return df[["date", "matchday", "home_team", "away_team", "home_goals", "away_goals", "status"]]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--league", default="ligue1")
    parser.add_argument("--results-url", default="")
    parser.add_argument("--fixtures-url", default="")
    parser.add_argument("--sleep", type=float, default=1.0)
    args = parser.parse_args()

    league = args.league.lower()
    folder = LEAGUE_BASE_PATHS.get(league)

    results_url = (
        args.results_url
        or os.getenv(f"MATCHES_RESULTS_URL_{league.upper()}", "").strip()
        or (f"https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/{folder}/results_2627.csv" if folder else "")
    )
    fixtures_url = (
        args.fixtures_url
        or os.getenv(f"MATCHES_FIXTURES_URL_{league.upper()}", "").strip()
        or (f"https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data/{folder}/fixtures_2627.csv" if folder else "")
    )

    root = Path(__file__).resolve().parent.parent
    target_csv = root / "data" / "raw" / f"{league}.csv"
    tmp_csv = root / "data" / "raw" / f".{league}.csv.tmp"
    target_csv.parent.mkdir(parents=True, exist_ok=True)

    if not results_url and not fixtures_url:
        print(f"[INFO] Aucune URL pour {league} ; conservation de {target_csv}.")
        return

    parts: list[pd.DataFrame] = []
    try:
        if results_url:
            res_df = normalize_part(download_csv(results_url), "finished")
            parts.append(res_df)
            time.sleep(args.sleep)
        if fixtures_url:
            fix_df = normalize_part(download_csv(fixtures_url), "scheduled")
            parts.append(fix_df)

        merged = pd.concat(parts, ignore_index=True)
        merged = merged.drop_duplicates(subset=["date", "home_team", "away_team"], keep="first")
        if merged.empty:
            raise ValueError("Aucune ligne exploitable après fusion.")

        merged.to_csv(tmp_csv, index=False)
        tmp_csv.replace(target_csv)
        print(f"[OK] {target_csv} mis à jour ({len(merged)} matchs).")
    except Exception as exc:
        if tmp_csv.exists():
            tmp_csv.unlink(missing_ok=True)
        print(f"[WARN] Échec collecte {league} : {exc}", file=sys.stderr)
        print(f"[INFO] {target_csv} conservé intact.", file=sys.stderr)
        sys.exit(0)


if __name__ == "__main__":
    main()
