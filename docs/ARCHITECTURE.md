# Architektura systému

## Závazné rozdělení zdrojů
1. Odkaz na původní ZIP a neměnitelný import v legacy/.
2. data/world/master: geografické podklady a produktový registr – malé textové soubory versionované.
3. assets-src: autorské zdroje modelů, PBR materiálů, obrázků, licencí a popisů – velká binární data zálohovaná samostatně.
4. runtime-assets: generované a optimalizované GLB/KTX2 a dlaždice; oddělte od autorských souborů.
5. app: klient Vite + TypeScript + Three.js, testy a veřejné runtime výstupy; ne raw LiDAR TIFF nebo Blender modely.

## Navrhovaná struktura aplikace (implementovat postupně)
- app/src/core: renderer, scéna, čas, kamera
- app/src/geo: metrické umístění a převody souřadnic
- app/src/terrain: dekodér DMR a dlaždice, stávající 200m dlaždice
- app/src/world: katalog čtvrtí a objektů, vrstvy
- app/src/assets: asynchronní GLTFLoader, LOD a sdílení materiálů
- app/src/streaming: fronta žádostí, prioritizace, zrušení nahrávání, cache a unload
- app/src/navigation: dron/pěší chůze
- app/src/debug: měření FPS, draw calls, trojúhelníků, objemu modelů, cache
- app/src/features/asset-lab: samostatná pilotní prohlídka jednoho domu
- app/public/world: pouze soubory potřebné webovým klientem; generované exporty
- app/tests: jednotkové, integrační a prohlížečové testy

## Souřadnice a výšky
Blender model: jednotka metr a lokální počátek uprostřed půdorysu na plánované úrovni základny.
Blender Z nahoru, X východ, Y sever v nulové orientaci. Po exportu glTF Y nahoru a Z=-sever.
Transformaci umístění provádí až klient; do GLB se nevpisuje celosvětová poloha. Při nulové rotaci
platí Three.js X=east, Y=H_Bpv-300, Z=-north. Rotace kolem Y v radiánech odpovídá číslu `angle_deg_ccw_from_east` převedenému ze stupňů.
Pro ověření použijte nesouměrný testovací objekt, kontrolu pivotu a polohy kontrolních rohů.
Výchozí projekce AEQD je v metadata.json; nemíchejte ji s jinými lokálními projekcemi z předchozích čtvrtí.

## Dlaždice a výkon
Původní 360 dlaždic představuje geografické rozdělení. Nová aplikace má oddělit malý katalog
od binárních payloadů. Zpočátku stačí otevřený prototyp jednoho objektu a přepínač LOD, poté
asynchronní načítání podle vzdálenosti nebo screen-space chyby s hysterezí a schovávání mimo frustum.
Normalizované asset ID dovolí postupnou výměnu placeholderu, designů i epoch.
KTX2 textury s mipmapami a Meshopt (nebo Draco) přidat až po nekomprimovaném validačním exportu.
Material cache musí hlídat sdílení a životnost položek. Pro dosažení FPS posuzovat triangle count,
draw calls, texturové rozměry, dobu načítání/dekódování a pozorovanou spotřebu paměti.

## Cíle, nikoli naměřené údaje
Úvodní přenos 8–15 MB, plynulých 60 FPS na vhodném desktopu, přibližně 30 FPS na telefonu;
VR později podle headsetu. V praxi ověřit na konkrétním GPU a mobilním zařízení.

## Základ P0
- `app/src/geo/placement.ts` převádí AEQD EN a výšku Bpv do Three.js bez změny měřítka nebo offsetu.
- `app/src/terrain/` vytvoří georeferencovanou síť z jednoho samostatného výřezu referenční výškové mřížky.
- `app/src/features/diagnostic/` sestavuje scénu V-B14. Placeholder používá záznam `placement.json` a zůstává oddělený od katalogu ostatních budov.
- `app/src/world/sectorLoader.ts` a `app/src/streaming/fetchJson.ts` poskytují abortovatelné načtení jednoho sektoru na vyžádání.
- `app/src/assets/loadGlb.ts` načítá konkrétní GLB až po zavolání funkce. Samotné API nepřednačítá architektonickou knihovnu.
- `tools/sync-p0-runtime.mjs` kopíruje jen placement a lokální terénní payload do ignorovaného `app/public/world/` při startu a buildu.
- `tools/validate-baseline.mjs` kontroluje inventář, CRS, datum, V-B14 a výřez. Export celé knihovny ani produkční sektorový cache v P0 implementován není.

P0 lokální výřez je uložen v `runtime-assets/terrain/v-b14-reference-grid.json`. Vznikl deterministickou extrakcí 64 × 64 vzorků z neměnného importu; jeho rozestup vzorků je 2 m. Extrakci lze znovu provést příkazem `node tools/extract-p0-terrain.mjs`, pouze pokud je lokální `legacy/kronika-2050/` k dispozici. Hodnoty mimo detailní pokrytí v původním rastru zahrnují doplnění popsané ve validačních datech.
