const LEAGUES = {
  ligue1: "Ligue 1",
  epl: "Premier League",
  laliga: "La Liga",
  seriea: "Serie A",
  bundesliga: "Bundesliga",
  ucl: "Ligue des Champions",
  uel: "Europa League",
  uecl: "Conference League",
};
const FOOTY_11_LEAGUES = new Set(["ligue1", "epl", "laliga", "seriea", "bundesliga"]);
const MIN_MINUTES_RELIABILITY = 270;
const PAGE = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const league = LEAGUES[params.get("l")] ? params.get("l") : "ligue1";
const has11Footy = FOOTY_11_LEAGUES.has(league);
const app = document.querySelector("#app");

const esc = (v) => String(v ?? "-").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const url = (page, extra = {}) => `${page}?${new URLSearchParams({ l: league, ...extra })}`;
const club = (name) => `<a href="${esc(url("equipe.html", { c: name }))}">${esc(name)}</a>`;
const playerLink = (name, team) => `<a href="${esc(url("joueur.html", { p: name, c: team }))}">${esc(name)}</a>`;
const signed = (n) => (n > 0 ? `+${n}` : n);
const empty = (text) => `<p class="empty">${text}</p>`;

const normKey = (s) =>
  String(s || "")
    .replace(/[øØ]/g, "o")
    .replace(/[ðđÐĐ]/g, "d")
    .replace(/[łŁ]/g, "l")
    .replace(/ß/g, "ss")
    .replace(/ẞ/g, "SS")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function playerDedupeKey(name) {
  const parts = normKey(name).split(" ").filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0];
  const first = parts[0].replace(/(.)\1+/g, "$1");
  return `${parts.slice(1).join("_")}__${first[0]}`;
}

const CLUB_ALIASES = {
  "le havre": "havre athletic club",
  "le havre ac": "havre athletic club",
  "havre athletic club": "havre athletic club",
  "hac": "havre athletic club",
  "paris": "paris saint germain",
  "paris sg": "paris saint germain",
  "psg": "paris saint germain",
  "paris saint germain": "paris saint germain",
  "ol": "olympique lyonnais",
  "om": "olympique de marseille",
  "man city": "manchester city",
  "manchester city": "manchester city",
  "man utd": "manchester united",
  "manchester united": "manchester united",
  "inter": "inter milan",
  "inter milan": "inter milan",
  "internazionale": "inter milan",
  "ac milan": "ac milan",
  "milan": "ac milan",
  "rc lens": "rc lens",
  "lens": "rc lens",
  "losc lille": "losc lille",
  "lille": "losc lille",
  "stuttgart": "vfb stuttgart",
  "vfb stuttgart": "vfb stuttgart",
  "atleti": "atletico madrid",
  "atletico": "atletico madrid",
  "atletico madrid": "atletico madrid",
  "real madrid": "real madrid",
  "real madrid cf": "real madrid",
  "fc barcelona": "barcelona",
  "barcelona": "barcelona",
  "fenerbahce": "fenerbahce",
  "fc porto": "porto",
  "porto": "porto",
  "bayern munich": "bayern munich",
  "bayern munchen": "bayern munich",
  "fc bayern munich": "bayern munich",
  "b dortmund": "borussia dortmund",
  "borussia dortmund": "borussia dortmund",
  "slavia prague": "slavia prague",
  "slavia praha": "slavia prague",
  "sabah": "sabah fk",
  "sabah fk": "sabah fk",
  "bayer leverkusen": "bayer 04 leverkusen",
  "bayer 04 leverkusen": "bayer 04 leverkusen",
  "fc cologne": "1 fc koln",
  "1 fc koln": "1 fc koln",
  "hamburg sv": "hamburger sv",
  "sv elversberg": "sv 07 elversberg",
  "bodo glimt": "bodo glimt",
  "lask linz": "lask",
  "psv eindhoven": "psv",
  "slovan bratislava": "s bratislava",
  "dinamo zagreb": "gnk dinamo",
  "hapoel be er": "h beer sheva",
  "nec nijmegen": "n e c",
  "nk celje": "celje",
  "union st gilloise": "union sg",
  "ajax amsterdam": "ajax",
  "borac banja luka": "borac",
  "fc thun": "thun",
  "heart of midlothian": "hearts",
  "inter d escaldes": "inter escaldes",
  "kaa gent": "gent",
  "lincoln red imps": "l red imps",
  "riga fc": "riga",
  "sk brann": "brann",
  "universitatea craiova": "u craiova",
  "iberia 1999": "iberia 1999",
  "iberia tbilisi": "iberia 1999",
  "fc iberia 1999": "iberia 1999",
  "fc iberia 1999 tbilisi": "iberia 1999",
};

const clubKey = (name) => {
  const k = normKey(name);
  if (!k) return "";
  return CLUB_ALIASES[k] || k;
};

const sameClub = (a, b) => {
  const ka = normKey(a);
  const kb = normKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  return clubKey(a) === clubKey(b);
};

const POSITION_LABELS = {
  "goalkeeper": "Gardien", "g": "Gardien", "gk": "Gardien",
  "centre-back": "Défenseur central", "center-back": "Défenseur central", "cb": "Défenseur central", "cd": "Défenseur central",
  "right-back": "Latéral droit", "rb": "Latéral droit", "cd-r": "Latéral droit",
  "left-back": "Latéral gauche", "lb": "Latéral gauche", "cd-l": "Latéral gauche",
  "defensive midfield": "Milieu défensif", "dm": "Milieu défensif",
  "central midfield": "Milieu central", "cm": "Milieu central", "cm-l": "Milieu central", "cm-r": "Milieu central",
  "attacking midfield": "Milieu offensif", "am": "Milieu offensif",
  "left winger": "Ailier gauche", "lw": "Ailier gauche", "lf": "Ailier gauche",
  "right winger": "Ailier droit", "rw": "Ailier droit", "rf": "Ailier droit",
  "rm": "Milieu droit", "lm": "Milieu gauche",
  "centre-forward": "Avant-centre", "center-forward": "Avant-centre", "cf": "Avant-centre", "f": "Attaquant",
  "sub": "Remplaçant",
};

function formatPosition(p) {
  const raw = String(p.position || "").trim();
  const hyphenKey = normKey(raw).replace(/\s+/g, "-");
  if (POSITION_LABELS[hyphenKey]) return POSITION_LABELS[hyphenKey];
  const spaceKey = normKey(raw);
  if (POSITION_LABELS[spaceKey]) return POSITION_LABELS[spaceKey];
  return raw || p.position_group || "-";
}

function positionKey(p) {
  const label = formatPosition(p);
  const k = normKey(label);
  if (!k || k === "-" || k === "poste non precise" || k === "remplacant") return "";
  return k;
}

function formatMarketValue(eur) {
  if (!eur || Number(eur) <= 0) return "Non renseignée";
  const v = Number(eur);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)} M€`;
  if (v >= 1_000) return `${Math.round(v / 1_000)} k€`;
  return `${v} €`;
}

function formatChangePct(pct) {
  if (pct == null || Number.isNaN(Number(pct))) return "-";
  const n = Number(pct);
  const cls = n > 0 ? "pos" : n < 0 ? "neg" : "";
  const sign = n > 0 ? "+" : "";
  return `<span class="chg ${cls}">${sign}${esc(n)}%</span>`;
}

async function load(type, fallback) {
  try {
    const res = await fetch(`data/public/${type}/${league}.json?v=${Date.now()}`);
    return res.ok ? await res.json() : fallback;
  } catch {
    return fallback;
  }
}

async function loadScouting() {
  if (!has11Footy) return {};
  return load("scouting", {});
}

function buildScoutingIndex(rawMap) {
  const idx = new Map();
  if (!has11Footy || !rawMap || typeof rawMap !== "object") return idx;
  for (const [k, entry] of Object.entries(rawMap)) {
    if (!entry || typeof entry !== "object") continue;
    const nk = normKey(entry.player || k);
    const dk = playerDedupeKey(entry.player || k);
    if (nk && !idx.has(nk)) idx.set(nk, entry);
    if (dk && !idx.has(dk)) idx.set(dk, entry);
  }
  return idx;
}

function findScoutingEntry(scoutingIndex, player) {
  if (!has11Footy || !scoutingIndex || !player) return null;
  if (scoutingIndex instanceof Map) {
    return scoutingIndex.get(normKey(player.player)) || scoutingIndex.get(playerDedupeKey(player.player)) || null;
  }
  return scoutingIndex[normKey(player.player)] || scoutingIndex[playerDedupeKey(player.player)] || null;
}

function scopeLeaguePlayers(players) {
  if (!Array.isArray(players)) return [];
  const scoped = players.filter((row) => !row.league || row.league === league);
  return scoped.length ? scoped : players;
}

function table(cols, rows, rowClass = () => "") {
  if (!rows.length) return empty("Aucune donnée disponible pour cette ligue.");
  const cls = (c) => c[2] || "";
  return `<div class="table-wrap"><table>
    <thead><tr>${cols.map((c) => `<th class="${cls(c)}">${c[0]}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="${rowClass(r)}">${cols.map((c) => `<td class="${cls(c)}">${c[1](r, i)}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

const isHome = PAGE === "classement" && !params.has("l");

function renderHeader() {
  const nav = [
    ["index.html", "classement", "Classement"],
    ["matchs.html", "matchs", "Matchs"],
    ["joueurs.html", "joueurs", "Classements joueurs"],
  ];
  const target = ["equipe", "joueur"].includes(PAGE) ? "index.html" : location.pathname.split("/").pop() || "index.html";
  document.querySelector("#top").innerHTML = `
    <div class="bar">
      <a class="brand" href="index.html">ScouTim<small>2026/27</small></a>
      <div class="leagues">${Object.entries(LEAGUES).map(([id, label]) => `<a href="${target}?l=${id}" class="${!isHome && id === league ? "on" : ""}">${label}</a>`).join("")}</div>
    </div>
    ${isHome ? "" : `<nav>${nav.map(([href, id, label]) => `<a href="${url(href)}" class="${PAGE === id ? "on" : ""}">${label}</a>`).join("")}</nav>`}`;
}

function pageAccueil() {
  app.innerHTML = `<h1>Choisis une compétition</h1><div class="home-grid">${Object.entries(LEAGUES).map(([id, label]) => `<a href="index.html?l=${id}">${label}</a>`).join("")}</div>`;
}

const num = (title, key, cls = "") => [title, (r) => esc(r[key]), cls];
const strong = (title, key) => [title, (r) => `<b>${esc(r[key])}</b>`];
const done = (m) => m.status === "finished" && m.home_goals !== null;

function sideTable(teams, matches, side) {
  const other = side === "home" ? "away" : "home";
  const rows = teams.map((team) => {
    const r = { team, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] };
    matches
      .filter((m) => done(m) && sameClub(m[`${side}_team`], team))
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((m) => {
        const f = Number(m[`${side}_goals`]), c = Number(m[`${other}_goals`]);
        r.played++; r.gf += f; r.ga += c;
        if (f > c) { r.won++; r.points += 3; r.form.push("V"); }
        else if (f === c) { r.drawn++; r.points++; r.form.push("N"); }
        else { r.lost++; r.form.push("D"); }
      });
    r.gd = r.gf - r.ga;
    r.form = r.form.slice(-5);
    return r;
  });
  rows.sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.team.localeCompare(b.team));
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

async function pageClassement() {
  const [general, matches] = await Promise.all([load("standings", []), load("matches", [])]);
  app.innerHTML = `<h1>Classement ${LEAGUES[league]}</h1>
    <div class="days"><button data-v="all">Général</button><button data-v="home">Domicile</button><button data-v="away">Extérieur</button></div>
    <div id="table"></div>`;
  const show = (view) => {
    const rows = view === "all" ? general : sideTable(general.map((r) => r.team), matches, view);
    const english = rows.some((r) => (r.form || []).some((f) => f === "W" || f === "L"));
    const tone = (f) => (f === "V" || f === "W" ? "win" : f === "N" || (f === "D" && english) ? "draw" : "loss");
    app.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === view));
    app.querySelector("#table").innerHTML = table([
      num("#", "rank"),
      ["Club", (r) => club(r.team) + (r.penalty ? ` <small>(-${esc(r.penalty)})</small>` : "")],
      num("MJ", "played"), num("V", "won", "extra"), num("N", "drawn", "extra"), num("D", "lost", "extra"),
      num("BP", "gf", "extra"), num("BC", "ga", "extra"),
      ["DB", (r) => signed(r.gd)],
      strong("Pts", "points"),
      ["Forme", (r) => (r.form || []).map((f) => `<span class="form ${tone(f)}">${esc(f)}</span>`).join(""), "extra"],
    ], rows);
  };
  app.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => show(b.dataset.v)));
  show("all");
}

let CURRENT_MATCHES = [];
const matchKey = (m) => (m.id ? String(m.id) : `${m.date || ""}|${clubKey(m.home_team)}|${clubKey(m.away_team)}`);
const matchById = (id) => CURRENT_MATCHES.find((m) => matchKey(m) === String(id));

function matchList(matches, { showMatchday = false } = {}) {
  if (!matches.length) return empty("Aucun match trouvé.");
  return `<ul class="matches">${matches
    .map((m) => {
      const id = esc(matchKey(m));
      const md = showMatchday && m.matchday != null ? ` <small>J${esc(m.matchday)}</small>` : "";
      return `<li class="match-item" data-match-id="${id}">
        <time>${esc(m.date)}${md}</time>
        <span class="home">${club(m.home_team)}</span>
        <span class="score ${done(m) ? "" : "todo"}">${done(m) ? `${esc(m.home_goals)} - ${esc(m.away_goals)}` : "à venir"}</span>
        <span>${club(m.away_team)}</span>
        <button type="button" class="match-open" data-match-id="${id}" aria-expanded="false">Détail</button>
      </li>`;
    })
    .join("")}</ul>`;
}

function closeMatchPanel() {
  document.querySelector(".match-detail-overlay")?.remove();
  document.body.classList.remove("modal-open");
}

function goalRowHtml(g, sideClass) {
  const minute = g.minute != null ? `${esc(g.minute)}'` : "-";
  const player = esc(g.player || "Joueur");
  const assist = g.assist ? `<span class="goal-assist">PD ${esc(g.assist)}</span>` : "";
  const isPen = /penalty/i.test(String(g.type || ""));
  const isOwn = /own/i.test(String(g.type || ""));
  const tag = isPen ? `<span class="goal-tag pen">Pen.</span>` : isOwn ? `<span class="goal-tag own">CSC</span>` : "";
  return `<div class="goal-line ${sideClass}"><span class="goal-min">${minute}</span><span class="goal-main"><span class="goal-player">${player}</span>${tag}${assist}</span></div>`;
}

function openMatchPanel(m) {
  closeMatchPanel();
  if (!m) return;
  const goals = Array.isArray(m.goals_events) ? m.goals_events : [];
  const homeGoals = goals.filter((g) => g.side === "home");
  const awayGoals = goals.filter((g) => g.side === "away");
  const expectedTotal = done(m) ? Number(m.home_goals) + Number(m.away_goals) : 0;
  const partialNote = done(m) && expectedTotal > 0 && goals.length < expectedTotal
    ? `<p class="goal-empty">Chronologie partielle : ${goals.length}/${expectedTotal} buts enregistrés dans le flux.</p>`
    : "";
  const buildCol = (list, sideClass) => (list.length ? list.map((g) => goalRowHtml(g, sideClass)).join("") : `<p class="goal-empty">Aucun but</p>`);
  const overlay = document.createElement("div");
  overlay.className = "match-detail-overlay";
  overlay.innerHTML = `
    <div class="match-detail-panel" role="dialog" aria-modal="true">
      <header class="match-detail-head">
        <div>
          <small>${esc(LEAGUES[league])}${m.matchday ? ` · Journée ${esc(m.matchday)}` : ""} · ${esc(m.date || "")}</small>
          <div class="match-detail-scoreline">
            <span class="md-team">${esc(m.home_team)}</span>
            <span class="md-score">${done(m) ? `${esc(m.home_goals)} - ${esc(m.away_goals)}` : "vs"}</span>
            <span class="md-team">${esc(m.away_team)}</span>
          </div>
        </div>
        <button type="button" class="match-close" aria-label="Fermer">X</button>
      </header>
      <section>
        <h3>Chronologie des buts</h3>
        ${partialNote}
        <div class="goal-columns">
          <div class="goal-col"><div class="goal-col-title">${esc(m.home_team)}</div>${buildCol(homeGoals, "home")}</div>
          <div class="goal-col"><div class="goal-col-title">${esc(m.away_team)}</div>${buildCol(awayGoals, "away")}</div>
        </div>
      </section>
    </div>`;
  document.body.appendChild(overlay);
  document.body.classList.add("modal-open");
  overlay.querySelector(".match-close")?.addEventListener("click", closeMatchPanel);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeMatchPanel(); });
}

function bindMatchClicks(container) {
  if (!container) return;
  container.querySelectorAll(".match-open").forEach((btn) => {
    btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const m = matchById(btn.dataset.matchId); if (m) openMatchPanel(m); };
  });
  container.querySelectorAll(".match-item").forEach((row) => {
    row.onclick = (e) => { if (e.target.closest("a") || e.target.closest(".match-open")) return; const m = matchById(row.dataset.matchId); if (m) openMatchPanel(m); };
  });
}

document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMatchPanel(); });

async function pageMatchs() {
  const all = (await load("matches", [])).sort((a, b) => a.date.localeCompare(b.date));
  CURRENT_MATCHES = all;
  const days = [...new Set(all.map((m) => String(m.matchday || "?")))].sort((a, b) => a - b);
  if (!days.length) return (app.innerHTML = `<h1>Matchs</h1>${matchList([])}`);
  const last = all.filter(done).pop();
  let i = Math.max(0, days.indexOf(String(last?.matchday || days[0])));
  app.innerHTML = `<h1>Matchs ${LEAGUES[league]}</h1><div class="days"><button id="prev">Précédente</button><select id="day">${days.map((d) => `<option value="${esc(d)}">Journée ${esc(d)}</option>`).join("")}</select><button id="next">Suivante</button></div><div id="list"></div>`;
  const $ = (s) => app.querySelector(s);
  const show = (n) => {
    i = n; $("#day").value = days[i]; $("#prev").disabled = i === 0; $("#next").disabled = i === days.length - 1;
    $("#list").innerHTML = matchList(all.filter((m) => String(m.matchday || "?") === days[i]));
    bindMatchClicks($("#list"));
  };
  $("#prev").onclick = () => show(i - 1); $("#next").onclick = () => show(i + 1); $("#day").onchange = (e) => show(e.target.selectedIndex);
  show(i);
}

const who = (title = "Joueur") => [["#", (r) => esc(r.rank)], [title, (r) => playerLink(r.player, r.team)], ["Club", (r) => club(r.team)]];
const pct = ["% arrêts", (r) => (r.save_pct == null ? "-" : `${esc(r.save_pct)}%`)];
const min = num("Min", "minutes");
const BOARDS = {
  "Attaque": {
    top_scorers: ["Buteurs (Top 30)", [...who(), num("MJ", "matches"), strong("Buts", "goals"), num("Buts/90", "goals_per_90")]],
    top_assists: ["Passeurs (Top 30)", [...who(), num("MJ", "matches"), strong("PD", "assists"), num("PD/90", "assists_per_90")]],
    top_xg: ["xG (Top 30)", [...who(), min, strong("xG", "xg"), num("xG/90", "xg_per_90")]],
    top_key_passes: ["Passes clés (Top 30)", [...who(), min, strong("Passes clés", "key_passes"), num("PC/90", "key_passes_per_90")]],
    best_goal_ratio: ["Ratio buts", [...who(), strong("Buts/90", "goals_per_90"), num("Buts/MJ", "goals_per_match"), num("Buts", "goals"), min]],
    best_assist_ratio: ["Ratio passes D", [...who(), strong("PD/90", "assists_per_90"), num("PD/MJ", "assists_per_match"), num("PD", "assists"), min]],
  },
  "Gardiens": {
    best_goalkeepers: ["Meilleurs gardiens", [...who("Gardien"), min, num("CS", "clean_sheets"), num("Arrêts", "saves"), pct, strong("Score", "gk_score")]],
    most_clean_sheets: ["Clean sheets", [...who("Gardien"), strong("CS", "clean_sheets"), num("BC", "goals_conceded"), min]],
    fewest_goals_conceded: ["Buts encaissés /90", [...who("Gardien"), strong("BC/90", "ga_per_90"), num("BC", "goals_conceded"), min]],
    most_saves: ["Arrêts", [...who("Gardien"), strong("Arrêts", "saves"), pct, min]],
  },
  "Temps de jeu et discipline": {
    most_minutes: ["Minutes jouées", [...who(), strong("Min", "minutes"), num("MJ", "matches")]],
    most_cards: ["Cartons", [...who(), strong("Rouges", "red_cards"), num("Jaunes", "yellow_cards"), min]],
  },
};

function buildScoutingBoard(scoutingMap, players, totalKey, per90Key) {
  if (!has11Footy || !scoutingMap || typeof scoutingMap !== "object") return [];
  const playerByKey = new Map();
  for (const p of Array.isArray(players) ? players : []) {
    const nk = normKey(p.player);
    const dk = playerDedupeKey(p.player);
    if (nk && !playerByKey.has(nk)) playerByKey.set(nk, p);
    if (dk && !playerByKey.has(dk)) playerByKey.set(dk, p);
  }
  const rows = Object.entries(scoutingMap)
    .map(([k, entry]) => {
      if (!entry || typeof entry !== "object") return null;
      const name = entry.player || k;
      const matched = playerByKey.get(normKey(name)) || playerByKey.get(playerDedupeKey(name)) || null;
      const totalVal = Number(entry[totalKey] ?? 0);
      const mins = Number(entry.minutes ?? matched?.minutes ?? 0);
      const per90Val = Number(entry[per90Key] ?? (mins > 0 ? (totalVal * 90) / mins : 0));
      return {
        player: name,
        team: matched?.team || entry.team || "-",
        minutes: mins,
        [totalKey]: Number(totalVal.toFixed(2)),
        [per90Key]: Number(per90Val.toFixed(2)),
      };
    })
    .filter((r) => r && Number(r[totalKey]) > 0)
    .sort((a, b) => Number(b[totalKey]) - Number(a[totalKey]) || Number(b[per90Key]) - Number(a[per90Key]) || a.player.localeCompare(b.player))
    .slice(0, 30);
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

async function pageJoueurs() {
  const [data, scoutingMap, rawPlayers] = await Promise.all([load("leaderboards", {}), loadScouting(), load("players", [])]);
  const players = scopeLeaguePlayers(rawPlayers);
  const boardsData = { ...data };
  if (!Array.isArray(boardsData.top_xg) || !boardsData.top_xg.length) {
    boardsData.top_xg = buildScoutingBoard(scoutingMap, players, "xg", "xg_per_90");
  }
  if (!Array.isArray(boardsData.top_key_passes) || !boardsData.top_key_passes.length) {
    boardsData.top_key_passes = buildScoutingBoard(scoutingMap, players, "key_passes", "key_passes_per_90");
  }
  const flat = Object.assign({}, ...Object.values(BOARDS));
  app.innerHTML = `<h1>Joueurs ${LEAGUES[league]}</h1><div class="split"><aside>${Object.entries(BOARDS).map(([group, list]) => `<div><h2>${group}</h2>${Object.entries(list).map(([k, [label]]) => `<button data-k="${k}">${label}</button>`).join("")}</div>`).join("")}</aside><section id="board"></section></div>`;
  const show = (key) => {
    app.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === key));
    app.querySelector("#board").innerHTML = table(flat[key][1], (boardsData[key] || []).slice(0, 30));
    history.replaceState(null, "", url("joueurs.html", { t: key }));
  };
  app.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => show(b.dataset.k)));
  show(flat[params.get("t")] ? params.get("t") : "top_scorers");
}

const TM_GROUPS = ["Gardiens", "Défenseurs", "Milieux", "Attaquants", "Poste non précisé"];
function tmGroup(p) {
  if (TM_GROUPS.includes(p.position_group) && p.position_group !== "Poste non précisé") return p.position_group;
  const label = normKey(formatPosition(p));
  if (label.includes("gardien") || label.includes("keeper") || label === "gk") return "Gardiens";
  if (label.includes("defenseur") || label.includes("lateral") || label.includes("back") || label.includes("cb")) return "Défenseurs";
  if (label.includes("milieu") || label.includes("midfield")) return "Milieux";
  if (label.includes("attaquant") || label.includes("avant centre") || label.includes("ailier") || label.includes("forward") || label.includes("wing")) return "Attaquants";
  return "Poste non précisé";
}

function dedupeSquadClient(squad) {
  if (!Array.isArray(squad)) return [];
  const map = new Map();
  for (const p of squad) {
    if (!p || typeof p !== "object") continue;
    const k = playerDedupeKey(p.player) || normKey(p.player);
    if (!k) continue;
    if (!map.has(k)) {
      map.set(k, { ...p });
      continue;
    }
    const cur = map.get(k);
    for (const s of ["matches", "minutes", "goals", "assists", "yellow_cards", "red_cards", "saves", "clean_sheets"]) {
      cur[s] = Math.max(Number(cur[s] || 0), Number(p[s] || 0));
    }
    for (const f of ["market_value_eur", "foot", "age", "height_cm", "nationality", "position_group", "position", "url"]) {
      if ((cur[f] == null || cur[f] === "" || cur[f] === 0 || cur[f] === "Poste non précisé") && p[f] != null && p[f] !== "" && p[f] !== 0) {
        cur[f] = p[f];
      }
    }
  }
  return [...map.values()];
}

function squadByPosition(squad) {
  if (!squad.length) return empty("Effectif non disponible pour cette compétition.");
  const cols = [
    ["Joueur", (p) => playerLink(p.player, p.team)],
    ["Poste", (p) => esc(formatPosition(p))],
    ["Pied", (p) => esc(p.foot || "-")],
    ["Valeur", (p) => esc(formatMarketValue(p.market_value_eur))],
    num("MJ", "matches"), min, num("Buts", "goals"), num("PD", "assists"),
    num("CJ", "yellow_cards"), num("CR", "red_cards"), num("Arr", "saves"), num("CS", "clean_sheets"),
  ];
  return TM_GROUPS.map((title) => {
    const group = squad.filter((p) => tmGroup(p) === title);
    return group.length ? `<h3>${title} (${group.length})</h3>${table(cols, group)}` : "";
  }).join("");
}

function computeTeamMetrics(team, standing, matches, squad) {
  const mine = matches.filter((m) => sameClub(m.home_team, team) || sameClub(m.away_team, team));
  const finished = mine.filter(done).sort((a, b) => a.date.localeCompare(b.date));

  let homeW = 0, homePts = 0, homePlayed = 0, awayW = 0, awayPts = 0, awayPlayed = 0, csCount = 0;
  finished.forEach((m) => {
    const isHome = sameClub(m.home_team, team);
    const gf = Number(isHome ? m.home_goals : m.away_goals);
    const ga = Number(isHome ? m.away_goals : m.home_goals);
    if (ga === 0) csCount++;
    const pts = gf > ga ? 3 : gf === ga ? 1 : 0;
    if (isHome) { homePlayed++; homePts += pts; if (gf > ga) homeW++; }
    else { awayPlayed++; awayPts += pts; if (gf > ga) awayW++; }
  });

  const totalValue = squad.reduce((acc, p) => acc + (Number(p.market_value_eur) || 0), 0);
  const ages = squad.map((p) => Number(p.age)).filter((a) => Number.isFinite(a) && a > 0);
  const avgAge = ages.length ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1) : "-";
  const played = standing?.played || finished.length || 1;
  return {
    mine, totalValue, avgAge, csCount,
    ppg: ((standing?.points ?? 0) / played).toFixed(2),
    gfPerMatch: ((standing?.gf ?? 0) / played).toFixed(2),
    gaPerMatch: ((standing?.ga ?? 0) / played).toFixed(2),
    homeSummary: `${homePts} pts (${homeW}V / ${homePlayed} MJ)`,
    awaySummary: `${awayPts} pts (${awayW}V / ${awayPlayed} MJ)`,
  };
}

function mountTeamMatchesHistory(container, teamName, allMatches) {
  let statusFilter = "all";
  let venueFilter = "all";
  let sortMode = "asc";
  let searchText = "";

  const draw = () => {
    const q = normKey(searchText);
    const filtered = allMatches
      .filter((m) => {
        if (statusFilter === "finished" && !done(m)) return false;
        if (statusFilter === "scheduled" && done(m)) return false;
        const isHome = sameClub(m.home_team, teamName);
        if (venueFilter === "home" && !isHome) return false;
        if (venueFilter === "away" && isHome) return false;
        if (q) {
          const opp = isHome ? m.away_team : m.home_team;
          const hay = normKey(`${opp} ${m.date || ""} ${m.matchday || ""}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmpDate = String(a.date || "").localeCompare(String(b.date || "")) || (Number(a.matchday) || 0) - (Number(b.matchday) || 0);
        if (sortMode === "asc") return cmpDate;
        if (sortMode === "desc") return -cmpDate;
        const aDone = done(a) ? 0 : 1;
        const bDone = done(b) ? 0 : 1;
        if (aDone !== bDone) return aDone - bDone;
        return aDone === 0 ? -cmpDate : cmpDate;
      });

    const listEl = container.querySelector("#team-all-matches-list");
    listEl.innerHTML = matchList(filtered, { showMatchday: true });
    bindMatchClicks(listEl);
  };

  container.innerHTML = `
    <div class="days team-matches-controls">
      <button type="button" data-status="all" class="on">Tous (${allMatches.length})</button>
      <button type="button" data-status="finished">Terminés (${allMatches.filter(done).length})</button>
      <button type="button" data-status="scheduled">À venir (${allMatches.filter((m) => !done(m)).length})</button>
      <select id="team-venue-filter" aria-label="Lieu">
        <option value="all">Dom. & Ext.</option>
        <option value="home">Domicile</option>
        <option value="away">Extérieur</option>
      </select>
      <select id="team-sort-dir" aria-label="Ordre">
        <option value="asc" selected>Plus anciens d'abord</option>
        <option value="desc">Plus récents d'abord</option>
        <option value="played_first">Joués puis à venir</option>
      </select>
      <input id="team-match-search" type="search" placeholder="Filtrer adversaire / journée…" aria-label="Filtrer les matchs">
    </div>
    <div id="team-all-matches-list"></div>
  `;

  container.querySelectorAll("[data-status]").forEach((btn) => {
    btn.onclick = () => {
      statusFilter = btn.dataset.status;
      container.querySelectorAll("[data-status]").forEach((b) => b.classList.toggle("on", b === btn));
      draw();
    };
  });
  container.querySelector("#team-venue-filter").onchange = (e) => { venueFilter = e.target.value; draw(); };
  container.querySelector("#team-sort-dir").onchange = (e) => { sortMode = e.target.value; draw(); };
  container.querySelector("#team-match-search").oninput = (e) => { searchText = e.target.value; draw(); };
  draw();
}

async function pageEquipe() {
  const team = params.get("c");
  const [standings, matches, rawPlayers] = await Promise.all([load("standings", []), load("matches", []), load("players", [])]);
  const players = scopeLeaguePlayers(rawPlayers);
  const s = team ? standings.find((r) => sameClub(r.team, team)) : null;
  const canonicalName = s ? s.team : team;
  const rawSquad = canonicalName ? players.filter((p) => sameClub(p.team, canonicalName)) : [];
  const squad = dedupeSquadClient(rawSquad).sort((a, b) => (b.market_value_eur || 0) - (a.market_value_eur || 0) || b.minutes - a.minutes);
  const m = computeTeamMetrics(canonicalName, s, matches, squad);

  CURRENT_MATCHES = m.mine;
  document.title = `${canonicalName || "Club"} — ${LEAGUES[league]} — ScouTim`;
  app.innerHTML = `
    <h1>${esc(canonicalName || "Club introuvable")}</h1>
    <p class="meta">${esc(LEAGUES[league])}${s ? ` · ${esc(s.rank)}<sup>e</sup> · ${esc(s.points)} pts en ${esc(s.played)} MJ · DB ${signed(s.gd)} · Forme : ${(s.form || []).join(" ")}` : ""}</p>
    <div class="kpi-grid">
      <div class="kpi"><span>Valeur effectif (TM)</span><b>${esc(formatMarketValue(m.totalValue))}</b></div>
      <div class="kpi"><span>Âge moyen</span><b>${esc(m.avgAge)}</b></div>
      <div class="kpi"><span>Pts / match</span><b>${esc(m.ppg)}</b></div>
      <div class="kpi"><span>Buts / match</span><b>${esc(m.gfPerMatch)}</b></div>
      <div class="kpi"><span>Encaissés / match</span><b>${esc(m.gaPerMatch)}</b></div>
      <div class="kpi"><span>Clean sheets</span><b>${esc(m.csCount)}</b></div>
      <div class="kpi"><span>Domicile</span><b>${esc(m.homeSummary)}</b></div>
      <div class="kpi"><span>Extérieur</span><b>${esc(m.awaySummary)}</b></div>
    </div>
    <h2>Tous les matchs (${m.mine.length})</h2>
    <div id="team-all-matches"></div>
    <h2>Effectif (${esc(LEAGUES[league])})</h2>${squadByPosition(squad)}
  `;
  mountTeamMatchesHistory(app.querySelector("#team-all-matches"), canonicalName, m.mine);
  bindMatchClicks(app);
}

function isGkPlayer(p) { return Boolean(p?.is_gk || tmGroup(p) === "Gardiens"); }

function safeDiv(a, b) {
  const numA = Number(a);
  const numB = Number(b);
  if (!Number.isFinite(numA) || !Number.isFinite(numB) || numB <= 0) return 0;
  return numA / numB;
}

const FOOTY_11_ONLY_KEYS = new Set([
  "xg",
  "xg_per_90",
  "shots_per_90",
  "sot_per_90",
  "big_chances_per_90",
  "attempts_inside_box_per_90",
  "headed_attempts_per_90",
  "xg_diff_per_90",
  "key_passes_per_90",
  "fouls_suffered_per_90",
  "fouls_committed_per_90",
  "starts",
  "xg_prevented",
]);

function hasMetricData(p, sc, key) {
  if (!has11Footy && FOOTY_11_ONLY_KEYS.has(key)) return false;
  if (sc && Object.prototype.hasOwnProperty.call(sc, key) && sc[key] != null) return true;
  if (p && Object.prototype.hasOwnProperty.call(p, key) && p[key] != null) return true;
  return [
    "goals", "goals_per_match", "goals_per_90",
    "assists", "assists_per_match", "assists_per_90",
    "matches", "minutes", "yellow_cards", "red_cards", "cards_total",
    "saves", "save_pct", "clean_sheets", "goals_conceded", "ga_per_90", "gk_score",
  ].includes(key);
}

function getMetricValue(p, sc, key) {
  const mins = Number(p.minutes) || 0;
  const matches = Number(p.matches) || 0;
  const goals = Number(p.goals) || 0;
  const assists = Number(p.assists) || 0;
  const yc = Number(p.yellow_cards) || 0;
  const rc = Number(p.red_cards) || 0;
  const saves = Number(p.saves) || 0;
  const cs = Number(p.clean_sheets) || 0;
  const gc = Number(p.goals_conceded) || 0;
  const gkScore = Number(p.gk_score) || 0;
  const savePct = p.save_pct != null && !Number.isNaN(Number(p.save_pct)) ? Number(p.save_pct) : safeDiv(saves, saves + gc) * 100;

  switch (key) {
    case "goals": return goals;
    case "goals_per_match": return p.goals_per_match != null ? Number(p.goals_per_match) : safeDiv(goals, matches);
    case "goals_per_90": return p.goals_per_90 != null ? Number(p.goals_per_90) : safeDiv(goals * 90, mins);
    case "xg": return Number(sc?.xg ?? p.xg ?? 0);
    case "xg_per_90": return Number(sc?.xg_per_90 ?? safeDiv((sc?.xg ?? p.xg ?? 0) * 90, mins));
    case "shots_per_90": return Number(sc?.shots_per_90 ?? safeDiv((sc?.shots ?? p.shots ?? 0) * 90, mins));
    case "sot_per_90": return Number(sc?.sot_per_90 ?? safeDiv((sc?.shots_on_target ?? p.shots_on_target ?? 0) * 90, mins));
    case "big_chances_per_90": return Number(sc?.big_chances_per_90 ?? 0);
    case "attempts_inside_box_per_90": return Number(sc?.attempts_inside_box_per_90 ?? 0);
    case "headed_attempts_per_90": return Number(sc?.headed_attempts_per_90 ?? 0);
    case "xg_diff_per_90": return Number(sc?.xg_diff_per_90 ?? (safeDiv(goals * 90, mins) - Number(sc?.xg_per_90 ?? 0)));

    case "assists": return assists;
    case "assists_per_match": return p.assists_per_match != null ? Number(p.assists_per_match) : safeDiv(assists, matches);
    case "assists_per_90": return p.assists_per_90 != null ? Number(p.assists_per_90) : safeDiv(assists * 90, mins);
    case "key_passes_per_90": return Number(sc?.key_passes_per_90 ?? 0);
    case "fouls_suffered_per_90": return Number(sc?.fouls_suffered_per_90 ?? 0);

    case "matches": return matches;
    case "minutes": return mins;
    case "starts": return Number(sc?.starts ?? p.starts ?? 0);
    case "yellow_cards": return yc;
    case "red_cards": return rc;
    case "cards_total": return yc + rc * 2;
    case "fouls_committed_per_90": return Number(sc?.fouls_committed_per_90 ?? 0);

    case "saves": return saves;
    case "save_pct": return savePct;
    case "clean_sheets": return cs;
    case "goals_conceded": return gc;
    case "ga_per_90": return p.ga_per_90 != null ? Number(p.ga_per_90) : safeDiv(gc * 90, mins);
    case "gk_score": return gkScore;
    case "xg_prevented": return Number(sc?.xg_prevented ?? 0);
    default: return Number(p[key] ?? sc?.[key] ?? 0);
  }
}

const OUTFIELD_CHART_GROUPS = [
  {
    title: "Offensif & Finition",
    metrics: [
      { key: "goals", label: "Buts", fmt: (v) => String(Math.round(v)), desc: "Total de buts inscrits sur la saison." },
      { key: "goals_per_match", label: "Buts / MJ", fmt: (v) => v.toFixed(2), desc: "Moyenne de buts marqués par match joué." },
      { key: "goals_per_90", label: "Buts / 90", fmt: (v) => v.toFixed(2), desc: "Rythme de buts rapporté à 90 minutes." },
      { key: "xg", label: "xG total", fmt: (v) => v.toFixed(2), desc: "Buts attendus cumulés selon la qualité des tirs." },
      { key: "xg_per_90", label: "xG / 90", fmt: (v) => v.toFixed(2), desc: "Qualité d'occasions créées/conclues par 90 min." },
      { key: "shots_per_90", label: "Tirs / 90", fmt: (v) => v.toFixed(2), desc: "Volume de tirs tentés par 90 minutes." },
      { key: "sot_per_90", label: "Cadrés / 90", fmt: (v) => v.toFixed(2), desc: "Tirs cadrés par 90 minutes." },
      { key: "attempts_inside_box_per_90", label: "Tirs surface / 90", fmt: (v) => v.toFixed(2), desc: "Frappes dans la surface par 90 min." },
      { key: "headed_attempts_per_90", label: "Têtes / 90", fmt: (v) => v.toFixed(2), desc: "Tentatives de la tête par 90 min." },
      { key: "xg_diff_per_90", label: "Buts - xG / 90", fmt: (v) => signed(Number(v.toFixed(2))), desc: "Écart de finition par 90 min (positif = surperformance)." },
    ],
  },
  {
    title: "Passes, Création & Impact",
    metrics: [
      { key: "assists", label: "Passes D", fmt: (v) => String(Math.round(v)), desc: "Total de passes décisives." },
      { key: "assists_per_match", label: "PD / MJ", fmt: (v) => v.toFixed(2), desc: "Passes décisives par match joué." },
      { key: "assists_per_90", label: "PD / 90", fmt: (v) => v.toFixed(2), desc: "Passes décisives par 90 minutes." },
      { key: "key_passes_per_90", label: "Passes clés / 90", fmt: (v) => v.toFixed(2), desc: "Passes menant à un tir par 90 min." },
      { key: "fouls_suffered_per_90", label: "Fautes subies / 90", fmt: (v) => v.toFixed(2), desc: "Capacité à fixer et obtenir des fautes par 90 min." },
    ],
  },
  {
    title: "Temps de jeu, Volume & Discipline",
    metrics: [
      { key: "matches", label: "Matchs", fmt: (v) => String(Math.round(v)), desc: "Nombre de matchs disputés." },
      { key: "minutes", label: "Minutes", fmt: (v) => String(Math.round(v)), desc: "Temps de jeu total cumulé." },
      { key: "starts", label: "Titularisations", fmt: (v) => String(Math.round(v)), desc: "Nombre de matchs débutés comme titulaire." },
      { key: "yellow_cards", label: "Cartons jaunes", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons jaunes reçus." },
      { key: "red_cards", label: "Cartons rouges", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons rouges reçus." },
      { key: "cards_total", label: "Indice cartons", fmt: (v) => v.toFixed(1), desc: "Score pondéré (jaune = 1, rouge = 2)." },
      { key: "fouls_committed_per_90", label: "Fautes commises / 90", fmt: (v) => v.toFixed(2), desc: "Engagement / fautes sifflées contre par 90 min." },
    ],
  },
];

const GK_CHART_GROUPS = [
  {
    title: "Gardiennage, Arrêts & Discipline",
    metrics: [
      { key: "saves", label: "Arrêts", fmt: (v) => String(Math.round(v)), desc: "Total d'arrêts effectués." },
      { key: "save_pct", label: "% Arrêts", fmt: (v) => `${v.toFixed(1)}%`, desc: "Pourcentage de tirs cadrés repoussés." },
      { key: "clean_sheets", label: "Clean sheets", fmt: (v) => String(Math.round(v)), desc: "Matchs sans encaisser de but." },
      { key: "goals_conceded", label: "Buts encaissés", fmt: (v) => String(Math.round(v)), desc: "Total de buts encaissés." },
      { key: "ga_per_90", label: "BC / 90", fmt: (v) => v.toFixed(2), desc: "Buts encaissés par 90 minutes." },
      { key: "gk_score", label: "Score GK", fmt: (v) => v.toFixed(1), desc: "Note globale du gardien combinant volume d'arrêts, efficacité (% d'arrêts), clean sheets et maîtrise des buts encaissés." },
    ],
  },
  {
    title: "Temps de jeu & Discipline",
    metrics: [
      { key: "matches", label: "Matchs", fmt: (v) => String(Math.round(v)), desc: "Nombre de matchs disputés." },
      { key: "minutes", label: "Minutes", fmt: (v) => String(Math.round(v)), desc: "Temps de jeu total cumulé." },
      { key: "starts", label: "Titularisations", fmt: (v) => String(Math.round(v)), desc: "Nombre de matchs débutés comme titulaire." },
      { key: "yellow_cards", label: "Cartons jaunes", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons jaunes reçus." },
      { key: "red_cards", label: "Cartons rouges", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons rouges reçus." },
      { key: "cards_total", label: "Indice cartons", fmt: (v) => v.toFixed(1), desc: "Score pondéré (jaune = 1, rouge = 2)." },
    ],
  },
];

const EURO_OUTFIELD_CHART_GROUPS = [
  {
    title: "Offensif & Finition (base)",
    metrics: [
      { key: "goals", label: "Buts", fmt: (v) => String(Math.round(v)), desc: "Total de buts inscrits dans la compétition." },
      { key: "goals_per_match", label: "Buts / MJ", fmt: (v) => v.toFixed(2), desc: "Moyenne de buts marqués par match joué." },
      { key: "goals_per_90", label: "Buts / 90", fmt: (v) => v.toFixed(2), desc: "Rythme de buts rapporté à 90 minutes." },
    ],
  },
  {
    title: "Passes & Création (base)",
    metrics: [
      { key: "assists", label: "Passes D", fmt: (v) => String(Math.round(v)), desc: "Total de passes décisives dans la compétition." },
      { key: "assists_per_match", label: "PD / MJ", fmt: (v) => v.toFixed(2), desc: "Passes décisives par match joué." },
      { key: "assists_per_90", label: "PD / 90", fmt: (v) => v.toFixed(2), desc: "Passes décisives par 90 minutes." },
    ],
  },
  {
    title: "Temps de jeu & Discipline (base)",
    metrics: [
      { key: "matches", label: "Matchs", fmt: (v) => String(Math.round(v)), desc: "Nombre de matchs disputés." },
      { key: "minutes", label: "Minutes", fmt: (v) => String(Math.round(v)), desc: "Temps de jeu total cumulé." },
      { key: "yellow_cards", label: "Cartons jaunes", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons jaunes reçus." },
      { key: "red_cards", label: "Cartons rouges", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons rouges reçus." },
      { key: "cards_total", label: "Indice cartons", fmt: (v) => v.toFixed(1), desc: "Score pondéré (jaune = 1, rouge = 2)." },
    ],
  },
];

const EURO_GK_CHART_GROUPS = [
  {
    title: "Gardiennage (base)",
    metrics: [
      { key: "saves", label: "Arrêts", fmt: (v) => String(Math.round(v)), desc: "Total d'arrêts effectués." },
      { key: "save_pct", label: "% Arrêts", fmt: (v) => `${v.toFixed(1)}%`, desc: "Pourcentage de tirs cadrés repoussés." },
      { key: "clean_sheets", label: "Clean sheets", fmt: (v) => String(Math.round(v)), desc: "Matchs sans encaisser de but." },
      { key: "goals_conceded", label: "Buts encaissés", fmt: (v) => String(Math.round(v)), desc: "Total de buts encaissés." },
      { key: "ga_per_90", label: "BC / 90", fmt: (v) => v.toFixed(2), desc: "Buts encaissés par 90 minutes." },
      { key: "gk_score", label: "Score GK", fmt: (v) => v.toFixed(1), desc: "Indice composite gardien calculé par le pipeline." },
    ],
  },
  {
    title: "Temps de jeu & Discipline (base)",
    metrics: [
      { key: "matches", label: "Matchs", fmt: (v) => String(Math.round(v)), desc: "Nombre de matchs disputés." },
      { key: "minutes", label: "Minutes", fmt: (v) => String(Math.round(v)), desc: "Temps de jeu total cumulé." },
      { key: "yellow_cards", label: "Cartons jaunes", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons jaunes reçus." },
      { key: "red_cards", label: "Cartons rouges", fmt: (v) => String(Math.round(v)), desc: "Volume de cartons rouges reçus." },
      { key: "cards_total", label: "Indice cartons", fmt: (v) => v.toFixed(1), desc: "Score pondéré (jaune = 1, rouge = 2)." },
    ],
  },
];

function averageRankPctClient(values, target) {
  const n = values.length;
  if (n <= 1) return target > 0 ? 50 : 0;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < target) below++;
    else if (v === target) equal++;
  }
  return Math.round(((below + 0.5 * equal) / n) * 100);
}

function buildCategoryPieCard(group, target, pool, scoutingIndex, poolLabel) {
  const targetSc = has11Footy ? findScoutingEntry(scoutingIndex, target) : null;
  const nPool = pool.length || 1;

  const items = group.metrics.map((m) => {
    const available = hasMetricData(target, targetSc, m.key);
    if (!available) {
      return { ...m, available: false, pct: 0, valueText: "—" };
    }
    const raw = getMetricValue(target, targetSc, m.key);
    const vals = pool
      .map((p) => getMetricValue(p, has11Footy ? findScoutingEntry(scoutingIndex, p) : null, m.key))
      .filter((v) => Number.isFinite(v));
    const pctVal = averageRankPctClient(vals, raw);
    return { ...m, available: true, raw, pct: pctVal, valueText: m.fmt(raw) };
  });

  const R = 185, size = 490, c = size / 2, sector = (2 * Math.PI) / items.length;
  const P = (r, a) => [c + Math.cos(a) * r, c + Math.sin(a) * r].map((v) => v.toFixed(1));
  const colorFor = (v, ok) => {
    if (!ok) return "#334155";
    return v >= 90 ? "#10b981" : v >= 80 ? "#22c55e" : v >= 65 ? "#84cc16" : v >= 50 ? "#eab308" : v >= 35 ? "#f97316" : "#ef4444";
  };

  const slices = items.map((it, i) => {
    const start = -Math.PI / 2 + i * sector;
    const end = start + sector;
    const mid = start + sector / 2;
    const r = it.available ? R * Math.max(0.1, it.pct / 100) : R * 0.14;
    const [tx, ty] = P(Math.max(30, r * 0.64), mid);
    const title = it.available
      ? `${it.label} : ${it.valueText} (P${it.pct} · ${poolLabel}, n=${nPool})`
      : `${it.label} : donnée absente dans le dataset`;
    const labelPct = it.available ? String(it.pct) : "—";
    return `<path d="M ${c} ${c} L ${P(r, start)} A ${r} ${r} 0 0 1 ${P(r, end)} Z" fill="${colorFor(it.pct, it.available)}"><title>${esc(title)}</title></path><text x="${tx}" y="${ty}" class="pie-value">${esc(labelPct)}</text>`;
  }).join("");

  const spokes = items.map((_, i) => {
    const [x, y] = P(R, -Math.PI / 2 + i * sector);
    return `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" class="pie-spoke"/>`;
  }).join("");

  const labels = items.map((it, i) => {
    const a = -Math.PI / 2 + (i + 0.5) * sector;
    const [x, y] = P(R + 28, a);
    const turn = (a * 180) / Math.PI + (Math.sin(a) > 0.01 ? -90 : 90);
    return `<text transform="translate(${x} ${y}) rotate(${turn.toFixed(1)})" class="pie-label">${esc(it.label)}</text>`;
  }).join("");

  const defsHtml = `<ul class="metric-defs">${items.map((it) => {
    const badge = it.available ? `(${esc(it.valueText)}, P${it.pct})` : `(non disponible)`;
    return `<li><b>${esc(it.label)}</b> ${badge} — ${esc(it.desc)}</li>`;
  }).join("")}</ul>`;

  return `
    <section class="scout-card">
      <h3>${esc(group.title)} <small>(${esc(poolLabel)}, n=${nPool})</small></h3>
      <svg viewBox="0 0 ${size} ${size}" role="img">${slices}${spokes}<circle cx="${c}" cy="${c}" r="${R}" class="pie-ring"/><circle cx="${c}" cy="${c}" r="7" class="pie-core"/>${labels}</svg>
      ${defsHtml}
    </section>
  `;
}

function buildPositionPool(player, allPlayers = []) {
  const gk = isGkPlayer(player);
  const exactKey = positionKey(player);
  if (exactKey) {
    const exactPool = (allPlayers || []).filter((p) => positionKey(p) === exactKey);
    if (exactPool.length >= 3) {
      return { pool: exactPool, poolLabel: formatPosition(player) };
    }
  }
  const grp = tmGroup(player);
  const groupPool = (allPlayers || []).filter((p) => tmGroup(p) === grp);
  if (groupPool.length) {
    return { pool: groupPool, poolLabel: grp };
  }
  const gkPool = (allPlayers || []).filter((p) => isGkPlayer(p) === gk);
  return { pool: gkPool.length ? gkPool : [player], poolLabel: gk ? "Gardiens" : "Joueurs de champ" };
}

function renderPlayerPercentileCharts(player, allPlayers = [], scoutingIndex = new Map()) {
  const gk = isGkPlayer(player);
  const { pool, poolLabel } = buildPositionPool(player, allPlayers);
  const groups = has11Footy
    ? (gk ? GK_CHART_GROUPS : OUTFIELD_CHART_GROUPS)
    : (gk ? EURO_GK_CHART_GROUPS : EURO_OUTFIELD_CHART_GROUPS);

  const mins = Number(player.minutes) || 0;
  const warningHtml = mins < MIN_MINUTES_RELIABILITY
    ? `<p class="meta warn">Attention : ce joueur totalise ${esc(mins)} minutes (seuil : ${MIN_MINUTES_RELIABILITY} min) ! Certaines de ses statistiques sont donc à prendre avec précaution.</p>`
    : "";

  return `
    <h2>Profil de centiles par catégorie</h2>
    ${warningHtml}
    <div class="scout-grid">
      ${groups.map((grp) => buildCategoryPieCard(grp, player, pool, scoutingIndex, poolLabel)).join("")}
    </div>
  `;
}

async function pageJoueur() {
  const targetName = params.get("p") || "";
  const targetTeam = params.get("c") || "";
  const [rawPlayers, scoutingMap] = await Promise.all([load("players", []), loadScouting()]);
  const scoutingIndex = buildScoutingIndex(scoutingMap);
  const players = scopeLeaguePlayers(rawPlayers);
  const p = players.find((row) => playerDedupeKey(row.player) === playerDedupeKey(targetName) && (!targetTeam || sameClub(row.team, targetTeam))) || players.find((row) => playerDedupeKey(row.player) === playerDedupeKey(targetName));
  if (!p) return (app.innerHTML = `<h1>Joueur introuvable</h1>${empty("Aucun profil trouvé pour ce joueur dans cette compétition.")}`);
  const safeUrl = /^https?:\/\//i.test(p.url || "") ? p.url : "";
  app.innerHTML = `
    <div class="player-head"><div><h1>${esc(p.player)}</h1><p class="meta">${club(p.team)} · ${esc(LEAGUES[league])} · ${esc(formatPosition(p))}</p></div><div class="value-badge">Valeur : <b>${esc(formatMarketValue(p.market_value_eur))}</b></div></div>
    <div class="detail-grid">
      <div class="detail-box"><span>Nationalité</span><b>${esc(p.nationality || "-")}</b></div>
      <div class="detail-box"><span>Âge</span><b>${esc(p.age ?? "-")}</b></div>
      <div class="detail-box"><span>Variation</span><b>${formatChangePct(p.market_value_change_pct)}</b></div>
      <div class="detail-box"><span>Fiche</span><b>${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Transfermarkt</a>` : "-"}</b></div>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><span>Matchs</span><b>${esc(p.matches)}</b></div>
      <div class="kpi"><span>Minutes</span><b>${esc(p.minutes)}</b></div>
      <div class="kpi"><span>Buts</span><b>${esc(p.goals)}</b></div>
      <div class="kpi"><span>Passes D</span><b>${esc(p.assists)}</b></div>
    </div>
    ${renderPlayerPercentileCharts(p, players, scoutingIndex)}
  `;
}

renderHeader();
({ classement: isHome ? pageAccueil : pageClassement, matchs: pageMatchs, joueurs: pageJoueurs, equipe: pageEquipe, joueur: pageJoueur })[PAGE]();
