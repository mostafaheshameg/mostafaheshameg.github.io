import json, re, subprocess

T = open('/tmp/pat.txt').read().strip()
REPO = 'mostafaheshameg/mostafaheshameg.github.io'


def get(url, accept=None):
    cmd = ['curl', '-s', '-L', '-H', 'Authorization: Bearer ' + T]
    if accept:
        cmd += ['-H', 'Accept: ' + accept]
    cmd.append(url)
    return subprocess.run(cmd, capture_output=True).stdout.decode('utf-8', 'replace')


log = get('https://api.github.com/repos/%s/actions/jobs/148361063603/logs' % REPO)
open('/tmp/v188/round-48320405582.log', 'w', encoding='utf-8').write(log)
lines = [re.sub(r'^\S+Z ', '', l) for l in log.splitlines()]
print('LOG LINES', len(lines))
keep = [l for l in lines if re.search(
    r'availability|oos|out-of-stock|held|unconfirmed|manifest|rows|stores|blocked|failed|jobs|applied|history|DONE|done',
    l, re.I)]
for l in keep[-70:]:
    print(l[:220])

man = get('https://api.github.com/repos/%s/contents/apps/laqta/chunks/manifest.json' % REPO,
          'application/vnd.github.raw')
try:
    d = json.loads(man)
    print('MANIFEST keys', list(d.keys())[:20])
    if isinstance(d.get('chunks'), (list, dict)):
        print('chunks', len(d['chunks']))
    for k in ('rows', 'total', 'stores', 'count', 'generated'):
        if k in d:
            print('manifest', k, d[k] if not isinstance(d[k], (list, dict)) else len(d[k]))
except Exception as e:
    print('manifest parse fail', e, man[:200])
