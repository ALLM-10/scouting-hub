#!/usr/bin/env python3
"""
Construit data/public/matches/{league}.json à partir de :
  - data/raw/{league}.csv        (résultats)
  - data/raw/{league}_goals.csv  (buts horodatés)
Sources : open-matchday.
"""

from __future__ import annotations

import csv
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
OUT_DIR = ROOT / "data" / "public" / "matches"
LEAGUES = ("ligue1", "epl", "laliga", "seriea", "bundesliga")

CLUB_ALIASES = {
    "le havre": "havre athletic club",
    "le havre ac": "havre athletic club",
    "havre athletic club": "havre athletic club",
    "hac": "havre athletic club",
}


def norm_key(value: str | None) -> str:
    s = str(value or "")
    s = s.replace("ß", "ss").replace("ẞ", "SS")
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower()
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return s.strip()


def club_key(name: str | None) -> str:
    k = norm_key(name)
    return CLUB_ALIASES.get(k, k)


def clean_team(name: str | None) -> str:
    return str(name or "").strip()


def to_int(value) -> int | None:
    if value is None or value == "":
        return None
    s = str(value).strip().replace(" ", "")
    if s in ("-", "NA", "N/A", "null", "None"):
        return None
    try:
        return int(float(s))
    except ValueError:
        return None


def to_minute(value) -> int | None:
    if value is None or value == "":
        return None
    s = str(value).strip().replace("'", "")
    m = re.search(r"(\d+)", s)
    if not m:
        return None
    return int(m.group(1))


def norm_date(value) -> str:
    s = str(value or "").strip()
    if not s:
        return ""
    s = s.replace("/", "-").replace(".", "-")
    m = re.match(r"^(\d{1,2})-(\d{1,2})-(\d{4})$", s)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    return s[:10]


def read_csv_rows(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        sample = fh.read(4096)
        fh.seek(0)
        delimiter = ";" if sample.count(";") > sample.count(",") else ","
        return list(csv.DictReader(fh, delimiter=delimiter))


def pick(row: dict, *keys: str):
    lowered = {str(k).strip().lower(): v for k, v in row.items()}
    for k in keys:
        if k in row and row[k] not in (None, ""):
            return row[k]
        lk = k.strip().lower()
        if lk in lowered and lowered[lk] not in (None, ""):
            return lowered[lk]
    return None


def build_match_id(date: str, home: str, away: str) -> str:
    return f"{date or 'na'}_{club_key(home)}_{club_key(away)}".replace(" ", "_")


def parse_results(rows: list[dict]) -> list[dict]:
    matches: list[dict] = []
    for row in rows:
        home = clean_team(pick(row, "home_team", "home", "HomeTeam", "team_home", "Home"))
        away = clean_team(pick(row, "away_team", "away", "AwayTeam", "team_away", "Away"))
        if not home and not away:
            continue

        date = norm_date(pick(row, "date", "Date", "kickoff", "datetime"))
        matchday = pick(row, "matchday", "gw", "journee", "round", "Matchday")
        home_goals = to_int(pick(row, "home_goals", "home_score", "fthg", "HG", "home_goals_ft", "FTHG"))
        away_goals = to_int(pick(row, "away_goals", "away_score", "ftag", "AG", "away_goals_ft", "FTAG"))

        status_raw = str(pick(row, "status", "Status") or "").strip().lower()
        if status_raw in ("finished", "ft", "full time", "terminé", "termine", "played"):
            status = "finished"
        elif home_goals is not None and away_goals is not None:
            status = "finished"
        else:
            status = "scheduled"

        item = {
            "id": build_match_id(date, home, away),
            "matchday": to_int(matchday) if matchday is not None else None,
            "date": date,
            "status": status,
            "home_team": home,
            "away_team": away,
            "home_goals": home_goals if status == "finished" else None,
            "away_goals": away_goals if status == "finished" else None,
            "home_yellow": to_int(pick(row, "home_yellow", "yellow_home", "home_yellow_cards", "HY")),
            "away_yellow": to_int(pick(row, "away_yellow", "yellow_away", "away_yellow_cards", "AY")),
            "home_red": to_int(pick(row, "home_red", "red_home", "home_red_cards", "HR")),
            "away_red": to_int(pick(row, "away_red", "red_away", "away_red_cards", "AR")),
            "home_shots": to_int(pick(row, "home_shots", "shots_home", "HS")),
            "away_shots": to_int(pick(row, "away_shots", "shots_away", "AS")),
            "home_sot": to_int(pick(row, "home_sot", "home_shots_on_target", "HST")),
            "away_sot": to_int(pick(row, "away_sot", "away_shots_on_target", "AST")),
            "goals_events": [],
        }

        poss_home = to_int(pick(row, "possession_home", "home_possession", "poss_home", "H_POSS"))
        poss_away = to_int(pick(row, "possession_away", "away_possession", "poss_away", "A_POSS"))
        if poss_home is not None or poss_away is not None:
            item["possession"] = {"home": poss_home, "away": poss_away}

        matches.append(item)
    return matches


def parse_goals(rows: list[dict]) -> dict[tuple[str, str, str], list[dict]]:
    by_pair: dict[tuple[str, str, str], list[dict]] = {}
    for row in rows:
        home = clean_team(pick(row, "home", "home_team", "Home", "HomeTeam"))
        away = clean_team(pick(row, "away", "away_team", "Away", "AwayTeam"))
        date = norm_date(pick(row, "date", "Date"))
        minute = to_minute(pick(row, "minute", "Minute", "time", "min"))
        player = str(pick(row, "scorer", "player", "Player", "buteur") or "").strip()
        assist = str(pick(row, "assist", "assister", "Assist", "passeur") or "").strip()
        side_raw = str(pick(row, "side", "team", "Team") or "").strip().upper()
        gtype = str(pick(row, "type", "Type", "goal_type") or "").strip().lower() or "but"

        if side_raw in ("H", "HOME"):
            side = "home"
        elif side_raw in ("A", "AWAY"):
            side = "away"
        elif side_raw and club_key(side_raw) == club_key(home):
            side = "home"
        elif side_raw and club_key(side_raw) == club_key(away):
            side = "away"
        else:
            side = ""

        ev = {
            "minute": minute,
            "team": home if side == "home" else away if side == "away" else "",
            "side": side,
            "player": player or "Joueur",
            "assist": assist or None,
            "type": gtype,
        }
        by_pair.setdefault((date, club_key(home), club_key(away)), []).append(ev)

    for bucket in by_pair.values():
        bucket.sort(key=lambda e: (e["minute"] is None, e["minute"] or 0))
    return by_pair


def attach_goals(matches: list[dict], by_pair: dict[tuple[str, str, str], list[dict]]) -> None:
    for m in matches:
        date = norm_date(m.get("date"))
        hk = club_key(m.get("home_team"))
        ak = club_key(m.get("away_team"))
        evs = by_pair.get((date, hk, ak))
        if not evs:
            for (d, h, a), bucket in by_pair.items():
                if {h, a} == {hk, ak} and (not date or not d or d == date):
                    evs = bucket
                    break
        m["goals_events"] = evs or []


def build_league(league: str) -> list[dict]:
    results_path = RAW_DIR / f"{league}.csv"
    goals_path = RAW_DIR / f"{league}_goals.csv"

    results = parse_results(read_csv_rows(results_path)) if results_path.exists() else []
    if goals_path.exists():
        by_pair = parse_goals(read_csv_rows(goals_path))
        attach_goals(results, by_pair)

    results.sort(key=lambda m: (m.get("date") or "", m.get("matchday") or 0))
    return results


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for league in LEAGUES:
        data = build_league(league)
        out = OUT_DIR / f"{league}.json"
        out.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[build_matches] {league}: {len(data)} matchs -> {out}")


if __name__ == "__main__":
    main()