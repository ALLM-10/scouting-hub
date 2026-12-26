// Comparaison de joueurs d'un même poste (utilise les fonctions de app.js)
(async () => {
  const ROLES = {
    GK: ["Gardiens", "save_pct saves clean_sheets ga_per_90 gk_score minutes"],
    DC: ["Déf. centraux", "goals assists headed_attempts_per_90 fouls_committed_per_90 cards_total starts minutes"],
    LAT: ["Latéraux", "assists_per_90 key_passes_per_90 shots_per_90 fouls_suffered_per_90 fouls_committed_per_90 cards_total minutes"],
    MIL: ["Milieux", "goals_per_90 assists_per_90 key_passes_per_90 xg_per_90 shots_per_90 fouls_suffered_per_90 fouls_committed_per_90 minutes"],
    AIL: ["Ailiers", "goals_per_90 xg_per_90 assists_per_90 key_passes_per_90 shots_per_90 big_chances_per_90 fouls_suffered_per_90 minutes"],
    ATT: ["Attaquants", "goals_per_90 xg_per_90 shots_per_90 sot_per_90 big_chances_per_90 attempts_inside_box_per_90 assists_per_90 minutes"],
  };
  const LABELS = { save_pct: "% arrêts", saves: "Arrêts", clean_sheets: "Clean sheets", ga_per_90: "BC/90", gk_score: "Score GK", minutes: "Minutes", starts: "Titularisations", goals: "Buts", assists: "Passes D", goals_per_90: "Buts/90", assists_per_90: "PD/90", xg_per_90: "xG/90", shots_per_90: "Tirs/90", sot_per_90: "Cadrés/90", key_passes_per_90: "Passes clés/90", big_chances_per_90: "Gr. occasions/90", attempts_inside_box_per_90: "Tirs surface/90", headed_attempts_per_90: "Têtes/90", fouls_suffered_per_90: "Fautes subies/90", fouls_committed_per_90: "Fautes commises/90", cards_total: "Cartons" };
  const LOWER_IS_BETTER = ["ga_per_90", "fouls_committed_per_90", "cards_total"];
  const color = (i) => ["#f08080", "#87ceeb", "#8ee08e", "#f2c94c", "#c79bf2", "#ff9f5a"][i] || `hsl(${(i * 137) % 360} 75% 70%)`;

  const [raw, scoutingMap] = await Promise.all([load("players", []), loadScouting()]);
  const scouting = buildScoutingIndex(scoutingMap);
  const idOf = (p) => `${p.player} (${p.team})`;
  const players = [...new Map(scopeLeaguePlayers(raw).map((p) => [idOf(p), p])).values()];

  function roleOf(p) {
    if (isGkPlayer(p)) return "GK";
    const label = formatPosition(p);
    if (label.startsWith("Latéral")) return "LAT";
    if (label.startsWith("Ailier")) return "AIL";
    return { "Défenseurs": "DC", "Milieux": "MIL", "Attaquants": "ATT" }[tmGroup(p)];
  }

  let role = ROLES[params.get("pos")] ? params.get("pos") : "ATT";
  let picked = params.getAll("j").map((id) => players.find((p) => idOf(p) === id)).filter((p) => p && roleOf(p) === role);
  let metrics, stats;

  // Centiles de tous les joueurs du poste, par rapport à ceux qui ont assez joué
  function compute() {
    const all = players.filter((p) => roleOf(p) === role);
    const regular = all.filter((p) => Number(p.minutes) >= MIN_MINUTES_RELIABILITY);
    const pool = regular.length >= 5 ? regular : all;
    const sc = (p) => findScoutingEntry(scouting, p);
    // Une statistique sans aucune valeur non nulle est absente des données : on la retire
    metrics = ROLES[role][1].split(" ").filter((k) => pool.some((p) => hasMetricData(p, sc(p), k) && getMetricValue(p, sc(p), k) !== 0));
    const columns = metrics.map((k) => pool.map((p) => getMetricValue(p, sc(p), k)));
    stats = new Map(all.map((p) => [p, metrics.map((k, i) => {
      const pc = averageRankPctClient(columns[i], getMetricValue(p, sc(p), k));
      return LOWER_IS_BETTER.includes(k) ? 100 - pc : pc;
    })]));
  }

  function radar() {
    const R = 200, c = 280;
    const P = (r, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / metrics.length;
      return [c + Math.cos(a) * r, c + Math.sin(a) * r].map((v) => v.toFixed(1));
    };
    const axes = metrics.map((k, i) => {
      const deg = (i * 360) / metrics.length;
      const turn = deg > 90 && deg < 270 ? deg - 180 : deg;
      return `<line x1="${c}" y1="${c}" x2="${P(R, i)[0]}" y2="${P(R, i)[1]}"/>
        <text transform="translate(${P(R + 24, i)}) rotate(${turn})">${LABELS[k]}</text>`;
    }).join("");
    const shapes = picked.map((p, n) => {
      const pts = stats.get(p).map((v, i) => P((R * v) / 100, i));
      return `<g style="stroke:${color(n)};fill:${color(n)}"><polygon points="${pts.join(" ")}"/>
        ${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="6"><title>${esc(p.player)} : ${LABELS[metrics[i]]} ${stats.get(p)[i]}</title></circle>`).join("")}</g>`;
    }).join("");
    return `<svg class="radar" viewBox="0 0 560 560" role="img" aria-label="Radar de comparaison"><circle class="ring" cx="${c}" cy="${c}" r="${R}"/>${axes}${shapes}</svg>`;
  }

  // 5 profils les plus proches du dernier joueur ajouté
  function similar() {
    const ref = picked[picked.length - 1];
    if (!ref) return "";
    const gap = (p) => stats.get(p).reduce((sum, v, i) => sum + (v - stats.get(ref)[i]) ** 2, 0);
    const near = [...stats.keys()].filter((p) => !picked.includes(p) && Number(p.minutes) >= MIN_MINUTES_RELIABILITY).sort((a, b) => gap(a) - gap(b)).slice(0, 5);
    return `<h2>Profils proches de ${esc(ref.player)}</h2><div class="similar">${near.map((p) => `<button data-add="${esc(idOf(p))}">${esc(p.player)}<small>${esc(p.team)}</small></button>`).join("")}</div>`;
  }

  function render(message = "") {
    compute();
    const query = new URLSearchParams([["l", league], ["pos", role], ...picked.map((p) => ["j", idOf(p)])]);
    history.replaceState(null, "", `comparer.html?${query}`);
    app.innerHTML = `<h1>Comparer des joueurs</h1>
      <div class="days roles">${Object.entries(ROLES).map(([k, [label]]) => `<button data-role="${k}" class="${k === role ? "on" : ""}">${label}</button>`).join("")}</div>
      <div class="days add"><input id="name" list="names" placeholder="Nom du joueur…" aria-label="Nom du joueur"><button id="add">Ajouter</button></div>
      <datalist id="names">${[...stats.keys()].filter((p) => !picked.includes(p)).map((p) => `<option value="${esc(idOf(p))}">`).join("")}</datalist>
      <p class="meta">${message}</p>
      ${!picked.length ? empty("Ajoute au moins un joueur pour afficher le graphique.") : `
      <div class="table-wrap"><table><thead><tr><th>Centiles</th>${metrics.map((k) => `<th>${LABELS[k]}</th>`).join("")}<th>Min</th><th></th></tr></thead>
      <tbody>${picked.map((p, n) => `<tr style="color:${color(n)}"><td>${playerLink(p.player, p.team)}<br><small>${esc(p.team)}</small></td>${stats.get(p).map((v) => `<td><b>${v}</b></td>`).join("")}<td>${esc(p.minutes)}</td><td><button data-del="${n}" aria-label="Retirer">✕</button></td></tr>`).join("")}</tbody></table></div>
      ${radar()}`}
      ${similar()}`;
  }

  function add(text) {
    const q = normKey(text);
    if (!q) return;
    const found = [...stats.keys()].filter((p) => !picked.includes(p));
    const p = found.find((x) => idOf(x) === text) || found.find((x) => normKey(x.player).includes(q));
    if (p) picked.push(p);
    render(p ? "" : "Aucun joueur de ce poste ne correspond.");
  }

  app.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.role) { role = b.dataset.role; picked = []; render(); }
    else if (b.dataset.del) { picked.splice(Number(b.dataset.del), 1); render(); }
    else if (b.dataset.add) add(b.dataset.add);
    else if (b.id === "add") add(app.querySelector("#name").value);
  };
  app.onkeydown = (e) => { if (e.key === "Enter" && e.target.id === "name") add(e.target.value); };
  render();
})();
