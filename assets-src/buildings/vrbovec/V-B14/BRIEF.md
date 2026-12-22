# V-B14 – Rodinná terasa D, Vrbovec

Pilotní architektonický objekt, pracovní výběr podle původního plánu. Poloha a stavební obal jsou
převzaté přesně z dřívějšího společného modelu (placement.json).

- 22 × 16 m, půdorysná plocha 352 m², výška po střechu max. 7,8 m.
- Dvě podlaží, čtyři bytové jednotky; nejde o osamocený rodinný domek.
- Základna 365,06 m Bpv; původní terén v půdorysu 364,24–365,87 m Bpv.
- Centrum: 49,8954745 N, 18,0117944 E.
- Estetický návrh: udržitelná středoevropská architektura s dřevem, minerální omítkou, přiznaným soklem, prosklením a zahradními terasami. Rozdělení jednotek, střecha a kompozice jsou předmětem schválení, nikoli tvrzení o historickém návrhu.
- Praktické rozhodnutí: zachovat geometrický obal i bytovou kapacitu, nevytvářet dům na novém místě.
- Počáteční vizuální návrh: 4 pohledy (vstup/terasy, protější fasáda, boční pohled, šikmý nadhled),
  jeden půdorys a řez pro orientaci modeláře. Modelovat až po odsouhlasení vizuálního konceptu.
- Zdrojové reference z původních návrhů zkopírovat do podadresáře references/ s licencí.

## Studie 0.2, revize P1

Výtvarným podkladem je uživatelem dodaná fotografie `rodinny-dum.jpg`. Ze snímku vychází rytmus čtyř teras, dlouhá sedlová střecha s antracitovým plechem, tmavé vikýře, svislé dřevo a prosklení ve stínu ostění. Čtyři samostatné vstupy, minerální omítka na severní straně a konkrétní rozměry otvorů jsou pracovní návrh odvozený z briefu a předepsaného obalu.

V programu Blender 5.0.1 vytvoří `build_model.py` editovatelný `V-B14.blend`, originální procedurální texturu a samostatné GLB. Fotografie slouží jako obrazová reference, její soubor ani pixely nejsou součástí výstupů. Povolení k dalšímu šíření fotografie a samostatná licence studie nejsou doložené.

Všechny exporty studie mají pivot uprostřed půdorysu na úrovni 365,06 m Bpv a stejný lokální obal 22 × 16 × 7,8 m. Prosklení používá neprůhledné materiály s barevnou simulací odlesku a světla.

## Exteriér 0.3, P2

Kompozice P1 je základem podrobného exteriéru. Na severní střešní rovině přibyla čtyři střešní okna, po jednom na modul. Vstupy mají přístřešky, zapuštěná okna, parapety a madla. Na jižní straně jsou dopracované rámy, prahy, palubky teras a odvodnění. Fasádu tvoří vlastní procedurální PBR textury. Neprůhledné prosklení simuluje odlesky a osvětlení při prohlídce exteriéru.

Soubor [V-B14-obal.svg](V-B14-obal.svg) zachycuje rozměrový obal, čtyři moduly a řez mimo vikýř. Prostor za fasádou je zatím bez dispozice. Další úpravy soklu se řídí georeferencovaným terénem v P3.
