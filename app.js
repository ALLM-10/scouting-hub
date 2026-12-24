const LEAGUES = ["ligue1", "epl", "laliga", "seriea", "bundesliga"];

let currentLeague = "ligue1";
let currentMatches = [];
let currentStandings = [];

async function fetchJsonSafe(path, fallback) {
  try {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) return fallback;
    const text = await res.text();
    if (!text.trim()) return fallback;
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

async function loadMeta() {
  const meta = await fetchJsonSafe("./data/public/meta.json", null);
  const el = document.getElementById("meta-updated");
  if (!meta || !meta.updated_at) {
    el.textContent = "Mise à jour : non renseignée";
    return;
  }
  const date = new Date(meta.updated_at);
  el.textContent = Number.isNaN(date.getTime())
    ? `MAJ : ${meta.updated_at}`
    : `MAJ : ${date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}`;
}

async function loadLeague(league) {
  currentLeague = league;

  const [standings, matches] = await Promise.all([
    fetchJsonSafe(`./data/public/standings/${league}.json`, []),
    fetchJsonSafe(`./data/public/matches/${league}.json`, []),
  ]);

  currentStandings = Array.isArray(standings) ? standings : [];
  currentMatches = Array.isArray(matches) ? matches : [];

  renderStandings();
  populateMatchFilters();
  renderMatches();
}

function renderStandings() {
  const tbody = document.getElementById("standings-body");
  if (!currentStandings.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="empty-state">Aucune donnée de classement pour cette ligue.</td></tr>`;
    return;
  }

  tbody.innerHTML = currentStandings
    .map((row) => {
      const sign = row.gd > 0 ? "+" : "";
      const penalty = Number(row.penalty || 0);
      const penaltyBadge =
        penalty > 0
          ? ` <span class="penalty-tag" title="Pénalité administrative (DNCG)">-${penalty}</span>`
          : "";
      const badges = (row.form || [])
        .map((res) => `<span class="badge badge-${res}">${res}</span>`)
        .join("");

      return `
        <tr>
          <td>${row.rank}</td>
          <td>${escapeHtml(row.team)}${penaltyBadge}</td>
          <td>${row.played}</td>
          <td>${row.won}</td>
          <td>${row.drawn}</td>
          <td>${row.lost}</td>
          <td>${row.gf}</td>
          <td>${row.ga}</td>
          <td>${sign}${row.gd}</td>
          <td>${row.points}</td>
          <td><span class="form-badges">${badges}</span></td>
        </tr>
      `;
    })
    .join("");
}

function populateMatchFilters() {
  const matchdaySelect = document.getElementById("filter-matchday");
  const teamSelect = document.getElementById("filter-team");

  const matchdays = [...new Set(currentMatches.map((m) => m.matchday).filter((d) => d > 0))].sort(
    (a, b) => a - b
  );
  const teams = [
    ...new Set(currentMatches.flatMap((m) => [m.home_team, m.away_team]).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "fr"));

  matchdaySelect.innerHTML =
    `<option value="all">Toutes</option>` +
    matchdays.map((d) => `<option value="${d}">J${d}</option>`).join("");

  teamSelect.innerHTML =
    `<option value="all">Tous les clubs</option>` +
    teams.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");

  document.getElementById("filter-status").value = "all";
}

function renderMatches() {
  const container = document.getElementById("matches-list");
  const mdFilter = document.getElementById("filter-matchday").value;
  const teamFilter = document.getElementById("filter-team").value;
  const statusFilter = document.getElementById("filter-status").value;

  const filtered = currentMatches.filter((m) => {
    if (mdFilter !== "all" && String(m.matchday) !== mdFilter) return false;
    if (teamFilter !== "all" && m.home_team !== teamFilter && m.away_team !== teamFilter) return false;
    if (statusFilter !== "all" && m.status !== statusFilter) return false;
    return true;
  });

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">Aucun match ne correspond à ces filtres.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((m) => {
      const hasScore = m.status === "finished" && m.home_goals !== null && m.away_goals !== null;
      const scoreText = hasScore ? `${m.home_goals} - ${m.away_goals}` : "vs";
      const statusLabel = hasScore ? "Terminé" : "À venir";

      return `
        <article class="match-card">
          <div class="match-top">
            <span>${escapeHtml(m.date)} • J${m.matchday || "-"}</span>
            <span>${statusLabel}</span>
          </div>
          <div class="match-row">
            <span class="team-home">${escapeHtml(m.home_team)}</span>
            <span class="score">${scoreText}</span>
            <span class="team-away">${escapeHtml(m.away_team)}</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function bindEvents() {
  document.querySelectorAll(".league-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      document.querySelectorAll(".league-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      await loadLeague(btn.dataset.league);
    });
  });

  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  ["filter-matchday", "filter-team", "filter-status"].forEach((id) => {
    document.getElementById(id).addEventListener("change", renderMatches);
  });
}

async function init() {
  bindEvents();
  await loadMeta();
  await loadLeague(currentLeague);
}

init();
