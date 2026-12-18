# Student+ Frontend

Webový a WebView klient pro **[Student+](https://baka.hyperlandia.cz/download)** — rychlé rozhraní pro školní systémy **Bakaláři** a **EduPage**, jídelnu **Strava.cz** / **EduPage Jídelna**, dopravní spoje a integrovaný **Qero** chat.

---

## Hlavní funkce

* **Rozvrh a známky:** Aktuální i stálý rozvrh hodin, export rozvrhu do PNG, průběžné známky, výpočty vážených průměrů a simulátor nových známek.
* **Úkoly, absence a Komens:** Přehled domácích úkolů, detailní absence včetně omluvenek, školní zprávy a nástěnka.
* **Jídelna a doprava:** Objednávání obědů přes **Strava.cz** nebo **EduPage Jídelna** a chytré vyhledávání spojů do školy i po vyučování.
* **AMOLED & rychlost:** Výchozí čistě černé téma (`#000000`), plynulá gesta a okamžitý start v Android aplikaci i prohlížeči.
* **Veřejné demo a stažení:** Interaktivní ukázka bez přihlášení na `/demo` a veřejná stránka pro stažení Android APK na `/download`.

---

## Technologický stack

* **SvelteKit 2** + **Svelte 5** (runes)
* **Tailwind CSS v4**
* **TypeScript** + **Vite**
* **@sveltejs/adapter-node** pro produkční nasazení

---

## Spuštění lokálně

### 1. Požadavky
* **Node.js 20+**
* Spuštěný backend Student+ (výchozí adresa pro lokální vývoj je `http://localhost:8000` / `http://127.0.0.1:8000`)

### 2. Instalace a konfigurace
```sh
npm install
cp .env.example .env
```

Proměnné prostředí v `.env`:
* `VITE_API_BASE` — veřejná URL backendu (pro lokální vývoj např. `http://localhost:8000`, v produkci `https://bakaapi.hyperlandia.cz`)
* `VITE_TURNSTILE_SITE_KEY` — veřejný Cloudflare Turnstile site key pro Qero autentizaci (volitelné)
* `INTERNAL_API_BASE` — interní adresa backendu pro SSR dotazy na `/download` (výchozí `http://127.0.0.1:8000`)

### 3. Vývojový server
```sh
npm run dev
```

### 4. Produkční build
```sh
npm run build
npm run preview
```

---

## Přehled tras

* `/` — přihlášení přes centrální účet Student+, registrace, obnova hesla a jednorázové přihlášení
* `/dashboard` — hlavní aplikace (rozvrh, známky, úkoly, menu, Qero chat)
* `/demo` — interaktivní ukázka aplikace bez přihlášení
* `/download` — přehled vydání, přímé stažení Android APK a návod k instalaci
* `/verify-email`, `/reset-password` — obsluha ověřovacích a resetovacích odkazů z e-mailu

---

## Související repozitáře

* **Android aplikace:** [PianoDev0/BakaPlus](https://github.com/PianoDev0/BakaPlus)

---

## Licence

Tento projekt je licencován pod licencí **MIT** — podrobnosti viz [LICENSE](LICENSE).
