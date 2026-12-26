from __future__ import annotations

import argparse
import json
import re
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

TEAM_ALIASES: dict[str, str] = {
    # Ligue 1
    "Stade Rennais": "Stade Rennais FC",
    "Rennes": "Stade Rennais FC",
    "PSG": "Paris Saint-Germain",
    "Paris SG": "Paris Saint-Germain",
    "Paris": "Paris Saint-Germain",
    "OM": "Olympique de Marseille",
    "OL": "Olympique Lyonnais",
    "Lyon": "Olympique Lyonnais",
    "Monaco": "AS Monaco",
    "Lille": "LOSC Lille",
    "LOSC": "LOSC Lille",
    "Nice": "OGC Nice",
    "Lens": "RC Lens",
    "Brest": "Stade Brestois 29",
    "Strasbourg": "RC Strasbourg Alsace",
    "Toulouse": "Toulouse FC",
    "Auxerre": "AJ Auxerre",
    "Angers": "Angers SCO",
    "Le Havre": "Havre Athletic Club",
    "Lorient": "FC Lorient",
    "Troyes": "ESTAC Troyes",
    "Le Mans": "Le Mans FC",
    # Premier League
    "Man Utd": "Manchester United",
    "Man City": "Manchester City",
    "Nott'm Forest": "Nottingham Forest",
    "Forest": "Nottingham Forest",
    "Spurs": "Tottenham Hotspur",
    "Newcastle": "Newcastle United",
    "West Ham": "West Ham United",
    "Wolves": "Wolverhampton Wanderers",
    "Brighton": "Brighton & Hove Albion",
    "Coventry": "Coventry City",
    "Hull": "Hull City",
    "Ipswich": "Ipswich Town",
    "Leeds": "Leeds United",
    "Bournemouth": "AFC Bournemouth",
    # La Liga
    "Atlético Madrid": "Atlético Madrid",
    "Atletico Madrid": "Atlético Madrid",
    "Atletico": "Atlético Madrid",
    "Atleti": "Atlético Madrid",
    "Athletic": "Athletic Club",
    "Betis": "Real Betis",
    "Celta": "Celta Vigo",
    "Espanyol": "RCD Espanyol",
    "Rayo": "Rayo Vallecano",
    "Sociedad": "Real Sociedad",
    # Serie A
    "Inter": "Inter Milan",
    "Internazionale": "Inter Milan",
    "AC Milan": "AC Milan",
    "Milan": "AC Milan",
    "Hellas Verona": "Verona",
    "Juve": "Juventus",
    # Bundesliga
    "Bayern": "Bayern Munich",
    "Bayern München": "Bayern Munich",
    "FC Bayern München": "Bayern Munich",
    "Dortmund": "Borussia Dortmund",
    "B. Dortmund": "Borussia Dortmund",
    "Gladbach": "Borussia Monchengladbach",
    "M'gladbach": "Borussia Monchengladbach",
    "Leverkusen": "Bayer 04 Leverkusen",
    "Bayer Leverkusen": "Bayer 04 Leverkusen",
    "RB Leipzig": "Leipzig",
    "Frankfurt": "Eintracht Frankfurt",
    "Hoffenheim": "TSG Hoffenheim",
    "Mainz": "FSV Mainz 05",
    "Stuttgart": "VfB Stuttgart",
    "VfB Stuttgart": "VfB Stuttgart",
    "Werder": "Werder Bremen",
    "Wolfsburg": "VfL Wolfsburg",
    "Köln": "1. FC Köln",
    "FC Köln": "1. FC Köln",
    "FC Cologne": "1. FC Köln",
    "Hamburg SV": "Hamburger SV",
    "SV Elversberg": "SV 07 Elversberg",
    "Schalke": "FC Schalke 04",
    # Coupes UEFA
    "Real Madrid CF": "Real Madrid",
    "FC Barcelona": "Barcelona",
    "Fenerbahçe": "Fenerbahçe",
    "Fenerbahce": "Fenerbahçe",
    "FC Porto": "Porto",
    "Porto": "Porto",
    "Slavia Prague": "Slavia Prague",
    "Slavia Praha": "Slavia Prague",
    "Sparta Prague": "Sparta Prague",
    "Sparta Praha": "Sparta Prague",
    "Sabah": "Sabah FK",
    "Sabah FK": "Sabah FK",
    "Salzburg": "RB Salzburg",
    "RB Salzburg": "RB Salzburg",
    "Lillestrom": "Lillestrøm",
    "Lillestrøm": "Lillestrøm",
    "Copenhagen": "F.C. København",
    "FC Copenhagen": "F.C. København",
    "F.C. København": "F.C. København",
    "Crvena Zvezda": "Red Star Belgrade",
    "Red Star Belgrade": "Red Star Belgrade",
    "Mjällby": "Mjällby AIF",
    "Mjallby": "Mjällby AIF",
    "Mjällby AIF": "Mjällby AIF",
    "Aarhus": "Aarhus GF",
    "AGF": "Aarhus GF",
    "Iberia 1999": "Iberia 1999",
    "Iberia Tbilisi": "Iberia 1999",
    "FC Iberia 1999": "Iberia 1999",
    "FC Iberia 1999 Tbilisi": "Iberia 1999",

}

CANONICAL_TEAM_KEYS: dict[str, str] = {
    "paris": "Paris Saint-Germain",
    "paris sg": "Paris Saint-Germain",
    "psg": "Paris Saint-Germain",
    "paris saint germain": "Paris Saint-Germain",
    "man city": "Manchester City",
    "manchester city": "Manchester City",
    "man utd": "Manchester United",
    "manchester united": "Manchester United",
    "inter": "Inter Milan",
    "inter milan": "Inter Milan",
    "internazionale": "Inter Milan",
    "ac milan": "AC Milan",
    "milan": "AC Milan",
    "lens": "RC Lens",
    "rc lens": "RC Lens",
    "lille": "LOSC Lille",
    "losc lille": "LOSC Lille",
    "stuttgart": "VfB Stuttgart",
    "vfb stuttgart": "VfB Stuttgart",
    "atleti": "Atlético Madrid",
    "atletico": "Atlético Madrid",
    "atletico madrid": "Atlético Madrid",
    "atletico de madrid": "Atlético Madrid",
    "real madrid": "Real Madrid",
    "real madrid cf": "Real Madrid",
    "barcelona": "Barcelona",
    "fc barcelona": "Barcelona",
    "fenerbahce": "Fenerbahçe",
    "fc porto": "Porto",
    "porto": "Porto",
    "bayern munich": "Bayern Munich",
    "bayern munchen": "Bayern Munich",
    "fc bayern munich": "Bayern Munich",
    "b dortmund": "Borussia Dortmund",
    "borussia dortmund": "Borussia Dortmund",
    "slavia prague": "Slavia Prague",
    "slavia praha": "Slavia Prague",
    "sparta prague": "Sparta Prague",
    "sparta praha": "Sparta Prague",
    "sabah": "Sabah FK",
    "sabah fk": "Sabah FK",
    "bournemouth": "AFC Bournemouth",
    "afc bournemouth": "AFC Bournemouth",
    "salzburg": "RB Salzburg",
    "rb salzburg": "RB Salzburg",
    "lillestrom": "Lillestrøm",
    # Bundesliga
    "leverkusen": "Bayer 04 Leverkusen",
    "bayer leverkusen": "Bayer 04 Leverkusen",
    "bayer 04 leverkusen": "Bayer 04 Leverkusen",
    "fc cologne": "1. FC Köln",
    "1 fc koln": "1. FC Köln",
    "hamburg sv": "Hamburger SV",
    "sv elversberg": "SV 07 Elversberg",
    # UCL
    "bodo glimt": "Bodø/Glimt",
    "bodo/glimt": "Bodø/Glimt",
    "lask linz": "LASK",
    "psv eindhoven": "PSV",
    "slovan bratislava": "S. Bratislava",
    # UEL
    "dinamo zagreb": "GNK Dinamo",
    "hapoel be er": "H. Beer-Sheva",
    "nec nijmegen": "N.E.C.",
    "nk celje": "Celje",
    "union st gilloise": "Union SG",
    # UECL
    "ajax amsterdam": "Ajax",
    "borac banja luka": "Borac",
    "fc thun": "Thun",
    "heart of midlothian": "Hearts",
    "inter d escaldes": "Inter Escaldes",
    "kaa gent": "Gent",
    "lincoln red imps": "L. Red Imps",
    "riga fc": "Riga",
    "sk brann": "Brann",
    "universitatea craiova": "U. Craiova",
    "copenhagen": "F.C. København",
    "fc copenhagen": "F.C. København",
    "f c kobenhavn": "F.C. København",
    "crvena zvezda": "Red Star Belgrade",
    "red star belgrade": "Red Star Belgrade",
    "mjallby": "Mjällby AIF",
    "mjallby aif": "Mjällby AIF",
    "aarhus": "Aarhus GF",
    "agf": "Aarhus GF",
    "Iberia 1999": "Iberia 1999",
    "Iberia Tbilisi": "Iberia 1999",
    "FC Iberia 1999": "Iberia 1999",
    "FC Iberia 1999 Tbilisi": "Iberia 1999",

}

POINT_PENALTIES: dict[str, dict[str, int]] = {
    "ligue1": {
        "Olympique de Marseille": 1,
    },
    "epl": {},
}


def norm_team_key(name: object) -> str:
    s = str(name or "").replace("ß", "ss").replace("ẞ", "SS")
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"[^a-zA-Z0-9]+", " ", s).strip().lower()
    return re.sub(r"\s+", " ", s)


def canonical_team(name: object) -> str:
    cleaned = re.sub(r"\s+", " ", str(name or "").strip())
    if not cleaned:
        return ""
    key = norm_team_key(cleaned)
    if key in CANONICAL_TEAM_KEYS:
        return CANONICAL_TEAM_KEYS[key]
    mapped = TEAM_ALIASES.get(cleaned, cleaned)
    m_key = norm_team_key(mapped)
    return CANONICAL_TEAM_KEYS.get(m_key, mapped)


def build_league(raw_csv: Path, league: str) -> tuple[list[dict], list[dict]]:
    if not raw_csv.exists():
        raise FileNotFoundError(f"Fichier introuvable : {raw_csv}")

    df = pd.read_csv(raw_csv)
    if df.empty:
        return [], []

    df["date"] = df["date"].astype(str).str.strip()
    df["home_team"] = df["home_team"].map(canonical_team)
    df["away_team"] = df["away_team"].map(canonical_team)
    df["status"] = (
        df.get("status", "finished")
        .fillna("finished")
        .astype(str)
        .str.strip()
        .str.lower()
    )
    df["matchday"] = (
        pd.to_numeric(df.get("matchday", 0), errors="coerce")
        .fillna(0)
        .astype(int)
    )

    df = df[(df["home_team"] != "") & (df["away_team"] != "")].copy()
    df = df.sort_values(["date", "matchday", "home_team", "away_team"]).reset_index(drop=True)
    df = df.drop_duplicates(subset=["date", "home_team", "away_team"], keep="first")

    matches: list[dict] = []
    stats: dict[str, dict] = {}

    def ensure_team(team: str) -> dict:
        if team not in stats:
            stats[team] = {
                "team": team,
                "played": 0,
                "won": 0,
                "drawn": 0,
                "lost": 0,
                "gf": 0,
                "ga": 0,
                "gd": 0,
                "penalty": 0,
                "points": 0,
                "form": [],
            }
        return stats[team]

    for row in df.to_dict(orient="records"):
        home = row["home_team"]
        away = row["away_team"]
        hg_raw = row.get("home_goals")
        ag_raw = row.get("away_goals")

        has_score = (
            pd.notna(hg_raw)
            and pd.notna(ag_raw)
            and str(hg_raw).strip() != ""
            and str(ag_raw).strip() != ""
        )
        is_finished = row["status"] == "finished" and has_score

        hg = int(float(hg_raw)) if has_score else None
        ag = int(float(ag_raw)) if has_score else None

        matches.append(
            {
                "date": row["date"],
                "matchday": row["matchday"],
                "home_team": home,
                "away_team": away,
                "home_goals": hg,
                "away_goals": ag,
                "status": "finished" if is_finished else "scheduled",
            }
        )

        ensure_team(home)
        ensure_team(away)

        if not is_finished:
            continue

        h = stats[home]
        a = stats[away]

        h["played"] += 1
        a["played"] += 1
        h["gf"] += hg
        h["ga"] += ag
        a["gf"] += ag
        a["ga"] += hg

        if hg > ag:
            h["won"] += 1
            h["points"] += 3
            h["form"].append("V")
            a["lost"] += 1
            a["form"].append("D")
        elif hg < ag:
            a["won"] += 1
            a["points"] += 3
            a["form"].append("V")
            h["lost"] += 1
            h["form"].append("D")
        else:
            h["drawn"] += 1
            h["points"] += 1
            h["form"].append("N")
            a["drawn"] += 1
            a["points"] += 1
            a["form"].append("N")

    league_penalties = POINT_PENALTIES.get(league, {})
    standings = []
    for team_data in stats.values():
        penalty = int(league_penalties.get(team_data["team"], 0))
        team_data["penalty"] = penalty
        team_data["gd"] = team_data["gf"] - team_data["ga"]
        team_data["points"] = team_data["points"] - penalty
        team_data["form"] = team_data["form"][-5:]
        standings.append(team_data)

    standings.sort(key=lambda x: (-x["points"], -x["gd"], -x["gf"], x["team"]))
    for idx, row in enumerate(standings, start=1):
        row["rank"] = idx

    return matches, standings


def main() -> None:
    parser = argparse.ArgumentParser(description="Calcule les matchs et classements.")
    parser.add_argument("--league", default="ligue1")
    args = parser.parse_args()

    league = args.league.lower()
    root = Path(__file__).resolve().parent.parent
    raw_csv = root / "data" / "raw" / f"{league}.csv"
    matches_out = root / "data" / "public" / "matches" / f"{league}.json"
    standings_out = root / "data" / "public" / "standings" / f"{league}.json"
    meta_out = root / "data" / "public" / "meta.json"

    matches, standings = build_league(raw_csv, league)

    matches_out.parent.mkdir(parents=True, exist_ok=True)
    standings_out.parent.mkdir(parents=True, exist_ok=True)

    matches_out.write_text(json.dumps(matches, ensure_ascii=False, indent=2), encoding="utf-8")
    standings_out.write_text(json.dumps(standings, ensure_ascii=False, indent=2), encoding="utf-8")

    meta = {"updated_at": datetime.now(timezone.utc).isoformat(), "leagues": {}}
    if meta_out.exists():
        try:
            loaded = json.loads(meta_out.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                meta.update(loaded)
        except json.JSONDecodeError:
            pass

    meta["updated_at"] = datetime.now(timezone.utc).isoformat()
    meta.setdefault("leagues", {})[league] = {
        "matches_count": len(matches),
        "teams_count": len(standings),
    }
    meta_out.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"OK : {league} -> {len(matches)} matchs, {len(standings)} clubs.")


if __name__ == "__main__":
    main()
