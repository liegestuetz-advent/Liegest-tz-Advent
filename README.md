# Liegestütz-Advent (Web-App)

Liegestütz-Challenge vom 21.11. bis 24.12.2026 mit Rangliste für Freunde.
Läuft im Browser auf iPhone und Android und lässt sich als App auf den Home-Bildschirm legen.

- Plan: 21.11. → 10 · 22.–30.11. → 50/Tag · 1.–24.12. → 100/Tag (2.860 insgesamt)
- Anmeldung nur mit Spitzname, kein Konto nötig
- Live-Rangliste, Kalender zum Nachtragen, Serie und Statistik
- Widget-Ansicht: `…/?view=widget`
- Auswertung: `…/auswertung.html` mit Top 5 (Gesamt, geschaffte Tage, längste Serie, bester Tag).
  Ab 25.12.2026, 0 Uhr leitet die Hauptseite dorthin; die App bleibt unter `…/?app=1` erreichbar.
- Eintragen und Nachtragen geht bis 25.12.2026, 24 Uhr. Danach sperrt die Datenbank (`sperre.sql`).
- Android: App-Symbol lange drücken → „+10“ / „+25“ direkt eintragen

## 1. Datenbank einrichten (Supabase, kostenlos)

1. Auf <https://supabase.com> ein Konto anlegen → **New project** (Region: Frankfurt, Passwort beliebig).
2. Links **SQL Editor** → Inhalt von `supabase.sql` einfügen → **Run**.
3. Links **Authentication → Sign In / Providers** → **Allow anonymous sign-ins** einschalten → Speichern.
4. **Project Settings → API** (bzw. „Data API“ / „API Keys“): **Project URL** und den **anon public** Key kopieren
   und in `config.js` eintragen.

Der anon-Key darf öffentlich auf GitHub liegen. Die Regeln aus `supabase.sql` sorgen dafür,
dass alle die Rangliste lesen, aber jeder nur seine eigenen Zahlen ändern kann.

## 2. Auf GitHub Pages veröffentlichen

**Variante A: im Browser (am einfachsten)**
1. Auf <https://github.com> → **New repository**, Name z. B. `liegestuetz-advent`, **Public** → Create.
2. **uploading an existing file** anklicken und alle Dateien und den Ordner `icons` aus diesem Ordner hineinziehen → **Commit changes**.
3. **Settings → Pages** → Source: **Deploy from a branch**, Branch **main**, Ordner **/ (root)** → Save.
4. Nach 1–2 Minuten ist die App unter `https://DEIN-NAME.github.io/liegestuetz-advent/` erreichbar.

**Variante B: mit git im Terminal**
```bash
cd ~/Schreibtisch/liegestuetz-web
git init -b main
git add .
git commit -m "Liegestütz-Advent"
git remote add origin https://github.com/DEIN-NAME/liegestuetz-advent.git
git push -u origin main
```
Danach wie oben Schritt 3.

## 3. Auf dem Handy installieren

- **iPhone:** Link in **Safari** öffnen → Teilen-Symbol → **Zum Home-Bildschirm**.
- **Android:** Link in **Chrome** öffnen → **⋮ → App installieren** (oder „Zum Startbildschirm hinzufügen“).

Echte Homescreen-Widgets kann eine Web-App nicht anbieten. Die Widget-Ansicht und die
Android-Schnellaktionen sind der schnellste Weg zum Eintragen.

## Gut zu wissen

- Die Teilnahme ist an den Browser gebunden. Wer Browserdaten löscht oder das Handy wechselt, startet neu.
  Auf dem iPhone sind Safari und die Home-Bildschirm-App getrennt: am besten nur über das App-Symbol eintragen.
- Kostenlose Supabase-Projekte pausieren nach 7 Tagen ohne Nutzung. Während der Challenge passiert das nicht.
- Teilnehmer entfernen: Supabase → **Table Editor → participants** → Zeile löschen.
- Nach Änderungen an den Dateien in `sw.js` die Versionsnummer (`liegestuetz-v1`) hochzählen,
  damit alle Handys die neue Version laden.
