#!/usr/bin/env python3
"""Build data/sachglossar.json, the headword list of Liebermann's Rechts- und
Sachglossar (Gesetze II.2, 1912), with the page each article starts on.

Sources, both transcribed from the page images of the Internet Archive scan:
  docs/sachglossar/contents.txt       the Inhaltsverzeichnis (II.2, pp. 255-261), one
                                      headword a line, in Liebermann's order; a
                                      leading † marks a headword that only refers
                                      to other articles; _..._ marks italics
  docs/sachglossar/english.txt        an English rendering of each headword, same order
  docs/sachglossar/running-heads.txt  page|first|last: the running head of every
                                      page of the Sachglossar (pp. 263-756)

A headword named in a running head gets that page. The others (mostly short
cross-references) lie between two such headwords, so they get the page where
the one before them ends (or on the next page). "to" is the last page
of an article that the running heads show running over several pages.
"""
import json, re, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'sachglossar')

def norm(s):
    s = re.sub(r'[†_\[\]]', '', s)
    s = re.sub(r'\s+\d+[a-zA-Z]?$', '', s.strip())
    s = s.split(',')[0].split('(')[0].split(':')[0]
    return re.sub(r'[^a-zäöüßæðþ]', '', s.lower())

heads = []
for line in open(os.path.join(SRC, 'running-heads.txt'), encoding='utf-8'):
    p, a, b = line.rstrip('\n').split('|')
    heads.append((int(p), norm(a), norm(b)))
first, last = {}, {}
for p, a, b in heads:
    for n in (a, b):
        first.setdefault(n, p)
        last[n] = p
FIRST_PAGE, LAST_PAGE = heads[0][0], heads[-1][0]

toc = [l.rstrip('\n') for l in open(os.path.join(SRC, 'contents.txt'), encoding='utf-8') if l.strip()]
# english.txt: one line per headword, in the same order: headword|English
eng = [l.rstrip('\n').split('|', 1) for l in open(os.path.join(SRC, 'english.txt'), encoding='utf-8') if l.strip()]
assert len(eng) == len(toc) and all(g == t for (g, _), t in zip(eng, toc)), 'english.txt is out of step with contents.txt'
tocnorms = {norm(x) for x in toc}
anchors, prev_last = [], FIRST_PAGE
for i, e in enumerate(toc):
    n, hit = norm(e), None
    if n in first:
        hit = n
    else:
        # a running head may spell a headword a little differently (Adelsbeamter
        # for Adelsbeamte), but never take a word that is a headword of its own
        near = [k for k in first if k not in tocnorms and (k.startswith(n) or n.startswith(k)) and min(len(k), len(n)) >= 5 and abs(len(k) - len(n)) <= 2]
        if near:
            hit = near[0]
        else:
            words = re.sub(r'[†_]', '', e).strip().split()
            if len(words) > 1:
                w = norm(words[0])
                if w in first and w not in {norm(x) for x in toc[:i]}:
                    hit = w
    a = (first[hit], last[hit]) if hit and first[hit] >= prev_last - 1 else None
    anchors.append(a)
    if a:
        prev_last = a[1]

def html(s):
    s = s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    return re.sub(r'_([^_]+)_', r'<i>\1</i>', s)

out = []
for i, e in enumerate(toc):
    ref = e.startswith('†')
    body = e[1:] if ref else e
    if anchors[i]:
        page, to = anchors[i]
    else:
        # Not in a running head: it starts where the headword before it ends
        # (or on the next page). Only headwords seen in the running heads get a range.
        page = next((anchors[j][1] for j in range(i - 1, -1, -1) if anchors[j]), FIRST_PAGE)
        to = page
    item = {'hw': re.sub(r'[_]', '', body).replace('†', ''), 'html': html(body), 'page': page}
    if eng[i][1].strip():
        item['en'] = eng[i][1].strip()
    if to > page:
        item['to'] = to
    if ref:
        item['ref'] = True
    out.append(item)

head = {'note': 'Headwords of Liebermann, Gesetze der Angelsachsen II.2 (Rechts- und Sachglossar), with the printed page each starts on. Built by tools/build-sachglossar.py.',
        'scan': 'https://archive.org/details/diegesetzederang02liebuoft/page/{page}/mode/2up'}
with open(os.path.join(ROOT, 'data', 'sachglossar.json'), 'w', encoding='utf-8') as f:
    f.write(json.dumps(head, ensure_ascii=False)[:-1] + ',\n"entries": [\n')
    f.write(',\n'.join(json.dumps(x, ensure_ascii=False) for x in out))
    f.write('\n]}\n')
print(len(out), 'headwords,', sum(1 for x in out if x.get('ref')), 'cross-references,', sum(1 for a in anchors if a), 'placed from the running heads')
