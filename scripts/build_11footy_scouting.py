from __future__ import annotations

import argparse
import json
import math
import re
import unicodedata
from pathlib import Path

import pandas as pd

FOOTY_11_LEAGUES: set[str] = {
    "ligue1",
    "epl",
    "laliga",
    "seriea",
    "bundesliga",
}

LEAGUE_DIRS: dict[str, str] = {
    "ligue1": "france.ligue-1.csv",
    "epl": "england.premier-league.csv",
    "laliga": "spain.la-liga.csv",
    "seriea": "italy.serie-a.csv",
    "bundesliga": "germany.bundesliga.csv",
    "ucl": "european-cups.champions-league.csv",
    "uecl": "european-cups.conference-league.csv",
}

CHAR_TRANSLATIONS = str.maketrans(
    {
        "ø": "o",
        "Ø": "O",
        "ð": "d",
        "Ð": "D",
        "đ": "d",
        "Đ": "D",
        "ł": "l",
        "Ł": "L",
        "ß": "ss",
        "ẞ": "SS",
    }
)


def norm_name(val: object) -> str:
    s = str(val or "").translate(CHAR_TRANSLATIONS)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def safe_per_90(val: float, minutes: float, decimals: int = 2) -> float:
    if minutes <= 0 or math.isnan(val) or math.isinf(val):
        return 0.0
    return round((val * 90.0) / minutes, decimals)


def average_rank_percentile(values: list[float], target: float) -> int:
    n = len(values)
    if n <= 1:
        return 50 if target > 0 else 0
    below = sum(1 for v in values if v < target)
    equal = sum(1 for v in values if v == target)
    pct = ((below + 0.5 * equal) / n) * 100.0
    return int(round(max(0.0, min(100.0, pct))))


def resolve_csv(ext_root: Path, folder: str, filename: str) -> Path:
    nested = ext_root / folder / filename
    if nested.exists():
        return nested
    return ext_root / filename


def load_players_index(ext_root: Path) -> tuple[dict[int, str], dict[int, int]]:
    p_path = resolve_csv(ext_root, "players.csv", "players.csv")
    m_path = resolve_csv(ext_root, "players.csv", "player_merges.csv")
    id_to_name: dict[int, str] = {}
    if p_path.exists():
        df = pd.read_csv(p_path, usecols=lambda c: c in {"player_id", "name", "short_name"})
        for r in df.to_dict(orient="records"):
            try:
                pid = int(float(r["player_id"]))
            except Exception:
                continue
            id_to_name[pid] = str(r.get("name") or r.get("short_name") or "").strip()

    merge_map: dict[int, int] = {}
    if m_path.exists():
        mdf = pd.read_csv(m_path)
        for r in mdf.to_dict(orient="records"):
            try:
                merge_map[int(float(r["retired_id"]))] = int(float(r["kept_id"]))
            except Exception:
                continue

    def resolve(pid: int) -> int:
        seen: set[int] = set()
        while pid in merge_map and pid not in seen:
            seen.add(pid)
            pid = merge_map[pid]
        return pid

    resolved_names = {pid: id_to_name.get(resolve(pid), name) for pid, name in id_to_name.items()}
    return resolved_names, merge_map


def pick_active_season_id(s_path: Path, target_season: str = "2026-27") -> int | None:
    if not s_path.exists():
        return None
    sdf = pd.read_csv(s_path)
    exact = sdf[sdf["name"].astype(str).str.strip() == target_season]
    if not exact.empty:
        return int(exact.iloc[-1]["season_id"])
    active = sdf[sdf["status"].astype(str).str.lower() == "in_progress"]
    if not active.empty:
        return int(active.iloc[-1]["season_id"])
    return int(sdf.iloc[-1]["season_id"]) if not sdf.empty else None


def detect_coverage_through(ext_root: Path, folder: str, season_id: int) -> str:
    matches_path = resolve_csv(ext_root, folder, "matches.csv")
    if matches_path.exists():
        try:
            mdf = pd.read_csv(matches_path, usecols=lambda c: c in {"season_id", "kickoff_utc", "match_date", "date"})
            sub = mdf[mdf["season_id"] == season_id]
            for col in ("kickoff_utc", "match_date", "date"):
                if col in sub.columns:
                    vals = sorted(str(v)[:10] for v in sub[col].dropna() if str(v).strip())
                    if vals:
                        return vals[-1]
        except Exception:
            pass
    fv_path = resolve_csv(ext_root, folder, "format_version.csv")
    if fv_path.exists():
        try:
            fv = pd.read_csv(fv_path)
            if "built_at" in fv.columns and not fv.empty:
                return str(fv.iloc[-1]["built_at"])[:10]
        except Exception:
            pass
    return "2026-11-10"


def build_league_scouting(
    ext_root: Path,
    league: str,
    season_name: str = "2026-27",
    allow_euro: bool = False,
) -> dict[str, dict]:
    if league not in FOOTY_11_LEAGUES and not allow_euro:
        return {}
    folder = LEAGUE_DIRS.get(league)
    if not folder:
        return {}

    seasons_path = resolve_csv(ext_root, folder, "seasons.csv")
    pst_path = resolve_csv(ext_root, folder, "player_season_totals.csv")
    if not seasons_path.exists() or not pst_path.exists():
        return {}

    season_id = pick_active_season_id(seasons_path, season_name)
    if season_id is None:
        return {}

    coverage_through = detect_coverage_through(ext_root, folder, season_id)
    player_names, merge_map = load_players_index(ext_root)

    def remap_pid(v: object) -> int:
        pid = int(float(v))
        seen: set[int] = set()
        while pid in merge_map and pid not in seen:
            seen.add(pid)
            pid = merge_map[pid]
        return pid

    pst = pd.read_csv(pst_path)
    pst = pst[pst["season_id"] == season_id].copy()
    if pst.empty:
        return {}
    pst["pid"] = pst["player_id"].map(remap_pid)

    desired_cols = [
        "appearances",
        "starts",
        "minutes",
        "goals",
        "assists",
        "shots",
        "shots_on_target",
        "key_passes",
        "fouls_committed",
        "fouls_suffered",
        "yellow_cards",
        "red_cards",
        "saves",
        "goals_conceded",
    ]
    present_cols = [c for c in desired_cols if c in pst.columns]
    for c in desired_cols:
        if c not in pst.columns:
            pst[c] = 0.0
        else:
            pst[c] = pd.to_numeric(pst[c], errors="coerce").fillna(0.0)

    agg_pst = pst.groupby("pid", as_index=False)[desired_cols].sum(numeric_only=True)

    matches_path = resolve_csv(ext_root, folder, "matches.csv")
    valid_mids: set = set()
    if matches_path.exists():
        mdf = pd.read_csv(matches_path, usecols=lambda c: c in {"match_id", "season_id"})
        valid_mids = set(mdf.loc[mdf["season_id"] == season_id, "match_id"].dropna())

    shots_path = resolve_csv(ext_root, folder, "shots.csv")
    xg_by_pid: dict[int, float] = {}
    if valid_mids and shots_path.exists():
        sdf = pd.read_csv(shots_path, usecols=lambda c: c in {"match_id", "player_id", "xg"})
        sdf = sdf[sdf["match_id"].isin(valid_mids) & sdf["player_id"].notna()].copy()
        if not sdf.empty:
            sdf["pid"] = sdf["player_id"].map(remap_pid)
            sdf["xg"] = pd.to_numeric(sdf["xg"], errors="coerce").fillna(0.0)
            xg_by_pid = sdf.groupby("pid")["xg"].sum().to_dict()

    ev_path = resolve_csv(ext_root, folder, "player_match_event_counts.csv")
    ev_by_pid: dict[int, dict[str, float]] = {}
    ev_cols = ["big_chances", "attempts_inside_box", "headed_attempts"]
    if valid_mids and ev_path.exists():
        edf = pd.read_csv(ev_path, usecols=lambda c: c in {"match_id", "player_id", *ev_cols})
        edf = edf[edf["match_id"].isin(valid_mids) & edf["player_id"].notna()].copy()
        if not edf.empty:
            edf["pid"] = edf["player_id"].map(remap_pid)
            for c in ev_cols:
                if c not in edf.columns:
                    edf[c] = 0.0
                else:
                    edf[c] = pd.to_numeric(edf[c], errors="coerce").fillna(0.0)
            grouped_ev = edf.groupby("pid", as_index=False)[ev_cols].sum(numeric_only=True)
            for r in grouped_ev.to_dict(orient="records"):
                ev_by_pid[int(r["pid"])] = {c: float(r.get(c) or 0.0) for c in ev_cols}

    pos_by_pid: dict[int, str] = {}
    starts_mp_by_pid: dict[int, float] = {}
    mp_path = resolve_csv(ext_root, folder, "match_players.csv")
    if valid_mids and mp_path.exists():
        mp = pd.read_csv(
            mp_path,
            usecols=lambda c: c in {"match_id", "player_id", "position_group", "minutes_played", "started"},
        )
        mp = mp[mp["match_id"].isin(valid_mids) & mp["player_id"].notna()].copy()
        if not mp.empty:
            mp["pid"] = mp["player_id"].map(remap_pid)
            mp["minutes_played"] = pd.to_numeric(mp["minutes_played"], errors="coerce").fillna(0.0)
            top_pos = (
                mp.groupby(["pid", "position_group"], as_index=False)["minutes_played"]
                .sum()
                .sort_values("minutes_played", ascending=False)
                .drop_duplicates("pid")
            )
            pos_by_pid = {int(r["pid"]): str(r["position_group"] or "") for r in top_pos.to_dict(orient="records")}
            if "started" in mp.columns:
                mp["started_num"] = pd.to_numeric(mp["started"], errors="coerce").fillna(0.0)
                starts_mp_by_pid = mp.groupby("pid")["started_num"].sum().to_dict()

    rows: list[dict] = []
    for r in agg_pst.to_dict(orient="records"):
        pid = int(r["pid"])
        mins = float(r.get("minutes") or 0.0)
        goals = float(r.get("goals") or 0.0)
        assists = float(r.get("assists") or 0.0)
        shots = float(r.get("shots") or 0.0)
        sot = float(r.get("shots_on_target") or 0.0)
        kp = float(r.get("key_passes") or 0.0)
        fc = float(r.get("fouls_committed") or 0.0)
        fs = float(r.get("fouls_suffered") or 0.0)
        yc = float(r.get("yellow_cards") or 0.0)
        rc = float(r.get("red_cards") or 0.0)
        saves = float(r.get("saves") or 0.0)
        gc = float(r.get("goals_conceded") or 0.0)
        starts = float(r.get("starts") or 0.0)
        if starts <= 0 and pid in starts_mp_by_pid:
            starts = float(starts_mp_by_pid[pid])

        xg = float(xg_by_pid.get(pid, 0.0))
        ev = ev_by_pid.get(pid, {})
        bc = float(ev.get("big_chances", 0.0))
        in_box = float(ev.get("attempts_inside_box", 0.0))
        headed = float(ev.get("headed_attempts", 0.0))

        xg_per_90 = safe_per_90(xg, mins)
        goals_per_90 = safe_per_90(goals, mins)

        rows.append(
            {
                "player_id": pid,
                "player": player_names.get(pid, f"player_{pid}"),
                "position_group": pos_by_pid.get(pid, ""),
                "coverage_through": coverage_through,
                "appearances": int(r.get("appearances") or 0),
                "starts": int(starts),
                "minutes": int(mins),
                "goals": int(goals),
                "assists": int(assists),
                "shots": int(shots),
                "shots_on_target": int(sot),
                "key_passes": int(kp),
                "fouls_committed": int(fc),
                "fouls_suffered": int(fs),
                "yellow_cards": int(yc),
                "red_cards": int(rc),
                "saves": int(saves),
                "goals_conceded": int(gc),
                "xg": round(xg, 2),
                "xg_per_90": xg_per_90,
                "shots_per_90": safe_per_90(shots, mins),
                "sot_per_90": safe_per_90(sot, mins),
                "key_passes_per_90": safe_per_90(kp, mins),
                "assists_per_90": safe_per_90(assists, mins),
                "big_chances_per_90": safe_per_90(bc, mins),
                "attempts_inside_box_per_90": safe_per_90(in_box, mins),
                "headed_attempts_per_90": safe_per_90(headed, mins),
                "fouls_suffered_per_90": safe_per_90(fs, mins),
                "fouls_committed_per_90": safe_per_90(fc, mins),
                "xg_diff_per_90": round(goals_per_90 - xg_per_90, 2),
                "has_event_counts": "big_chances" in ev,
                "has_fouls_data": "fouls_committed" in present_cols,
            }
        )

    pct_metrics = [
        "xg_per_90",
        "shots_per_90",
        "sot_per_90",
        "key_passes_per_90",
        "assists_per_90",
        "big_chances_per_90",
        "attempts_inside_box_per_90",
        "headed_attempts_per_90",
        "fouls_suffered_per_90",
        "fouls_committed_per_90",
        "xg_diff_per_90",
        "starts",
        "minutes",
    ]

    out: dict[str, dict] = {}
    groups = {r["position_group"] or "default" for r in rows}
    for grp in groups:
        pool = [r for r in rows if (r["position_group"] or "default") == grp and r["minutes"] >= 180]
        if len(pool) < 5:
            pool = [r for r in rows if (r["position_group"] or "default") == grp and r["minutes"] > 0]
        n_pool = len(pool)
        for r in rows:
            if (r["position_group"] or "default") != grp:
                continue
            pcts: dict[str, int] = {}
            for m in pct_metrics:
                vals = sorted(float(x.get(m) or 0.0) for x in pool)
                v = float(r.get(m) or 0.0)
                pcts[m] = average_rank_percentile(vals, v)
            key = norm_name(r["player"])
            if not key:
                continue
            out[key] = {**r, "pool_size": n_pool, "percentiles_11footy": pcts}
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--league", default="ligue1")
    parser.add_argument("--season", default="2026-27")
    parser.add_argument("--dataset-dir", default="")
    parser.add_argument("--allow-euro", action="store_true")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    ext_root = Path(args.dataset_dir) if args.dataset_dir else (root / "data" / "external" / "11footy-2026-11-10")
    league = args.league.lower()
    data = build_league_scouting(ext_root, league, args.season, allow_euro=args.allow_euro)

    out_path = root / "data" / "public" / "scouting" / f"{league}.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    mode = "11footy" if (league in FOOTY_11_LEAGUES or args.allow_euro) else "skipped (euro fallback)"
    print(f"OK scouting {league} [{mode}]: {len(data)} joueurs -> {out_path}")


if __name__ == "__main__":
    main()
