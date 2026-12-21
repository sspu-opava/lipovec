# Optimalizované runtime exporty
Tato složka je výchozí lokální staging prostor pro generované GLB, KTX2, dlaždice a manifesty.
Publikační pipeline později kopíruje jen potřebná data do app/public/world/.
# P0 reference tile

`terrain/v-b14-reference-grid.json` is a small, committed derivative for the diagnostic viewer. It contains a 64 × 64 window from the original 2 m height grid around V-B14. Regenerate it with `node tools/extract-p0-terrain.mjs` when the immutable local `legacy/kronika-2050/` import is present. The sample spacing is a raster property, not a survey-accuracy claim. The source combines ČÚZK DMR 5G samples with documented interpolation outside detailed coverage.
