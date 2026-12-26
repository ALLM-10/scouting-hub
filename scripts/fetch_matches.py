from __future__ import annotations

import argparse
import time
from io import StringIO
from pathlib import Path

import pandas as pd
import requests

BASE_RAW_URL = "https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data"
RETRYABLE_STATUS = {429, 500, 502, 503, 504}

LEAGUE_PATHS: dict[str, str] = {
    "ligue1": "FRA_1_ligue-1",
    "epl": "ENG_1_premier-league",
    "laliga": "ESP_1_la-liga",
    "seriea": "ITA_1_serie-a",
    "bundesliga": "GER_1_bundesliga",
    "ucl": "UEFA_1_champions-league",
    "uel": "UEFA_1_europa-league",
    "uecl": "UEFA_1_conference-league",
}


def download_csv(url: str, retries: int = 4, backoff: float = 1.5) -> pd.DataFrame | None:
    last_exc: Exception | None = None
    for attempt in range(retries + 1):
        try:
            resp = requests.get(url, timeout=30)
            if resp.status_code == 404:
                return None
            if resp.status_code in RETRYABLE_STATUS:
                raise requests.HTTPError(
                    f"{resp.status_code} Server Error for url: {url}",
                    response=resp,
                )
            resp.raise_for_status()
            return pd.read_csv(StringIO(resp.text))
        except Exception as exc:
            last_exc = exc
            if attempt < retries:
                sleep_s = backoff * (2**attempt)
                time.sleep(sleep_s)
                continue
    print(f"Avertissement telechargement ({url}) : {last_exc}")
    return None


def normalize_matches(df: pd.DataFrame, default_status: str) -> pd.DataFrame:
    cols = {c.lower().strip(): c for c in df.columns}

    def pick(*names: str) -> str | None:
        for n in names:
            if n in cols:
                return cols[n]
        return None

    c_date = pick("date", "match_date")
    c_md = pick("gw", "matchday", "round", "wk", "week")
    c_home = pick("home", "home_team", "team_home")
    c_away = pick("away", "away_team", "team_away")
    c_hg = pick("ft_home", "home_goals", "hg", "home_score", "fthg")
    c_ag = pick("ft_away", "away_goals", "ag", "away_score", "ftag")
    c_status = pick("status", "state")

    out = pd.DataFrame()
    out["date"] = df[c_date].astype(str).str.strip() if c_date else ""
    out["matchday"] = pd.to_numeric(df[c_md], errors="coerce").fillna(0).astype(int) if c_md else 0
    out["home_team"] = df[c_home].astype(str).str.strip() if c_home else ""
    out["away_team"] = df[c_away].astype(str).str.strip() if c_away else ""
    out["home_goals"] = pd.to_numeric(df[c_hg], errors="coerce") if c_hg else pd.NA
    out["away_goals"] = pd.to_numeric(df[c_ag], errors="coerce") if c_ag else pd.NA

    if c_status:
        out["status"] = df[c_status].astype(str).str.strip().str.lower()
    else:
        has_scores = out["home_goals"].notna() & out["away_goals"].notna()
        out["status"] = has_scores.map(lambda ok: "finished" if ok else default_status)

    out = out[(out["home_team"] != "") & (out["away_team"] != "")].copy()
    return out


def fetch_league(league: str, root: Path) -> None:
    league = league.lower()
    folder = LEAGUE_PATHS.get(league)
    raw_dir = root / "data" / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)

    out_matches = raw_dir / f"{league}.csv"
    out_goals = raw_dir / f"{league}_goals.csv"
    out_players = raw_dir / f"{league}_players.csv"

    if not folder:
        raise ValueError(f"Ligue non supportee : {league}")

    frames: list[pd.DataFrame] = []
    results_df = download_csv(f"{BASE_RAW_URL}/{folder}/results_2627.csv")
    if results_df is not None and not results_df.empty:
        frames.append(normalize_matches(results_df, "finished"))

    fixtures_df = download_csv(f"{BASE_RAW_URL}/{folder}/fixtures_2627.csv")
    if fixtures_df is not None and not fixtures_df.empty:
        frames.append(normalize_matches(fixtures_df, "scheduled"))

    if frames:
        merged = pd.concat(frames, ignore_index=True)
        merged = merged.sort_values(["date", "matchday", "home_team", "away_team"]).reset_index(drop=True)
        merged = merged.drop_duplicates(subset=["date", "home_team", "away_team"], keep="first")
        merged.to_csv(out_matches, index=False)
        print(f"OK fetch matchs : {league} -> {len(merged)} lignes ({out_matches})")
    elif out_matches.exists():
        print(f"Info matchs : conservation de {out_matches}")
    else:
        print(f"Avertissement matchs : aucun CSV pour {league}")

    goals_df = download_csv(f"{BASE_RAW_URL}/{folder}/goals_2627.csv")
    if goals_df is not None and not goals_df.empty:
        goals_df.to_csv(out_goals, index=False)
        print(f"OK fetch buts : {league} -> {len(goals_df)} lignes ({out_goals})")

    players_df = download_csv(f"{BASE_RAW_URL}/{folder}/players_2627.csv")
    if players_df is not None and not players_df.empty:
        players_df.to_csv(out_players, index=False)
        print(f"OK fetch joueurs : {league} -> {len(players_df)} lignes ({out_players})")


def main() -> None:
    parser = argparse.ArgumentParser(description="Telecharge matchs, buts et joueurs open-matchday.")
    parser.add_argument("--league", default="ligue1")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    fetch_league(args.league, root)


if __name__ == "__main__":
    main()
