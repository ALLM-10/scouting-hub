from __future__ import annotations

import argparse
import json
import math
import re
import unicodedata
from datetime import date
from difflib import SequenceMatcher
from pathlib import Path

import pandas as pd

try:
    from build_standings import TEAM_ALIASES, canonical_team as standings_canonical_team
except Exception:
    TEAM_ALIASES = {}
    standings_canonical_team = None

EUROPE_LEAGUES = {"ucl", "uel", "uecl"}
# Un gardien compte un clean sheet s'il a joué au moins 60 min sans encaisser de but
MIN_CLEAN_SHEET_MINUTES = 60
GK_POSITION_CODES = {"G", "GK", "GOALKEEPER"}
DOMESTIC_LEAGUES = ("ligue1", "epl", "laliga", "seriea", "bundesliga")

EXTRA_TEAM_ALIASES: dict[str, str] = {
    # Ligue 1
    "olympique lyon": "Olympique Lyonnais",
    "olympique lyonnais": "Olympique Lyonnais",
    "lyon": "Olympique Lyonnais",
    "ol": "Olympique Lyonnais",
    "olympique marseille": "Olympique de Marseille",
    "marseille": "Olympique de Marseille",
    "om": "Olympique de Marseille",
    "psg": "Paris Saint-Germain",
    "paris sg": "Paris Saint-Germain",
    "paris": "Paris Saint-Germain",
    "paris saint germain": "Paris Saint-Germain",
    "le havre": "Havre Athletic Club",
    "le havre ac": "Havre Athletic Club",
    "havre athletic club": "Havre Athletic Club",
    "hac": "Havre Athletic Club",
    # Premier League
    "bournemouth": "AFC Bournemouth",
    "afc bournemouth": "AFC Bournemouth",
    "man city": "Manchester City",
    "manchester city": "Manchester City",
    "man utd": "Manchester United",
    "manchester united": "Manchester United",
    # La Liga
    "espanyol": "RCD Espanyol de Barcelona",
    "rcd espanyol": "RCD Espanyol de Barcelona",
    "rcd espanyol de barcelona": "RCD Espanyol de Barcelona",
    "racing santander": "R. Racing Club",
    "real racing club": "R. Racing Club",
    "r racing club": "R. Racing Club",
    "deportivo la coruna": "RC Deportivo",
    "deportivo": "RC Deportivo",
    "rc deportivo": "RC Deportivo",
    "atleti": "Atlético Madrid",
    "atletico": "Atlético Madrid",
    "atletico madrid": "Atlético Madrid",
    "atletico de madrid": "Atlético Madrid",
    "sevilla": "Sevilla FC",
    "sevilla fc": "Sevilla FC",
    "villarreal": "Villarreal CF",
    "villarreal cf": "Villarreal CF",
    "alaves": "Deportivo Alavés",
    "deportivo alaves": "Deportivo Alavés",
    "osasuna": "CA Osasuna",
    "ca osasuna": "CA Osasuna",
    "valencia": "Valencia CF",
    "valencia cf": "Valencia CF",
    "getafe": "Getafe CF",
    "getafe cf": "Getafe CF",
    "levante": "Levante UD",
    "levante ud": "Levante UD",
    "elche": "Elche CF",
    "elche cf": "Elche CF",
    "malaga": "Málaga CF",
    "malaga cf": "Málaga CF",
    # Bundesliga & Allemagne
    "bayern munich": "Bayern Munich",
    "bayern munchen": "Bayern Munich",
    "fc bayern munich": "Bayern Munich",
    "fc bayern munchen": "Bayern Munich",
    "werder bremen": "SV Werder Bremen",
    "sv werder bremen": "SV Werder Bremen",
    "koln": "1. FC Köln",
    "fc koln": "1. FC Köln",
    "1 fc koln": "1. FC Köln",
    "fc cologne": "1. FC Köln",
    "mainz": "1. FSV Mainz 05",
    "mainz 05": "1. FSV Mainz 05",
    "fsv mainz 05": "1. FSV Mainz 05",
    "1 fsv mainz 05": "1. FSV Mainz 05",
    "hamburger sv": "Hamburger SV",
    "hamburg sv": "Hamburger SV",
    "hamburg": "Hamburger SV",
    "schalke": "FC Schalke 04",
    "schalke 04": "FC Schalke 04",
    "fc schalke 04": "FC Schalke 04",
    "elversberg": "SV 07 Elversberg",
    "sv elversberg": "SV 07 Elversberg",
    "sv 07 elversberg": "SV 07 Elversberg",
    "leverkusen": "Bayer 04 Leverkusen",
    "bayer leverkusen": "Bayer 04 Leverkusen",
    "bayer 04 leverkusen": "Bayer 04 Leverkusen",
    # Serie A & UEFA
    "as roma": "Roma",
    "roma": "Roma",
    "inter": "Inter Milan",
    "inter milan": "Inter Milan",
    "internazionale": "Inter Milan",
    "ac milan": "AC Milan",
    "milan": "AC Milan",
    "lens": "RC Lens",
    "rc lens": "RC Lens",
    "lille": "LOSC Lille",
    "losc lille": "LOSC Lille",
    "fenerbahce": "Fenerbahçe",
    "fc porto": "Porto",
    "porto": "Porto",
    "slavia prague": "Slavia Prague",
    "slavia praha": "Slavia Prague",
    "sparta prague": "Sparta Prague",
    "sparta praha": "Sparta Prague",
    "sabah": "Sabah FK",
    "sabah fk": "Sabah FK",
    "salzburg": "RB Salzburg",
    "rb salzburg": "RB Salzburg",
    "lillestrom": "Lillestrøm",
    "copenhagen": "F.C. København",
    "fc copenhagen": "F.C. København",
    "f c kobenhavn": "F.C. København",
    "crvena zvezda": "Red Star Belgrade",
    "red star belgrade": "Red Star Belgrade",
    "mjallby": "Mjällby AIF",
    "mjallby aif": "Mjällby AIF",
    "aarhus": "Aarhus GF",
    "agf": "Aarhus GF",
    "iberia 1999": "Iberia 1999",
    "iberia tbilisi": "Iberia 1999",
    "fc iberia 1999": "Iberia 1999",
    "fc iberia 1999 tbilisi": "Iberia 1999",
}

CLUB_ID_ALIASES: dict[int, str] = {
    1041: "Olympique Lyonnais",
    738: "Havre Athletic Club",
    989: "AFC Bournemouth",
    714: "RCD Espanyol de Barcelona",
    897: "RC Deportivo",
    27: "Bayern Munich",
    86: "SV Werder Bremen",
    3: "1. FC Köln",
    39: "1. FSV Mainz 05",
    41: "Hamburger SV",
    33: "FC Schalke 04",
    64: "SV 07 Elversberg",
    12: "Roma",
    631: "Chelsea FC",
}

DEFAULT_NAME_ALIASES: dict[str, str] = {
    "zabi gueu": "patrick zabi",
    "patrick zabi": "patrick zabi",
    "illia zabarnyi": "ilya zabarnyi",
    "ilya zabarnyi": "ilya zabarnyi",
    "alejandro rodriguez": "alejandro gomes rodriguez",
    "alejandro gomes rodriguez": "alejandro gomes rodriguez",
}

FIXED_TM_FIELDS = (
    "position",
    "position_group",
    "date_of_birth",
    "age",
    "nationality",
    "second_nationality",
    "height_cm",
    "foot",
    "shirt_number",
    "joined_club",
    "market_value_eur",
    "market_value_date",
    "previous_market_value_eur",
    "previous_market_value_date",
    "market_value_change_pct",
    "highest_market_value_eur",
    "highest_market_value_date",
    "url",
    "tm_league",
)


def _read_csv_smart(path: Path) -> pd.DataFrame:
    try:
        df = pd.read_csv(path)
        if len(df.columns) > 1:
            return df
    except Exception:
        pass
    return pd.read_csv(path, sep=None, engine="python")


def _clean_str(val: object) -> str:
    s = str(val or "").strip()
    return "" if s.lower() in {"nan", "none", "null"} else s


def _clean_shirt_number(val: object) -> str:
    s = _clean_str(val)
    if not s:
        return ""
    if re.fullmatch(r"\d+\.0+", s):
        return s.split(".", 1)[0]
    return s


def _safe_url(val: object) -> str:
    s = _clean_str(val)
    return s if s.startswith(("https://", "http://")) else ""


def norm_text(val: object) -> str:
    s = str(val or "").replace("ß", "ss").replace("ẞ", "SS")
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"[^a-zA-Z0-9]+", " ", s).strip().lower()
    return re.sub(r"\s+", " ", s)


def load_name_aliases(root: Path) -> dict[str, str]:
    aliases = dict(DEFAULT_NAME_ALIASES)
    override_path = root / "data" / "overrides" / "player_aliases.json"
    if override_path.exists():
        try:
            data = json.loads(override_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                for k, v in data.items():
                    nk, nv = norm_text(k), norm_text(v)
                    if nk and nv:
                        aliases[nk] = nv
        except Exception:
            pass
    return aliases


def load_standings_team_map(root: Path, league: str) -> dict[str, str]:
    path = root / "data" / "public" / "standings" / f"{league}.json"
    if not path.exists():
        return {}
    try:
        rows = json.loads(path.read_text(encoding="utf-8"))
        out: dict[str, str] = {}
        for r in rows:
            t = _clean_str(r.get("team"))
            if t:
                out[norm_text(t)] = t
        return out
    except Exception:
        return {}


def load_domestic_metadata_fallback(root: Path, name_aliases: dict[str, str]) -> dict[str, dict]:
    by_norm: dict[str, dict] = {}
    by_key: dict[str, dict] = {}
    for lg in DOMESTIC_LEAGUES:
        path = root / "data" / "public" / "players" / f"{lg}.json"
        if not path.exists():
            continue
        try:
            rows = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        for r in rows:
            if not isinstance(r, dict):
                continue
            val = r.get("market_value_eur")
            foot = _clean_str(r.get("foot"))
            url = _safe_url(r.get("url"))
            if not val and not foot and not url:
                continue
            p_norm = canonical_player_norm(r.get("player"), name_aliases)
            p_key = player_match_key(r.get("player"), name_aliases)
            if p_norm and ((val or 0) > (by_norm.get(p_norm, {}).get("market_value_eur") or 0)):
                by_norm[p_norm] = r
            if p_key and ((val or 0) > (by_key.get(p_key, {}).get("market_value_eur") or 0)):
                by_key[p_key] = r
    return {"by_norm": by_norm, "by_key": by_key}


def canonical_team(
    name: object,
    club_id: object = None,
    standings_map: dict[str, str] | None = None,
) -> str:
    standings_map = standings_map or {}
    mapped = ""

    if club_id is not None and str(club_id).strip() not in {"", "nan", "none"}:
        try:
            cid = int(float(str(club_id).strip()))
            if cid in CLUB_ID_ALIASES:
                mapped = CLUB_ID_ALIASES[cid]
        except Exception:
            pass

    if not mapped:
        cleaned = re.sub(r"\s+", " ", str(name or "").strip())
        if not cleaned or cleaned.lower() in {"nan", "none"}:
            return ""
        if standings_canonical_team is not None:
            mapped = standings_canonical_team(cleaned)
        key = norm_text(mapped or cleaned)
        if key in EXTRA_TEAM_ALIASES:
            mapped = EXTRA_TEAM_ALIASES[key]
        elif not mapped:
            mapped = cleaned

    m_key = norm_text(mapped)
    if m_key in standings_map:
        return standings_map[m_key]

    return mapped


def canonical_player_norm(name: object, name_aliases: dict[str, str] | None = None) -> str:
    n = norm_text(name)
    if not name_aliases:
        return n
    seen: set[str] = set()
    while n in name_aliases and n not in seen:
        seen.add(n)
        n = name_aliases[n]
    return n


def player_match_key(name: object, name_aliases: dict[str, str] | None = None) -> str:
    tokens = canonical_player_norm(name, name_aliases).split()
    if not tokens:
        return ""
    if len(tokens) == 1:
        return tokens[0]
    first = re.sub(r"(.)\1+", r"\1", tokens[0])
    last = tokens[-1]
    return f"{last}__{first[0]}"


def pick_col(cols: dict[str, str], *candidates: str) -> str | None:
    for cand in candidates:
        key = cand.lower().strip()
        if key in cols:
            return cols[key]
    return None


def to_num(series: pd.Series | None, default: float = 0.0) -> pd.Series:
    if series is None:
        return pd.Series(dtype=float)
    cleaned = (
        series.astype(str)
        .str.replace("€", "", regex=False)
        .str.replace("$", "", regex=False)
        .str.replace("%", "", regex=False)
        .str.replace(",", ".", regex=False)
        .str.replace(" ", "", regex=False)
        .str.strip()
    )
    return pd.to_numeric(cleaned, errors="coerce").fillna(default)


def normalize_foot(val: object) -> str:
    s = norm_text(val)
    if s in {"left", "gauche", "l"}:
        return "Gauche"
    if s in {"right", "droit", "droite", "r"}:
        return "Droite"
    if s in {"both", "ambidextre", "two footed"}:
        return "Ambidextre"
    return ""


def parse_age(dob_raw: str) -> float | None:
    txt = (dob_raw or "").strip()
    if not txt or txt.lower() in {"nan", "none"}:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%Y/%m/%d", "%m/%d/%Y"):
        try:
            dt = pd.to_datetime(txt, format=fmt, errors="raise")
            born = dt.date()
            today = date.today()
            age = (today - born).days / 365.25
            return round(age, 1) if 14 <= age <= 50 else None
        except Exception:
            continue
    return None


# Aligné sur Ailier gauche / Ailier droit (Option A) pour éviter les micro-pools
RAW_POSITION_CODES: dict[str, tuple[str, str]] = {
    "d": ("Défenseurs", "Non précisé"),
    "m": ("Milieux", "Non précisé"),
    "cd": ("Défenseurs", "Centre-Back"), "cd-l": ("Défenseurs", "Centre-Back"), "cd-r": ("Défenseurs", "Centre-Back"),
    "lb": ("Défenseurs", "Left-Back"), "rb": ("Défenseurs", "Right-Back"),
    "dm": ("Milieux", "Defensive Midfield"),
    "cm": ("Milieux", "Central Midfield"), "cm-l": ("Milieux", "Central Midfield"), "cm-r": ("Milieux", "Central Midfield"),
    "am": ("Milieux", "Attacking Midfield"), "am-l": ("Milieux", "Attacking Midfield"), "am-r": ("Milieux", "Attacking Midfield"),
    "lm": ("Attaquants", "Left Winger"), "rm": ("Attaquants", "Right Winger"),
    "left-midfield": ("Attaquants", "Left Winger"), "right-midfield": ("Attaquants", "Right Winger"),
    "lw": ("Attaquants", "Left Winger"), "rw": ("Attaquants", "Right Winger"),
    "cf": ("Attaquants", "Centre-Forward"), "cf-l": ("Attaquants", "Centre-Forward"), "cf-r": ("Attaquants", "Centre-Forward"),
}


def map_tm_position(position: str, position_group: str = "") -> tuple[str, str]:
    raw_pos = re.sub(r"\s+", " ", (position or "").strip())
    raw_norm = norm_text(raw_pos)
    hyphen_norm = raw_norm.replace(" ", "-")
    key = norm_text(f"{position_group} {position}")

    if raw_norm in {"sub", "substitutes", "bench", "remplacant"}:
        return "Poste non précisé", "Non précisé"
    if hyphen_norm in {"left-midfield", "lm", "left-wing", "left-winger"}:
        return "Attaquants", "Left Winger"
    if hyphen_norm in {"right-midfield", "rm", "right-wing", "right-winger"}:
        return "Attaquants", "Right Winger"
    code = RAW_POSITION_CODES.get(hyphen_norm)
    if code:
        return code
    if any(k in key for k in ("goalkeeper", "keeper", "gardien", "gk")) or raw_norm in {"g", "gk"}:
        return "Gardiens", raw_pos or "Goalkeeper"
    if any(
        k in key
        for k in (
            "centre back", "center back", "cb", "cd", "defender", "defence",
            "defense", "left back", "right back", "fullback", "wingback", "lb", "rb", "lateral", "defenseur",
        )
    ):
        return "Défenseurs", raw_pos or "Defender"
    if any(
        k in key
        for k in (
            "midfield", "midfielder", "defensive midfield", "central midfield",
            "attacking midfield", "dm", "cm", "am", "milieu",
        )
    ):
        return "Milieux", raw_pos or "Midfielder"
    if any(
        k in key
        for k in (
            "forward", "striker", "winger", "attacker", "centre forward",
            "left wing", "right wing", "cf", "lw", "rw", "attaquant", "ailier",
        )
    ) or raw_norm in {"f", "cf", "lw", "rw", "lf", "rf"}:
        return "Attaquants", raw_pos or "Forward"
    return "Poste non précisé", raw_pos or "Non précisé"


def safe_ratio(num: float, den: float, decimals: int = 2) -> float:
    if den <= 0 or math.isnan(den):
        return 0.0
    return round(num / den, decimals)


def load_transfermarkt_lookup(
    root: Path,
    standings_map: dict[str, str] | None = None,
    name_aliases: dict[str, str] | None = None,
) -> dict[tuple[str, str], dict]:
    candidates = [
        root / "data" / "raw" / "transfermarkt_players.csv",
        root / "data" / "raw" / "transfermarkt_player_market_values_2026_11-selected-columns_2.csv",
        root / "data" / "raw" / "transfermarkt.csv",
    ]
    tm_path = next((p for p in candidates if p.exists()), None)
    if not tm_path:
        return {}

    df = _read_csv_smart(tm_path)
    if df.empty:
        return {}

    cols = {c.lower().strip(): c for c in df.columns}
    c_name = pick_col(cols, "name", "player_name", "player")
    c_team = pick_col(cols, "club", "team_name", "team", "squad")
    c_club_id = pick_col(cols, "club_id", "team_id")
    c_league = pick_col(cols, "league", "competition")
    c_pos = pick_col(cols, "position", "pos")
    c_pgrp = pick_col(cols, "position_group", "pos_group")
    c_dob = pick_col(cols, "date_of_birth", "birth_date")
    c_age = pick_col(cols, "age")
    c_nat = pick_col(cols, "nationality", "citizenship")
    c_nat2 = pick_col(cols, "second_nationality")
    c_height = pick_col(cols, "height_cm", "height")
    c_foot = pick_col(cols, "foot", "preferred_foot")
    c_num = pick_col(cols, "shirt_number", "number")
    c_joined = pick_col(cols, "joined_club", "joined")
    c_val = pick_col(cols, "market_value_eur", "market_value")
    c_val_date = pick_col(cols, "market_value_date")
    c_prev_val = pick_col(cols, "previous_market_value_eur")
    c_prev_date = pick_col(cols, "previous_market_value_date")
    c_chg_pct = pick_col(cols, "market_value_change_pct")
    c_high_val = pick_col(cols, "highest_market_value_eur")
    c_high_date = pick_col(cols, "highest_market_value_date")
    c_url = pick_col(cols, "url", "profile_url")

    if not c_name or not c_team:
        return {}

    val_s = to_num(df[c_val], default=math.nan) if c_val else pd.Series([math.nan] * len(df))
    prev_val_s = to_num(df[c_prev_val], default=math.nan) if c_prev_val else pd.Series([math.nan] * len(df))
    high_val_s = to_num(df[c_high_val], default=math.nan) if c_high_val else pd.Series([math.nan] * len(df))
    chg_pct_s = to_num(df[c_chg_pct], default=math.nan) if c_chg_pct else pd.Series([math.nan] * len(df))
    height_s = to_num(df[c_height], default=math.nan) if c_height else pd.Series([math.nan] * len(df))
    age_s = to_num(df[c_age], default=math.nan) if c_age else pd.Series([math.nan] * len(df))

    def opt_int(series: pd.Series, idx: int) -> int | None:
        v = series.loc[idx]
        return None if pd.isna(v) or v <= 0 else int(round(float(v)))

    def opt_float(series: pd.Series, idx: int) -> float | None:
        v = series.loc[idx]
        return None if pd.isna(v) else round(float(v), 1)

    lookup: dict[tuple[str, str], dict] = {}
    for i, row in df.iterrows():
        club_id_val = row[c_club_id] if c_club_id else None
        team_canon = canonical_team(row[c_team], club_id=club_id_val, standings_map=standings_map)
        player_raw = _clean_str(row[c_name])
        if not team_canon or not player_raw:
            continue

        pos_raw = _clean_str(row[c_pos]) if c_pos else ""
        pgrp_raw = _clean_str(row[c_pgrp]) if c_pgrp else ""
        pos_group, pos_label = map_tm_position(pos_raw, pgrp_raw)

        dob_str = _clean_str(row[c_dob]) if c_dob else ""
        calc_age = parse_age(dob_str)
        fallback_age = opt_float(age_s, i)

        entry = {
            "player": player_raw,
            "team": team_canon,
            "tm_league": _clean_str(row[c_league]) if c_league else "",
            "position": pos_label,
            "position_group": pos_group,
            "date_of_birth": dob_str,
            "age": calc_age if calc_age is not None else fallback_age,
            "nationality": _clean_str(row[c_nat]) if c_nat else "",
            "second_nationality": _clean_str(row[c_nat2]) if c_nat2 else "",
            "height_cm": opt_int(height_s, i),
            "foot": normalize_foot(row[c_foot]) if c_foot else "",
            "shirt_number": _clean_shirt_number(row[c_num]) if c_num else "",
            "joined_club": _clean_str(row[c_joined]) if c_joined else "",
            "market_value_eur": opt_int(val_s, i),
            "market_value_date": _clean_str(row[c_val_date]) if c_val_date else "",
            "previous_market_value_eur": opt_int(prev_val_s, i),
            "previous_market_value_date": _clean_str(row[c_prev_date]) if c_prev_date else "",
            "market_value_change_pct": opt_float(chg_pct_s, i),
            "highest_market_value_eur": opt_int(high_val_s, i),
            "highest_market_value_date": _clean_str(row[c_high_date]) if c_high_date else "",
            "url": _safe_url(row[c_url]) if c_url else "",
            "_from_tm": True,
        }
        key = (norm_text(team_canon), canonical_player_norm(player_raw, name_aliases))
        prev = lookup.get(key)
        if prev is None or (entry.get("market_value_eur") or 0) > (prev.get("market_value_eur") or 0):
            lookup[key] = entry
    return lookup


def _find_tm_match(
    tm_lookup: dict[tuple[str, str], dict],
    tm_by_team: dict[str, list[tuple[str, dict]]],
    tm_by_norm_name: dict[str, list[dict]],
    tm_by_key: dict[str, list[dict]],
    team: str,
    name: str,
    name_aliases: dict[str, str],
    allow_global_fallback: bool = True,
) -> tuple[dict, bool]:
    t_key = norm_text(team)
    p_key = canonical_player_norm(name, name_aliases)
    if (t_key, p_key) in tm_lookup:
        return tm_lookup[(t_key, p_key)], False

    team_entries = tm_by_team.get(t_key, [])
    p_tokens = set(p_key.split())
    p_mk = player_match_key(name, name_aliases)

    for entry_norm, entry in team_entries:
        e_tokens = set(entry_norm.split())
        if p_tokens and (p_tokens.issubset(e_tokens) or e_tokens.issubset(p_tokens)):
            return entry, False
        if player_match_key(entry.get("player", ""), name_aliases) == p_mk and p_mk:
            return entry, False

    best_score = 0.0
    best_entry: dict | None = None
    for entry_norm, entry in team_entries:
        score = SequenceMatcher(None, p_key, entry_norm).ratio()
        if score > best_score:
            best_score = score
            best_entry = entry
    if best_entry is not None and best_score >= 0.78:
        return best_entry, False

    if allow_global_fallback:
        exact_hits = tm_by_norm_name.get(p_key, []) if p_key else []
        if len(exact_hits) == 1:
            return exact_hits[0], True
        global_hits = tm_by_key.get(p_mk, []) if p_mk else []
        if len(global_hits) == 1:
            return global_hits[0], True

    return {}, False


def _apply_tm_fixed_fields(target: dict, tm: dict) -> None:
    if not tm:
        return
    if tm.get("player"):
        target["player"] = tm["player"]
    for field in FIXED_TM_FIELDS:
        val = tm.get(field)
        if val not in (None, "", "Poste non précisé"):
            target[field] = val
    target["_from_tm"] = True
    target["is_gk"] = target.get("position_group") == "Gardiens"


def _tm_fields(tm: dict, club_mismatch: bool = False) -> dict:
    return {
        "tm_league": tm.get("tm_league", ""),
        "tm_club_mismatch": club_mismatch,
        "date_of_birth": tm.get("date_of_birth", ""),
        "second_nationality": tm.get("second_nationality", ""),
        "joined_club": tm.get("joined_club", ""),
        "previous_market_value_eur": tm.get("previous_market_value_eur"),
        "previous_market_value_date": tm.get("previous_market_value_date", ""),
        "market_value_change_pct": tm.get("market_value_change_pct"),
        "highest_market_value_eur": tm.get("highest_market_value_eur"),
        "highest_market_value_date": tm.get("highest_market_value_date", ""),
        "url": tm.get("url", ""),
    }


def _dedupe_players(players: list[dict], name_aliases: dict[str, str]) -> list[dict]:
    merged: dict[tuple[str, str], dict] = {}
    url_to_key: dict[str, tuple[str, str]] = {}

    for p in players:
        t_key = norm_text(p.get("team", ""))
        p_key = player_match_key(p.get("player", ""), name_aliases) or canonical_player_norm(
            p.get("player", ""), name_aliases
        )
        key = (t_key, p_key)
        url_val = _clean_str(p.get("url"))
        if url_val and url_val in url_to_key:
            key = url_to_key[url_val]

        if key not in merged:
            item = dict(p)
            item["is_gk"] = item.get("position_group") == "Gardiens"
            merged[key] = item
            if url_val:
                url_to_key[url_val] = key
            continue

        cur = merged[key]
        if url_val:
            url_to_key[url_val] = key
        for stat in (
            "matches", "minutes", "goals", "assists", "yellow_cards",
            "red_cards", "saves", "clean_sheets", "goals_conceded", "shots", "sot",
        ):
            cur[stat] = max(int(cur.get(stat) or 0), int(p.get(stat) or 0))
        if p.get("_from_tm"):
            _apply_tm_fixed_fields(cur, p)
        else:
            for field in FIXED_TM_FIELDS:
                val = p.get(field)
                if cur.get(field) in (None, "", "Poste non précisé") and val not in (None, "", "Poste non précisé"):
                    cur[field] = val
            cur["is_gk"] = cur.get("position_group") == "Gardiens"

    for item in merged.values():
        item.pop("_from_tm", None)
    return list(merged.values())


def average_rank_percentile(values: list[float], target: float) -> int:
    n = len(values)
    if n <= 1:
        return 50 if target > 0 else 0
    below = sum(1 for v in values if v < target)
    equal = sum(1 for v in values if v == target)
    pct = ((below + 0.5 * equal) / n) * 100.0
    return int(round(max(0.0, min(100.0, pct))))


def compute_percentiles(players: list[dict]) -> None:
    metrics = ["goals_per_90", "assists_per_90", "minutes", "matches", "saves", "clean_sheets", "save_pct"]
    active = [p for p in players if p["minutes"] > 0] or players
    for p in players:
        p["percentiles"] = {}
    for m in metrics:
        vals = [float(p.get(m) or 0.0) for p in active]
        for p in players:
            v = float(p.get(m) or 0.0)
            p["percentiles"][m] = average_rank_percentile(vals, v)


def build_players_and_leaderboards(root: Path, league: str, limit: int = 30) -> tuple[list[dict], dict[str, list[dict]]]:
    raw_csv = root / "data" / "raw" / f"{league}_players.csv"
    standings_map = load_standings_team_map(root, league)
    name_aliases = load_name_aliases(root)
    is_europe = league in EUROPE_LEAGUES
    allow_global_fallback = not is_europe
    domestic_meta = load_domestic_metadata_fallback(root, name_aliases) if is_europe else {"by_norm": {}, "by_key": {}}

    tm_lookup = load_transfermarkt_lookup(root, standings_map=standings_map, name_aliases=name_aliases)
    tm_by_team: dict[str, list[tuple[str, dict]]] = {}
    tm_by_norm_name: dict[str, list[dict]] = {}
    tm_by_key: dict[str, list[dict]] = {}
    for (t_norm, p_norm), entry in tm_lookup.items():
        tm_by_team.setdefault(t_norm, []).append((p_norm, entry))
        tm_by_norm_name.setdefault(p_norm, []).append(entry)
        mk = player_match_key(entry.get("player", ""), name_aliases)
        if mk:
            tm_by_key.setdefault(mk, []).append(entry)

    players: list[dict] = []
    seen_keys: set[tuple[str, str]] = set()

    if raw_csv.exists():
        df = _read_csv_smart(raw_csv)
        if not df.empty:
            cols = {c.lower().strip(): c for c in df.columns}
            c_pid = pick_col(cols, "player_id", "id")
            c_player = pick_col(cols, "name", "player", "player_name")
            c_team = pick_col(cols, "team", "squad", "club", "team_name")
            c_pos = pick_col(cols, "position", "pos", "positions", "role")
            c_gw = pick_col(cols, "gw", "matchday", "round")
            c_date = pick_col(cols, "date", "match_date")
            c_minutes = pick_col(cols, "minutes", "mins", "min")
            c_goals = pick_col(cols, "goals", "gls")
            c_assists = pick_col(cols, "assists", "ast")
            c_yc = pick_col(cols, "yellow_cards", "yellow", "yc", "crd_y")
            c_rc = pick_col(cols, "red_cards", "red", "rc", "crd_r")
            c_saves = pick_col(cols, "saves", "sv", "gk_saves")
            c_cs = pick_col(cols, "clean_sheets", "cs", "clean_sheet")
            c_ga = pick_col(cols, "goals_conceded", "ga", "gc")
            c_shots = pick_col(cols, "shots", "sh")
            c_sot = pick_col(cols, "sot", "shots_on_target")

            work = pd.DataFrame(
                {
                    "player_id": df[c_pid].astype(str).str.strip() if c_pid else "",
                    "player": df[c_player].astype(str).str.strip() if c_player else "",
                    "team": df[c_team].map(lambda x: canonical_team(x, standings_map=standings_map)) if c_team else "",
                    "position": df[c_pos].fillna("").astype(str).str.strip() if c_pos else "",
                    "gw": df[c_gw].fillna("").astype(str).str.strip() if c_gw else "",
                    "date": df[c_date].fillna("").astype(str).str.strip() if c_date else "",
                    "minutes": to_num(df[c_minutes]) if c_minutes else 0.0,
                    "goals": to_num(df[c_goals]) if c_goals else 0.0,
                    "assists": to_num(df[c_assists]) if c_assists else 0.0,
                    "yellow_cards": to_num(df[c_yc]) if c_yc else 0.0,
                    "red_cards": to_num(df[c_rc]) if c_rc else 0.0,
                    "saves": to_num(df[c_saves]) if c_saves else 0.0,
                    "clean_sheets": to_num(df[c_cs]) if c_cs else 0.0,
                    "goals_conceded": to_num(df[c_ga]) if c_ga else 0.0,
                    "shots": to_num(df[c_shots]) if c_shots else 0.0,
                    "sot": to_num(df[c_sot]) if c_sot else 0.0,
                }
            )
            work = work[(work["player"] != "") & (work["team"] != "")].copy()

            # Recalcule match par match si la colonne clean_sheets est absente ou entièrement à 0
            cs_series_missing_or_zero = (not c_cs) or (float(work["clean_sheets"].sum()) == 0.0)
            if cs_series_missing_or_zero and c_ga:
                is_keeper = work["position"].str.upper().isin(GK_POSITION_CODES)
                work["clean_sheets"] = (
                    is_keeper & (work["minutes"] >= MIN_CLEAN_SHEET_MINUTES) & (work["goals_conceded"] == 0)
                ).astype(float)

            work["match_key"] = work["gw"] + "|" + work["date"] + "|" + work["team"]
            work["played_flag"] = (
                (work["minutes"] > 0) | (work["goals"] > 0) | (work["assists"] > 0) | (work["saves"] > 0)
            ).astype(int)
            has_pid = work["player_id"].ne("") & work["player_id"].str.lower().ne("nan")
            work["group_key"] = [
                f"id:{pid}" if ok else f"name:{player_match_key(pl, name_aliases)}|{norm_text(tm)}"
                for pid, pl, tm, ok in zip(work["player_id"], work["player"], work["team"], has_pid)
            ]

            for _, grp in work.groupby("group_key", sort=False):
                grp_sorted = grp.sort_values(["date", "gw"])
                team = grp_sorted["team"].iloc[-1]
                name = grp_sorted["player"].iloc[-1]
                positions = [p for p in grp_sorted["position"].tolist() if p and p.upper() not in {"NAN", "NONE", "SUB"}]
                raw_pos = positions[-1] if positions else ""

                valid_matches = grp_sorted.loc[grp_sorted["played_flag"] == 1, "match_key"]
                matches = int(valid_matches.nunique()) if not valid_matches.empty else int(grp_sorted["match_key"].nunique())

                minutes = int(round(grp["minutes"].sum()))
                goals = int(round(grp["goals"].sum()))
                assists = int(round(grp["assists"].sum()))
                yellow = int(round(grp["yellow_cards"].sum()))
                red = int(round(grp["red_cards"].sum()))
                saves = int(round(grp["saves"].sum()))
                clean_sheets = int(round(grp["clean_sheets"].sum()))
                goals_conceded = int(round(grp["goals_conceded"].sum()))
                shots = int(round(grp["shots"].sum()))
                sot = int(round(grp["sot"].sum()))

                tm, is_fallback = _find_tm_match(
                    tm_lookup, tm_by_team, tm_by_norm_name, tm_by_key,
                    team, name, name_aliases, allow_global_fallback=allow_global_fallback,
                )
                dom_meta = {}
                if not tm and is_europe:
                    p_norm = canonical_player_norm(name, name_aliases)
                    p_mk = player_match_key(name, name_aliases)
                    dom_meta = domestic_meta["by_norm"].get(p_norm) or domestic_meta["by_key"].get(p_mk) or {}

                fallback_group, fallback_label = map_tm_position(raw_pos)
                pos_group = tm.get("position_group") or dom_meta.get("position_group") or fallback_group
                pos_label = tm.get("position") or dom_meta.get("position") or fallback_label
                is_gk = pos_group == "Gardiens"

                denom_matches = float(matches if matches > 0 else (1 if minutes > 0 else 0))
                save_pct = round((saves / (saves + goals_conceded)) * 100.0, 1) if (saves + goals_conceded) > 0 else 0.0
                ga_per_90 = safe_ratio(goals_conceded * 90.0, float(minutes)) if is_gk and minutes > 0 else None
                gk_score = round((clean_sheets * 4.0) + (saves * 0.35) + (save_pct * 0.25) - (ga_per_90 or 0.0) * 2.0, 2)

                seen_keys.add((norm_text(team), player_match_key(name, name_aliases) or canonical_player_norm(name, name_aliases)))

                meta_src = tm or dom_meta
                players.append(
                    {
                        "league": league,
                        "player": tm.get("player") or name,
                        "team": team,
                        "position": pos_label,
                        "position_group": pos_group,
                        "foot": meta_src.get("foot", ""),
                        "market_value_eur": meta_src.get("market_value_eur"),
                        "market_value_date": meta_src.get("market_value_date", ""),
                        "height_cm": meta_src.get("height_cm"),
                        "age": meta_src.get("age"),
                        "nationality": meta_src.get("nationality", ""),
                        "shirt_number": meta_src.get("shirt_number", ""),
                        **_tm_fields(meta_src, club_mismatch=is_fallback),
                        "_from_tm": bool(tm),
                        "is_gk": is_gk,
                        "matches": matches,
                        "minutes": minutes,
                        "goals": goals,
                        "assists": assists,
                        "yellow_cards": yellow,
                        "red_cards": red,
                        "saves": saves,
                        "clean_sheets": clean_sheets,
                        "goals_conceded": goals_conceded,
                        "save_pct": save_pct,
                        "shots": shots,
                        "sot": sot,
                        "goals_per_match": safe_ratio(goals, denom_matches),
                        "assists_per_match": safe_ratio(assists, denom_matches),
                        "goals_per_90": safe_ratio(goals * 90.0, float(minutes)),
                        "assists_per_90": safe_ratio(assists * 90.0, float(minutes)),
                        "ga_per_90": ga_per_90,
                        "gk_score": gk_score,
                    }
                )

    if not is_europe:
        league_teams = set(standings_map.keys())
        for (t_norm, _), tm in tm_lookup.items():
            if league_teams and t_norm not in league_teams:
                continue
            key = (t_norm, player_match_key(tm["player"], name_aliases) or canonical_player_norm(tm["player"], name_aliases))
            if key in seen_keys:
                continue
            seen_keys.add(key)
            is_gk = tm["position_group"] == "Gardiens"
            players.append(
                {
                    "league": league,
                    "player": tm["player"],
                    "team": tm["team"],
                    "position": tm["position"],
                    "position_group": tm["position_group"],
                    "foot": tm.get("foot", ""),
                    "market_value_eur": tm.get("market_value_eur"),
                    "market_value_date": tm.get("market_value_date", ""),
                    "height_cm": tm.get("height_cm"),
                    "age": tm.get("age"),
                    "nationality": tm.get("nationality", ""),
                    "shirt_number": tm.get("shirt_number", ""),
                    **_tm_fields(tm, club_mismatch=False),
                    "_from_tm": True,
                    "is_gk": is_gk,
                    "matches": 0, "minutes": 0, "goals": 0, "assists": 0,
                    "yellow_cards": 0, "red_cards": 0, "saves": 0, "clean_sheets": 0,
                    "goals_conceded": 0, "save_pct": 0.0, "shots": 0, "sot": 0,
                    "goals_per_match": 0.0, "assists_per_match": 0.0,
                    "goals_per_90": 0.0, "assists_per_90": 0.0, "ga_per_90": None, "gk_score": 0.0,
                }
            )

    players = _dedupe_players(players, name_aliases)
    # Réaligne is_gk / gk_score après déduplication si clean_sheets a changé
    for p in players:
        p["is_gk"] = p.get("position_group") == "Gardiens"
        mins = float(p.get("minutes") or 0)
        saves = float(p.get("saves") or 0)
        gc = float(p.get("goals_conceded") or 0)
        cs = int(p.get("clean_sheets") or 0)
        save_pct = round((saves / (saves + gc)) * 100.0, 1) if (saves + gc) > 0 else 0.0
        ga_per_90 = safe_ratio(gc * 90.0, mins) if p["is_gk"] and mins > 0 else None
        p["save_pct"] = save_pct
        p["ga_per_90"] = ga_per_90
        p["gk_score"] = round((cs * 4.0) + (saves * 0.35) + (save_pct * 0.25) - (ga_per_90 or 0.0) * 2.0, 2)

    compute_percentiles(players)

    def top(rows: list[dict], key_fn) -> list[dict]:
        ranked = sorted(rows, key=key_fn)[:limit]
        return [{**dict(r), "rank": idx} for idx, r in enumerate(ranked, start=1)]

    gks = [p for p in players if p["is_gk"] and p["minutes"] > 0]
    qualified_gks = [p for p in gks if p["minutes"] >= 270] or gks
    ratio_pool = [p for p in players if not p["is_gk"] and p["minutes"] >= 270] or [p for p in players if p["minutes"] > 0]

    leaderboards = {
        "top_scorers": top(players, lambda p: (-p["goals"], -p["goals_per_90"], p["matches"], p["player"])),
        "top_assists": top(players, lambda p: (-p["assists"], -p["assists_per_90"], p["matches"], p["player"])),
        "best_goalkeepers": top(qualified_gks, lambda p: (-p["gk_score"], -p["clean_sheets"], -p["saves"], p["player"])),
        "most_cards": top(players, lambda p: (-p["red_cards"], -p["yellow_cards"], -p["minutes"], p["player"])),
        "most_minutes": top(players, lambda p: (-p["minutes"], -p["matches"], p["player"])),
        "most_clean_sheets": top(gks, lambda p: (-p["clean_sheets"], p["goals_conceded"], -p["minutes"], p["player"])),
        "fewest_goals_conceded": top(
            qualified_gks,
            lambda p: (p["ga_per_90"] if p["ga_per_90"] is not None else 999.0, p["goals_conceded"], -p["minutes"], p["player"]),
        ),
        "most_saves": top(gks, lambda p: (-p["saves"], -p["save_pct"], p["player"])),
        "best_goal_ratio": top(ratio_pool, lambda p: (-p["goals_per_90"], -p["goals"], p["player"])),
        "best_assist_ratio": top(ratio_pool, lambda p: (-p["assists_per_90"], -p["assists"], p["player"])),
    }
    return players, leaderboards


def main() -> None:
    parser = argparse.ArgumentParser(description="Agrege stats open-matchday + enrichit Transfermarkt.")
    parser.add_argument("--league", default="ligue1")
    parser.add_argument("--limit", type=int, default=30)
    args = parser.parse_args()

    league = args.league.lower()
    root = Path(__file__).resolve().parent.parent
    players, leaderboards = build_players_and_leaderboards(root, league, limit=args.limit)

    players_out = root / "data" / "public" / "players" / f"{league}.json"
    lb_out = root / "data" / "public" / "leaderboards" / f"{league}.json"
    players_out.parent.mkdir(parents=True, exist_ok=True)
    lb_out.parent.mkdir(parents=True, exist_ok=True)

    players_out.write_text(json.dumps(players, ensure_ascii=False, indent=2), encoding="utf-8")
    lb_out.write_text(json.dumps(leaderboards, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"OK players : {league} -> {len(players)} joueurs (top {args.limit}).")


if __name__ == "__main__":
    main()
