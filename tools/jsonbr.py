"""Read a JSON file that may sit on disk compressed.

Catalogue chunks (chunks/c-*.json) are build input only, so they ship brotli-packed as
<name>.br. Every reader asks for the base name it has always used and this resolves it.
"""
import gzip, json, os

try:
    import brotli
except Exception:  # pragma: no cover
    brotli = None


def resolve(path):
    if os.path.exists(path):
        return path
    for suf in ('.br', '.gz'):
        if os.path.exists(path + suf):
            return path + suf
    return path


def load(path, default=None):
    p = resolve(path)
    if not os.path.exists(p):
        if default is not None:
            return default
        raise FileNotFoundError(path)
    if p.endswith('.br'):
        return json.loads(brotli.decompress(open(p, 'rb').read()).decode('utf-8'))
    if p.endswith('.gz'):
        return json.loads(gzip.decompress(open(p, 'rb').read()).decode('utf-8'))
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def dump(path, obj):
    """Write the packed form when the base name is already packed, else plain JSON."""
    if os.path.exists(path + '.br'):
        blob = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        # Main 06:11 19/12: quality/lgwin made a stream this module's own decompressor could not
        # read (an 88 KB chunk came back as 642 KB of garbage and every reader after it failed).
        # Plain compress() round-trips, and the write is checked before it lands.
        packed = brotli.compress(blob)
        if brotli.decompress(packed) != blob:
            raise RuntimeError('brotli round-trip failed for ' + path)
        with open(path + '.br', 'wb') as f:
            f.write(packed)
        return path + '.br'
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    return path
