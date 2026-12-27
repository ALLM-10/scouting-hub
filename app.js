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
const EURO_LEAGUES = new Set(["ucl", "uel", "uecl"]);
const ALL_LEAGUE_IDS = Object.keys(LEAGUES);
const MIN_MINUTES_RELIABILITY = 270;
const PAGE = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const league = LEAGUES[params.get("l")] ? params.get("l") : "ligue1";
const has11Footy = FOOTY_11_LEAGUES.has(league);
const isCombinedMode = params.get("mode") === "combined";
const app = document.querySelector("#app");

const esc = (v) => String(v ?? "-").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const url = (page, extra = {}) => `${page}?${new URLSearchParams({ l: league, ...extra })}`;
const urlFor = (lg, page, extra = {}) => `${page}?${new URLSearchParams({ l: lg, ...extra })}`;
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
  "left winger": "Ailier gauche", "lw": "Ailier gauche", "lf": "Ailier gauche", "left midfield": "Ailier gauche", "lm": "Ailier gauche",
  "right winger": "Ailier droit", "rw": "Ailier droit", "rf": "Ailier droit", "right midfield": "Ailier droit", "rm": "Ailier droit",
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

function formatAge(age) {
  const n = Number(age);
  if (!Number.isFinite(n) || n <= 0) return "-";
  return String(Math.round(n));
}

function getBirthDateRaw(p) {
  return p?.birth_date || p?.date_of_birth || p?.dob || p?.born || p?.birthdate || "";
}

function parseBirthDate(raw) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw || "").trim());
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

// Âge d'un joueur : toujours un entier (années révolues), calculé depuis la date de naissance
function playerAge(p) {
  const dob = parseBirthDate(getBirthDateRaw(p));
  if (dob) {
    const now = new Date();
    let age = now.getUTCFullYear() - dob.getUTCFullYear();
    const beforeBirthday = now.getUTCMonth() < dob.getUTCMonth() || (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
    if (beforeBirthday) age -= 1;
    return age > 0 ? age : null;
  }
  const n = Number(p?.age);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

function formatPlayerAge(p) {
  const a = playerAge(p);
  return a == null ? "-" : String(a);
}

// Âge exact avec décimales : réservé aux moyennes d'âge des clubs
function exactAge(p) {
  const dob = parseBirthDate(getBirthDateRaw(p));
  if (dob) return (Date.now() - dob.getTime()) / 31557600000;
  const n = Number(p?.age);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatAvgAge(players) {
  const ages = players.map(exactAge).filter((a) => a != null);
  return ages.length ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1).replace(".", ",") : "-";
}

const avgAgeLabel = (v) => (v === "-" ? "-" : `${v} ans`);

// Buts + passes décisives : total, par 90 minutes et par match (poids décisif d'un joueur)
function contribution(goals, assists, minutes, matches) {
  const total = (Number(goals) || 0) + (Number(assists) || 0);
  const mins = Number(minutes) || 0;
  const mj = Number(matches) || 0;
  return { total, per90: mins > 0 ? (total * 90) / mins : 0, perMatch: mj > 0 ? total / mj : 0 };
}

// Trois cartes de chiffres : G+PD total, par 90 min, par match. `extra` : détail par compétition (facultatif)
function contribKpis(c, suffix = "", extra = null) {
  const sm = (key) => (extra ? `<small>${extra.map((e) => `${esc(e.label)} : ${esc(e[key])}`).join(" · ")}</small>` : "");
  return `<div class="kpi"><span>Buts + PD${suffix}</span><b>${esc(c.total)}</b>${sm("total")}</div>
    <div class="kpi"><span>G+PD / 90 min${suffix}</span><b>${esc(c.per90.toFixed(2))}</b>${sm("per90")}</div>
    <div class="kpi"><span>G+PD / match${suffix}</span><b>${esc(c.perMatch.toFixed(2))}</b>${sm("perMatch")}</div>`;
}

// Deux noms désignent-ils le même joueur ? "Jon Rowe" = "Jonathan Rowe", "Alisson" = "Alisson Becker",
// mais "Ricardo Araujo" ≠ "Ronald Araujo"
function samePlayerName(a, b) {
  const x = normKey(a);
  const y = normKey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const tx = x.split(" ");
  const ty = y.split(" ");
  const sx = new Set(tx);
  const sy = new Set(ty);
  if ([...sx].every((t) => sy.has(t)) || [...sy].every((t) => sx.has(t))) return true;
  if (tx.length < 2 || ty.length < 2) return false;
  const f1 = tx[0];
  const f2 = ty[0];
  return tx[tx.length - 1] === ty[ty.length - 1] && (f1 === f2 || f1.startsWith(f2) || f2.startsWith(f1));
}

// Retrouve la ligne d'un joueur : même club d'abord, sinon nom complet identique et unique (jamais un homonyme)
function findPlayerRow(players, name, team) {
  const named = players.filter((p) => samePlayerName(p.player, name));
  if (!named.length) return null;
  const exact = named.filter((p) => normKey(p.player) === normKey(name));
  if (team) {
    const sameTeam = named.filter((p) => sameClub(p.team, team));
    if (sameTeam.length) return sameTeam.find((p) => normKey(p.player) === normKey(name)) || sameTeam[0];
    return exact.length === 1 ? exact[0] : null;
  }
  return named.length === 1 ? named[0] : exact[0] || null;
}

function formatBirthDate(raw) {
  if (!raw) return "";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, d] = s.slice(0, 10).split("-");
    const months = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    const mo = months[Number(m) - 1];
    if (mo) return `${Number(d)} ${mo} ${y}`;
  }
  return s;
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

async function loadFrom(lg, type, fallback) {
  try {
    const res = await fetch(`data/public/${type}/${lg}.json?v=${Date.now()}`);
    return res.ok ? await res.json() : fallback;
  } catch {
    return fallback;
  }
}

async function load(type, fallback) {
  return loadFrom(league, type, fallback);
}

async function loadScouting(lg = league) {
  if (!FOOTY_11_LEAGUES.has(lg)) return {};
  return loadFrom(lg, "scouting", {});
}

function buildScoutingIndex(rawMap, lg = league) {
  const idx = new Map();
  if (!FOOTY_11_LEAGUES.has(lg) || !rawMap || typeof rawMap !== "object") return idx;
  const shortKeys = new Map();
  for (const [k, entry] of Object.entries(rawMap)) {
    if (!entry || typeof entry !== "object") continue;
    const nk = normKey(entry.player || k);
    const dk = playerDedupeKey(entry.player || k);
    if (nk && !idx.has(nk)) idx.set(nk, entry);
    if (dk) shortKeys.set(dk, [...(shortKeys.get(dk) || []), entry]);
  }
  // La clé courte (nom + initiale) n'est gardée que si elle désigne un seul joueur
  for (const [dk, list] of shortKeys) {
    if (list.length === 1 && !idx.has(dk)) idx.set(dk, list[0]);
  }
  return idx;
}

function findScoutingEntry(scoutingIndex, player, lg = league) {
  if (!FOOTY_11_LEAGUES.has(lg) || !scoutingIndex || !player) return null;
  const byKey = (k) => (scoutingIndex instanceof Map ? scoutingIndex.get(k) : scoutingIndex[k]) || null;
  const exact = byKey(normKey(player.player));
  if (exact) return exact;
  const short = byKey(playerDedupeKey(player.player));
  return short && samePlayerName(short.player, player.player) ? short : null;
}

function scopeLeaguePlayers(players, lg = league) {
  if (!Array.isArray(players)) return [];
  const scoped = players.filter((row) => !row.league || row.league === lg);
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

let GLOBAL_SEARCH_PROMISE = null;
async function loadGlobalSearchIndex() {
  if (GLOBAL_SEARCH_PROMISE) return GLOBAL_SEARCH_PROMISE;
  GLOBAL_SEARCH_PROMISE = (async () => {
    const clubsMap = new Map();
    const playersMap = new Map();
    await Promise.all(
      ALL_LEAGUE_IDS.map(async (lg) => {
        const [standings, rawPlayers] = await Promise.all([
          loadFrom(lg, "standings", []),
          loadFrom(lg, "players", []),
        ]);
        for (const s of standings || []) {
          const ck = clubKey(s.team);
          if (!ck) continue;
          if (!clubsMap.has(ck)) clubsMap.set(ck, { type: "club", name: s.team, leagues: new Set(), primaryLeague: lg });
          const item = clubsMap.get(ck);
          item.leagues.add(lg);
          if (FOOTY_11_LEAGUES.has(lg)) item.primaryLeague = lg;
        }
        const players = scopeLeaguePlayers(rawPlayers, lg);
        for (const p of players || []) {
          const pk = playerDedupeKey(p.player);
          if (!pk) continue;
          const ck = clubKey(p.team);
          const id = `${pk}::${ck}`;
          if (!playersMap.has(id)) {
            playersMap.set(id, { type: "player", name: p.player, team: p.team, leagues: new Set(), primaryLeague: lg });
          }
          const item = playersMap.get(id);
          item.leagues.add(lg);
          if (FOOTY_11_LEAGUES.has(lg)) item.primaryLeague = lg;
        }
      })
    );
    return {
      clubs: [...clubsMap.values()],
      players: [...playersMap.values()],
    };
  })();
  return GLOBAL_SEARCH_PROMISE;
}

function mountGlobalSearch(container) {
  const input = container.querySelector("#global-search-input");
  const resultsEl = container.querySelector("#global-search-results");
  if (!input || !resultsEl) return;

  const renderResults = async () => {
    const q = normKey(input.value);
    if (q.length < 2) {
      resultsEl.innerHTML = "";
      resultsEl.hidden = true;
      return;
    }
    resultsEl.hidden = false;
    resultsEl.innerHTML = `<div class="search-loading">Recherche…</div>`;
    const idx = await loadGlobalSearchIndex();
    const clubHits = idx.clubs.filter((c) => normKey(c.name).includes(q)).slice(0, 6);
    const playerHits = idx.players.filter((p) => normKey(p.name).includes(q) || normKey(p.team).includes(q)).slice(0, 8);
    if (!clubHits.length && !playerHits.length) {
      resultsEl.innerHTML = `<div class="search-empty">Aucun résultat pour « ${esc(input.value)} ».</div>`;
      return;
    }
    const formatLgs = (set) => [...set].map((lg) => LEAGUES[lg]).join(" · ");
    const clubHtml = clubHits.length
      ? `<div class="search-group">Clubs</div>${clubHits
          .map((c) => `<a class="search-item" href="${esc(urlFor(c.primaryLeague, "equipe.html", { c: c.name, mode: "combined" }))}"><b>${esc(c.name)}</b><span>${esc(formatLgs(c.leagues))}</span></a>`)
          .join("")}`
      : "";
    const playerHtml = playerHits.length
      ? `<div class="search-group">Joueurs</div>${playerHits
          .map((p) => `<a class="search-item" href="${esc(urlFor(p.primaryLeague, "joueur.html", { p: p.name, c: p.team, mode: "combined" }))}"><b>${esc(p.name)}</b><span>${esc(p.team)} · ${esc(formatLgs(p.leagues))}</span></a>`)
          .join("")}`
      : "";
    resultsEl.innerHTML = clubHtml + playerHtml;
  };

  let timer = null;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(renderResults, 120);
  });
  input.addEventListener("focus", () => {
    loadGlobalSearchIndex();
    if (normKey(input.value).length >= 2) renderResults();
  });
  document.addEventListener("click", (e) => {
    if (!container.contains(e.target)) resultsEl.hidden = true;
  });
}

function renderHeader() {
  const nav = [
    ["index.html", "classement", "Classement"],
    ["matchs.html", "matchs", "Matchs"],
    ["joueurs.html", "joueurs", "Classements joueurs"],
    ["comparer.html", "comparer", "Comparer"],
  ];
  const target = ["equipe", "joueur"].includes(PAGE) ? "index.html" : location.pathname.split("/").pop() || "index.html";
  document.querySelector("#top").innerHTML = `
    <div class="bar">
      <a class="brand" href="index.html">ScouTim<small>2026/27</small></a>
      <div class="global-search">
        <input id="global-search-input" type="search" placeholder="Rechercher un club ou un joueur…" aria-label="Rechercher un club ou un joueur" autocomplete="off">
        <div id="global-search-results" class="search-results" hidden></div>
      </div>
      <div class="leagues">${Object.entries(LEAGUES).map(([id, label]) => `<a href="${target}?l=${id}" class="${!isHome && id === league ? "on" : ""}">${label}</a>`).join("")}</div>
    </div>
    ${isHome ? "" : `<nav>${nav.map(([href, id, label]) => `<a href="${url(href)}" class="${PAGE === id ? "on" : ""}">${label}</a>`).join("")}</nav>`}`;
  mountGlobalSearch(document.querySelector(".global-search"));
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
const matchKey = (m) => (m.id ? String(m.id) : `${m._league || league}|${m.date || ""}|${clubKey(m.home_team)}|${clubKey(m.away_team)}`);
const matchById = (id) => CURRENT_MATCHES.find((m) => matchKey(m) === String(id));

function matchList(matches, { showMatchday = false, showComp = false } = {}) {
  if (!matches.length) return empty("Aucun match trouvé.");
  return `<ul class="matches">${matches
    .map((m) => {
      const id = esc(matchKey(m));
      const md = showMatchday && m.matchday != null ? ` <small>J${esc(m.matchday)}</small>` : "";
      const comp = showComp && m._leagueLabel ? ` <small class="comp-tag">${esc(m._leagueLabel)}</small>` : "";
      return `<li class="match-item" data-match-id="${id}">
        <time>${esc(m.date)}${md}${comp}</time>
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
  const compTitle = m._leagueLabel || LEAGUES[league];
  const overlay = document.createElement("div");
  overlay.className = "match-detail-overlay";
  overlay.innerHTML = `
    <div class="match-detail-panel" role="dialog" aria-modal="true">
      <header class="match-detail-head">
        <div>
          <small>${esc(compTitle)}${m.matchday ? ` · Journée ${esc(m.matchday)}` : ""} · ${esc(m.date || "")}</small>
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
    goal_contrib: ["Buts + PD (total)", [...who(), num("MJ", "matches"), strong("G+PD", "goal_contrib"), num("Buts", "goals"), num("PD", "assists")]],
    goal_contrib_per_90: ["Buts + PD / 90 min (≥ 270')", [...who(), strong("G+PD/90", "goal_contrib_per_90"), num("G+PD/MJ", "goal_contrib_per_match"), num("G+PD", "goal_contrib"), min]],
    goal_contrib_per_match: ["Buts + PD / match (≥ 270')", [...who(), strong("G+PD/MJ", "goal_contrib_per_match"), num("G+PD/90", "goal_contrib_per_90"), num("G+PD", "goal_contrib"), num("MJ", "matches")]],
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
  // Buts + PD : calculés ici. Par 90 min et par match, seuls les joueurs ayant assez joué sont classés
  const withContrib = players.map((p) => {
    const c = contribution(p.goals, p.assists, p.minutes, p.matches);
    return { ...p, goal_contrib: c.total, goal_contrib_per_90: Number(c.per90.toFixed(2)), goal_contrib_per_match: Number(c.perMatch.toFixed(2)) };
  }).filter((p) => p.goal_contrib > 0);
  const reliableContrib = withContrib.filter((p) => Number(p.minutes) >= MIN_MINUTES_RELIABILITY);
  boardsData.goal_contrib = [...withContrib].sort((a, b) => b.goal_contrib - a.goal_contrib || b.goal_contrib_per_90 - a.goal_contrib_per_90);
  boardsData.goal_contrib_per_90 = [...reliableContrib].sort((a, b) => b.goal_contrib_per_90 - a.goal_contrib_per_90 || b.goal_contrib - a.goal_contrib);
  boardsData.goal_contrib_per_match = [...reliableContrib].sort((a, b) => b.goal_contrib_per_match - a.goal_contrib_per_match || b.goal_contrib - a.goal_contrib);

  const flat = Object.assign({}, ...Object.values(BOARDS));
  const initialKey = flat[params.get("t")] ? params.get("t") : "top_scorers";
  let currentKey = initialKey;
  let minMinutes = Math.max(0, Number(params.get("min")) || 0);

  app.innerHTML = `
    <h1>Joueurs ${LEAGUES[league]}</h1>
    <div class="split">
      <aside>${Object.entries(BOARDS).map(([group, list]) => `<div><h2>${group}</h2>${Object.entries(list).map(([k, [label]]) => `<button data-k="${k}">${label}</button>`).join("")}</div>`).join("")}</aside>
      <section>
        <div class="days minutes-filter">
          <span>Min. minutes :</span>
          ${[0, 270, 450, 900].map((m) => `<button type="button" data-min="${m}">${m === 0 ? "Tous" : `${m}'`}</button>`).join("")}
          <input id="min-minutes-input" type="number" min="0" step="30" value="${esc(minMinutes)}" aria-label="Minutes minimum" style="width:6.5rem">
        </div>
        <div id="board"></div>
      </section>
    </div>
  `;

  const syncControls = () => {
    app.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === currentKey));
    app.querySelectorAll("[data-min]").forEach((b) => b.classList.toggle("on", Number(b.dataset.min) === minMinutes));
    const input = app.querySelector("#min-minutes-input");
    if (input && Number(input.value) !== minMinutes) input.value = String(minMinutes);
  };

  const show = (key = currentKey) => {
    currentKey = key;
    syncControls();
    const rawRows = Array.isArray(boardsData[currentKey]) ? boardsData[currentKey] : [];
    const filtered = rawRows
      .filter((r) => r.minutes == null || Number(r.minutes) >= minMinutes)
      .slice(0, 30)
      .map((r, i) => ({ ...r, rank: i + 1 }));

    app.querySelector("#board").innerHTML = table(flat[currentKey][1], filtered);
    history.replaceState(null, "", url("joueurs.html", { t: currentKey, ...(minMinutes > 0 ? { min: minMinutes } : {}) }));
  };

  app.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => show(b.dataset.k)));
  app.querySelectorAll("[data-min]").forEach((b) => {
    b.onclick = () => {
      minMinutes = Math.max(0, Number(b.dataset.min) || 0);
      show(currentKey);
    };
  });
  app.querySelector("#min-minutes-input")?.addEventListener("input", (e) => {
    minMinutes = Math.max(0, Number(e.target.value) || 0);
    show(currentKey);
  });

  show(currentKey);
}


const TM_GROUPS = ["Gardiens", "Défenseurs", "Milieux", "Attaquants", "Poste non précisé"];
function tmGroup(p) {
  const label = normKey(formatPosition(p));
  if (label.includes("gardien") || label.includes("keeper") || label === "gk") return "Gardiens";
  if (label.includes("defenseur") || label.includes("lateral") || label.includes("back") || label.includes("cb")) return "Défenseurs";
  if (label.includes("ailier") || label.includes("avant centre") || label.includes("attaquant") || label.includes("forward") || label.includes("wing")) return "Attaquants";
  if (label.includes("milieu") || label.includes("midfield")) return "Milieux";
  if (TM_GROUPS.includes(p.position_group) && p.position_group !== "Poste non précisé") return p.position_group;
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
    if (!samePlayerName(cur.player, p.player)) {
      map.set(`${k}|${normKey(p.player)}`, { ...p });
      continue;
    }
    for (const s of ["matches", "minutes", "goals", "assists", "yellow_cards", "red_cards", "saves", "clean_sheets"]) {
      cur[s] = Math.max(Number(cur[s] || 0), Number(p[s] || 0));
    }
    for (const f of ["market_value_eur", "foot", "age", "height_cm", "nationality", "position_group", "position", "url", "birth_date", "date_of_birth", "dob", "born"]) {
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
    ["Âge", (p) => esc(formatPlayerAge(p))],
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
  let totalPts = 0, totalGf = 0, totalGa = 0;
  finished.forEach((m) => {
    const isHome = sameClub(m.home_team, team);
    const gf = Number(isHome ? m.home_goals : m.away_goals);
    const ga = Number(isHome ? m.away_goals : m.home_goals);
    totalGf += gf;
    totalGa += ga;
    if (ga === 0) csCount++;
    const pts = gf > ga ? 3 : gf === ga ? 1 : 0;
    totalPts += pts;
    if (isHome) { homePlayed++; homePts += pts; if (gf > ga) homeW++; }
    else { awayPlayed++; awayPts += pts; if (gf > ga) awayW++; }
  });

  const totalValue = squad.reduce((acc, p) => acc + (Number(p.market_value_eur) || 0), 0);
  // Moyenne d'âge avec une décimale (seul endroit du site où l'âge n'est pas un entier)
  const avgAge = formatAvgAge(squad);
  const played = standing?.played ?? finished.length;
  const ptsUsed = standing?.points ?? totalPts;
  const gfUsed = standing?.gf ?? totalGf;
  const gaUsed = standing?.ga ?? totalGa;
  const denom = played > 0 ? played : 1;
  return {
    mine, totalValue, avgAge, csCount,
    played, totalPts: ptsUsed, totalGf: gfUsed, totalGa: gaUsed,
    homePts, homeW, homePlayed,
    awayPts, awayW, awayPlayed,
    ppg: (ptsUsed / denom).toFixed(2),
    gfPerMatch: (gfUsed / denom).toFixed(2),
    gaPerMatch: (gaUsed / denom).toFixed(2),
    homeSummary: `${homePts} pts (${homeW}V / ${homePlayed} MJ)`,
    awaySummary: `${awayPts} pts (${awayW}V / ${awayPlayed} MJ)`,
  };
}

function mountTeamMatchesHistory(container, teamName, allMatches, { showComp = false } = {}) {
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
          const hay = normKey(`${opp} ${m.date || ""} ${m.matchday || ""} ${m._leagueLabel || ""}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmpDate = String(a.date || "").localeCompare(String(b.date || "")) || (Number(a.matchday) || 0) - (Number(b.matchday) || 0);
        return sortMode === "desc" ? -cmpDate : cmpDate;
      });

    const listEl = container.querySelector("#team-all-matches-list");
    listEl.innerHTML = matchList(filtered, { showMatchday: true, showComp });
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

function standingBannerLine(lgId, s) {
  if (!s) return `<p class="meta">${esc(LEAGUES[lgId])}</p>`;
  return `<p class="meta">${esc(LEAGUES[lgId])} · ${esc(s.rank)}<sup>e</sup> · ${esc(s.points)} pts en ${esc(s.played)} MJ · DB ${signed(s.gd)} · Forme : ${(s.form || []).join(" ")}</p>`;
}

async function fetchClubAllCompetitions(teamName) {
  const entries = [];
  await Promise.all(
    ALL_LEAGUE_IDS.map(async (lg) => {
      const [standings, matches, rawPlayers] = await Promise.all([
        loadFrom(lg, "standings", []),
        loadFrom(lg, "matches", []),
        loadFrom(lg, "players", []),
      ]);
      const s = standings.find((r) => sameClub(r.team, teamName)) || null;
      const mine = matches
        .filter((m) => sameClub(m.home_team, teamName) || sameClub(m.away_team, teamName))
        .map((m) => ({ ...m, _league: lg, _leagueLabel: LEAGUES[lg] }));
      const players = scopeLeaguePlayers(rawPlayers, lg).filter((p) => sameClub(p.team, teamName));
      if (s || mine.length || players.length) {
        entries.push({ league: lg, label: LEAGUES[lg], isEuro: EURO_LEAGUES.has(lg), standing: s, matches: mine, players });
      }
    })
  );
  entries.sort((a, b) => (a.isEuro === b.isEuro ? 0 : a.isEuro ? 1 : -1));
  return entries;
}

async function pageEquipe() {
  const team = params.get("c");
  if (isCombinedMode && team) {
    const comps = await fetchClubAllCompetitions(team);
    if (comps.length >= 2) {
      const canonicalName = comps[0].standing?.team || team;
      const allMatches = comps.flatMap((c) => c.matches);
      const allPlayersRaw = comps.flatMap((c) => c.players);
      const totalSquad = dedupeSquadClient(allPlayersRaw).sort((a, b) => (b.market_value_eur || 0) - (a.market_value_eur || 0) || b.minutes - a.minutes);
      const dom = comps.find((c) => !c.isEuro) || comps[0];
      const euro = comps.find((c) => c.isEuro) || comps[1];
      const domM = computeTeamMetrics(canonicalName, dom.standing, dom.matches, dom.players);
      const euroM = computeTeamMetrics(canonicalName, euro.standing, euro.matches, euro.players);
      const totM = computeTeamMetrics(canonicalName, null, allMatches, totalSquad);

      CURRENT_MATCHES = allMatches;
      document.title = `${canonicalName} — Profil combiné — ScouTim`;
      app.innerHTML = `
        <h1>${esc(canonicalName)}</h1>
        ${comps.map((c) => standingBannerLine(c.league, c.standing)).join("")}
        <div class="kpi-grid">
          <div class="kpi"><span>Valeur effectif (TM)</span><b>${esc(formatMarketValue(totM.totalValue))}</b></div>
          <div class="kpi"><span>Âge moyen</span><b>${esc(avgAgeLabel(totM.avgAge))}</b></div>
          <div class="kpi"><span>Buts marqués (total)</span><b>${esc(totM.totalGf)}</b><small>${esc(dom.label)} : ${esc(domM.totalGf)} · ${esc(euro.label)} : ${esc(euroM.totalGf)} · encaissés : ${esc(totM.totalGa)}</small></div>
          <div class="kpi"><span>Pts / match (total)</span><b>${esc(totM.ppg)}</b><small>${esc(dom.label)} : ${esc(domM.ppg)} · ${esc(euro.label)} : ${esc(euroM.ppg)}</small></div>
          <div class="kpi"><span>Buts / match (total)</span><b>${esc(totM.gfPerMatch)}</b><small>${esc(dom.label)} : ${esc(domM.gfPerMatch)} · ${esc(euro.label)} : ${esc(euroM.gfPerMatch)}</small></div>
          <div class="kpi"><span>Encaissés / match (total)</span><b>${esc(totM.gaPerMatch)}</b><small>${esc(dom.label)} : ${esc(domM.gaPerMatch)} · ${esc(euro.label)} : ${esc(euroM.gaPerMatch)}</small></div>
          <div class="kpi"><span>Clean sheets</span><b>${esc(totM.csCount)}</b><small>${esc(dom.label)} : ${esc(domM.csCount)} · ${esc(euro.label)} : ${esc(euroM.csCount)}</small></div>
          <div class="kpi"><span>Domicile (total)</span><b>${esc(totM.homeSummary)}</b><small>${esc(dom.label)} : ${esc(domM.homeSummary)} · ${esc(euro.label)} : ${esc(euroM.homeSummary)}</small></div>
          <div class="kpi"><span>Extérieur (total)</span><b>${esc(totM.awaySummary)}</b><small>${esc(dom.label)} : ${esc(domM.awaySummary)} · ${esc(euro.label)} : ${esc(euroM.awaySummary)}</small></div>
        </div>
        <h2>Tous les matchs cumulés (${allMatches.length})</h2>
        <div id="team-all-matches"></div>
        <h2>Effectif total (${totalSquad.length} joueurs)</h2>${squadByPosition(totalSquad)}
      `;
      mountTeamMatchesHistory(app.querySelector("#team-all-matches"), canonicalName, allMatches, { showComp: true });
      bindMatchClicks(app);
      return;
    }
  }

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
    ${standingBannerLine(league, s)}
    <div class="kpi-grid">
      <div class="kpi"><span>Valeur effectif (TM)</span><b>${esc(formatMarketValue(m.totalValue))}</b></div>
      <div class="kpi"><span>Âge moyen</span><b>${esc(avgAgeLabel(m.avgAge))}</b></div>
      <div class="kpi"><span>Buts marqués</span><b>${esc(m.totalGf)}</b><small>encaissés : ${esc(m.totalGa)}</small></div>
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

function hasMetricData(p, sc, key, lg = league) {
  if (!FOOTY_11_LEAGUES.has(lg) && FOOTY_11_ONLY_KEYS.has(key)) return false;
  if (sc && Object.prototype.hasOwnProperty.call(sc, key) && sc[key] != null) return true;
  if (p && Object.prototype.hasOwnProperty.call(p, key) && p[key] != null) return true;
  return [
    "goals", "goals_per_match", "goals_per_90",
    "assists", "assists_per_match", "assists_per_90",
    "goal_contrib", "goal_contrib_per_match", "goal_contrib_per_90",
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

    case "goal_contrib": return goals + assists;
    case "goal_contrib_per_90": return safeDiv((goals + assists) * 90, mins);
    case "goal_contrib_per_match": return safeDiv(goals + assists, matches);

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
    title: "Impact décisif (buts + PD)",
    metrics: [
      { key: "goal_contrib", label: "Buts + PD", fmt: (v) => String(Math.round(v)), desc: "Total de buts marqués et de passes décisives." },
      { key: "goal_contrib_per_match", label: "G+PD / MJ", fmt: (v) => v.toFixed(2), desc: "Buts + passes décisives par match joué : poids décisif à chaque match." },
      { key: "goal_contrib_per_90", label: "G+PD / 90", fmt: (v) => v.toFixed(2), desc: "Buts + passes décisives par 90 minutes : poids décisif à temps de jeu égal." },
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
    title: "Impact décisif (base)",
    metrics: [
      { key: "goal_contrib", label: "Buts + PD", fmt: (v) => String(Math.round(v)), desc: "Total de buts marqués et de passes décisives." },
      { key: "goal_contrib_per_match", label: "G+PD / MJ", fmt: (v) => v.toFixed(2), desc: "Buts + passes décisives par match joué : poids décisif à chaque match." },
      { key: "goal_contrib_per_90", label: "G+PD / 90", fmt: (v) => v.toFixed(2), desc: "Buts + passes décisives par 90 minutes : poids décisif à temps de jeu égal." },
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
      { key: "gk_score", label: "Score GK", fmt: (v) => v.toFixed(1), desc: "Note globale du gardien combinant volume d'arrêts, efficacité (% d'arrêts), clean sheets et maîtrise des buts encaissés." },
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

function buildCategoryPieCard(group, target, pool, scoutingIndex, poolLabel, lg = league) {
  const targetSc = FOOTY_11_LEAGUES.has(lg) ? findScoutingEntry(scoutingIndex, target, lg) : null;
  const nPool = pool.length || 1;

  const items = group.metrics.map((m) => {
    const available = hasMetricData(target, targetSc, m.key, lg);
    if (!available) {
      return { ...m, available: false, pct: 0, valueText: "—" };
    }
    const raw = getMetricValue(target, targetSc, m.key);
    const pctVal = percentileOf(target, pool, scoutingIndex, m.key, lg);
    return { ...m, available: true, raw, pct: pctVal, valueText: m.fmt(raw) };
  });

  const R = 165;
  const size = 540;
  const c = size / 2;
  const sector = (2 * Math.PI) / items.length;
  const P = (r, a) => [c + Math.cos(a) * r, c + Math.sin(a) * r];
  const fmtPt = (r, a) => P(r, a).map((v) => v.toFixed(1)).join(" ");

  const colorFor = (v, ok) => {
    if (!ok) return "#334155";
    return v >= 90 ? "#10b981" : v >= 80 ? "#22c55e" : v >= 65 ? "#84cc16" : v >= 50 ? "#eab308" : v >= 35 ? "#f97316" : "#ef4444";
  };

  const slices = items.map((it, i) => {
    const start = -Math.PI / 2 + i * sector;
    const end = start + sector;
    const mid = start + sector / 2;
    const r = it.available ? R * Math.max(0.14, it.pct / 100) : R * 0.14;
    const largeArc = sector > Math.PI ? 1 : 0;
    const [tx, ty] = P(Math.max(34, r * 0.65), mid);
    const title = it.available
      ? `${it.label} : ${it.valueText} (P${it.pct} · ${poolLabel}, n=${nPool})`
      : `${it.label} : donnée absente dans le dataset`;
    const labelPct = it.available ? String(it.pct) : "—";
    return [
      `<path d="M ${c} ${c} L ${fmtPt(r, start)} A ${r} ${r} 0 ${largeArc} 1 ${fmtPt(r, end)} Z" fill="${colorFor(it.pct, it.available)}"><title>${esc(title)}</title></path>`,
      `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" class="pie-value">${esc(labelPct)}</text>`,
    ].join("");
  }).join("");

  const spokes = items.map((_, i) => {
    const [x, y] = P(R, -Math.PI / 2 + i * sector);
    return `<line x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="pie-spoke"/>`;
  }).join("");

  const labels = items.map((it, i) => {
    const a = -Math.PI / 2 + (i + 0.5) * sector;
    const [x, y] = P(R + 24, a);
    const cos = Math.cos(a);
    const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" class="pie-label">${esc(it.label)}</text>`;
  }).join("");

  const defsHtml = `<ul class="metric-defs">${items.map((it) => {
    const badge = it.available ? `(${esc(it.valueText)}, P${it.pct})` : `(non disponible)`;
    return `<li><b>${esc(it.label)}</b> ${badge} — ${esc(it.desc)}</li>`;
  }).join("")}</ul>`;

  return `
    <section class="scout-card">
      <div class="scout-card-head" style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;margin-bottom:0.5rem;">
        <h3 style="margin:0;">${esc(group.title)} <small>(${esc(poolLabel)}, n=${nPool})</small></h3>
        <button type="button" class="btn-export-png" data-export-png>Export PNG</button>
      </div>
      <svg viewBox="0 0 ${size} ${size}" style="width:100%;max-width:540px;height:auto;display:block;margin:0 auto;overflow:visible;" role="img">${slices}${spokes}<circle cx="${c}" cy="${c}" r="${R}" class="pie-ring"/><circle cx="${c}" cy="${c}" r="7" class="pie-core"/>${labels}</svg>
      ${defsHtml}
    </section>
  `;
}



const ROLE_LABELS = { GK: "Gardiens", DC: "Défenseurs centraux", LAT: "Latéraux", MIL: "Milieux", AIL: "Ailiers", ATT: "Attaquants" };
// Statistiques où une valeur basse est meilleure : leur centile est inversé
const LOWER_IS_BETTER = new Set(["ga_per_90", "goals_conceded", "fouls_committed_per_90", "cards_total"]);

function roleKey(p) {
  if (isGkPlayer(p)) return "GK";
  const label = formatPosition(p);
  if (label.startsWith("Latéral")) return "LAT";
  if (label.startsWith("Ailier")) return "AIL";
  return { "Défenseurs": "DC", "Milieux": "MIL", "Attaquants": "ATT" }[tmGroup(p)] || "";
}

// Seuls les joueurs ayant assez joué servent de référence (repli sur tout le groupe si trop peu)
function reliablePool(all) {
  const reliable = all.filter((p) => Number(p.minutes) >= MIN_MINUTES_RELIABILITY);
  return reliable.length >= 5 ? reliable : all;
}

// Centile d'une statistique : rang du joueur dans la référence, inversé si une valeur basse est meilleure
function percentileOf(target, pool, scoutingIndex, key, lg = league) {
  const scOf = (p) => (FOOTY_11_LEAGUES.has(lg) ? findScoutingEntry(scoutingIndex, p, lg) : null);
  const raw = getMetricValue(target, scOf(target), key);
  const vals = pool.map((p) => getMetricValue(p, scOf(p), key)).filter((v) => Number.isFinite(v));
  const pct = averageRankPctClient(vals, raw);
  return LOWER_IS_BETTER.has(key) ? 100 - pct : pct;
}

function buildPositionPool(player, allPlayers = []) {
  const key = roleKey(player);
  const all = (allPlayers || []).filter((p) => roleKey(p) === key);
  const pool = reliablePool(all.length ? all : [player]);
  return { pool, poolLabel: ROLE_LABELS[key] || "Joueurs de champ" };
}

function renderPlayerPercentileCharts(player, allPlayers = [], scoutingIndex = new Map(), lg = league, headingText = "Profil de centiles par catégorie") {
  const gk = isGkPlayer(player);
  const { pool, poolLabel } = buildPositionPool(player, allPlayers);
  const lgHas11 = FOOTY_11_LEAGUES.has(lg);
  const groups = lgHas11
    ? (gk ? GK_CHART_GROUPS : OUTFIELD_CHART_GROUPS)
    : (gk ? EURO_GK_CHART_GROUPS : EURO_OUTFIELD_CHART_GROUPS);

  const mins = Number(player.minutes) || 0;
  const warningHtml = mins < MIN_MINUTES_RELIABILITY
    ? `<p class="meta warn">Attention : ce joueur totalise ${esc(mins)} minutes (seuil : ${MIN_MINUTES_RELIABILITY} min) ! Certaines de ses statistiques sont donc à prendre avec précaution.</p>`
    : "";

  return `
    <h2>${esc(headingText)}</h2>
    ${warningHtml}
    <div class="scout-grid">
      ${groups.map((grp) => buildCategoryPieCard(grp, player, pool, scoutingIndex, poolLabel, lg)).join("")}
    </div>
  `;
}

async function fetchPlayerAllCompetitions(targetName, targetTeam) {
  const entries = [];
  await Promise.all(
    ALL_LEAGUE_IDS.map(async (lg) => {
      const [rawPlayers, scoutingMap] = await Promise.all([
        loadFrom(lg, "players", []),
        loadScouting(lg),
      ]);
      const players = scopeLeaguePlayers(rawPlayers, lg);
      const p = findPlayerRow(players, targetName, targetTeam);
      if (p) {
        entries.push({
          league: lg,
          label: LEAGUES[lg],
          isEuro: EURO_LEAGUES.has(lg),
          player: p,
          allPlayers: players,
          scoutingIndex: buildScoutingIndex(scoutingMap, lg),
        });
      }
    })
  );
  entries.sort((a, b) => (a.isEuro === b.isEuro ? 0 : a.isEuro ? 1 : -1));
  return entries;
}

function renderAgeDetailBox(p) {
  const dob = formatBirthDate(getBirthDateRaw(p));
  const age = formatPlayerAge(p);
  return `<div class="detail-box"><span>Âge</span><b>${esc(age)}${age !== "-" ? " ans" : ""}</b>${dob ? `<small>${esc(dob)}</small>` : ""}</div>`;
}

function renderFootBox(p) {
  return `<div class="detail-box"><span>Pied fort</span><b>${esc(p.foot || "-")}</b></div>`;
}

async function exportSvgAsPng(svgEl, filename = "graphique.png", bgColor = "#0f172a") {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true);
  const viewBox = svgEl.getAttribute("viewBox")?.split(/\s+/).map(Number);
  const width = viewBox?.length === 4 ? viewBox[2] : (svgEl.clientWidth || 560);
  const height = viewBox?.length === 4 ? viewBox[3] : (svgEl.clientHeight || 560);

  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  // Styles de base pour que le rendu PNG reste lisible hors CSS externe
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `
    text { font-family: system-ui, -apple-system, sans-serif; fill: #e2e8f0; }
    .pie-value { font-size: 13px; font-weight: 700; fill: #0f172a; text-anchor: middle; dominant-baseline: central; }
    .pie-label { font-size: 12px; fill: #cbd5e1; text-anchor: middle; }
    .pie-spoke { stroke: rgba(148,163,184,0.35); stroke-width: 1; }
    .pie-ring { fill: none; stroke: rgba(148,163,184,0.45); stroke-width: 1.5; }
    .pie-core { fill: #0f172a; stroke: #e2e8f0; stroke-width: 1.5; }
    .radar .ring { fill: none; stroke: rgba(148,163,184,0.35); stroke-width: 1.2; }
    .radar line { stroke: rgba(148,163,184,0.28); stroke-width: 1; }
    .radar text { font-size: 12px; fill: #e2e8f0; text-anchor: middle; dominant-baseline: central; }
    .radar polygon { fill-opacity: 0.18; stroke-width: 2; }
  `;
  clone.prepend(style);

  const svgStr = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const urlObj = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = urlObj;
    });

    const scale = 2; // Retina / net
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = filename;
    a.click();
  } finally {
    URL.revokeObjectURL(urlObj);
  }
}


async function pageJoueur() {
  const targetName = params.get("p") || "";
  const targetTeam = params.get("c") || "";

  const bindExports = (playerLabel) => {
    const slug = normKey(playerLabel || targetName || "joueur").replace(/\s+/g, "-") || "joueur";
    app.querySelectorAll("[data-export-png]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".scout-card");
        const svg = card?.querySelector("svg");
        const title = normKey(card?.querySelector("h3")?.textContent || "profil").replace(/\s+/g, "-") || "profil";
        exportSvgAsPng(svg, `scoutim-${slug}-${title}.png`);
      });
    });
  };

  if (isCombinedMode && targetName) {
    const comps = await fetchPlayerAllCompetitions(targetName, targetTeam);
    if (comps.length >= 2) {
      const dom = comps.find((c) => !c.isEuro) || comps[0];
      const euro = comps.find((c) => c.isEuro) || comps[1];
      const p = dom.player;
      const safeUrl = /^https?:\/\//i.test(p.url || "") ? p.url : "";
      const totMatches = (Number(dom.player.matches) || 0) + (Number(euro.player.matches) || 0);
      const totMins = (Number(dom.player.minutes) || 0) + (Number(euro.player.minutes) || 0);
      const totGoals = (Number(dom.player.goals) || 0) + (Number(euro.player.goals) || 0);
      const totAssists = (Number(dom.player.assists) || 0) + (Number(euro.player.assists) || 0);
      const cDom = contribution(dom.player.goals, dom.player.assists, dom.player.minutes, dom.player.matches);
      const cEuro = contribution(euro.player.goals, euro.player.assists, euro.player.minutes, euro.player.matches);
      const cTot = contribution(totGoals, totAssists, totMins, totMatches);
      const cDetail = [
        { label: dom.label, total: cDom.total, per90: cDom.per90.toFixed(2), perMatch: cDom.perMatch.toFixed(2) },
        { label: euro.label, total: cEuro.total, per90: cEuro.per90.toFixed(2), perMatch: cEuro.perMatch.toFixed(2) },
      ];

      document.title = `${p.player} — Profil combiné — ScouTim`;
      app.innerHTML = `
        <div class="player-head">
          <div>
            <h1>${esc(p.player)}</h1>
            <p class="meta">${club(p.team)} · ${esc(dom.label)} &amp; ${esc(euro.label)} · ${esc(formatPosition(p))}</p>
          </div>
          <div class="value-badge">Valeur : <b>${esc(formatMarketValue(p.market_value_eur))}</b></div>
        </div>
        <div class="detail-grid">
          <div class="detail-box"><span>Nationalité</span><b>${esc(p.nationality || "-")}</b></div>
          ${renderAgeDetailBox(p)}
          ${renderFootBox(p)}
          <div class="detail-box"><span>Variation</span><b>${formatChangePct(p.market_value_change_pct)}</b></div>
          <div class="detail-box"><span>Fiche</span><b>${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Transfermarkt</a>` : "-"}</b></div>
        </div>
        <div class="kpi-grid">
          <div class="kpi"><span>Matchs (total)</span><b>${esc(totMatches)}</b><small>${esc(dom.label)} : ${esc(dom.player.matches || 0)} · ${esc(euro.label)} : ${esc(euro.player.matches || 0)}</small></div>
          <div class="kpi"><span>Minutes (total)</span><b>${esc(totMins)}</b><small>${esc(dom.label)} : ${esc(dom.player.minutes || 0)} · ${esc(euro.label)} : ${esc(euro.player.minutes || 0)}</small></div>
          <div class="kpi"><span>Buts (total)</span><b>${esc(totGoals)}</b><small>${esc(dom.label)} : ${esc(dom.player.goals || 0)} · ${esc(euro.label)} : ${esc(euro.player.goals || 0)}</small></div>
          <div class="kpi"><span>Passes D (total)</span><b>${esc(totAssists)}</b><small>${esc(dom.label)} : ${esc(dom.player.assists || 0)} · ${esc(euro.label)} : ${esc(euro.player.assists || 0)}</small></div>
          ${contribKpis(cTot, " (total)", cDetail)}
        </div>
        <div class="dual-charts">
          <div class="dual-col">${renderPlayerPercentileCharts(dom.player, dom.allPlayers, dom.scoutingIndex, dom.league, dom.label)}</div>
          <div class="dual-col">${renderPlayerPercentileCharts(euro.player, euro.allPlayers, euro.scoutingIndex, euro.league, euro.label)}</div>
        </div>
      `;
      bindExports(p.player);
      return;
    }
  }

  const [rawPlayers, scoutingMap] = await Promise.all([load("players", []), loadScouting()]);
  const scoutingIndex = buildScoutingIndex(scoutingMap);
  const players = scopeLeaguePlayers(rawPlayers);
  const p = findPlayerRow(players, targetName, targetTeam);
  if (!p) return (app.innerHTML = `<h1>Joueur introuvable</h1>${empty("Aucun profil trouvé pour ce joueur dans cette compétition.")}`);
  const safeUrl = /^https?:\/\//i.test(p.url || "") ? p.url : "";
  app.innerHTML = `
    <div class="player-head"><div><h1>${esc(p.player)}</h1><p class="meta">${club(p.team)} · ${esc(LEAGUES[league])} · ${esc(formatPosition(p))}</p></div><div class="value-badge">Valeur : <b>${esc(formatMarketValue(p.market_value_eur))}</b></div></div>
    <div class="detail-grid">
      <div class="detail-box"><span>Nationalité</span><b>${esc(p.nationality || "-")}</b></div>
      ${renderAgeDetailBox(p)}
      ${renderFootBox(p)}
      <div class="detail-box"><span>Variation</span><b>${formatChangePct(p.market_value_change_pct)}</b></div>
      <div class="detail-box"><span>Fiche</span><b>${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Transfermarkt</a>` : "-"}</b></div>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><span>Matchs</span><b>${esc(p.matches)}</b></div>
      <div class="kpi"><span>Minutes</span><b>${esc(p.minutes)}</b></div>
      <div class="kpi"><span>Buts</span><b>${esc(p.goals)}</b></div>
      <div class="kpi"><span>Passes D</span><b>${esc(p.assists)}</b></div>
      ${contribKpis(contribution(p.goals, p.assists, p.minutes, p.matches))}
    </div>
    ${renderPlayerPercentileCharts(p, players, scoutingIndex)}
  `;
  bindExports(p.player);
}

document.body.insertAdjacentHTML("beforeend", '<footer class="site-footer">Statistiques : 11footy (licence CC BY-NC 4.0, usage non commercial). Valeurs marchandes : Transfermarkt.</footer>');
renderHeader();
({ classement: isHome ? pageAccueil : pageClassement, matchs: pageMatchs, joueurs: pageJoueurs, equipe: pageEquipe, joueur: pageJoueur })[PAGE]?.();
