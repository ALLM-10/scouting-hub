// Comparaison de joueurs d'un même poste : sélection libre des stats, radar plafonné, tableau complet et export PNG.
(async () => {
  const ROLES = {
    GK: ["Gardiens", "save_pct saves clean_sheets goals_conceded ga_per_90 gk_score matches minutes"],
    DC: ["Déf. centraux", "goals assists headed_attempts_per_90 fouls_committed_per_90 fouls_suffered_per_90 yellow_cards red_cards cards_total starts matches minutes"],
    LAT: ["Latéraux", "assists assists_per_90 key_passes_per_90 shots_per_90 fouls_suffered_per_90 fouls_committed_per_90 cards_total starts matches minutes"],
    MIL: ["Milieux", "goals goals_per_90 assists assists_per_90 key_passes_per_90 xg xg_per_90 shots_per_90 fouls_suffered_per_90 fouls_committed_per_90 cards_total matches minutes"],
    AIL: ["Ailiers", "goals goals_per_90 xg xg_per_90 xg_diff_per_90 assists assists_per_90 key_passes_per_90 shots_per_90 sot_per_90 big_chances_per_90 fouls_suffered_per_90 matches minutes"],
    ATT: ["Attaquants", "goals goals_per_90 xg xg_per_90 xg_diff_per_90 shots_per_90 sot_per_90 big_chances_per_90 attempts_inside_box_per_90 headed_attempts_per_90 assists assists_per_90 matches minutes"],
  };

  const GROUPS = [
    { title: "Offensif", keys: ["goals", "goals_per_match", "goals_per_90", "xg", "xg_per_90", "xg_diff_per_90", "shots_per_90", "sot_per_90", "attempts_inside_box_per_90", "headed_attempts_per_90", "big_chances_per_90"] },
    { title: "Création", keys: ["assists", "assists_per_match", "assists_per_90", "key_passes_per_90", "fouls_suffered_per_90"] },
    { title: "Volume & discipline", keys: ["matches", "minutes", "starts", "yellow_cards", "red_cards", "cards_total", "fouls_committed_per_90"] },
    { title: "Gardiens", keys: ["saves", "save_pct", "clean_sheets", "goals_conceded", "ga_per_90", "gk_score"] },
  ];

  const META = {
    matches: ["MJ", (v) => String(Math.round(v))],
    minutes: ["Min", (v) => String(Math.round(v))],
    starts: ["Tit.", (v) => String(Math.round(v))],
    goals: ["Buts", (v) => String(Math.round(v))],
    goals_per_match: ["Buts/MJ", (v) => v.toFixed(2)],
    goals_per_90: ["Buts/90", (v) => v.toFixed(2)],
    xg: ["xG", (v) => v.toFixed(2)],
    xg_per_90: ["xG/90", (v) => v.toFixed(2)],
    xg_diff_per_90: ["Buts-xG/90", (v) => signed(Number(v.toFixed(2)))],
    shots_per_90: ["Tirs/90", (v) => v.toFixed(2)],
    sot_per_90: ["Cadrés/90", (v) => v.toFixed(2)],
    attempts_inside_box_per_90: ["Surface/90", (v) => v.toFixed(2)],
    headed_attempts_per_90: ["Têtes/90", (v) => v.toFixed(2)],
    big_chances_per_90: ["Gr. occ./90", (v) => v.toFixed(2)],
    assists: ["PD", (v) => String(Math.round(v))],
    assists_per_match: ["PD/MJ", (v) => v.toFixed(2)],
    assists_per_90: ["PD/90", (v) => v.toFixed(2)],
    key_passes_per_90: ["PC/90", (v) => v.toFixed(2)],
    fouls_suffered_per_90: ["Fautes sub./90", (v) => v.toFixed(2)],
    fouls_committed_per_90: ["Fautes com./90", (v) => v.toFixed(2)],
    yellow_cards: ["CJ", (v) => String(Math.round(v))],
    red_cards: ["CR", (v) => String(Math.round(v))],
    cards_total: ["Cartons", (v) => v.toFixed(1)],
    saves: ["Arrêts", (v) => String(Math.round(v))],
    save_pct: ["% arrêts", (v) => `${v.toFixed(1)}%`],
    clean_sheets: ["CS", (v) => String(Math.round(v))],
    goals_conceded: ["BC", (v) => String(Math.round(v))],
    ga_per_90: ["BC/90", (v) => v.toFixed(2)],
    gk_score: ["Score GK", (v) => v.toFixed(1)],
  };

  const ALL_KEYS = GROUPS.flatMap((g) => g.keys);
  const MAX_RADAR_AXES = 9;
  const color = (i) => ["#f08080", "#87ceeb", "#8ee08e", "#f2c94c", "#c79bf2", "#ff9f5a"][i] || `hsl(${(i * 137) % 360} 75% 70%)`;

  const [raw, scoutingMap] = await Promise.all([load("players", []), loadScouting()]);
  const scouting = buildScoutingIndex(scoutingMap);
  const idOf = (p) => `${p.player} (${p.team})`;
  const players = [...new Map(scopeLeaguePlayers(raw).map((p) => [idOf(p), p])).values()];

  let role = ROLES[params.get("pos")] ? params.get("pos") : "ATT";
  let picked = params.getAll("j").map((id) => players.find((p) => idOf(p) === id)).filter((p) => p && roleKey(p) === role);
  let tableMode = "pct"; // "pct" | "raw"
  let pickerOpen = false;

  const defaultMetricsForRole = (r) => ROLES[r][1].split(" ").filter((k) => META[k]);
  const urlMetrics = (params.get("m") || "").split(",").map((s) => s.trim()).filter((k) => META[k]);
  let selectedMetrics = urlMetrics.length ? urlMetrics : defaultMetricsForRole(role);

  let pool = [];
  let pctMap = new Map();

  function isAvailableKey(k, samplePlayer, scSample) {
    if (FOOTY_11_ONLY_KEYS.has(k) && !FOOTY_11_LEAGUES.has(league)) return false;
    return hasMetricData(samplePlayer || {}, scSample, k);
  }

  function compute() {
    const all = players.filter((p) => roleKey(p) === role);
    pool = reliablePool(all);
    const sample = pool[0] || all[0] || {};
    const scSample = findScoutingEntry(scouting, sample);
    selectedMetrics = selectedMetrics.filter((k) => META[k]);
    if (!selectedMetrics.length) selectedMetrics = defaultMetricsForRole(role);

    const activeKeys = selectedMetrics.filter((k) => isAvailableKey(k, sample, scSample));
    const keysForCalc = activeKeys.length ? activeKeys : selectedMetrics;
    pctMap = new Map(
      all.map((p) => {
        const scP = findScoutingEntry(scouting, p);
        return [p, keysForCalc.map((k) => (hasMetricData(p, scP, k) ? percentileOf(p, pool, scouting, k) : null))];
      })
    );
    return keysForCalc;
  }

  function metricPickerHtml() {
    const selectedSet = new Set(selectedMetrics);
    const groupsHtml = GROUPS.map((grp) => {
      const items = grp.keys.map((k) => {
        const disabled = FOOTY_11_ONLY_KEYS.has(k) && !FOOTY_11_LEAGUES.has(league);
        const checked = selectedSet.has(k) && !disabled;
        return `<label class="metric-opt ${disabled ? "is-disabled" : ""}">
          <input type="checkbox" data-metric="${esc(k)}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}>
          <span>${esc(META[k][0])}</span>
        </label>`;
      }).join("");
      return `<div class="metric-group"><b>${esc(grp.title)}</b><div class="metric-opts">${items}</div></div>`;
    }).join("");

    return `<details class="metric-picker" ${pickerOpen ? "open" : ""}>
      <summary>Choisir les stats (${selectedMetrics.length} sélectionnées)</summary>
      <div class="days metric-presets">
        <button type="button" data-preset="role">Stats du poste</button>
        <button type="button" data-preset="all">Toutes les stats</button>
      </div>
      <div class="metric-groups">${groupsHtml}</div>
    </details>`;
  }

  function radar(activeMetrics) {
    const metrics = activeMetrics.slice(0, MAX_RADAR_AXES);
    if (metrics.length < 3) return "";
    const note = activeMetrics.length > MAX_RADAR_AXES
      ? `<p class="meta">Radar limité aux ${MAX_RADAR_AXES} premières stats sélectionnées pour rester lisible ; le tableau affiche toutes les stats cochées.</p>`
      : "";
    const R = 200, c = 280;
    const P = (r, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / metrics.length;
      return [c + Math.cos(a) * r, c + Math.sin(a) * r].map((v) => v.toFixed(1));
    };
    const axes = metrics.map((k, i) => {
      const deg = (i * 360) / metrics.length;
      const turn = deg > 90 && deg < 270 ? deg - 180 : deg;
      return `<line x1="${c}" y1="${c}" x2="${P(R, i)[0]}" y2="${P(R, i)[1]}"/>
        <text transform="translate(${P(R + 24, i)}) rotate(${turn})">${esc(META[k][0])}</text>`;
    }).join("");
    const shapes = picked.map((p, n) => {
      const scP = findScoutingEntry(scouting, p);
      const pts = metrics.map((k, i) => {
        const val = hasMetricData(p, scP, k) ? percentileOf(p, pool, scouting, k) : 0;
        return P((R * val) / 100, i);
      });
      return `<g style="stroke:${color(n)};fill:${color(n)}"><polygon points="${pts.join(" ")}"/>
        ${pts.map(([x, y], i) => {
          const k = metrics[i];
          const val = hasMetricData(p, scP, k) ? percentileOf(p, pool, scouting, k) : 0;
          return `<circle cx="${x}" cy="${y}" r="6"><title>${esc(p.player)} : ${esc(META[k][0])} P${val}</title></circle>`;
        }).join("")}</g>`;
    }).join("");
    return `
      <div class="radar-block">
        <div class="radar-toolbar">
          <h2>Radar de comparaison</h2>
          <button type="button" id="export-radar-png" class="btn-export-png">Export PNG</button>
        </div>
        ${note}
        <svg class="radar" viewBox="0 0 560 560" role="img" aria-label="Radar de comparaison"><circle class="ring" cx="${c}" cy="${c}" r="${R}"/>${axes}${shapes}</svg>
      </div>
    `;
  }

  function fullTable(activeMetrics) {
    if (!picked.length) return "";
    const scOf = (p) => findScoutingEntry(scouting, p);
    const headers = activeMetrics.map((k) => `<th>${esc(META[k][0])}</th>`).join("");
    const body = picked.map((p, n) => {
      const scP = scOf(p);
      const cells = activeMetrics.map((k, idx) => {
        if (!hasMetricData(p, scP, k)) return `<td>—</td>`;
        if (tableMode === "raw") {
          const fmt = META[k][1];
          return `<td>${esc(fmt(getMetricValue(p, scP, k)))}</td>`;
        }
        const pct = pctMap.get(p)?.[idx];
        return `<td><b>${pct == null ? "—" : pct}</b></td>`;
      }).join("");
      return `<tr style="color:${color(n)}"><td class="sticky-col">${playerLink(p.player, p.team)}<br><small>${esc(p.team)}</small></td>${cells}<td><button data-del="${n}" aria-label="Retirer">✕</button></td></tr>`;
    }).join("");
    return `<div class="table-wrap"><table><thead><tr><th class="sticky-col">Joueur</th>${headers}<th></th></tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function similar() {
    const ref = picked[picked.length - 1];
    if (!ref) return "";
    const gap = (p) => (pctMap.get(p) || []).reduce((sum, v, i) => sum + ((v ?? 50) - (pctMap.get(ref)?.[i] ?? 50)) ** 2, 0);
    const near = [...pctMap.keys()]
      .filter((p) => !picked.includes(p) && Number(p.minutes) >= MIN_MINUTES_RELIABILITY)
      .sort((a, b) => gap(a) - gap(b))
      .slice(0, 5);
    return `<h2>Profils proches de ${esc(ref.player)}</h2><div class="similar">${near.map((p) => `<button data-add="${esc(idOf(p))}">${esc(p.player)}<small>${esc(p.team)}</small></button>`).join("")}</div>`;
  }

  function render(message = "") {
    const activeMetrics = compute();
    const query = new URLSearchParams([
      ["l", league],
      ["pos", role],
      ["m", selectedMetrics.join(",")],
      ...picked.map((p) => ["j", idOf(p)]),
    ]);
    history.replaceState(null, "", `comparer.html?${query}`);
    app.innerHTML = `<h1>Comparer des joueurs</h1>
      <div class="days roles">${Object.entries(ROLES).map(([k, [label]]) => `<button data-role="${k}" class="${k === role ? "on" : ""}">${label}</button>`).join("")}</div>
      <p class="meta">Référence : ${esc(ROLE_LABELS[role])}, ${pool.length} joueurs ayant joué au moins ${MIN_MINUTES_RELIABILITY} minutes.</p>
      <div class="days add">
        <input id="name" list="names" placeholder="Nom du joueur…" aria-label="Nom du joueur">
        <button id="add">Ajouter</button>
        <button data-tmode="pct" class="${tableMode === "pct" ? "on" : ""}">Centiles</button>
        <button data-tmode="raw" class="${tableMode === "raw" ? "on" : ""}">Valeurs brutes</button>
      </div>
      ${metricPickerHtml()}
      <datalist id="names">${[...pctMap.keys()].filter((p) => !picked.includes(p)).map((p) => `<option value="${esc(idOf(p))}">`).join("")}</datalist>
      <p class="meta">${message}</p>
      ${!picked.length ? empty("Ajoute au moins un joueur pour afficher le graphique.") : `${fullTable(activeMetrics)}${radar(activeMetrics)}`}
      ${similar()}`;
  }

  function add(text) {
    const q = normKey(text);
    if (!q) return;
    const found = [...pctMap.keys()].filter((p) => !picked.includes(p));
    const p = found.find((x) => idOf(x) === text) || found.find((x) => normKey(x.player).includes(q));
    if (p) picked.push(p);
    render(p ? "" : "Aucun joueur de ce poste ne correspond.");
  }

  app.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.role) { role = b.dataset.role; picked = []; selectedMetrics = defaultMetricsForRole(role); render(); }
    else if (b.dataset.tmode) { tableMode = b.dataset.tmode; render(); }
    else if (b.dataset.preset === "role") { selectedMetrics = defaultMetricsForRole(role); render(); }
    else if (b.dataset.preset === "all") { selectedMetrics = ALL_KEYS.filter((k) => !(FOOTY_11_ONLY_KEYS.has(k) && !FOOTY_11_LEAGUES.has(league))); render(); }
    else if (b.id === "export-radar-png") {
      const svg = app.querySelector("svg.radar");
      exportSvgAsPng(svg, `scoutim-comparaison-${league}-${role.toLowerCase()}.png`);
    }
    else if (b.dataset.del) { picked.splice(Number(b.dataset.del), 1); render(); }
    else if (b.dataset.add) add(b.dataset.add);
    else if (b.id === "add") add(app.querySelector("#name").value);
  };
  app.onchange = (e) => {
    const cb = e.target.closest("input[type='checkbox'][data-metric]");
    if (!cb) return;
    const details = app.querySelector("details.metric-picker");
    pickerOpen = Boolean(details?.open);
    const key = cb.dataset.metric;
    if (cb.checked) {
      if (!selectedMetrics.includes(key)) selectedMetrics.push(key);
    } else {
      selectedMetrics = selectedMetrics.filter((k) => k !== key);
    }
    render();
  };
  app.onkeydown = (e) => { if (e.key === "Enter" && e.target.id === "name") add(e.target.value); };
  render();
})();
