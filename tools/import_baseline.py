"""Safely import the project's existing baseline ZIP. Python 3.9+, stdlib only."""
from pathlib import Path, PurePosixPath
import argparse, hashlib, json, shutil, tempfile, zipfile

ROOT = Path(__file__).resolve().parents[1]
PREFIX = 'Kronika-krajiny-2050/'
REQUIRED = (
    'README.md', 'VALIDACE.md', 'build.py', 'src/world.js',
    'generated/scene-data.json', 'generated/metadata.json',
    'generated/plan-common.geojson', 'generated/validation.json',
    'generated/dmr5g-common-2m.tif', 'generated/future-common-2m.tif',
    'modules/ZAMCISKO-Prerovec-1280.html', 'modules/PALEOLIPOVICE-zivy-karbonsky-svet-2.1.html'
)

def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

def dump(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    archive = args.archive.resolve(strict=True)
    target = ROOT / 'legacy' / 'kronika-2050'
    master = ROOT / 'data' / 'world' / 'master'
    small_names = ['metadata.json', 'plan-common.geojson', 'validation.json', 'buildings.json', 'baseline.json']
    if target.exists() or any((master / f).exists() for f in small_names):
        raise SystemExit('Import odmítnut: cílová data již existují. Žádný soubor nebude přepsán.')
    master.mkdir(parents=True, exist_ok=True)
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as z, tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        staging = Path(tmp) / 'baseline'
        entries = [i.filename for i in z.infolist() if not i.is_dir()]
        if any(PREFIX + name not in entries for name in REQUIRED):
            raise SystemExit('Neodpovídající archiv: chybí povinné soubory společného projektu.')
        if len(set(entries)) != len(entries) or z.testzip() is not None:
            raise SystemExit('Archiv obsahuje duplicity nebo poškozené soubory.')
        for name in entries:
            if not name.startswith(PREFIX):
                raise SystemExit(f'Nepovolená cesta: {name}')
            rel = PurePosixPath(name[len(PREFIX):])
            if rel.is_absolute() or any(part in ('..', '.', '') or ':' in part or '\\' in part for part in rel.parts):
                raise SystemExit(f'Nepovolená cesta: {name}')
            dst = staging.joinpath(*rel.parts)
            dst.parent.mkdir(parents=True, exist_ok=True)
            with z.open(name) as src, dst.open('xb') as out:
                shutil.copyfileobj(src, out)
        # Reproduce the old optional standalone build: its output directory was omitted from ZIP.
        (staging / 'outputs').mkdir(exist_ok=True)
        generated = staging / 'generated'
        data = json.loads((generated / 'scene-data.json').read_text(encoding='utf-8'))
        # Exact verify known baseline inventory and reference system.
        b = [f for f in data['features'] if f['properties']['kind'] == 'building']
        assert len(b) == 87 and len({f['id'] for f in b}) == 87, 'Neočekávaný počet nebo duplicita ID budov'
        assert len(data['districts']) == 6 and sum(f['properties']['dwellings'] for f in b) == 326, 'Neočekávaný inventář'
        pilot = next(f for f in b if f['id'] == 'V-B14')['properties']
        ref = json.loads((ROOT / 'assets-src/buildings/vrbovec/V-B14/placement.json').read_text(encoding='utf-8'))
        for key in ('east_m', 'north_m', 'H_base_m', 'width_m', 'depth_m', 'height_to_roof_m', 'angle_deg_ccw_from_east'):
            assert abs(float(pilot[key]) - float(ref[key])) < 1e-8, f'Neshoda pilotu {key}'
        assert data['meta']['crs_proj4'] == ref['coordinate_reference'], 'Neshoda projekce'
        # Prepare all extracted metadata in staging before publishing.
        meta_stage = Path(tmp) / 'master'
        meta_stage.mkdir()
        for name in small_names[:3]:
            shutil.copyfile(generated / name, meta_stage / name)
        dump(meta_stage / 'buildings.json', {'projection': data['meta']['crs_proj4'], 'vertical_datum':'Bpv',
             'three_y_offset_m': 300, 'buildings': [{
                 **f['properties'], 'footprint_EN_m':f['geometry']['coordinates'][0],
                 'visual_asset_id': f['id'], 'asset_state':'planned'
             } for f in b]})
        dump(meta_stage / 'baseline.json', {'archive':archive.name, 'sha256':sha(archive),
             'buildings':87, 'districts':6, 'dwellings':326, 'pilot':'V-B14',
             'source':'Prior unified Kronika krajiny 2050 archive'})
        staging.rename(target)
        for name in small_names:
            (meta_stage / name).rename(master / name)
    print('OK: 6 čtvrtí, 87 budov, 326 bytů, V-B14 ověřen. Import do legacy/kronika-2050.')

if __name__ == '__main__':
    main()
