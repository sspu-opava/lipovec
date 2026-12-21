# LIPOVEC – Kronika krajiny

Virtuální kulturně-vzdělávací experiment pro krajinu u Mokrých Lazců. Projekt nepopisuje návrh fyzické výstavby ani ověřenou turistickou navigaci.

## Stav etapy P0

P0 připravuje georeferencovaný technologický základ bez přepisu staré aplikace. Nová vanilla TypeScript aplikace používá Vite a Three.js. Diagnostická scéna načítá původní placement V-B14 a malý výřez výškového rastru. Zobrazená budova je rozměrový hmotový placeholder; Blender model ani GLB zatím nejsou vytvořeny.

Ověřený master inventář obsahuje **87 jedinečných budov, 6 čtvrtí a 326 plánovaných bytů**. `data/world/master/plan-common.geojson`, metadata a validace byly porovnány s odpovídajícími soubory původního importu a jsou shodné. `legacy/kronika-2050/` je lokální neměnný import a zůstává ignorovaný Gitem podle původních pokynů. OSM atribuce, ČÚZK provenience a původní soubory se nemění.

### Georeference V-B14

- AEQD: `+proj=aeqd +lat_0=49.8927372 +lon_0=18.0221011`, jednotky metry.
- Three.js: `X = east`, `Y = H_Bpv − 300`, `Z = −north`.
- Střed: `E −740.544 m`, `N 304.518 m`; WGS84 `49.8954745° N, 18.0117944° E`.
- Základna: `365.06 m Bpv` → `Three.js Y = 65.06 m`.
- Obal: `22 × 16 × 7.8 m`, dva podlažní objemy, čtyři jednotky v záznamu placementu.
- Orientace: `−0.00741465°` od východu CCW; zachována jako rotace kolem osy Three.js Y.

Výřez `runtime-assets/terrain/v-b14-reference-grid.json` obsahuje 64 × 64 vzorků ze společné původní výškové mřížky, se vzorkováním po 2 m. Jeho výškový rozsah je 358.50–370.27 m Bpv. Zdrojová mřížka slučuje detailní DMR 5G od ČÚZK s doplněním mimo podrobné pokrytí, jak uvádí původní validační dokumentace. Krok rastru ani kvantizační chyba se nevydávají za zeměměřickou přesnost.

## Spuštění a příkazy

Požadováno: Node.js kompatibilní s Vite 8 (Node.js 22.12+ nebo podporovaná novější LTS řada) a npm.

```powershell
cd app
npm ci
npm run dev
```

Příkazy pro kontrolu:

```powershell
npm run validate:baseline
npm run test
npm run typecheck
npm run build
```

`npm run build` provede validaci master inventáře a V-B14, testy, typecheck a produkční Vite build. Hooky `predev` a `prebuild` připravují pouze potřebné placement a terénní soubory v ignorované složce `app/public/world/` z kanonických zdrojů.

Výřez terénu lze znovu vytvořit příkazem `node tools/extract-p0-terrain.mjs`, pokud je lokální neměnný import v `legacy/kronika-2050/` dostupný. Tento krok jej pouze čte; build a běžný vývoj jej znovu nečtou.

## Moduly aplikace

- `app/src/core/` – Three.js WebGL renderer a změna rozměru viewportu.
- `app/src/geo/` – převod placementu do společných metrických souřadnic.
- `app/src/terrain/` – síť z lokálního výškového výřezu.
- `app/src/features/diagnostic/` – sestavení kontrolní scény pro V-B14.
- `app/src/world/` a `app/src/streaming/` – rozhraní pro samostatné načítání sektorů s podporou zrušení požadavku.
- `app/src/assets/` – hmotový placeholder a lazy loader jednotlivého GLB.
- `app/src/debug/` – uvolnění unikátních geometrií, materiálů a textur vlastněných jedním objektem.
- `app/tests/` – testy transformu, obalu, orientace a terénní mřížky.

Sektorový streaming, LOD cache, modely dalších budov a náhrada původního rendereru nejsou součástí P0.

## Výsledek kontrol P0

- `npm run validate:baseline`: úspěch; 87 jedinečných ID, 6 čtvrtí, 326 bytů a shoda V-B14 ověřeny.
- `npm run test`: 6/6 testů prošlo.
- `npm run typecheck`: úspěch v režimu TypeScript `strict`.
- `npm run build`: úspěch; Vite 8.4.5 vytvořil produkční build. JavaScript bundle má 596,31 kB minifikovaně / 148,84 kB gzip. Vite hlásí překročení výchozí hranice 500 kB; P0 z toho neodvozuje FPS.
- Produkční preview na portu 4173 vrátilo HTTP 200 pro `/`, placement V-B14 i výřez terénu. Placement endpoint obsahuje E −740,544 m, N 304,518 m a základnu 365,06 m Bpv; terrain endpoint vrací 64 × 64 vzorků, krok 2 m, datum Bpv.
- Vizuální kontrola skutečného WebGL/GPU nebyla potvrzena. Spravovaný browser host opakovaně vrátil `browser access host is unavailable`; není proto doložen screenshot ani výkon/FPS. Produkční HTTP smoke test tuto kontrolu nenahrazuje.

## Doporučení pro P1

1. Obnovit přístup k řízenému browser hostu a dokončit vizuální kontrolu WebGL, měřítka, orientace a kontaktu s terénem na běžném PC.
2. Rozšířit diagnostickou stránku na samostatný Asset Lab pro jedinou budovu V-B14; ponechat jeden stabilní pivot a rozměrový obal.
3. Připravit záměrně nesouměrný testovací GLB a ověřit orientaci, měřítko a chybový placeholder při nedostupném souboru.
4. Načítat pouze zvolený LOD na požádání a doplnit zrušení načítání, obnovu scény a test uvolňování zdrojů při opakovaném otevření.
5. Zaznamenávat skutečné draw calls, počet trojúhelníků, dobu načtení a FPS na uvedeném zařízení; cílové hodnoty v roadmapě jsou odhady, nikoli výsledek měření.
6. Zachovat v registru a kontrolních testech všech 87 původních ID, dokud P3 nepřidá V-B14 do kompletního výřezu Vrbovce.
