"use strict";
// Auswertung: Top 5 je Kategorie. Liest nur, ändert nichts.
const ENDS_AT = Date.parse("2026-12-25T00:00:00+01:00");   // steht auch in index.html und app.js
const LOCK_AT = Date.parse("2026-12-26T00:00:00+01:00");   // ab dann ist Nachtragen gesperrt (sperre.sql)
const TOP = 5;
const pad = n => String(n).padStart(2, "0");
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const goalFor = k => k === "2026-11-21" ? 10 : k < "2026-12-01" ? 50 : 100;
const DAYS = [];
for (let d = new Date(2026, 10, 21); d <= new Date(2026, 11, 24); d.setDate(d.getDate() + 1)) DAYS.push(key(d));
const fmt = n => n.toLocaleString("de-DE");
const fmtShort = k => fromKey(k).toLocaleDateString("de-DE", { day: "numeric", month: "numeric" });
const fmtLong = k => fromKey(k).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
const tage = n => `${n} ${n === 1 ? "Tag" : "Tage"}`;
const $ = id => document.getElementById(id);
function h(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

function statsOf(p) {
  const c = {}; for (const e of p.entries || []) c[e.day] = e.count;
  const s = { id: p.id, nick: p.nick || "Teilnehmer", total: 0, days: 0, streak: 0, from: "", to: "", best: 0, bestDay: "" };
  let run = 0, start = "";
  for (const k of DAYS) {
    const n = c[k] || 0; s.total += n;
    if (n > s.best) { s.best = n; s.bestDay = k; }
    if (n >= goalFor(k)) {
      s.days++; if (!run++) start = k;
      if (run > s.streak) { s.streak = run; s.from = start; s.to = k; }
    } else run = 0;
  }
  return s;
}

// Gleicher Wert = gleicher Platz. Wer sich Platz 5 teilt, wird mit angezeigt.
function ranking(list, field) {
  const sorted = list.filter(s => s[field] > 0).sort((a, b) => b[field] - a[field] || b.total - a.total || a.nick.localeCompare(b.nick));
  let rank = 0;
  return sorted.map((s, i) => { if (!i || s[field] !== sorted[i - 1][field]) rank = i + 1; return { s, rank }; }).filter(r => r.rank <= TOP);
}

function colorFor(id) { let x = 0; for (const c of id) x = (x * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${x % 360} 45% 42%)`; }

function fill(boxId, rows, field, metaOf) {
  const box = $(boxId); box.textContent = "";
  if (!rows.length) { box.append(h("p", "note", "Noch keine Einträge.")); return; }
  for (const { s, rank } of rows) {
    const row = h("div", "p" + (rank === 1 ? " first" : ""));
    const av = h("span", "av", s.nick.trim().charAt(0).toUpperCase()); av.style.background = colorFor(s.id);
    const mid = h("div", "mid"), mini = h("div", "mini"), bar = h("div");
    bar.style.width = s[field] / rows[0].s[field] * 100 + "%"; mini.append(bar);
    mid.append(h("div", "nm", s.nick), h("div", "meta", metaOf(s)), mini);
    row.append(h("span", "rk", rank), av, mid, h("span", "tot", fmt(s[field])));
    box.append(row);
  }
}

function render(people) {
  const ended = Date.now() >= ENDS_AT, final = Date.now() >= LOCK_AT, list = people.map(statsOf);
  const total = ranking(list, "total"), winners = total.filter(r => r.rank === 1);
  $("state").textContent = final ? "Endstand" : ended ? "Vorläufiger Endstand" : "Zwischenstand";
  $("toApp").textContent = final ? "Zur App: eigene Werte ansehen" : ended ? "Zur App: Werte ansehen und nachtragen" : "Zur App";
  $("winLabel").textContent = final ? "Gesamtsieg" : ended ? "Gesamtsieg (vorläufig)" : "Führt gerade";
  $("winName").textContent = winners.map(r => r.s.nick).join(" & ") || "–";
  $("winTotal").textContent = winners.length ? `${fmt(winners[0].s.total)} Liegestütze` : "";
  fill("bTotal", total, "total", s => `${tage(s.days)} geschafft`);
  fill("bDays", ranking(list, "days"), "days", s => `von ${DAYS.length} Tagen · ${fmt(s.total)} Liegestütze`);
  fill("bStreak", ranking(list, "streak"), "streak", s => s.streak === 1 ? `am ${fmtShort(s.from)}` : `${fmtShort(s.from)} bis ${fmtShort(s.to)}`);
  fill("bBest", ranking(list, "best"), "best", s => fmtLong(s.bestDay));
  const active = list.filter(s => s.total > 0);
  $("sumNote").textContent = `Zusammen ${fmt(active.reduce((a, s) => a + s.total, 0))} Liegestütze von ${active.length} Leuten. Bei Gleichstand teilt man sich den Platz.`
    + (final ? "" : " Nachtragen geht bis 25. Dezember, 24 Uhr, danach steht der Endstand fest.");
  $("msg").hidden = true; $("results").hidden = false;
}

async function load() {
  try {
    const cfg = window.APP_CONFIG;
    const r = await fetch(`${cfg.SUPABASE_URL}/rest/v1/participants?select=id,nick,entries(day,count)`, { headers: { apikey: cfg.SUPABASE_ANON_KEY }, cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    render(await r.json());
  } catch {
    if ($("results").hidden) $("msg").textContent = "Die Auswertung ist gerade nicht erreichbar. Neuer Versuch in einer Minute.";
  }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
