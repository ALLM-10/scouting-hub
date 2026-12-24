const LEAGUES = { ligue1: "Ligue 1", epl: "Premier League", laliga: "La Liga", seriea: "Serie A", bundesliga: "Bundesliga" };
const PAGE = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const league = LEAGUES[params.get("l")] ? params.get("l") : "ligue1";
const app = document.querySelector("#app");

const esc = (v) => String(v ?? "-").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const url = (page, extra = {}) => `${page}?${new URLSearchParams({ l: league, ...extra })}`;
const club = (name) => `<a href="${esc(url("equipe.html", { c: name }))}">${esc(name)}</a>`;
const playerLink = (name, team) => `<a href="${esc(url("joueur.html", { p: name, c: team }))}">${esc(name)}</a>`;
const signed = (n) => (n > 0 ? `+${n}` : n);
const empty = (text) => `<p class="empty">${text}</p>`;

const normKey = (s) =>
  String(s || "")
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
  "paris sg": "paris saint germain",
  "psg": "paris saint germain",
  "paris saint germain": "paris saint germain",
  "ol": "olympique lyonnais",
  "om": "olympique de marseille",
};
const clubKey = (name) => {
  const k = normKey(name);
  return CLUB_ALIASES[k] || k;
};

const sameClub = (a, b) => clubKey(a) === clubKey(b);

const POSITION_LABELS = {
  "goalkeeper": "Gardien",
  "g": "Gardien",
  "gk": "Gardien",
  "centre-back": "Défenseur central",
  "center-back": "Défenseur central",
  "cb": "Défenseur central",
  "cd": "Défenseur central",
  "right-back": "Latéral droit",
  "rb": "Latéral droit",
  "cd-r": "Latéral droit",
  "left-back": "Latéral gauche",
  "lb": "Latéral gauche",
  "cd-l": "Latéral gauche",
  "defensive midfield": "Milieu défensif",
  "dm": "Milieu défensif",
  "central midfield": "Milieu central",
  "cm": "Milieu central",
  "cm-l": "Milieu central",
  "cm-r": "Milieu central",
  "attacking midfield": "Milieu offensif",
  "am": "Milieu offensif",
  "left winger": "Ailier gauche",
  "lw": "Ailier gauche",
  "lf": "Ailier gauche",
  "right winger": "Ailier droit",
  "rw": "Ailier droit",
  "rf": "Ailier droit",
  "rm": "Milieu droit",
  "lm": "Milieu gauche",
  "centre-forward": "Avant-centre",
  "center-forward": "Avant-centre",
  "cf": "Avant-centre",
  "f": "Attaquant",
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
      <a class="brand" href="index.html">Scouting Hub <small>2026/27</small></a>
      <div class="leagues">${Object.entries(LEAGUES).map(([id, label]) => `<a href="${target}?l=${id}" class="${!isHome && id === league ? "on" : ""}">${label}</a>`).join("")}</div>
    </div>
    ${isHome ? "" : `<nav>${nav.map(([href, id, label]) => `<a href="${url(href)}" class="${PAGE === id ? "on" : ""}">${label}</a>`).join("")}</nav>`}`;
}

function pageAccueil() {
  app.innerHTML = `<h1>Choisis un championnat</h1><div class="home-grid">${Object.entries(LEAGUES).map(([id, label]) => `<a href="index.html?l=${id}">${label}</a>`).join("")}</div>`;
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
      ["Club", (r) => club(r.team) + (r.penalty ? ` <small>(−${esc(r.penalty)})</small>` : "")],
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

function matchKey(m) {
  return m.id ? String(m.id) : `${m.date || ""}|${normKey(m.home_team)}|${normKey(m.away_team)}`;
}

function matchById(id) {
  return CURRENT_MATCHES.find((m) => matchKey(m) === String(id));
}

function renderMatchEventsBlock(m) {
  const goals = Array.isArray(m.goals_events) ? m.goals_events : [];
  const homeY = m.home_yellow ?? m.yellow_home ?? null;
  const awayY = m.away_yellow ?? m.yellow_away ?? null;
  const homeR = m.home_red ?? m.red_home ?? null;
  const awayR = m.away_red ?? m.red_away ?? null;
  const hasCards = [homeY, awayY, homeR, awayR].some((v) => v != null && v !== "");

  if (!goals.length && !hasCards && !done(m)) return "";

  const goalsHtml = goals.length
    ? goals
        .map((g) => {
          const min = g.minute ? `<b>${esc(g.minute)}'</b>` : "<b>But</b>";
          const assist = g.assist ? ` <small>(PD: ${esc(g.assist)})</small>` : "";
          const side = g.team ? ` <small>[${esc(g.team)}]</small>` : "";
          return `<div class="goal-row">⚽ ${min} ${esc(g.player || g.scorer || "Joueur")}${assist}${side}</div>`;
        })
        .join("")
    : `<small>Aucun but horodaté dans l'export.</small>`;

  const cardsHtml = hasCards
    ? `<div class="match-cards-note"><small>🟨 Cartons (totaux équipe) : <b>${esc(m.home_team)}</b> ${homeY ?? 0}J / ${homeR ?? 0}R · <b>${esc(m.away_team)}</b> ${awayY ?? 0}J / ${awayR ?? 0}R — minutes individuelles non fournies par open-matchday.</small></div>`
    : "";

  return `<div class="match-events">${goalsHtml}${cardsHtml}</div>`;
}

function matchList(matches) {
  if (!matches.length) return empty("Aucun match trouvé.");
  return `<ul class="matches">${matches
    .map((m) => {
      const id = esc(matchKey(m));
      return `<li class="match-item" data-match-id="${id}">
        <time>${esc(m.date)}</time>
        <span class="home">${club(m.home_team)}</span>
        <span class="score ${done(m) ? "" : "todo"}">${done(m) ? `${esc(m.home_goals)} - ${esc(m.away_goals)}` : "à venir"}</span>
        <span>${club(m.away_team)}</span>
        <button type="button" class="match-open" data-match-id="${id}" aria-expanded="false">Détail</button>
      </li>`;
    })
    .join("")}</ul>`;
}

function closeMatchPanel() {
  const overlay = document.querySelector(".match-detail-overlay");
  if (overlay) overlay.remove();
  document.body.classList.remove("modal-open");
  document.querySelectorAll(".match-open[aria-expanded='true']").forEach((b) => b.setAttribute("aria-expanded", "false"));
}

function goalRowHtml(g, sideClass) {
  const minute = g.minute != null ? `${esc(g.minute)}'` : "—";
  const player = esc(g.player || "Joueur");
  const assist = g.assist ? `<span class="goal-assist">PD ${esc(g.assist)}</span>` : "";
  const isPen = /penalty/i.test(String(g.type || ""));
  const isOwn = /own/i.test(String(g.type || ""));
  let tag = "";
  if (isPen) tag = `<span class="goal-tag pen">Pen.</span>`;
  else if (isOwn) tag = `<span class="goal-tag own">CSC</span>`;
  return `<div class="goal-line ${sideClass}">
    <span class="goal-min">${minute}</span>
    <span class="goal-main"><span class="goal-player">${player}</span>${tag}${assist}</span>
  </div>`;
}

function openMatchPanel(m) {
  closeMatchPanel();
  if (!m) return;

  const goals = Array.isArray(m.goals_events) ? m.goals_events : [];
  const homeY = m.home_yellow ?? m.yellow_home ?? 0;
  const awayY = m.away_yellow ?? m.yellow_away ?? 0;
  const homeR = m.home_red ?? m.red_home ?? 0;
  const awayR = m.away_red ?? m.red_away ?? 0;
  const hasCards = [homeY, awayY, homeR, awayR].some((v) => Number(v) > 0);

  const homeGoals = goals.filter((g) => g.side === "home");
  const awayGoals = goals.filter((g) => g.side === "away");
  const otherGoals = goals.filter((g) => g.side !== "home" && g.side !== "away");

  const buildColumn = (list, sideClass) =>
    list.length ? list.map((g) => goalRowHtml(g, sideClass)).join("") : `<p class="goal-empty">Aucun but</p>`;

  const goalsHtml = goals.length
    ? `<div class="goal-columns">
        <div class="goal-col">
          <div class="goal-col-title">${esc(m.home_team)}</div>
          ${buildColumn(homeGoals, "home")}
        </div>
        <div class="goal-col">
          <div class="goal-col-title">${esc(m.away_team)}</div>
          ${buildColumn(awayGoals, "away")}
        </div>
      </div>
      ${otherGoals.length ? `<div class="goal-others">${otherGoals.map((g) => goalRowHtml(g, "")).join("")}</div>` : ""}`
    : `<p class="empty">Aucun but horodaté dans l'export.</p>`;

  const cardsHtml = hasCards
    ? `<div class="match-cards-note">
        <div class="cards-row">
          <span>${esc(m.home_team)} : 🟨 ${esc(homeY)} · 🟥 ${esc(homeR)}</span>
          <span>${esc(m.away_team)} : 🟨 ${esc(awayY)} · 🟥 ${esc(awayR)}</span>
        </div>
        <small>Totaux par équipe uniquement — minutes individuelles non fournies par open-matchday.</small>
      </div>`
    : "";

  const stats = [];
  if (m.possession) {
    const hp = m.possession.home;
    const ap = m.possession.away;
    if (hp != null || ap != null) stats.push(`<div><span>Possession</span><b>${esc(hp ?? "-")}% — ${esc(ap ?? "-")}%</b></div>`);
  }
  if (m.home_shots != null || m.away_shots != null) {
    stats.push(`<div><span>Tirs</span><b>${esc(m.home_shots ?? "-")} — ${esc(m.away_shots ?? "-")}</b></div>`);
  }
  if (m.home_sot != null || m.away_sot != null) {
    stats.push(`<div><span>Tirs cadrés</span><b>${esc(m.home_sot ?? "-")} — ${esc(m.away_sot ?? "-")}</b></div>`);
  }
  const statsHtml = stats.length ? `<div class="match-stats">${stats.join("")}</div>` : "";

  const q = encodeURIComponent(`${m.home_team} ${m.away_team} ${m.date || ""} match report`);
  const external = !goals.length
    ? `<p class="match-ext"><a href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener noreferrer">Rechercher la feuille de match ↗</a></p>`
    : "";

  const overlay = document.createElement("div");
  overlay.className = "match-detail-overlay";
  overlay.innerHTML = `
    <div class="match-detail-panel" role="dialog" aria-modal="true" aria-label="Détail du match">
      <header class="match-detail-head">
        <div>
          <small>${esc(LEAGUES[league])}${m.matchday ? ` · Journée ${esc(m.matchday)}` : ""} · ${esc(m.date || "")}</small>
          <div class="match-detail-scoreline">
            <span class="md-team">${esc(m.home_team)}</span>
            <span class="md-score">${done(m) ? `${esc(m.home_goals)} - ${esc(m.away_goals)}` : "vs"}</span>
            <span class="md-team">${esc(m.away_team)}</span>
          </div>
        </div>
        <button type="button" class="match-close" aria-label="Fermer le détail">✕</button>
      </header>
      <section>
        <h3>Chronologie des buts</h3>
        ${goalsHtml}
        ${external}
      </section>
      ${cardsHtml ? `<section>${cardsHtml}</section>` : ""}
      ${statsHtml ? `<section><h3>Statistiques</h3>${statsHtml}</section>` : ""}
    </div>
  `;

  document.body.appendChild(overlay);
  document.body.classList.add("modal-open");
  overlay.querySelector(".match-close")?.addEventListener("click", closeMatchPanel);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeMatchPanel();
  });
}

function bindMatchClicks(container) {
  if (!container) return;
  container.querySelectorAll(".match-open").forEach((btn) => {
    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const m = matchById(btn.dataset.matchId);
      if (!m) return;
      btn.setAttribute("aria-expanded", "true");
      openMatchPanel(m);
    };
  });
  container.querySelectorAll(".match-item").forEach((row) => {
    row.onclick = (e) => {
      if (e.target.closest("a")) return;
      if (e.target.closest(".match-open")) return;
      const m = matchById(row.dataset.matchId);
      if (m) openMatchPanel(m);
    };
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMatchPanel();
});

async function pageMatchs() {
  const all = (await load("matches", [])).sort((a, b) => a.date.localeCompare(b.date));
  CURRENT_MATCHES = all;
  const days = [...new Set(all.map((m) => String(m.matchday || "?")))].sort((a, b) => a - b);
  if (!days.length) return (app.innerHTML = `<h1>Matchs</h1>${matchList([])}`);
  const last = all.filter(done).pop();
  let i = Math.max(0, days.indexOf(String(last?.matchday || days[0])));
  app.innerHTML = `<h1>Matchs ${LEAGUES[league]}</h1>
    <div class="days">
      <button id="prev">Précédente</button>
      <select id="day" aria-label="Journée">${days.map((d) => `<option value="${esc(d)}">Journée ${esc(d)}</option>`).join("")}</select>
      <button id="next">Suivante</button>
    </div><div id="list"></div>`;
  const $ = (s) => app.querySelector(s);
  const show = (n) => {
    i = n;
    $("#day").value = days[i];
    $("#prev").disabled = i === 0;
    $("#next").disabled = i === days.length - 1;
    $("#list").innerHTML = matchList(all.filter((m) => String(m.matchday || "?") === days[i]));
    bindMatchClicks($("#list"));
  };
  $("#prev").onclick = () => show(i - 1);
  $("#next").onclick = () => show(i + 1);
  $("#day").onchange = (e) => show(e.target.selectedIndex);
  show(i);
}

const who = (title = "Joueur") => [
  ["#", (r) => esc(r.rank)],
  [title, (r) => playerLink(r.player, r.team)],
  ["Club", (r) => club(r.team)],
];
const pct = ["% arrêts", (r) => (r.save_pct == null ? "-" : `${esc(r.save_pct)}%`)];
const min = num("Min", "minutes");
const BOARDS = {
  "Attaque": {
    top_scorers: ["Buteurs (Top 30)", [...who(), num("MJ", "matches"), strong("Buts", "goals"), num("Buts/90", "goals_per_90")]],
    top_assists: ["Passeurs (Top 30)", [...who(), num("MJ", "matches"), strong("PD", "assists"), num("PD/90", "assists_per_90")]],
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

async function pageJoueurs() {
  const data = await load("leaderboards", {});
  const flat = Object.assign({}, ...Object.values(BOARDS));
  app.innerHTML = `<h1>Joueurs ${LEAGUES[league]}</h1><div class="split">
    <aside>${Object.entries(BOARDS).map(([group, list]) => `<div><h2>${group}</h2>${Object.entries(list).map(([k, [label]]) => `<button data-k="${k}">${label}</button>`).join("")}</div>`).join("")}</aside>
    <section id="board"></section></div>`;
  const show = (key) => {
    app.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === key));
    app.querySelector("#board").innerHTML = table(flat[key][1], (data[key] || []).slice(0, 30));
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
  const map = new Map();
  for (const p of squad) {
    const k = playerDedupeKey(p.player) || normKey(p.player);
    if (!map.has(k)) {
      map.set(k, { ...p });
      continue;
    }
    const cur = map.get(k);
    for (const s of ["matches", "minutes", "goals", "assists", "yellow_cards", "red_cards", "saves", "clean_sheets"]) {
      cur[s] = Math.max(Number(cur[s] || 0), Number(p[s] || 0));
    }
    for (const f of ["market_value_eur", "foot", "age", "height_cm", "nationality", "position_group", "position"]) {
      if ((cur[f] == null || cur[f] === "" || cur[f] === 0 || cur[f] === "Poste non précisé") && p[f] != null && p[f] !== "" && p[f] !== 0) {
        cur[f] = p[f];
      }
    }
  }
  return [...map.values()];
}

function squadByPosition(squad) {
  if (!squad.length) return empty("Effectif non disponible pour ce club.");
  const cols = [
    ["Joueur", (p) => playerLink(p.player, p.team)],
    ["Poste", (p) => esc(formatPosition(p))],
    ["Pied", (p) => esc(p.foot || "-")],
    ["Valeur", (p) => esc(formatMarketValue(p.market_value_eur))],
    num("MJ", "matches"),
    min,
    num("Buts", "goals"),
    num("PD", "assists"),
    num("CJ", "yellow_cards"),
    num("CR", "red_cards"),
    num("Arr", "saves"),
    num("CS", "clean_sheets"),
  ];
  return TM_GROUPS.map((title) => {
    const group = squad.filter((p) => tmGroup(p) === title);
    return group.length ? `<h3>${title} (${group.length})</h3>${table(cols, group)}` : "";
  }).join("");
}

function computeTeamMetrics(team, standing, matches, squad) {
  const mine = matches.filter((m) => sameClub(m.home_team, team) || sameClub(m.away_team, team));
  const finished = mine.filter(done).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = mine.filter((m) => !done(m)).sort((a, b) => a.date.localeCompare(b.date));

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
  const gfPerMatch = ((standing?.gf ?? 0) / played).toFixed(2);
  const gaPerMatch = ((standing?.ga ?? 0) / played).toFixed(2);
  const ppg = ((standing?.points ?? 0) / played).toFixed(2);

  return {
    finished,
    upcoming,
    totalValue,
    avgAge,
    ppg,
    gfPerMatch,
    gaPerMatch,
    csCount,
    homeSummary: `${homePts} pts (${homeW}V / ${homePlayed} MJ)`,
    awaySummary: `${awayPts} pts (${awayW}V / ${awayPlayed} MJ)`,
  };
}

async function pageEquipe() {
  const team = params.get("c");
  const [standings, matches, players] = await Promise.all([load("standings", []), load("matches", []), load("players", [])]);
  const s = standings.find((r) => sameClub(r.team, team));
  const rawSquad = players.filter((p) => sameClub(p.team, team));
  const squad = dedupeSquadClient(rawSquad)
    .sort((a, b) => (b.market_value_eur || 0) - (a.market_value_eur || 0) || b.minutes - a.minutes);
  const m = computeTeamMetrics(team, s, matches, squad);

  CURRENT_MATCHES = [...m.finished, ...m.upcoming];

  document.title = `${team || "Club"} — Scouting Hub`;
  app.innerHTML = `
    <h1>${esc(team || "Club introuvable")}</h1>
    ${s ? `<p class="meta">${esc(s.rank)}<sup>e</sup> · ${esc(s.points)} pts en ${esc(s.played)} MJ · DB ${signed(s.gd)} · Forme : ${(s.form || []).join(" ")}</p>` : ""}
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
    <h2>Derniers résultats</h2>${matchList(m.finished.slice(-5).reverse())}
    <h2>Prochains matchs</h2>${matchList(m.upcoming.slice(0, 5))}
    <h2>Effectif</h2>${squadByPosition(squad)}
  `;
  bindMatchClicks(app);
}

function isGkPlayer(p) {
  return Boolean(p?.is_gk || tmGroup(p) === "Gardiens");
}

function metricScoreAndRaw(p, key) {
  if (key === "cards_total") {
    const v = (Number(p.yellow_cards) || 0) + (Number(p.red_cards) || 0) * 2;
    return { score: v, raw: v };
  }
  if (key === "goals_conceded_inv") {
    const gc = Number(p.goals_conceded) || 0;
    return { score: -gc, raw: gc };
  }
  if (key === "ga_per_90_inv") {
    const ga = p.ga_per_90;
    if (ga == null || Number.isNaN(Number(ga))) return { score: 0, raw: null };
    return { score: -Number(ga), raw: Number(ga) };
  }
  const v = Number(p[key] ?? 0);
  return { score: v, raw: v };
}

function computeRolePercentiles(players, target) {
  const gk = isGkPlayer(target);
  const defs = gk
    ? [
        { key: "saves", label: "Arrêts", fmt: (_s, r) => String(Math.round(r)) },
        { key: "save_pct", label: "% Arrêts", fmt: (_s, r) => `${Number(r).toFixed(1)}%` },
        { key: "minutes", label: "Minutes", fmt: (_s, r) => String(Math.round(r)) },
        { key: "ga_per_90_inv", label: "BC / 90", fmt: (_s, r) => (r == null ? "-" : Number(r).toFixed(2)) },
        { key: "goals_conceded_inv", label: "BC", fmt: (_s, r) => String(Math.round(r ?? 0)) },
        { key: "clean_sheets", label: "CS", fmt: (_s, r) => String(Math.round(r)) },
        { key: "gk_score", label: "Score", fmt: (_s, r) => Number(r).toFixed(1) },
        { key: "assists", label: "Passes D", fmt: (_s, r) => String(Math.round(r)) },
        { key: "goals", label: "Buts", fmt: (_s, r) => String(Math.round(r)) },
      ]
    : [
        { key: "goals_per_match", label: "Buts / MJ", fmt: (_s, r) => Number(r).toFixed(2) },
        { key: "goals_per_90", label: "Buts / 90", fmt: (_s, r) => Number(r).toFixed(2) },
        { key: "assists_per_match", label: "PD / MJ", fmt: (_s, r) => Number(r).toFixed(2) },
        { key: "assists_per_90", label: "PD / 90", fmt: (_s, r) => Number(r).toFixed(2) },
        { key: "goals", label: "Buts", fmt: (_s, r) => String(Math.round(r)) },
        { key: "assists", label: "Passes D", fmt: (_s, r) => String(Math.round(r)) },
        { key: "minutes", label: "Minutes", fmt: (_s, r) => String(Math.round(r)) },
        { key: "cards_total", label: "Cartons", fmt: (_s, r) => Number(r).toFixed(1) },
      ];

  let pool = (players || []).filter(
    (p) => isGkPlayer(p) === gk && tmGroup(p) === tmGroup(target) && (Number(p.minutes) || 0) > 0
  );
  if (pool.length < 5) {
    pool = (players || []).filter((p) => isGkPlayer(p) === gk && (Number(p.minutes) || 0) > 0);
  }
  if (!pool.length) pool = [target];

  return defs.map((d) => {
    const t = metricScoreAndRaw(target, d.key);
    const vals = pool.map((p) => metricScoreAndRaw(p, d.key).score).sort((a, b) => a - b);
    const le = vals.filter((x) => x <= t.score).length;
    const pctVal = vals.length > 1 ? Math.round((le / vals.length) * 100) : t.score > 0 ? 50 : 0;
    return { ...d, pct: pctVal, valueText: d.fmt(t.score, t.raw) };
  });
}

function percentilePieSvg(player, allPlayers = []) {
  const items = computeRolePercentiles(allPlayers, player);
  const n = items.length;

  const size = 640;
  const cx = size / 2;
  const cy = size / 2;
  const R = 210;
  const rCore = 22;
  const gapDeg = 2.2;

  const colorFor = (pct) => {
    if (pct >= 85) return "#00c48c";
    if (pct >= 70) return "#9bdc2c";
    if (pct >= 55) return "#f2d024";
    if (pct >= 40) return "#f7a21b";
    return "#d9432f";
  };

  const sector = (360 / n) * (Math.PI / 180);
  const half = sector / 2 - (gapDeg * Math.PI) / 180;
  const angleOf = (i) => -Math.PI / 2 + i * sector;
  const P = (r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];

  const petalPath = (rOut, aMid) => {
    const a1 = aMid - half;
    const a2 = aMid + half;
    const [x1i, y1i] = P(rCore, a1);
    const [x2i, y2i] = P(rCore, a2);
    const [x1o, y1o] = P(rOut, a1);
    const [x2o, y2o] = P(rOut, a2);
    const large = rOut - rCore > 0 ? 1 : 0;
    return [
      `M ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
      `L ${x1o.toFixed(2)} ${y1o.toFixed(2)}`,
      `A ${rOut.toFixed(2)} ${rOut.toFixed(2)} 0 ${large} 1 ${x2o.toFixed(2)} ${y2o.toFixed(2)}`,
      `L ${x2i.toFixed(2)} ${y2i.toFixed(2)}`,
      `A ${rCore.toFixed(2)} ${rCore.toFixed(2)} 0 ${large} 0 ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
      "Z",
    ].join(" ");
  };

  const bg = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#0f1b33" stroke="#1e2d4f" stroke-width="1.5"></circle>`;

  const petals = items
    .map((it, i) => {
      const ratio = Math.max(0.04, it.pct / 100);
      const rOut = rCore + (R - rCore) * ratio;
      const aMid = angleOf(i);
      const col = colorFor(it.pct);
      return `<path d="${petalPath(rOut, aMid)}" fill="${col}" stroke="#0a1224" stroke-width="1.2"><title>${esc(it.label)} : ${esc(it.valueText)} (P${it.pct})</title></path>`;
    })
    .join("");

  const numbers = items
    .map((it, i) => {
      const ratio = Math.max(0.04, it.pct / 100);
      const rOut = rCore + (R - rCore) * ratio;
      const rMid = rCore + (rOut - rCore) * 0.55;
      const [x, y] = P(rMid, angleOf(i));
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="#06121f" font-size="15" font-weight="800">${it.pct}</text>`;
    })
    .join("");

  const labels = items
    .map((it, i) => {
      const a = angleOf(i);
      const [x, y] = P(R + 42, a);
      const anchor = Math.cos(a) > 0.25 ? "start" : Math.cos(a) < -0.25 ? "end" : "middle";
      const words = String(it.label).split(" ");
      const mid = Math.ceil(words.length / 2);
      const l1 = words.slice(0, mid).join(" ");
      const l2 = words.slice(mid).join(" ");
      return `
        <text x="${x.toFixed(1)}" y="${(y - (l2 ? 8 : 0)).toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" fill="#eef3ff" font-size="13" font-weight="700">${esc(l1)}</text>
        ${l2 ? `<text x="${x.toFixed(1)}" y="${(y + 8).toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" fill="#eef3ff" font-size="13" font-weight="700">${esc(l2)}</text>` : ""}
      `;
    })
    .join("");

  const core = `<circle cx="${cx}" cy="${cy}" r="${rCore}" fill="#16233d" stroke="#0a1224" stroke-width="1.2"></circle>`;

  const spokes = items
    .map((_, i) => {
      const a = angleOf(i) + sector / 2;
      const [x1, y1] = P(rCore, a);
      const [x2, y2] = P(R, a);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(150,166,204,0.12)" stroke-width="1"></line>`;
    })
    .join("");

  return `<div class="pie-card zechiel-pie">
    <svg viewBox="0 0 ${size} ${size}" class="pie-svg zechiel-svg" role="img" aria-label="Graphique des centiles par poste">
      ${bg}
      ${spokes}
      ${petals}
      ${core}
      ${numbers}
      ${labels}
    </svg>
    <p class="pie-note">Un score de 85 signifie que le joueur est meilleur que 85% des joueurs à son poste dans le championnat.</p>
  </div>`;
}

async function pageJoueur() {
  const targetName = params.get("p") || "";
  const targetTeam = params.get("c") || "";
  const players = await load("players", []);
  const p =
    players.find((row) => playerDedupeKey(row.player) === playerDedupeKey(targetName) && (!targetTeam || sameClub(row.team, targetTeam))) ||
    players.find((row) => playerDedupeKey(row.player) === playerDedupeKey(targetName));

  if (!p) {
    app.innerHTML = `<h1>Joueur introuvable</h1>${empty("Aucun profil trouvé pour ce joueur.")}`;
    return;
  }

  document.title = `${p.player} — Scouting Hub`;
  const nationalities = [p.nationality, p.second_nationality].filter(Boolean).join(" / ") || "-";
  const safeUrl = /^https?:\/\//i.test(p.url || "") ? p.url : "";

  const metaParts = [
    club(p.team),
    p.shirt_number ? `#${esc(p.shirt_number)}` : "",
    esc(formatPosition(p)),
    `Groupe : ${esc(p.position_group)}`,
    `Pied fort : <b>${esc(p.foot || "-")}</b>`,
  ].filter(Boolean);

  app.innerHTML = `
    <div class="player-head">
      <div>
        <h1>${esc(p.player)}</h1>
        <p class="meta">${metaParts.join(" · ")}</p>
      </div>
      <div class="value-badge">
        <div>Valeur actuelle : <b>${esc(formatMarketValue(p.market_value_eur))}</b></div>
        ${p.market_value_date ? `<small>MAJ : ${esc(p.market_value_date)}</small>` : ""}
      </div>
    </div>

    <div class="detail-grid">
      <div class="detail-box"><span>Nationalité(s)</span><b>${esc(nationalities)}</b></div>
      <div class="detail-box"><span>Naissance / Âge</span><b>${esc(p.date_of_birth || "-")}${p.age != null ? ` (${esc(p.age)} ans)` : ""}</b></div>
      <div class="detail-box"><span>Taille</span><b>${p.height_cm ? `${esc(p.height_cm)} cm` : "-"}</b></div>
      <div class="detail-box"><span>Arrivée au club</span><b>${esc(p.joined_club || "-")}</b></div>
      <div class="detail-box"><span>Valeur précédente</span><b>${esc(formatMarketValue(p.previous_market_value_eur))}</b>${p.previous_market_value_date ? `<small>${esc(p.previous_market_value_date)}</small>` : ""}</div>
      <div class="detail-box"><span>Variation</span><b>${formatChangePct(p.market_value_change_pct)}</b></div>
      <div class="detail-box"><span>Record (Vmax)</span><b>${esc(formatMarketValue(p.highest_market_value_eur))}</b>${p.highest_market_value_date ? `<small>${esc(p.highest_market_value_date)}</small>` : ""}</div>
      <div class="detail-box"><span>Fiche externe</span><b>${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">Transfermarkt ↗</a>` : "-"}</b></div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><span>Matchs</span><b>${esc(p.matches)}</b></div>
      <div class="kpi"><span>Minutes</span><b>${esc(p.minutes)}</b></div>
      <div class="kpi"><span>Buts</span><b>${esc(p.goals)}</b></div>
      <div class="kpi"><span>Passes D</span><b>${esc(p.assists)}</b></div>
      <div class="kpi"><span>Buts / 90</span><b>${esc(p.goals_per_90)}</b></div>
      <div class="kpi"><span>PD / 90</span><b>${esc(p.assists_per_90)}</b></div>
      <div class="kpi"><span>Cartons J / R</span><b>${esc(p.yellow_cards)} / ${esc(p.red_cards)}</b></div>
      <div class="kpi"><span>Arrêts / CS</span><b>${esc(p.saves)} / ${esc(p.clean_sheets)}</b></div>
    </div>

    <h2>Centiles par poste</h2>
    ${percentilePieSvg(p, players)}
  `;
}

renderHeader();
({ classement: isHome ? pageAccueil : pageClassement, matchs: pageMatchs, joueurs: pageJoueurs, equipe: pageEquipe, joueur: pageJoueur })[PAGE]();