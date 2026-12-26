"""Corrige les fichiers joueurs de toutes les ligues (clean sheets, postes).

A lancer APRES le script qui génère data/public/players/*.json :
    python3 scripts/fix_players_data.py            # applique les corrections
    python3 scripts/fix_players_data.py --dry-run  # affiche seulement le rapport
À placer dans le dossier scripts/ (à côté de build_11footy_scouting.py).
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

LEAGUES = ["ligue1", "epl", "laliga", "seriea", "bundesliga", "ucl", "uel", "uecl"]
MIN_CS_MINUTES = 60  # un gardien doit avoir joué 60 min sans encaisser pour compter un clean sheet

CHARS = str.maketrans({"ø": "o", "Ø": "O", "ð": "d", "Ð": "D", "đ": "d", "Đ": "D", "ł": "l", "Ł": "L", "ß": "ss", "ẞ": "SS"})
CODE_LABELS = {
    "g": "Goalkeeper", "cd": "Centre-Back", "cd-l": "Centre-Back", "cd-r": "Centre-Back",
    "lb": "Left-Back", "rb": "Right-Back", "dm": "Defensive Midfield",
    "cm": "Central Midfield", "cm-l": "Central Midfield", "cm-r": "Central Midfield",
    "am": "Attacking Midfield", "am-l": "Attacking Midfield", "am-r": "Attacking Midfield",
    "lm": "Left Midfield", "rm": "Right Midfield", "lw": "Left Winger", "rw": "Right Winger",
    "cf": "Centre-Forward", "cf-l": "Centre-Forward", "cf-r": "Centre-Forward", "f": "Centre-Forward",
}
LETTER_GROUP = {"G": "Gardiens", "D": "Défenseurs", "M": "Milieux", "F": "Attaquants"}
UNKNOWN_GROUP = "Poste non précisé"


def norm(val: object) -> str:
    s = unicodedata.normalize("NFKD", str(val or "").translate(CHARS))
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def short_key(name: str) -> str:
    """Nom de famille + initiale du prénom (ex. "m ndiaye"), pour les noms écrits différemment."""
    parts = norm(name).split()
    return f"{parts[0][0]} {' '.join(parts[1:])}" if len(parts) > 1 else ""


def group_of_label(label: str) -> str:
    l = label.lower()
    if "goalkeeper" in l:
        return "Gardiens"
    if "back" in l:
        return "Défenseurs"
    if "midfield" in l:
        return "Milieux"
    if "winger" in l or "forward" in l:
        return "Attaquants"
    return UNKNOWN_GROUP


def to_int(v: object) -> int:
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def load_json(path: Path, fallback):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else fallback


def read_raw(path: Path):
    """Agrège le fichier match par match : clean sheets des gardiens et poste le plus joué."""
    gk = defaultdict(lambda: {"cs": 0, "games": 0, "teams": Counter()})
    pos_minutes: dict[str, Counter] = defaultdict(Counter)
    with path.open(encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            key = norm(r.get("name"))
            if not key:
                continue
            mins = to_int(r.get("minutes"))
            team = r.get("home") if r.get("side") == "H" else r.get("away")
            letter = str(r.get("position") or "").strip().upper()[:1]
            if letter in LETTER_GROUP and mins > 0:
                pos_minutes[key][letter] += mins
            if letter == "G" and mins > 0:
                g = gk[key]
                g["games"] += 1
                g["teams"][team] += 1
                if mins >= MIN_CS_MINUTES and to_int(r.get("goals_conceded")) == 0:
                    g["cs"] += 1
    return gk, pos_minutes


class Index:
    """Retrouve un joueur du site à partir d'un nom brut (alias, puis nom exact, puis nom court unique)."""

    def __init__(self, players, aliases):
        self.aliases = aliases
        self.by_name = defaultdict(list)
        self.by_short = defaultdict(list)
        for p in players:
            self.by_name[norm(p["player"])].append(p)
            self.by_short[short_key(p["player"])].append(p)

    def find(self, raw_key: str, teams: Counter | None = None):
        for key in dict.fromkeys([self.aliases.get(raw_key, raw_key), raw_key]):
            found = self.by_name.get(key, [])
            if len(found) == 1:
                return found[0]
            if len(found) > 1 and teams:
                best = {norm(t) for t, _ in teams.most_common(1)}
                same = [p for p in found if norm(p["team"]) in best]
                if len(same) == 1:
                    return same[0]
        sk = short_key(raw_key)
        found = self.by_short.get(sk, []) if sk else []
        return found[0] if len(found) == 1 else None


def team_clean_sheets(path: Path) -> Counter:
    out: Counter = Counter()
    if not path.exists():
        return out
    with path.open(encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r.get("status") != "finished":
                continue
            if to_int(r.get("away_goals")) == 0:
                out[r["home_team"]] += 1
            if to_int(r.get("home_goals")) == 0:
                out[r["away_team"]] += 1
    return out


def fix_league(root: Path, league: str, aliases: dict, dry: bool) -> None:
    raw_path = root / "data" / "raw" / f"{league}_players.csv"
    players_path = root / "data" / "public" / "players" / f"{league}.json"
    if not raw_path.exists() or not players_path.exists():
        print(f"[{league}] ignoré (fichier manquant : {raw_path.name if not raw_path.exists() else players_path.name})")
        return
    players = load_json(players_path, [])
    gk_raw, pos_minutes = read_raw(raw_path)
    idx = Index(players, aliases)

    # 1. Clean sheets
    for p in players:
        if p.get("is_gk"):
            p["clean_sheets"] = 0
    unmatched, matched_ids = [], set()
    for key, g in gk_raw.items():
        p = idx.find(key, g["teams"])
        if p is None or not p.get("is_gk"):
            if g["cs"]:
                unmatched.append((key, g["cs"]))
            continue
        p["clean_sheets"] = p.get("clean_sheets", 0) + g["cs"]
        matched_ids.add(id(p))
    no_raw = [p["player"] for p in players if p.get("is_gk") and id(p) not in matched_ids and to_int(p.get("minutes")) >= 270]

    # 2. Postes : codes bruts -> libellés Transfermarkt, puis poste le plus joué si inconnu
    code_fixed = group_fixed = 0
    for p in players:
        code = str(p.get("position") or "").strip().lower()
        if code in CODE_LABELS and code != "g":
            p["position"] = CODE_LABELS[code]
            code_fixed += 1
        if p.get("position_group") in (None, "", UNKNOWN_GROUP):
            grp = group_of_label(str(p.get("position") or ""))
            if grp == UNKNOWN_GROUP:
                letters = pos_minutes.get(norm(p["player"])) or (pos_minutes.get(norm(aliases.get(norm(p["player"]), ""))) if aliases.get(norm(p["player"])) else None)
                if letters:
                    grp = LETTER_GROUP[letters.most_common(1)[0][0]]
            if grp != UNKNOWN_GROUP:
                p["position_group"] = grp
                group_fixed += 1
    still_unknown = sum(1 for p in players if p.get("position_group") in (None, "", UNKNOWN_GROUP))

    # 3. Classement « clean sheets » du site (leaderboards)
    lb_path = root / "data" / "public" / "leaderboards" / f"{league}.json"
    lb = load_json(lb_path, None)
    if isinstance(lb, dict):
        rows = sorted((p for p in players if p.get("is_gk") and p.get("clean_sheets", 0) > 0),
                      key=lambda p: (-p["clean_sheets"], to_int(p.get("goals_conceded")), -to_int(p.get("minutes"))))
        size = max(len(lb.get("most_clean_sheets", [])), 20)
        lb["most_clean_sheets"] = [
            {"rank": i + 1, "player": p["player"], "team": p["team"], "clean_sheets": p["clean_sheets"],
             "goals_conceded": p.get("goals_conceded", 0), "minutes": p.get("minutes", 0)}
            for i, p in enumerate(rows[:size])
        ]

    # Rapport
    total = sum(p.get("clean_sheets", 0) for p in players if p.get("is_gk"))
    print(f"[{league}] clean sheets : {total} au total, {len(matched_ids)} gardiens rapprochés")
    print(f"[{league}] postes : {code_fixed} codes remplacés, {group_fixed} groupes complétés, {still_unknown} encore inconnus")
    if unmatched:
        print(f"[{league}] gardiens du fichier brut introuvables dans le site (à ajouter dans player_aliases.json) : {unmatched[:15]}")
    if no_raw:
        print(f"[{league}] gardiens du site sans match dans le fichier brut : {no_raw[:15]}")
    expected = team_clean_sheets(root / "data" / "raw" / f"{league}.csv")
    if expected:
        got: Counter = Counter()
        for p in players:
            if p.get("is_gk"):
                got[p["team"]] += p.get("clean_sheets", 0)
        gaps = [(t, got[t], n) for t, n in expected.items() if got[t] != n]
        print(f"[{league}] contrôle par club : {len(expected) - len(gaps)} clubs cohérents, écarts (club, gardiens, équipe) : {gaps[:8]}")

    if not dry:
        players_path.write_text(json.dumps(players, ensure_ascii=False, indent=2), encoding="utf-8")
        if isinstance(lb, dict):
            lb_path.write_text(json.dumps(lb, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--root", default="")
    args = ap.parse_args()
    root = Path(args.root) if args.root else Path(__file__).resolve().parent.parent
    aliases = {norm(k): norm(v) for k, v in load_json(root / "data" / "overrides" / "player_aliases.json", {}).items()}
    for league in LEAGUES:
        fix_league(root, league, aliases, args.dry_run)
    print("Terminé (aucun fichier modifié)." if args.dry_run else "Terminé.")


if __name__ == "__main__":
    main()
