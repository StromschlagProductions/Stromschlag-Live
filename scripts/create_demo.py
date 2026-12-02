"""Eigene neutrale Testbilder ohne externe Grafikabhängigkeit erzeugen."""
import json, struct, zlib
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'demo'
(root / 'media').mkdir(parents=True, exist_ok=True)
colors = [(99, 91, 69), (65, 77, 80), (91, 65, 57), (79, 81, 60), (56, 61, 70), (115, 98, 68)]
def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
for index, color in enumerate(colors):
    rows = bytearray()
    for y in range(450):
        rows.append(0)
        for x in range(800):
            border = 40 < x < 760 and 40 < y < 410 and (x < 44 or x > 756 or y < 44 or y > 406)
            marker = 110 < y < 340 and 100 < x < 700 and ((x - 100) // 90) <= index and (x - 100) % 90 < 60
            rows.extend((210, 196, 159) if border or marker else color)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 800, 450, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(bytes(rows))) + chunk(b'IEND', b'')
    (root / 'media' / f'bild-{index + 1}.png').write_bytes(png)
def section(id, name, kind, images, duration=0, fade=0.8):
    return dict(id=id, name=name, type=kind, duration=duration, fade=fade, start=0, end=len(images)-1, autoNext=False, studioOneRef='', frames=[dict(media=f'media/bild-{n}.png', at=t) for n,t in images])
project = dict(version=1, name='Wege und Stimmen · Demonstration', sections=[
    section('welcome','Begrüßung','live',[(1,None)]),
    section('first','Die Ankunft · Hörspiel','timed',[(2,None),(3,4),(4,8)],12),
    section('story','Freie Erzählung','live',[(4,None),(5,None),(3,None)]),
    section('second','Die Entscheidung · Hörspiel','timed',[(2,None),(5,3),(6,7)],10,0),
    section('closing','Abschluss','live',[(6,None)])])
project['sections'][1]['dawStart'] = 20
project['sections'][3]['dawStart'] = 60
(root / 'project.json').write_text(json.dumps(project, ensure_ascii=False, indent=2), encoding='utf-8')
