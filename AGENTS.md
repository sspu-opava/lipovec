# Pokyny pro vývoj Kroniky krajiny

## Účel
Čistě virtuální, kulturně-vzdělávací a poznávací simulace skutečné lesní krajiny u Mokré Lazce.
Nejde o návrh fyzické výstavby ani o ověřenou turistickou navigaci.

## Zdroje a souřadnice
- `legacy/kronika-2050/` je neměnný referenční import; neměňte jeho soubory.
- `data/world/master/` obsahuje referenční plán WGS84, společný metrický CRS, výškový datum Bpv a katalog umístění. Chcete-li změnit návrh, vytvořte řízenou revizi s dokumentovaným důvodem.
- AEQD origin lon 18.0221011, lat 49.8927372. Původní Three.js: X=east, Y=H_Bpv-300, Z=-north. Neměňte měřítko ani výškový offset bez migračního testu.
- Zachovejte existující ID všech 87 budov a půdorysy, 6 čtvrtí, dostupné existující cesty a oddělení skutečnosti od fikce. OSM atribuce a ČÚZK provenience musí zůstat.
- Nikdy nevydávejte počet pixelů výškové mřížky za zeměměřickou přesnost.

## Vývoj
- Vite + TypeScript strict + Three.js s ES modules, bez UI frameworku v pilotní etapě.
- Prozatím nepřepisujte celý starý renderer. Nejprve prověřte původní data a souřadnice, vytvořte oddělený asset viewer a test geolokace.
- Model V-B14 nahrazuje výhradně původní jednoduchý objekt stejného ID. Ostatní budovy nesmí zmizet nebo se posunout.
- Modely LOD0–LOD3 stejného ID sdílejí pivot, orientaci, rozměrový obal a materiálovou koncepci.
- Detailní GLB a interiéry se načítají na požádání; v pilotu se nesmí předčasně načítat celá architektonická knihovna.
- Po uvolnění dlaždice nebo objektu řádně spravujte reference sdílených textur, geometrií a materiálů; vylučte úniky paměti.
- Nejprve jednoduchý, měřitelný test, potom optimalizace. Skutečné fps závisí na zařízení; odhady nemají být vydávány za výsledky.
- Používejte dokumentované verze balíčků, package-lock.json a jasně pojmenované malé commity.
- Před dokončením proveďte typecheck/build, relevantní testy, ověřte v reálném WebGL prohlížeči a zapište výsledky. Pokud GPU prohlížeč není dostupný, výslovně to uveďte.
- Do dokumentace zapisujte rozhodnutí, zdroje, licence, omezení, příkazy a stav pilotu. Nezapojujte AR/VR, multiplayer ani další epochy před dokončením pilotu.
