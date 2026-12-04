#!/usr/bin/env python3
"""Lossless benchmark of existing NIMBO v0.6 packed frames; no files modified."""
import gzip
import json
import time
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]

def transform(a, delta, shuffle):
    x = a.view('<u2')
    if delta:
        y = x.copy()
        y[..., 1:] = x[..., 1:] - x[..., :-1]
        x = y
    b = x.tobytes()
    return np.frombuffer(b, dtype=np.uint8).reshape(-1, 2).T.copy().tobytes() if shuffle else b

def inverse(b, shape, delta, shuffle):
    if shuffle:
        b = np.frombuffer(b, dtype=np.uint8).reshape(2, -1).T.copy().tobytes()
    x = np.frombuffer(b, dtype='<u2').reshape(shape)
    if delta:
        x = np.cumsum(x, axis=-1, dtype=np.uint16).astype('<u2', copy=False)
    return x.tobytes()

for model in ('gfs', 'ifs'):
    base = ROOT / 'data' / model
    folder = base / 'wind_volume_025deg'
    meta = json.loads((folder / 'meta.json').read_text())
    frames = meta['frames']
    for t in sorted(set((0, len(frames)//2, len(frames)-1))):
        print(f'\n{model.upper()} | +{meta["times"][t]} h')
        for label, path, shape in [('volume', folder / frames[t], tuple(meta['shape'])), ('10m', base / 'wind_025deg' / '10m' / frames[t], (2, *meta['shape'][-2:]))]:
            original = path.read_bytes()
            raw = gzip.decompress(original)
            a = np.frombuffer(raw, dtype='<i2').reshape(shape)
            print(f'  {label}: original gzip {len(original)/2**20:.3f} MiB')
            print('  method          gzip   MiB      saving     encode ms  decode ms')
            for name, delta, shuffle in [('raw',False,False),('shuffle',False,True),('delta',True,False),('delta+shuffle',True,True)]:
                for level in (1,6,9):
                    start=time.perf_counter()
                    packed=gzip.compress(transform(a,delta,shuffle),compresslevel=level,mtime=0)
                    enc=(time.perf_counter()-start)*1000
                    start=time.perf_counter()
                    restored=inverse(gzip.decompress(packed),shape,delta,shuffle)
                    dec=(time.perf_counter()-start)*1000
                    if restored != raw: raise RuntimeError('Lossless round trip failed')
                    print(f'  {name:15} {level:2d} {len(packed)/2**20:8.3f} {100*(1-len(packed)/len(original)):9.1f}% {enc:10.1f} {dec:10.1f}')
    print('\nExisting products (MiB):')
    for d in (base/'wind_025deg', folder, base/'wind_025deg'/'10m'):
        print(f'  {d.name}: {sum(p.stat().st_size for p in d.rglob("*") if p.is_file())/2**20:.2f}')
