{
  const OFFICES = ["President", "U.S. Senate", "U.S. House", "Governor", "Secretary of State", "Attorney General",
    "State Treasurer", "Auditor of Public Accounts", "Public Service Commissioner", "State Board of Education",
    "University Regents", "Legislature"];
  const COUNTIES = ["Adams", "Antelope", "Arthur", "Banner", "Blaine", "Boone", "Box Butte", "Boyd", "Brown", "Buffalo",
    "Burt", "Butler", "Cass", "Cedar", "Chase", "Cherry", "Cheyenne", "Clay", "Colfax", "Cuming", "Custer", "Dakota",
    "Dawes", "Dawson", "Deuel", "Dixon", "Dodge", "Douglas", "Dundy", "Fillmore", "Franklin", "Frontier", "Furnas",
    "Gage", "Garden", "Garfield", "Gosper", "Grant", "Greeley", "Hall", "Hamilton", "Harlan", "Hayes", "Hitchcock",
    "Holt", "Hooker", "Howard", "Jefferson", "Johnson", "Kearney", "Keith", "Keya Paha", "Kimball", "Knox",
    "Lancaster", "Lincoln", "Logan", "Loup", "Madison", "McPherson", "Merrick", "Morrill", "Nance", "Nemaha",
    "Nuckolls", "Otoe", "Pawnee", "Perkins", "Phelps", "Pierce", "Platte", "Polk", "Red Willow", "Richardson", "Rock",
    "Saline", "Sarpy", "Saunders", "Scotts Bluff", "Seward", "Sheridan", "Sherman", "Sioux", "Stanton", "Thayer",
    "Thomas", "Thurston", "Valley", "Washington", "Wayne", "Webster", "Wheeler", "York"];
  const ARCHIVE = "https://github.com/nebraska-journalism-ai/nebraska-elections-data-archive";

  const $ = (s) => document.querySelector(s);
  const view = $("#view"), q = $("#q"), hits = $("#hits");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const num = (n) => n == null ? "" : n.toLocaleString("en-US");
  const pct = (n, d) => d ? (100 * n / d).toFixed(1) + "%" : "";
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  let E = {}, ELIST = [], R = {}, RLIST = [], P = {}, byPerson = {}, byElection = {};
  const countyCache = {};
  let items = [], current = null;

  const eDate = (e) => { const [y, m, d] = e.date.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
  const eShort = (e) => `${e.year} ${e.type}`;
  const officeRank = (o) => { const i = OFFICES.indexOf(o); return i < 0 ? 99 : i; };
  const dnum = (d) => parseInt((d.match(/\d+/) || ["0"])[0], 10);
  const raceSort = (a, b) => officeRank(a.office) - officeRank(b.office) || dnum(a.district) - dnum(b.district)
    || a.district.localeCompare(b.district) || a.ballot.localeCompare(b.ballot) || a.group.localeCompare(b.group);
  const raceName = (r) => [r.office, r.district, r.term].filter(Boolean).join(", ") + (r.recount ? " (recount)" : "");
  const raceKind = (r) => {
    const bits = [];
    if (r.ballot) bits.push(r.ballot === "Nonpartisan" ? "Nonpartisan ballot" : `${r.ballot} ballot`);
    if (r.group) bits.push(r.group.startsWith("Nonpartisan") ? "nonpartisan voters" : r.group);
    return bits.join(", ");
  };
  const total = (r) => r.cands.reduce((s, c) => s + (c.votes || 0), 0);
  const winMark = (c) => c.win === "True" ? ' <span class="pill">Won</span>' : "";
  const shareCell = (v, t, max) => `<div class="share"><span>${pct(v, t)}</span><i class="bar" style="width:${max ? Math.max(1, 100 * v / max) : 0}%;max-width:120px"></i></div>`;

  async function getJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return res.json();
  }

  async function load() {
    const [els, races, people] = await Promise.all(["data/elections.json", "data/races.json", "data/people.json"].map(getJSON));
    ELIST = els; els.forEach((e) => { E[e.key] = e; });
    RLIST = races; P = people;
    for (const r of races) {
      R[r.id] = r;
      (byElection[r.e] ||= []).push(r);
      r.cands.forEach((c, i) => { if (c.pid) (byPerson[c.pid] ||= []).push([r, i]); });
    }
    Object.values(byElection).forEach((l) => l.sort(raceSort));
    buildIndex();
    route();
  }

  function buildIndex() {
    items = [];
    for (const e of ELIST) if (e.races) items.push({ kind: "Election", label: `${e.year} ${e.type} (${eDate(e)})`, href: `#e-${e.key}`, text: norm(`${e.year} ${e.type} election ${eDate(e)}`), w: 4, t: e.date });
    for (const c of COUNTIES) items.push({ kind: "County", label: `${c} County`, href: `#c-${slug(c)}`, text: norm(`${c} county`), w: 3, t: "" });
    for (const [pid, p] of Object.entries(P)) {
      const races = byPerson[pid] || [];
      const last = races.map(([r]) => E[r.e].date).sort().pop() || "";
      const offices = [...new Set(races.map(([r]) => r.office))].slice(0, 2).join(", ");
      items.push({ kind: "Candidate", label: p.name, sub: offices, href: `#p-${pid}`, text: norm(p.spellings.join(" ") + " " + p.spellings.join(" ").replace(/[’']/g, " ")), w: 2, t: last });
    }
    for (const r of RLIST) {
      const e = E[r.e];
      items.push({ kind: eShort(e), label: raceName(r), sub: raceKind(r), href: `#r-${r.id}`, text: norm(`${raceName(r)} ${r.ballot} ${e.year} ${e.type} ${r.cands.filter((c) => !c.wi).map((c) => c.name).join(" ")} ${r.office === "Legislature" ? "legislative state senate" : ""} ${r.office === "U.S. House" ? "congress congressional" : ""}`), w: 1, t: e.date });
    }
  }

  function search(s) {
    const toks = norm(s).split(" ").filter(Boolean);
    if (!toks.length) return [];
    const out = [];
    for (const it of items) {
      const words = it.text.split(" ");
      let score = 0, ok = true;
      for (const t of toks) {
        if (words.includes(t)) score += 3;
        else if (words.some((w) => w.startsWith(t))) score += 1;
        else { ok = false; break; }
      }
      if (ok) out.push([score * 10 + it.w, it]);
    }
    out.sort((a, b) => b[0] - a[0] || b[1].t.localeCompare(a[1].t));
    return out.slice(0, 12).map((x) => x[1]);
  }

  let sel = -1, shown = [];
  function showHits() {
    shown = search(q.value);
    sel = shown.length ? 0 : -1;
    if (!q.value.trim()) { hits.hidden = true; return; }
    hits.innerHTML = shown.length ? shown.map((it, i) => `<li><a href="${esc(it.href)}" class="${i === sel ? "on" : ""}"><span>${esc(it.label)}${it.sub ? `<span class="note"> &middot; ${esc(it.sub)}</span>` : ""}</span><span class="kind">${esc(it.kind)}</span></a></li>`).join("")
      : `<li class="empty">Nothing matches. Try a last name, a county or a year.</li>`;
    hits.hidden = false;
  }
  q.addEventListener("input", showHits);
  q.addEventListener("keydown", (ev) => {
    if (hits.hidden) return;
    const links = [...hits.querySelectorAll("a")];
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (!links.length) return;
      sel = (sel + (ev.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
      links.forEach((a, i) => a.classList.toggle("on", i === sel));
      links[sel].scrollIntoView({ block: "nearest" });
    } else if (ev.key === "Enter" && sel >= 0 && shown[sel]) {
      ev.preventDefault(); go(shown[sel].href);
    } else if (ev.key === "Escape") { hits.hidden = true; }
  });
  hits.addEventListener("click", (ev) => { const a = ev.target.closest("a"); if (a) { ev.preventDefault(); go(a.getAttribute("href")); } });
  document.addEventListener("click", (ev) => { if (!ev.target.closest(".finder")) hits.hidden = true; });

  function go(h) {
    hits.hidden = true; q.value = "";
    if (location.hash === h) route(); else location.hash = h;
  }

  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    current = null;
    try {
      if (h.startsWith("r-") && R[h.slice(2)]) return raceView(R[h.slice(2)]);
      if (h.startsWith("p-") && P[h.slice(2)]) return personView(h.slice(2));
      if (h.startsWith("e-") && E[h.slice(2)]) return electionView(E[h.slice(2)]);
      if (h.startsWith("c-")) { const c = COUNTIES.find((x) => slug(x) === h.slice(2)); if (c) return countyView(c); }
      startView();
    } finally { window.scrollTo(0, 0); }
  }
  window.addEventListener("hashchange", route);

  const OLD = (e) => e.year < "2000";
  function sourceLine(e) {
    if (/\.zip$/i.test(e.source_url)) {
      const file = e.book_title.replace(/ in [^ ]+\.zip$/i, "");
      return `<p class="note">Source: the Secretary of State's ${esc(eShort(e))} canvass book (a scanned PDF, ${e.pages} pages), the file &ldquo;${esc(file)}&rdquo; inside <a href="${esc(e.source_url)}">this zip file of older books</a>. Votes before 2000 were typed by hand from the page images.</p>`;
    }
    return `<p class="note">Source: the Secretary of State's <a href="${esc(e.source_url)}">${esc(eShort(e))} canvass book</a> (PDF, ${e.pages} pages).</p>`;
  }

  function copyButton(label, csvFn) {
    const id = "copy" + Math.random().toString(36).slice(2, 8);
    setTimeout(() => {
      const b = document.getElementById(id); if (!b) return;
      b.addEventListener("click", () => {
        const out = b.nextElementSibling;
        navigator.clipboard.writeText(csvFn()).then(() => { out.textContent = "Copied. Paste it into a spreadsheet."; })
          .catch(() => { out.textContent = "Your browser didn't allow copying here."; });
      });
    });
    return `<button type="button" class="link" id="${id}">${esc(label)}</button><span class="note" role="status"></span>`;
  }
  const csv = (rows) => rows.map((r) => r.map((v) => /[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : (v ?? "")).join(",")).join("\n");

  function startView() {
    document.title = "Nebraska election results finder";
    const years = [...new Set(ELIST.map((e) => e.year))].sort().reverse();
    const recent = years.filter((y) => y >= "2000"), older = years.filter((y) => y < "2000");
    const cell = (y, t) => {
      const e = ELIST.find((x) => x.year === y && x.type === t);
      if (!e) return "";
      const name = t[0].toUpperCase() + t.slice(1);
      return e.races ? `<a href="#e-${esc(e.key)}">${name}</a>` : `<span title="Not extracted yet">${name}: not yet</span>`;
    };
    const first = years[years.length - 1], last = years[0];
    view.innerHTML = `
      <h1>Who got the votes in Nebraska elections, ${esc(first)} to ${esc(last)}</h1>
      <p class="lede">Every county's votes in ${RLIST.length.toLocaleString("en-US")} races across ${ELIST.filter((e) => e.races).length} elections, from the Secretary of State's canvass books: President, Governor, U.S. Senate and U.S. House in every general election since ${esc(first)}, and from 2000 on the other statewide offices, the Legislature, the State Board of Education and the University Regents too, primaries included.</p>
      <h2>Pick an election</h2>
      <h3>2000 to ${esc(last)}: every race in the book</h3>
      <div class="years">${recent.map((y) => `<div><b>${y}</b>${cell(y, "primary")} ${cell(y, "special")} ${cell(y, "general")}</div>`).join("")}</div>
      <h3>${esc(first)} to 1998: general elections for President, Governor, U.S. Senate and U.S. House</h3>
      <div class="years">${older.map((y) => `<div><b>${y}</b>${cell(y, "general")}</div>`).join("")}</div>
      <h2>Or start with</h2>
      <ul class="examples">
        <li><a href="#r-${esc((byElection["2026-11-03-general"] || []).find((r) => r.office === "Governor")?.id || "")}">The 2026 race for governor, county by county</a></li>
        <li><a href="#r-${esc((byElection["1936-11-03-general"] || []).find((r) => r.office === "U.S. Senate")?.id || "")}">George Norris wins a fifth Senate term as an independent, 1936</a></li>
        <li><a href="#c-lancaster">Every race in Lancaster County</a></li>
        <li><a href="#p-${esc(Object.keys(P).find((k) => P[k].name === "Deb Fischer") || "")}">Every race Deb Fischer has been on the ballot for</a></li>
      </ul>`;
  }

  function electionView(e) {
    document.title = `${eShort(e)} | Nebraska election results finder`;
    const races = byElection[e.key] || [];
    const groups = [];
    for (const r of races) {
      let g = groups.find((x) => x.office === r.office);
      if (!g) groups.push(g = { office: r.office, races: [] });
      g.races.push(r);
    }
    view.innerHTML = `
      <p class="crumb"><a href="#start">All elections</a></p>
      <h1>${esc(eDate(e))} ${esc(e.type)}</h1>
      <p class="sub">${races.length} race${races.length === 1 ? "" : "s"}. ${e.type === "primary" ? "Partisan races are listed once for each party's ballot." : ""}${OLD(e) ? "Only the races for President, Governor, U.S. Senate and U.S. House have been converted from this book." : ""}</p>
      ${sourceLine(e)}
      <div class="groups">${groups.map((g) => `<section><h3>${esc(g.office)}</h3><ul>${g.races.map((r) => {
        const t = total(r), top = r.cands.filter((c) => !c.wi);
        const lead = top[0];
        const label = [r.district, r.term, raceKind(r)].filter(Boolean).join(", ") || (r.recount ? "Recount" : "Statewide");
        return `<li><a href="#r-${esc(r.id)}">${esc(label)}${r.recount ? " (recount)" : ""}</a><span class="note">${lead ? `${esc(lead.name)} ${num(lead.votes)} (${pct(lead.votes, t)})${top.length > 1 ? `, ${top.length} candidates` : ", unopposed"}` : ""}</span></li>`;
      }).join("")}</ul></section>`).join("")}</div>`;
  }

  async function countyData(ekey) {
    return countyCache[ekey] ||= getJSON(`data/counties/${ekey}.json`);
  }

  async function raceView(r) {
    const e = E[r.e], t = total(r), max = Math.max(...r.cands.map((c) => c.votes || 0));
    current = r.id;
    document.title = `${raceName(r)}, ${eShort(e)} | Nebraska election results finder`;
    const sibs = (byElection[r.e] || []).filter((x) => x !== r && x.office === r.office && x.district === r.district && x.term === r.term && x.ballot === r.ballot && (x.group || r.group) && x.group !== r.group && x.recount === r.recount);
    let combined = "";
    if (sibs.length) {
      const all = [r, ...sibs], tally = {};
      for (const x of all) for (const c of x.cands) tally[c.name] = (tally[c.name] || 0) + (c.votes || 0);
      const ct = Object.values(tally).reduce((a, b) => a + b, 0);
      const gname = (x) => x.group || "All other voters";
      combined = `<div class="callout"><p>The book prints this race in ${all.length} parts, one for each group of voters. This page shows <strong>${esc(gname(r))}</strong>. Other part${sibs.length > 1 ? "s" : ""}: ${sibs.map((x) => `<a href="#r-${esc(x.id)}">${esc(gname(x))}</a>`).join(", ")}.</p>
        <p>All groups together: ${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${esc(n)} ${num(v)} (${pct(v, ct)})`).join("; ")}.</p></div>`;
    }
    const notes = [];
    if (r.dinf) notes.push("The book prints no district label for this race. The district is inferred from its counties.");
    if (r.recount) notes.push("These are the recount figures, printed separately from the original count.");
    if (r.printed && norm(r.printed) !== norm(r.office)) notes.push(`Printed title: ${esc(r.printed)}.`);
    view.innerHTML = `
      <p class="crumb"><a href="#start">All elections</a> &rsaquo; <a href="#e-${esc(e.key)}">${esc(eShort(e))}</a></p>
      <h1>${esc(raceName(r))}</h1>
      <p class="sub">${esc(eDate(e))} ${esc(e.type)}${raceKind(r) ? `, ${esc(raceKind(r))}` : ""}. ${num(t)} votes for candidates.</p>
      ${notes.map((n) => `<p class="note">${n}</p>`).join("")}
      ${combined}
      <div class="table-wrap"><table class="stack lead"><thead><tr><th>Candidate</th><th>Party</th><th class="n">Votes</th><th>Share</th></tr></thead><tbody>
        ${r.cands.map((c) => `<tr><td>${c.pid && !c.wi ? `<a href="#p-${esc(c.pid)}">${esc(c.name)}</a>` : esc(c.name)}${winMark(c)}${c.wi ? ' <span class="note">(all write-ins)</span>' : ""}</td><td>${esc(c.party)}</td><td class="n">${num(c.votes)}</td><td>${shareCell(c.votes || 0, t, max)}</td></tr>`).join("")}
      </tbody></table></div>
      <h2>By county</h2>
      <div id="by-county"><p class="note">Loading counties&hellip;</p></div>
      ${sourceLine(e)}`;
    let data;
    try { data = (await countyData(r.e))[r.id] || {}; } catch (err) { $("#by-county").innerHTML = `<p class="note">The county figures didn't load. Try reloading the page.</p>`; return; }
    if (current !== r.id) return;
    const rows = Object.entries(data).sort((a, b) => a[0].localeCompare(b[0]));
    const head = r.cands.map((c) => c.name);
    $("#by-county").innerHTML = rows.length < 2 && rows.every(([c]) => c === "Total")
      ? `<p class="note">The book prints no county breakdown for this race.</p>`
      : `<div class="scroll"><table class="wide"><thead><tr><th>County</th>${head.map((n) => `<th class="n">${esc(n)}</th>`).join("")}<th class="n">Leader's share</th></tr></thead><tbody>
        ${rows.map(([cty, row]) => {
          const ct = row.v.reduce((s, v) => s + (v || 0), 0), hi = Math.max(...row.v.map((v) => v || 0));
          const cs = COUNTIES.includes(cty) ? `<a href="#c-${esc(slug(cty))}">${esc(cty)}</a>` : esc(cty);
          return `<tr><th>${cs}${row.p ? ` <span class="note">(${esc(row.p)} precincts)</span>` : ""}</th>${row.v.map((v) => `<td class="n">${v === hi && hi > 0 ? `<strong>${num(v)}</strong>` : num(v)}</td>`).join("")}<td class="n">${pct(hi, ct)}</td></tr>`;
        }).join("")}
      </tbody></table></div>
      <p class="tools">${copyButton("Copy this table as CSV", () => csv([["county", "precincts_in_district", ...head], ...rows.map(([c, row]) => [c, row.p, ...row.v]), ["Total", "", ...r.cands.map((c) => c.votes)]]))}</p>`;
  }

  function personView(pid) {
    const p = P[pid], list = (byPerson[pid] || []).slice().sort((a, b) => E[b[0].e].date.localeCompare(E[a[0].e].date) || raceSort(a[0], b[0]));
    document.title = `${p.name} | Nebraska election results finder`;
    const others = p.spellings.filter((s) => s !== p.name);
    view.innerHTML = `
      <p class="crumb"><a href="#start">All elections</a></p>
      <h1>${esc(p.name)}</h1>
      <p class="sub">On the ballot in ${list.length} race${list.length === 1 ? "" : "s"}${list.length ? `, ${E[list[list.length - 1][0].e].year} to ${E[list[0][0].e].year}` : ""}.</p>
      ${others.length ? `<p class="note">Also printed as ${others.map(esc).join("; ")}.${p.review ? " Grouping these spellings as one person is still being checked." : ""}</p>` : ""}
      <div class="table-wrap"><table class="stack"><thead><tr><th>Election</th><th>Race</th><th class="n">Votes</th><th>Share</th><th>Place</th></tr></thead><tbody>
      ${list.map(([r, i]) => {
        const c = r.cands[i], t = total(r), field = r.cands.filter((x) => !x.wi);
        const place = field.filter((x) => (x.votes || 0) > (c.votes || 0)).length + 1;
        return `<tr><td><a href="#e-${esc(r.e)}">${esc(eShort(E[r.e]))}</a></td><td><a href="#r-${esc(r.id)}">${esc(raceName(r))}</a>${raceKind(r) ? `<span class="note">, ${esc(raceKind(r))}</span>` : ""}${c.name !== p.name ? `<span class="note"> as ${esc(c.name)}</span>` : ""}${winMark(c)}</td><td class="n">${num(c.votes)}</td><td>${pct(c.votes, t)}</td><td>${field.length > 1 ? `${place} of ${field.length}` : "Unopposed"}</td></tr>`;
      }).join("")}
      </tbody></table></div>
      <p class="note">Place is by votes in that table, not the outcome. Some races elect more than one person, and some primaries print the vote in two groups.</p>`;
  }

  async function countyView(county) {
    const withData = ELIST.filter((e) => e.races).slice().reverse();
    const key = sessionStorageGet(`county-e`) && E[sessionStorageGet(`county-e`)]?.races ? sessionStorageGet(`county-e`) : withData[0].key;
    const token = (current = `c-${county}`);
    document.title = `${county} County | Nebraska election results finder`;
    view.innerHTML = `
      <p class="crumb"><a href="#start">All elections</a></p>
      <h1>${esc(county)} County</h1>
      <p class="sub">How ${esc(county)} County voted in each race on its ballot.</p>
      <label for="pick-e">Election</label><br>
      <select id="pick-e" class="pick">${withData.map((e) => `<option value="${esc(e.key)}"${e.key === key ? " selected" : ""}>${esc(eShort(e))} (${esc(eDate(e))})</option>`).join("")}</select>
      <div id="county-races"><p class="note">Loading&hellip;</p></div>`;
    const draw = async (ek) => {
      sessionStorageSet("county-e", ek);
      let data;
      try { data = await countyData(ek); } catch (err) { $("#county-races").innerHTML = `<p class="note">These results didn't load. Try reloading the page.</p>`; return; }
      if (current !== token) return;
      const races = (byElection[ek] || []).filter((r) => data[r.id] && data[r.id][county]);
      const groups = [];
      for (const r of races) {
        let g = groups.find((x) => x.office === r.office);
        if (!g) groups.push(g = { office: r.office, races: [] });
        g.races.push(r);
      }
      $("#county-races").innerHTML = !races.length ? `<p class="note">No races with county figures for ${esc(county)} County in this election.</p>`
        : `<div class="groups">${groups.map((g) => `<section><h3>${esc(g.office)}</h3><ul>${g.races.map((r) => {
          const row = data[r.id][county], ct = row.v.reduce((s, v) => s + (v || 0), 0);
          const label = [r.district, r.term, raceKind(r)].filter(Boolean).join(", ") || "Statewide";
          return `<li><a href="#r-${esc(r.id)}">${esc(label)}</a>${row.p ? ` <span class="note">(${esc(row.p)} precincts in the district)</span>` : ""}<span class="note">${r.cands.map((c, i) => `${esc(c.name)} ${num(row.v[i])} (${pct(row.v[i] || 0, ct)})`).join("; ")}</span></li>`;
        }).join("")}</ul></section>`).join("")}</div>
        ${sourceLine(E[ek])}`;
    };
    $("#pick-e").addEventListener("change", (ev) => draw(ev.target.value));
    draw(key);
  }

  function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* not available */ } }

  load().catch((err) => {
    view.innerHTML = `<p class="note">The results didn't load. Try reloading the page.</p>`;
    console.error(err);
  });
}
