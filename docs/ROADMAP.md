# Roadmap pilotního objektu

## Etapa P0 – reprodukovatelný základ (dokončeno)
- [x] Zachován původní referenční import; `data/world/master` zůstává zdrojem společného plánu a inventáře.
- [x] Založen kořenový Git repozitář, připnuta verze Vite/TypeScript/Three.js a vytvořen `package-lock.json`.
- [x] Validován inventář 87 budov, 6 čtvrtí a 326 plánovaných bytů.
- [x] Přidány testy metrického transformu, orientace, rozměrového obalu a lokálního výškového rastru.
- [x] Připravena modulární diagnostická aplikace a lokální výřez terénu s placeholderem V-B14.
- [x] Ověřeny baseline data, šest testů, strict typecheck a produkční build; výsledky jsou v README.md.
- [x] Produkční preview a oba runtime datové endpointy vrátily HTTP 200.
- [x] Uživatel potvrdil spuštění serveru a provedení vizuální kontroly; její výsledek ani zařízení nebyly zaznamenány. Výkon/FPS nebyl měřen.
- [x] Zapsána dokumentace a vytvořen commit etapy P0.

## Etapa P1 – Asset Lab
- [x] Samostatná cesta `/?view=asset-lab` pro jednu budovu, s orbit kamerou, denním světlem, volbou LOD, statistikami a obnovou scény.
- [x] Společný GLB loader načítá pouze vyžádaný model; chybějící nebo neúspěšný export ponechá hmotový placeholder.
- [x] Nesouměrný testovací GLB ověřuje načtení, lokální pivot, obal a směry východ/jih.
- [x] Po zrušení požadavku se načtený model zahodí; po opuštění stránky se zastaví renderer, ovladače kamery a pozorovatel rozměru.
- [x] `npm run validate:baseline`, `npm run test` (10/10), `npm run typecheck` a produkční build prošly; HTTP smoke test produkčního preview vrátil 200 pro Asset Lab a potřebná data.
- [ ] Vizuální WebGL kontrola Asset Labu a FPS na konkrétním GPU. Nástroj Computer Use nedokázal ověřit URL v Chrome.
- [x] Zapsána dokumentace a vytvořen commit `feat: add architectural asset lab`.
- [x] Revize P1 doplnila exteriérovou studii V-B14 podle dodané foto reference, editovatelný zdroj, čtyři exporty, výchozí LOD 1 a čtyři pohledy.
- [x] Po revizi prošlo 13 testů, typecheck, produkční build i kontrola HTTP. Obě fasády byly zkontrolovány renderem exportovaného LOD 0 v Blenderu.

## Etapa P2 – Architektonický model
- Schválení exteriérové studie V-B14 z revize P1 a dopracování podrobné architektury čtyř jednotek.
- Dopracování PBR materiálů a odpovídající revize čtyř pilotních LOD.
- Export GLB, měření, zlepšení detailů a komprese. Interiéry až po schválení exteriéru.
- Commit: feat: integrate V-B14 architectural asset.

## Etapa P3 – Integrace do Vrbovce
- Georeferencovaný výsek terénu, vložit V-B14 na jeho přesné původní místo.
- Dron a pěší prohlídka; zachovat ostatní placeholdery.
- Výměna detailu zohledňující vzdálenost a výkon.
- Ověřit, že modely se neposouvají, že obal odpovídá geometrii a že paměť po odchodu neroste.
- Commit: feat: integrate pilot into georeferenced district.

## Etapa P4 – Sektorový streaming
- Teprve podle výsledků pilotu rozšířit na všech šest čtvrtí.
- Datové dlaždice, fronta, cache, přepínání LOD, preload podle pohybu, unload.
- Postupně nahradit staré placeholdery běžnými i unikátními budovami.
- Zachovat původní časové portály, později integrovat epochy do stejného klienta.

## Definition of done pilotu
Zkontrolovat měřítko, polohu, orientaci, off-line/nedostupný asset, všechny LOD přepínače,
typecheck, produkční build, skutečnou prohlídku ve WebGL a měření na nejméně jednom běžném PC.
Revize P1 ověřila lokální obal a umístění všech čtyř exportů. Kontrola ovládacích prvků prohlížeče v reálném WebGL a měření na zařízení zůstávají otevřené. V README jsou zaznamenány výsledky renderu i příčina přerušení kontroly Chrome.
