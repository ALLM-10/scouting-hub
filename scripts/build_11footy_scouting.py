from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import pandas as pd

LEAGUE_DIRS: dict[str, str] = {
    "ligue1": "france.ligue-1.csv",
    "epl": "england.premier-league.csv",
    "laliga": "spain.la-liga.csv",
    "seriea": "italy.serie-a.csv",
    "bundesliga": "germany.bundesliga.csv",
    "ucl": "european-cups.champions-league.csv",
    "uecl": "european-cups.conference-league.csv",
}


def norm_name(val: object) -> str:
    return " ".join(str(val or "").strip().lower().split())


def safe_per_90(val: float, minutes: float, decimals: int = 2) -> float:
    if minutes <= 0 or math.isnan(val):
        return 0.0
    return round((val * 90.0) / minutes, decimals)


def load_players_index(ext_root: Path) -> tuple[dict[int, str], dict[int, str]]:
    p_path = ext_root / "players.csv" / "players.csv"
    m_path = ext_root / "players.csv" / "player_merges.csv"
    id_to_name: dict[int, str] = {}
    if p_path.exists():
        df = pd.read_csv(p_path, usecols=lambda c: c in {"player_id", "name", "short_name"})
        for r in df.to_dict(orient="records"):
            pid = int(r["player_id"])
            id_to_name[pid] = str(r.get("name") or r.get("short_name") or "").strip()

    merge_map: dict[int, int] = {}
    if m_path.exists():
        mdf = pd.read_csv(m_path)
        for r in mdf.to_dict(orient="records"):
            try:
                merge_map[int(r["retired_id"])] = int(r["kept_id"])
            except Exception:
                continue

    def resolve(pid: int) -> int:
        seen = set()
        while pid in merge_map and pid not in seen:
            seen.add(pid)
            pid = merge_map[pid]
        return pid

    resolved_names = {pid: id_to_name.get(resolve(pid), name) for pid, name in id_to_name.items()}
    return resolved_names, merge_map


def pick_active_season_id(comp_dir: Path, target_season: str = "2026-27") -> int | None:
    s_path = comp_dir / "seasons.csv"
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


def build_league_scouting(ext_root: Path, league: str, season_name: str = "2026-27") -> dict[str, dict]:
    folder = LEAGUE_DIRS.get(league)
    if not folder:
        return {}
    comp_dir = ext_root / folder
    if not comp_dir.exists():
        return {}

    season_id = pick_active_season_id(comp_dir, season_name)
    if season_id is None:
        return {}

    player_names, merge_map = load_players_index(ext_root)

    def remap_pid(v: object) -> int:
        pid = int(float(v))
        seen = set()
        while pid in merge_map and pid not in seen:
            seen.add(pid)
            pid = merge_map[pid]
        return pid

    pst = pd.read_csv(comp_dir / "player_season_totals.csv")
    pst = pst[pst["season_id"] == season_id].copy()
    if pst.empty:
        return {}
    pst["pid"] = pst["player_id"].map(remap_pid)

    agg_pst = (
        pst.groupby("pid", as_index=False)[
            ["appearances", "starts", "minutes", "goals", "assists", "shots", "shots_on_target", "key_passes", "saves", "goals_conceded"]
        ]
        .sum(numeric_only=True)
    )

    # Joindre xG via matches.csv (season_id) -> shots.csv
    matches_path = comp_dir / "matches.csv"
    shots_path = comp_dir / "shots.csv"
    xg_by_pid: dict[int, float] = {}
    if matches_path.exists() and shots_path.exists():
        mdf = pd.read_csv(matches_path, usecols=lambda c: c in {"match_id", "season_id"})
        valid_mids = set(mdf.loc[mdf["season_id"] == season_id, "match_id"].dropna())
        sdf = pd.read_csv(shots_path, usecols=lambda c: c in {"match_id", "player_id", "xg"})
        sdf = sdf[sdf["match_id"].isin(valid_mids) & sdf["player_id"].notna()].copy()
        if not sdf.empty:
            sdf["pid"] = sdf["player_id"].map(remap_pid)
            sdf["xg"] = pd.to_numeric(sdf["xg"], errors="coerce").fillna(0.0)
            xg_by_pid = sdf.groupby("pid")["xg"].sum().to_dict()

    # Joindre big_chances via player_match_event_counts.csv
    ev_path = comp_dir / "player_match_event_counts.csv"
    bc_by_pid: dict[int, float] = {}
    if matches_path.exists() and ev_path.exists():
        mdf = pd.read_csv(matches_path, usecols=lambda c: c in {"match_id", "season_id"})
        valid_mids = set(mdf.loc[mdf["season_id"] == season_id, "match_id"].dropna())
        edf = pd.read_csv(ev_path, usecols=lambda c: c in {"match_id", "player_id", "big_chances"})
        edf = edf[edf["match_id"].isin(valid_mids) & edf["player_id"].notna()].copy()
        if not edf.empty:
            edf["pid"] = edf["player_id"].map(remap_pid)
            edf["big_chances"] = pd.to_numeric(edf["big_chances"], errors="coerce").fillna(0.0)
            bc_by_pid = edf.groupby("pid")["big_chances"].sum().to_dict()

    # Position dominante depuis match_players.csv
    pos_by_pid: dict[int, str] = {}
    mp_path = comp_dir / "match_players.csv"
    if matches_path.exists() and mp_path.exists():
        mdf = pd.read_csv(matches_path, usecols=lambda c: c in {"match_id", "season_id"})
        valid_mids = set(mdf.loc[mdf["season_id"] == season_id, "match_id"].dropna())
        mp = pd.read_csv(mp_path, usecols=lambda c: c in {"match_id", "player_id", "position_group", "minutes_played"})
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

    rows = []
    for r in agg_pst.to_dict(orient="records"):
        pid = int(r["pid"])
        mins = float(r.get("minutes") or 0.0)
        goals = float(r.get("goals") or 0.0)
        assists = float(r.get("assists") or 0.0)
        shots = float(r.get("shots") or 0.0)
        sot = float(r.get("shots_on_target") or 0.0)
        kp = float(r.get("key_passes") or 0.0)
        xg = float(xg_by_pid.get(pid, 0.0))
        bc = float(bc_by_pid.get(pid, 0.0))
        rows.append(
            {
                "player_id": pid,
                "player": player_names.get(pid, f"player_{pid}"),
                "position_group": pos_by_pid.get(pid, ""),
                "minutes": int(mins),
                "xg": round(xg, 2),
                "xg_per_90": safe_per_90(xg, mins),
                "shots_per_90": safe_per_90(shots, mins),
                "sot_per_90": safe_per_90(sot, mins),
                "key_passes_per_90": safe_per_90(kp, mins),
                "assists_per_90": safe_per_90(assists, mins),
                "big_chances_per_90": safe_per_90(bc, mins),
                "xg_diff_per_90": safe_per_90(goals - xg, mins),
            }
        )

    # Centiles par position_group (pool >= 270 min)
    pool_metrics = ["xg_per_90", "shots_per_90", "sot_per_90", "key_passes_per_90", "assists_per_90", "big_chances_per_90", "xg_diff_per_90"]
    out: dict[str, dict] = {}
    groups = {r["position_group"] or "default" for r in rows}
    for grp in groups:
        pool = [r for r in rows if (r["position_group"] or "default") == grp and r["minutes"] >= 270]
        if len(pool) < 5:
            pool = [r for r in rows if (r["position_group"] or "default") == grp and r["minutes"] > 0]
        n_pool = len(pool)
        for r in rows:
            if (r["position_group"] or "default") != grp:
                continue
            pcts = {}
            for m in pool_metrics:
                vals = sorted(float(x[m]) for x in pool)
                v = float(r[m])
                le = sum(1 for x in vals if x <= v)
                pcts[m] = int(round((le / len(vals)) * 100)) if len(vals) > 1 else 50
            key = norm_name(r["player"])
            out[key] = {**r, "pool_size": n_pool, "percentiles_11footy": pcts}
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--league", default="ligue1")
    parser.add_argument("--season", default="2026-27")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    ext_root = root / "data" / "external" / "11footy-2026-11-10"
    data = build_league_scouting(ext_root, args.league.lower(), args.season)

    out_path = root / "data" / "public" / "scouting" / f"{args.league.lower()}.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"OK scouting 11footy {args.league}: {len(data)} joueurs -> {out_path}")


if __name__ == "__main__":
    main()
