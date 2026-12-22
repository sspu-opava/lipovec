# Optimalizované runtime exporty
Tato složka je výchozí lokální staging prostor pro generované GLB, KTX2, dlaždice a manifesty.
Před startem a buildem kopíruje `tools/sync-p0-runtime.mjs` potřebná data do `app/public/world/`.

V `buildings/vrbovec/V-B14/` jsou čtyři verzované GLB exteriéru P2. Příkaz pro jejich obnovu v Blenderu je v hlavním README. Kontrolní rendery a snímek z Chrome jsou pracovní výstupy.
# P0 referenční výřez

`terrain/v-b14-reference-grid.json` je malý verzovaný odvozený podklad pro diagnostický viewer. Obsahuje okno 64 × 64 vzorků z původní 2m výškové mřížky kolem V-B14. Při dostupném lokálním neměnném importu v `legacy/kronika-2050/` jej lze znovu vytvořit příkazem `node tools/extract-p0-terrain.mjs`. Rozestup vzorků je vlastnost rastru, nikoli tvrzení o zeměměřické přesnosti. Zdroj kombinuje vzorky ČÚZK DMR 5G s dokumentovaným doplněním mimo podrobné pokrytí.
