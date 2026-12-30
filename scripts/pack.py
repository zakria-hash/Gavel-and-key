"""Build the hand-off zips in the workspace root: docs packs and the V1 source archive."""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS8 = ['PRD.md', 'DESIGN_SYSTEM.md', 'ARCHITECTURE.md', 'DATABASE.md', 'SECURITY.md',
         'CODE_STYLE.md', 'TESTING.md', 'AGENTS.md']
SKIP_DIRS = {'node_modules', '.next', '.pgdata', 'dist', '.git', '.turbo', 'coverage'}
SKIP_FILES = {'package-lock.json'}


def write_zip(name, entries):
    path = os.path.join(ROOT, name)
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for arc, src in entries:
            z.write(src, arc)
    print(name, len(entries), 'entries', os.path.getsize(path), 'bytes')


os.chdir(PROJECT)
write_zip('auction-house-demo-8-docs.zip',
          [('auction-house-demo/' + d, d) for d in DOCS8])
write_zip('auction-house-demo-docs.zip',
          [('auction-house-demo/' + d, d) for d in DOCS8 + ['ROADMAP.md', 'PROGRESS.md']])

source = []
for base, dirs, files in os.walk('.'):
    dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
    for f in files:
        rel = os.path.relpath(os.path.join(base, f), '.').replace(os.sep, '/')
        if f in SKIP_FILES or f.endswith('.tsbuildinfo') or f.endswith('.zip') or f.endswith('.pyc'):
            continue
        if rel in ('apps/api/.env', '.env') or rel.startswith('scripts/__pycache__'):
            continue
        source.append(('auction-house-demo/' + rel, rel))
source.append(('auction-house-demo/package-lock.json', 'package-lock.json'))
write_zip('auction-house-demo-v1.zip', source)
