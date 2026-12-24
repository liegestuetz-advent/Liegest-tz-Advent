"use strict";

// ---------- Challenge-Plan ----------
const YEAR = 2026;
const START = new Date(YEAR, 10, 21), END = new Date(YEAR, 11, 24);
const pad = n => String(n).padStart(2, "0");
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
function goalFor(d) {
  if (d < START || d > END) return 0;
  if (d.getMonth() === 10 && d.getDate() === 21) return 10;
  if (d.getMonth() === 10) return 50;
  return 100;
}
const DAYS = [];
for (let d = new Date(START); d <= END; d.setDate(d.getDate() + 1)) DAYS.push(key(d));
const todayKey = () => key(new Date());
const fmtDate = k => fromKey(k).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
const $ = id => document.getElementById(id);

// ---------- Zustand ----------
const params = new URLSearchParams(location.search);
let sb = null, uid = null, pid = null, joined = false, isAdmin = false;
let armedDelete = null;            // id, bei der „Löschen?“ gerade auf Bestätigung wartet
let myNick = "";
let myCounts = loadLocal();        // {"2026-11-27": 45}
let people = [];                   // [{id, nick, counts}]
let selected = clampSel();
const dirtyDays = new Set();
let saveTimer = null, saving = false;
const undoStack = [];
// Ab 26.12., 0 Uhr ist Eintragen gesperrt. Entscheidend ist die Datenbank (sperre.sql), hier geht es nur um die Anzeige.
const LOCK_AT = Date.parse("2026-12-26T00:00:00+01:00");
let serverLocked = false;
const isLocked = () => serverLocked || Date.now() >= LOCK_AT;
let pendingAdd = parseInt(params.get("add"), 10) || 0;

function loadLocal() { try { return JSON.parse(localStorage.getItem("lg-counts") || "{}") || {}; } catch { return {}; } }
function saveLocal() { try { localStorage.setItem("lg-counts", JSON.stringify(myCounts)); } catch {} }
function clampSel() {
  const t = todayKey();
  if (t < DAYS[0]) return DAYS[0];
  if (t > DAYS[DAYS.length - 1]) return DAYS[DAYS.length - 1];
  return t;
}

function statsOf(counts) {
  counts = counts || {};
  const t = todayKey();
  let total = 0, met = 0, past = 0;
  for (const k of DAYS) {
    const n = counts[k] || 0; total += n;
    if (k <= t) { past++; if (n >= goalFor(fromKey(k))) met++; }
  }
  let i = DAYS.indexOf(t > DAYS[DAYS.length - 1] ? DAYS[DAYS.length - 1] : t);
  if (i >= 0 && (counts[DAYS[i]] || 0) < goalFor(fromKey(DAYS[i]))) i--;   // heute noch offen → ab gestern zählen
  let streak = 0;
  while (i >= 0 && (counts[DAYS[i]] || 0) >= goalFor(fromKey(DAYS[i]))) { streak++; i--; }
  return { total, met, past, streak, today: counts[t] || 0, todayGoal: goalFor(fromKey(t)) };
}

function toast(msg) {
  const el = $("toast"); el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2200);
}

// ---------- Darstellung ----------
function render() {
  const t = todayKey();
  const ph = $("phase");
  if (t < DAYS[0]) ph.textContent = "Startet am 21.11.";
  else if (t > DAYS[DAYS.length - 1]) ph.textContent = "Challenge beendet";
  else { const left = DAYS.length - DAYS.indexOf(t) - 1; ph.textContent = left === 0 ? "Letzter Tag!" : `Noch ${left} Tage`; }

  const g = goalFor(fromKey(selected)), n = myCounts[selected] || 0;
  $("doneN").textContent = n;
  $("goalN").textContent = `von ${g}`;
  const C = 2 * Math.PI * 52, bar = $("bar");
  bar.style.strokeDasharray = C;
  bar.style.strokeDashoffset = C * (1 - Math.min(1, g ? n / g : 0));
  $("ring").classList.toggle("done", g > 0 && n >= g);
  $("dayLabel").textContent = selected === t ? "Heute" : (selected < t ? (isLocked() ? "Rückblick" : "Nachtragen") : "Vorschau");
  $("dayDate").textContent = fmtDate(selected);
  const st = $("dayStatus");
  if (n >= g) { st.textContent = n > g ? `Geschafft, ${n - g} extra 💪` : "Tagesziel geschafft"; st.className = "status ok"; }
  else { st.textContent = isLocked() ? "Tagesziel nicht erreicht" : `Noch ${g - n} bis zum Ziel`; st.className = "status"; }
  const locked = isLocked(), over = t > DAYS[DAYS.length - 1];
  $("lockNote").hidden = !locked && !over;
  $("lockNote").textContent = locked ? "Die Challenge ist abgeschlossen, Eintragen ist nicht mehr möglich." : "Nachtragen geht noch bis 25. Dezember, 24 Uhr.";
  $("calNote").textContent = locked ? "Tippe einen Tag, um ihn anzusehen" : "Tippe einen Tag, um nachzutragen";
  $("undo").disabled = $("undoW").disabled = $("customN").disabled = locked;
  const future = selected > t;
  document.querySelectorAll("[data-add],#customForm button[type=submit]").forEach(b => b.disabled = future || locked || !sb);

  const s = statsOf(myCounts);
  $("sTotal").textContent = s.total.toLocaleString("de-DE");
  $("sStreak").textContent = s.streak;
  $("sDays").textContent = `${s.met}/${s.past}`;

  const cal = $("cal"); cal.textContent = "";
  ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach(w => { const e = document.createElement("div"); e.className = "wd"; e.textContent = w; cal.appendChild(e); });
  const offset = (START.getDay() + 6) % 7;
  for (let i = 0; i < offset; i++) { const e = document.createElement("div"); e.className = "d empty"; cal.appendChild(e); }
  for (const k of DAYS) {
    const d = fromKey(k), gg = goalFor(d), nn = myCounts[k] || 0;
    const b = document.createElement("button"); b.type = "button"; b.className = "d";
    if (k > t) b.classList.add("future");
    else if (nn >= gg) b.classList.add("done");
    else if (nn > 0) b.classList.add("part");
    else if (k < t) b.classList.add("miss");
    if (k === selected) b.classList.add("sel");
    const sn = document.createElement("span"); sn.className = "n"; sn.textContent = d.getDate();
    const sg = document.createElement("span"); sg.className = "g"; sg.textContent = k > t ? gg : nn;
    b.append(sn, sg);
    b.setAttribute("aria-label", `${fmtDate(k)}: ${nn} von ${gg}`);
    b.onclick = () => { selected = k; render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    cal.appendChild(b);
  }
  renderBoard();
}

function colorFor(id) {
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 45% 42%)`;
}

function renderBoard() {
  const board = $("board");
  const list = people.map(p => p.id === pid ? { ...p, nick: myNick || p.nick, counts: myCounts } : p);
  list.forEach(p => p.s = statsOf(p.counts));
  list.sort((a, b) => b.s.total - a.s.total || b.s.streak - a.s.streak || a.nick.localeCompare(b.nick));
  $("boardNote").textContent = list.length ? `${list.length} dabei` : "";
  board.textContent = "";
  if (!list.length) {
    const p = document.createElement("p"); p.className = "note";
    p.textContent = sb ? "Noch niemand dabei. Tritt bei und sei die Nummer 1." : "Die Rangliste ist offline nicht verfügbar.";
    board.appendChild(p);
  }
  list.forEach((p, i) => {
    const row = document.createElement("div"); row.className = "p" + (p.id === pid ? " me" : "");
    const rk = document.createElement("span"); rk.className = "rk"; rk.textContent = i + 1;
    const av = document.createElement("span"); av.className = "av"; av.style.background = colorFor(p.id);
    av.textContent = (p.nick || "?").trim().charAt(0).toUpperCase();
    const mid = document.createElement("div"); mid.style.minWidth = "0";
    const nm = document.createElement("div"); nm.className = "nm"; nm.textContent = (p.nick || "Teilnehmer") + (p.id === pid ? " (du)" : "");
    const meta = document.createElement("div"); meta.className = "meta";
    meta.textContent = `Heute ${p.s.today}/${p.s.todayGoal} · ${p.s.streak} Tage Serie · ${p.s.met}/${p.s.past} Ziele`;
    const mini = document.createElement("div"); mini.className = "mini";
    const f = document.createElement("div"); f.style.width = (p.s.todayGoal ? Math.min(100, p.s.today / p.s.todayGoal * 100) : 0) + "%";
    mini.appendChild(f); mid.append(nm, meta, mini);
    const tot = document.createElement("span"); tot.className = "tot"; tot.textContent = p.s.total.toLocaleString("de-DE");
    row.append(rk, av, mid, tot);
    if (isAdmin && p.id !== pid) {
      const del = document.createElement("button"); del.type = "button";
      del.className = "del" + (armedDelete === p.id ? " armed" : "");
      del.textContent = armedDelete === p.id ? "Löschen?" : "✕";
      del.setAttribute("aria-label", `${p.nick || "Teilnehmer"} löschen`);
      del.onclick = () => removePerson(p);
      row.appendChild(del); row.classList.add("admin");
    }
    board.appendChild(row);
    if (p.id === pid) $("wRank").textContent = `Platz ${i + 1} von ${list.length} · ${p.s.total.toLocaleString("de-DE")} gesamt`;
  });
}

// ---------- Eintragen ----------
function add(n) {
  if (!sb) return;
  if (isLocked()) { toast("Eintragen ist geschlossen"); return; }
  if (!joined) { toast("Bitte zuerst beitreten"); $("joinCard").hidden = false; $("nick").focus(); return; }
  if (selected > todayKey()) return;
  const prev = myCounts[selected] || 0;
  const next = Math.max(0, Math.min(2000, prev + n));
  if (next === prev) { toast(n < 0 ? "Schon bei 0" : "Maximum erreicht"); return; }
  undoStack.push({ k: selected, prev });
  setCount(selected, next);
  const g = goalFor(fromKey(selected));
  if (n < 0) toast(`${prev - next} abgezogen`);
  else toast(prev < g && next >= g ? "Tagesziel geschafft! 🎄" : `+${n} gespeichert`);
}
function undo() {
  if (isLocked()) return;
  const h = undoStack.pop();
  if (!h) { toast("Nichts rückgängig zu machen"); return; }
  selected = h.k; setCount(h.k, h.prev); toast("Rückgängig gemacht");
}
function setCount(k, v) {
  myCounts = { ...myCounts, [k]: v }; saveLocal();
  dirtyDays.add(k); render();
  clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700);
}
async function flush() {
  if (!sb || !pid || !dirtyDays.size) return;
  if (saving) { saveTimer = setTimeout(flush, 400); return; }
  saving = true;
  const days = [...dirtyDays]; dirtyDays.clear();
  const rows = days.map(day => ({ user_id: pid, day, count: myCounts[day] || 0 }));
  const { error } = await sb.from("entries").upsert(rows, { onConflict: "user_id,day" });
  saving = false;
  if (error) {
    const open = await sb.rpc("entries_open");
    if (open.data === false) {           // zu spät: Stand vom Server zeigen statt endlos neu zu versuchen
      serverLocked = true; dirtyDays.clear(); undoStack.length = 0;
      toast("Nicht gespeichert: Eintragen ist geschlossen");
      loadAll(); return;
    }
    days.forEach(d => dirtyDays.add(d));
    toast("Speichern fehlgeschlagen, neuer Versuch …");
    saveTimer = setTimeout(flush, 3000 + Math.random() * 2000);
  }
}

// ---------- Verwaltung (nur Admins) ----------
async function removePerson(p) {
  if (armedDelete !== p.id) {           // erster Tipp: Bestätigung anfordern
    armedDelete = p.id; renderBoard();
    clearTimeout(removePerson.t); removePerson.t = setTimeout(() => { armedDelete = null; renderBoard(); }, 4000);
    return;
  }
  armedDelete = null; clearTimeout(removePerson.t);
  const { error, count } = await sb.from("participants").delete({ count: "exact" }).eq("id", p.id);
  if (error || !count) { toast("Löschen fehlgeschlagen"); renderBoard(); return; }
  people = people.filter(x => x.id !== p.id);
  toast(`${p.nick || "Teilnehmer"} gelöscht`);
  render();
}
async function checkAdmin() {
  if (!uid) return;
  const { data } = await sb.rpc("is_admin");
  isAdmin = data === true;
}

// ---------- Laden ----------
async function loadAll() {
  const { data, error } = await sb.from("participants").select("id,nick,entries(day,count)");
  if (error) { $("boardNote").textContent = "Rangliste gerade nicht erreichbar"; return; }
  people = data.map(p => {
    const counts = {}; (p.entries || []).forEach(e => counts[e.day] = e.count);
    return { id: p.id, nick: p.nick || "", counts };
  });
  const mine = people.find(p => p.id === pid);
  if (!mine && joined) {            // von einem Admin entfernt
    joined = false; dirtyDays.clear(); myCounts = {}; saveLocal();
  }
  if (mine) {
    joined = true; myNick = mine.nick;
    // Server-Stand übernehmen, außer für Tage, die gerade noch gespeichert werden
    const merged = { ...mine.counts };
    dirtyDays.forEach(d => merged[d] = myCounts[d] || 0);
    myCounts = merged; saveLocal();
  }
  $("joinCard").hidden = joined;
  $("nick2").value = myNick;
  render();
  runPendingAdd();
}
let reloadTimer = null;
const scheduleReload = () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(loadAll, 500); };

function runPendingAdd() {
  if (!pendingAdd || !joined) return;
  const n = pendingAdd; pendingAdd = 0;
  params.delete("add");
  history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params : ""));
  selected = clampSel();
  if (todayKey() >= DAYS[0] && todayKey() <= DAYS[DAYS.length - 1]) add(n);
}

// Name eingeben = anmelden: Gibt es den Namen schon, macht man als diese Person weiter.
let joining = false;
async function join(nick) {
  nick = nick.trim().slice(0, 24);
  if (!nick || joining || !sb) return;
  joining = true;
  document.querySelectorAll("#joinForm button, #nickForm button").forEach(b => b.disabled = true);
  try {
    if (!uid) {
      const { data, error } = await sb.auth.signInAnonymously();
      if (error) { toast("Beitreten fehlgeschlagen: " + error.message); return; }
      uid = data.user.id;
    }
    const { data, error } = await sb.rpc("join_challenge", { p_nick: nick });
    if (error || !data) { toast("Beitreten fehlgeschlagen" + (error ? ": " + error.message : "")); return; }
    pid = data.id; joined = true; myNick = data.nick;
    // Alten Stand dieses Browsers verwerfen, es zählt der Stand vom Server
    dirtyDays.clear(); undoStack.length = 0; myCounts = {}; saveLocal();
    toast(data.existing ? `Willkommen zurück, ${data.nick}!` : `Willkommen, ${data.nick}!`);
    await checkAdmin();
    await loadAll();
  } finally {
    joining = false;
    document.querySelectorAll("#joinForm button, #nickForm button").forEach(b => b.disabled = false);
  }
}

// ---------- Start ----------
document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => add(Number(b.dataset.add))));
$("customForm").addEventListener("submit", e => {
  e.preventDefault(); const v = parseInt($("customN").value, 10);
  if (v > 0) { add(v); $("customN").value = ""; }
});
$("undo").onclick = undo; $("undoW").onclick = undo;
$("joinForm").addEventListener("submit", e => { e.preventDefault(); join($("nick").value); });
$("nickForm").addEventListener("submit", async e => {
  e.preventDefault();
  const nick = $("nick2").value.trim().slice(0, 24);
  if (!nick) return;
  if (!joined) { join(nick); return; }
  const { error } = await sb.from("participants").update({ nick }).eq("id", pid);
  if (error) toast(error.code === "23505" ? "Diesen Namen gibt es schon" : "Name konnte nicht gespeichert werden"); else { myNick = nick; toast("Name gespeichert"); render(); }
});
if (params.get("view") === "widget" || location.hash === "#widget") document.body.classList.add("widget");

// War die App beim Ende der Challenge offen, zur Auswertung wechseln (nicht mitten im Eintragen oder Speichern).
const autoResults = !location.search && !location.hash;
function maybeResults() {
  if (!autoResults || Date.now() < Date.parse("2026-12-25T00:00:00+01:00")) return;
  if (dirtyDays.size || saving || document.activeElement?.tagName === "INPUT") return;
  location.replace("auswertung.html");
}
setInterval(maybeResults, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) maybeResults(); });

setInterval(() => { const c = clampSel(); if (c !== render.lastToday) { render.lastToday = c; selected = c; render(); } }, 60000);
render.lastToday = selected;
render();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

(async () => {
  const cfg = window.APP_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase) {
    $("setupCard").hidden = !(!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY);
    if (window.supabase === undefined) $("boardNote").textContent = "Offline";
    render(); return;
  }
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const { data } = await sb.auth.getSession();
  uid = data.session?.user?.id || null;
  if (uid) { const r = await sb.rpc("my_participant"); pid = r.data || null; }
  if (!pid) $("joinCard").hidden = false;
  await checkAdmin();
  await loadAll();
  sb.channel("challenge")
    .on("postgres_changes", { event: "*", schema: "public", table: "entries" }, scheduleReload)
    .on("postgres_changes", { event: "*", schema: "public", table: "participants" }, scheduleReload)
    .subscribe();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { scheduleReload(); flush(); } });
  setInterval(() => { if (!document.hidden) loadAll(); }, 60000);
})();
