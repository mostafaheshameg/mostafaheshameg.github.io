"""Return-arity check: every return in one function must agree on how many values it hands back.

Nested defs are not descended into (their returns belong to them). `None` / bare returns are
allowed next to a single value (the usual "nothing found" path); what is flagged is a function
that hands back tuples of different lengths, or a tuple where other paths hand back a scalar.
"""
import ast, sys

def own_returns(fn):
    out, stack = [], list(fn.body)
    while stack:
        n = stack.pop()
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            continue
        if isinstance(n, ast.Return):
            out.append(n)
        stack.extend(ast.iter_child_nodes(n))
    return out

def arity(node):
    if node is None: return 0
    if isinstance(node, ast.Constant) and node.value is None: return 0
    if isinstance(node, ast.Tuple): return len(node.elts)
    if isinstance(node, ast.Call): return '?'
    return 1

def check(path):
    tree = ast.parse(open(path, encoding='utf-8').read())
    fns = [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
    bad = []
    for fn in fns:
        ars = {}
        for r in own_returns(fn):
            a = arity(r.value)
            ars[a] = ars.get(a, 0) + 1
        real = {k for k in ars if k not in (0, '?')}
        tuples = {k for k in real if isinstance(k, int) and k >= 2}
        if len(tuples) > 1 or (tuples and 1 in real):
            bad.append((fn.name, fn.lineno, ars))
    return fns, bad

fail = 0
for p in sys.argv[1:]:
    fns, bad = check(p)
    print('==', p, '| functions:', len(fns), '| mismatches:', len(bad))
    for name, line, ars in bad:
        fail += 1
        print('   MISMATCH %s (line %d): %s' % (name, line,
              ', '.join('%d returns of %s' % (v, k) for k, v in sorted(ars.items(), key=lambda x: str(x[0])))))
sys.exit(1 if fail else 0)
