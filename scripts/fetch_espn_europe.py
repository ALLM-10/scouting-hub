from __future__ import annotations

import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import requests

ESPN_LEAGUES: dict[str, str] = {
    "ucl": "uefa.champions",
    "uel": "uefa.europa",
    "uecl": "uefa.europa.conf",
}


def fetch_json(url: str, session: requests.Session, timeout: float = 10.0) -> dict | None:
    try:
        resp = session.get(url, timeout=timeout, headers={"User-Agent": "scouting-hub/1.0"})
        if resp.status_code != 200:
            return None
        return resp.json()
    except Exception:
        return None


def fetch_season_athletes(
    slug: str,
    max_pages: int,
    max_athletes: int,
    workers: int,
    deadline: float,
) -> tuple[str, list[dict]]:
    headers = {"User-Agent": "scouting-hub/1.0"}
    with requests.Session() as session:
        session.headers.update(headers)
        for season in ("2026", "2027"):
            if time.monotonic() > deadline:
                break
            hrefs: list[str] = []
            page = 1
            while page <= max_pages and time.monotonic() <= deadline:
                url = (
                    f"https://sports.core.api.espn.com/v2/sports/soccer/leagues/"
                    f"{slug}/seasons/{season}/athletes?limit=100&page={page}"
                )
                data = fetch_json(url, session) or {}
                refs = data.get("items") or []
                if not refs:
                    break
                for ref in refs:
                    href = ref.get("$ref") if isinstance(ref, dict) else None
                    if href:
                        hrefs.append(href.replace("http://", "https://"))
                        if len(hrefs) >= max_athletes:
                            break
                if len(hrefs) >= max_athletes or page >= int(data.get("pageCount") or 1):
                    break
                page += 1

            if not hrefs:
                continue

            athletes: list[dict] = []
            with ThreadPoolExecutor(max_workers=workers) as pool:
                futures = {pool.submit(fetch_json, href, session, 8.0): href for href in hrefs}
                for fut in as_completed(futures):
                    if time.monotonic() > deadline:
                        break
                    athlete = fut.result()
                    if isinstance(athlete, dict) and athlete.get("displayName"):
                        athletes.append(athlete)

            if athletes:
                return season, athletes
    return "2026", []


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--league", required=True, choices=tuple(ESPN_LEAGUES.keys()))
    parser.add_argument("--max-pages", type=int, default=5)
    parser.add_argument("--max-athletes", type=int, default=300)
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--timeout-seconds", type=int, default=60)
    args = parser.parse_args()

    slug = ESPN_LEAGUES[args.league]
    root = Path(__file__).resolve().parent.parent
    raw_dir = root / "data" / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    out = raw_dir / f"{args.league}_espn.json"

    deadline = time.monotonic() + args.timeout_seconds
    with requests.Session() as session:
        teams_payload = fetch_json(
            f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/teams",
            session,
            timeout=15.0,
        ) or {}

    season, athletes = fetch_season_athletes(
        slug=slug,
        max_pages=args.max_pages,
        max_athletes=args.max_athletes,
        workers=args.workers,
        deadline=deadline,
    )

    if not athletes and out.exists():
        print(f"[espn] {args.league}: 0 athletes récupérés, conservation de {out}")
        return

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
