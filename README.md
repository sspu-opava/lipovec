# LIPOVEC – Kronika krajiny

Virtuální kulturně-vzdělávací experiment pro krajinu u Mokrých Lazců. Projekt nepopisuje návrh fyzické výstavby ani ověřenou turistickou navigaci.

## Stav etap P0 a P1

Na `/` je georeferenční diagnostika P0 v aplikaci Vite, TypeScript a Three.js. Vykresluje původní výřez výškového rastru a kontrolní objem V-B14.

V Asset Labu na `/?view=asset-lab` se otevře exteriérová studie čtyřbytové terasy V-B14. Vychází z fotografie dodané pro revizi P1. Má souvislou sedlovou střechu s plechovými spoji, čtyři tmavé vikýře, svislé modřínové palubky, zapuštěné terasy a čtyři severní vstupy. Výchozí LOD 1 ukazuje jižní fasádu se západním štítem. Přepínače umožňují vyzkoušet všechny čtyři LOD a čtyři směry pohledu. V rozbalovací diagnostice jsou souřadnicové pomůcky, kontrolní GLB a statistiky vykreslení.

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

Testovací nesouměrný GLB lze deterministicky vygenerovat příkazem `npm run prepare:test-asset` z adresáře `app`.

`npm run build` provede validaci master inventáře a V-B14, testy, typecheck a produkční Vite build. Hooky `predev` a `prebuild` zkopírují placement, manifest, čtyři verzované pilotní GLB a výřez terénu do `app/public/world/`. Při běžném startu stačí Node a npm.

Model je reprodukovatelný v Blenderu 5.0.1. Z kořene repozitáře spusťte následující příkaz s Blenderem v PATH. Vytvoří editovatelný `V-B14.blend` ve složce zdroje, lokální texturu a čtyři runtime GLB.

```powershell
blender --background --factory-startup --python-exit-code 1 --python assets-src/buildings/vrbovec/V-B14/build_model.py
```

Skript `assets-src/buildings/vrbovec/V-B14/render_check.py` lze stejným způsobem spustit po exportu. Vykreslí jižní a severní kontrolní pohled z importovaného LOD 0 do pracovní složky GLB. Editovatelný Blender soubor i kontrolní rendery jsou lokální výstupy.

Výřez terénu lze znovu vytvořit příkazem `node tools/extract-p0-terrain.mjs`, pokud je lokální neměnný import v `legacy/kronika-2050/` dostupný. Tento krok jej pouze čte; build a běžný vývoj jej znovu nečtou.

## Moduly aplikace

- `app/src/core/` – Three.js WebGL renderer a změna rozměru viewportu.
- `app/src/geo/` – převod placementu do společných metrických souřadnic.
- `app/src/terrain/` – síť z lokálního výškového výřezu.
- `app/src/features/diagnostic/` – sestavení kontrolní scény pro V-B14.
- `app/src/world/` a `app/src/streaming/` – rozhraní pro samostatné načítání sektorů s podporou zrušení požadavku.
- `app/src/assets/` – hmotový placeholder a lazy loader jednotlivého GLB.
- `app/src/features/asset-lab/` – samostatný prohlížeč jednoho objektu na vyžádání.
- `app/src/debug/` – uvolnění unikátních geometrií, materiálů a textur vlastněných jedním objektem.
- `app/tests/` – testy transformu, obalu, orientace, terénní mřížky a parsování testovacího GLB.

Sektorový streaming, LOD cache, modely dalších budov a náhrada původního rendereru nejsou součástí P0.

## Výsledky kontrol

### P0

- `npm run validate:baseline`: úspěch; 87 jedinečných ID, 6 čtvrtí, 326 bytů a shoda V-B14 ověřeny.
- `npm run test`: 6/6 testů prošlo.
- `npm run typecheck`: úspěch v režimu TypeScript `strict`.
- `npm run build`: úspěch; Vite 8.4.5 vytvořil produkční build. JavaScript bundle má 596,31 kB minifikovaně / 148,84 kB gzip. Vite hlásí překročení výchozí hranice 500 kB; P0 z toho neodvozuje FPS.
- Produkční preview na portu 4173 vrátilo HTTP 200 pro `/`, placement V-B14 i výřez terénu. Placement endpoint obsahuje E −740,544 m, N 304,518 m a základnu 365,06 m Bpv; terrain endpoint vrací 64 × 64 vzorků, krok 2 m, datum Bpv.
- Uživatel po spuštění serveru potvrdil provedení vizuální kontroly. Konkrétní výsledek, zařízení, screenshot ani výkon/FPS nebyly dodány. Spravovaný browser host při automatizované kontrole vracel `browser access host is unavailable`; produkční HTTP smoke test sám o sobě kontrolu WebGL nenahrazuje.

### Revize P1

- Produkční build ve Vite 8.4.5 prošel včetně 13 testů, kontroly typů a validace 87 budov, 6 čtvrtí a 326 bytů. Vite upozorňuje na hlavní JS balík o velikosti 636,72 kB po minifikaci a 158,62 kB po gzip kompresi.
- Three.js načetl všechny čtyři GLB a ověřil lokální obal 22 × 16 × 7,8 m, počátek na základně i umístění podle V-B14. Test odmítl stejně velký model s vychýleným pivotem.
- Produkční preview vrátilo HTTP 200 pro obě scény, placement, manifest, terén a čtyři GLB. Kontrola ověřila shodu přenesených modelů se soubory v repozitáři, srozumitelnou chybu u chybějícího modelu a zrušení požadavku.
- Vizuální kontrola jižní a severní strany proběhla renderem z exportovaného LOD 0 v Blenderu 5.0.1. Nástroj Computer Use zastavil kontrolu v Chrome, protože nedokázal spolehlivě zjistit aktuální URL. Prohlídka ovládacích prvků v reálném WebGL a měření FPS zůstávají otevřené.

| Export | Trojúhelníky modelu | Velikost souboru |
|---|---:|---:|
| LOD 0 | 2 220 | 207 652 B |
| LOD 1 | 1 624 | 165 240 B |
| LOD 2 | 528 | 86 368 B |
| LOD 3 | 424 | 43 576 B |

## Doporučení pro P2

1. Posoudit studii a schválit kompozici, materiály a detaily obou fasád.
2. Na konkrétním GPU zaznamenat vzhled, ovládání, přepínání LOD, FPS a chování při výpadku modelu.
3. Rozpracovat definitivní exteriér a ověřit sokl v georeferencovaném výřezu při integraci P3.
