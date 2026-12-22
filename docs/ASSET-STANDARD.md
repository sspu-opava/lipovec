# Standard architektonických assetů – vydání 0.1

## Zdrojový model
- Pilíř: konzistentní rozměrově správný, originální architektonický návrh.
- Jedna budova: jeden hlavní zdrojový .blend; přehledné kolekce LOD0/1/2/3, COLLISION, INTERIOR (volitelně), případně zdrojové modulární prvky.
- Před exportem ověřit jednotky, normály, transformace, UV, počátek a povolený výškový obal.
- Nepřidávat detaily do exportu jen proto, že jsou ve zdrojovém modelu.

## Rozpočty pro běžný obytný objekt
| Model | Max. orientační počet trojúhelníků | Účel |
|---|---:|---|
| LOD0 | 30 000–100 000 | Detailní prohlídka |
| LOD1 | 8 000–30 000 | Pohled z blízké ulice |
| LOD2 | 1 000–5 000 | Střední vzdálenost |
| LOD3 | 100–500 | Přehledná zástavba |

Rozpočty nejsou požadavek vyčerpat maximum. Budoucí výškové nebo kulturní objekty potřebují
samostatné limity. LODy vytvářet řízeným zjednodušením a ověřovat vizuální kontinuitu.
Interiér je oddělený asset načítaný výhradně při vstupu do budovy.

## Textury a materiály
- sdílená knihovna materiálů; jednoznačná ID například wood-larch-natural-01,
  stone-grey-01, plaster-warmwhite-01, glass-window-01
- PBR GLB export: baseColor v sRGB, normal a roughness/metallic/AO jako lineární data
- první pilot bez komprese pro kontrolu vzhledu, poté KTX2 + případně Meshopt
- první rozpočet: ideálně 1k/2k sdílené textury; 4k jen doložená nezbytnost
- každý zdroj s původem, licencí a datem vytvoření
- na fotorealismus má vliv také osvětlení, odrazy, barevné podání a stíny; textura samotná nestačí

## Jmenná konvence
- V-B14.blend – zdrojový model
- V-B14-lod0.glb, V-B14-lod1.glb, V-B14-lod2.glb, V-B14-lod3.glb
- V-B14-interior.glb až při samostatném zpracování
- placement.json – geografická data (neměnitě převzatá v pilotní etapě)
- asset.json – revize, licence, skutečné soubory, metriky a stav; neslibovat neexistující exporty

## Kontrolní seznam
- stejné souřadnice/pivot pro všechny LOD
- shoda obalu s plánem
- správná normála, materiálová barevnost a UV
- shoda orientace při exportu do glTF
- reálný výška a model v metrech
- ověřený vizuální výsledek ve webovém prohlížeči
- změřený objem exportu, geometrie, draw calls a FPS

## Stav P0
Pro V-B14 zatím neexistuje zdrojový Blender model ani GLB; `asset.json` zůstává ve stavu `planned`.
Diagnostická aplikace vytváří pouze jednoduchou hmotovou náhradu z rozměrů a footprintu v `placement.json`.
Náhrada slouží ke kontrole transformu a obalu, není návrhovým schválením ani fotorealistickým modelem.
Sektorový JSON i GLB se načítají přes rozhraní připravená na `AbortSignal`; P0 zatím nezavádí LOD cache ani vlastnictví sdílených materiálů mezi sektory.

## Revize P1
- Revize `0.2-study` má čtyři samostatné GLB v `runtime-assets/buildings/vrbovec/V-B14/`. LOD 0 obsahuje jemné plechové spoje, rámy a balkonové lamely. LOD 1 snižuje jejich hustotu, LOD 2 geometrické spoje nahrazuje celistvou střešní plochou a LOD 3 používá přehledovou siluetu s jednoduššími výplněmi a dřevem bez textury.
- Verze zdroje, provenance, přiznané návrhové předpoklady a informace k licenci jsou v briefu V-B14. `build_model.py` vytváří Blender soubor s kolekcemi LOD0 až LOD3 a zabalenou texturou. GLB používají PBR materiály, vloženou JPEG texturu dřeva a lokální souřadnice v metrech.
- Testovací `app/tests/assets/asymmetric-reference.glb` generuje `npm run prepare:test-asset`. Má lokální počátek uprostřed půdorysu na základně, obal 22 × 16 × 7,8 m, oranžovou značku jihu na +Z a modrou značku východu na +X. Je to výhradně kontrolní geometrie, ne architektonický model.
- Loader zachovává pivot, rotaci a světovou polohu v `placement.json`; před výměnou placeholderu ověřuje rozměry každé GLB osy s tolerancí 0,02 m. Chybějící export nebo chyba načítání ponechá placeholder.
- Test fixture se načítá v testu přes skutečný Three.js `GLTFLoader`, který je v běžném klientovi odložen až do požadavku na GLB.
- Kontrolní render LOD 0 z jižní a severní strany byl vytvořen z hotového exportu. WebGL kontrola v Chrome navázala v P2.

## Exteriér P2

- Zdroj textur `surface_maps.py` vytváří dlaždice dřeva, omítky a soklu. LOD 0 má barevnou mapu, normály a drsnost dřeva. Omítka a sokl mají barvu i normály. LOD 1 používá zmenšené dřevo s normálami, LOD 2 barevnou mapu dřeva a LOD 3 konstantní materiály.
- GLB používá JPEG v sRGB pro barvy a bezeztrátové PNG pro lineární mapy. Kanály G a B mapy dřeva nesou drsnost a metalicitu. Samostatný dekodér geometrie zatím není potřeba, výchozí LOD 1 má 212 696 B a detail LOD 0 se vyžádá po kliknutí.
- Exteriér `0.3-exterior` a jeho čtyři GLB ověřuje Node s Three.js i skutečné WebGL v Chrome. Metriky a příkazy jsou v README.
