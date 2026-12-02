"""Portables Windows-x64-Paket mit gepruefter offizieller Node-Laufzeit."""
import hashlib
import shutil
import urllib.request
import zipfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
VERSION = 'v24.23.0'
ARCHIVE = f'node-{VERSION}-win-x64.zip'
BASE = f'https://nodejs.org/dist/{VERSION}/'
DIST = ROOT / 'dist'
DIST.mkdir(exist_ok=True)
def download(name):
    destination = DIST / name
    if not destination.exists():
        with urllib.request.urlopen(BASE + name, timeout=120) as response:
            destination.write_bytes(response.read())
    return destination
archive = download(ARCHIVE)
checksums = download('SHASUMS256.txt').read_text()
expected = next(line.split()[0] for line in checksums.splitlines() if line.split()[-1] == ARCHIVE)
actual = hashlib.sha256(archive.read_bytes()).hexdigest()
if actual != expected:
    raise SystemExit('SHA256-Abweichung. Download verwerfen und Ursache pruefen.')
staging = DIST / 'STROMSCHLAG-LIVE-0.3-DEV-Windows-x64'
if staging.exists():
    shutil.rmtree(staging)
staging.mkdir()
for folder in ['src', 'public', 'demo', 'docs', 'studio-one']:
    shutil.copytree(ROOT / folder, staging / folder)
shutil.copytree(ROOT / 'scripts' / 'windows', staging / 'scripts' / 'windows')
for name in ['README.md', 'Start-Lokal.cmd', 'Start-WLAN.cmd', 'Studio-One-Einrichtung.cmd', 'package.json', 'package-lock.json']:
    shutil.copy2(ROOT / name, staging / name)
for dependency in ['ws', 'fflate']:
    shutil.copytree(ROOT / 'node_modules' / dependency, staging / 'node_modules' / dependency)
(staging / 'runtime').mkdir()
with zipfile.ZipFile(archive) as source:
    prefix = f'node-{VERSION}-win-x64/'
    for name in ['node.exe', 'LICENSE']:
        (staging / 'runtime' / name).write_bytes(source.read(prefix + name))
(staging / 'runtime' / 'SOURCE.txt').write_text(f'{BASE}{ARCHIVE}\nSHA256 {actual}\nPruefung gegen offizielle SHASUMS256.txt ueber TLS.\n', encoding='utf-8')
output = Path(shutil.make_archive(str(DIST / staging.name), 'zip', DIST, staging.name))
print(f'{output}\nSHA256 {hashlib.sha256(output.read_bytes()).hexdigest()}\n{output.stat().st_size / 1024 / 1024:.1f} MiB')
