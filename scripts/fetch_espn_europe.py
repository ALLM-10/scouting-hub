from __future__ import annotations

import argparse
import json
from pathlib import Path
import requests

ESPN_LEAGUES: dict[str, str] = {
    "ucl": "uefa.champions",
    "uel": "uefa.europa",
    "uecl": "uefa.europa.conf",
}


def fetch_json(url: str) -> dict | None:
    try:
        resp = requests.get(url, timeout=25, headers={"User-Agent": "scouting-hub/1.0"})
        if resp.status_code != 200:
            return None
        return resp.json()
    except Exception:
        return None


def fetch_season_athletes(slug: str) -> tuple[str, list[dict]]:
    for season in ("2026", "2027"):
        athletes: list[dict] = []
        page = 1
        while page <= 25:
            url = (
                f"https://sports.core.api.espn.com/v2/sports/soccer/leagues/"
                f"{slug}/seasons/{season}/athletes?limit=100&page={page}"
            )
            data = fetch_json(url) or {}
            refs = data.get("items") or []
            if not refs:
                break
            for ref in refs:
                href = ref.get("$ref") if isinstance(ref, dict) else None
                if not href:
                    continue
                athlete = fetch_json(href.replace("http://", "https://"))
                if isinstance(athlete, dict) and athlete.get("displayName"):
                    athletes.append(athlete)
            if page >= int(data.get("pageCount") or 1):
                break
            page += 1
        if athletes:
            return season, athletes
    return "2026", []


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--league", required=True, choices=tuple(ESPN_LEAGUES.keys()))
    args = parser.parse_args()

    slug = ESPN_LEAGUES[args.league]
    root = Path(__file__).resolve().parent.parent
    raw_dir = root / "data" / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)

    teams_payload = fetch_json(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/teams") or {}
    season, athletes = fetch_season_athletes(slug)

    out = raw_dir / f"{args.league}_espn.json"
    out.write_text(
        json.dumps(
            {
                "league": args.league,
                "espn_slug": slug,
                "season": season,
                "teams": teams_payload,
                "athletes": athletes,
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print(f"[espn] {args.league} ({slug}, season={season}): {len(athletes)} athletes -> {out}")


if __name__ == "__main__":
    main()
