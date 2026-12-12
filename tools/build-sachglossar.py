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
  docs/sachglossar/crossrefs.txt      headword|targets: what each † headword refers
                                      to, as printed after "s." in the body
  docs/sachglossar/additions.txt      Liebermann's own additions to the list, from his
                                      Berichtigungen (Gesetze III): new headwords and
                                      extra references, each shown with the "L. corr." tag

A cross-reference's targets go into "see" as HTML, each name that is itself a
headword linked to it on the list page (sachglossar.html?h=...).

A headword named in a running head gets that page. The others (mostly short
cross-references) lie between two such headwords, so they get the page where
the one before them ends (or on the next page). "to" is the last page
of an article that the running heads show running over several pages.
"""
import json, re, os, sys, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lcorr import lcorr_tag  # noqa: E402
from urllib.parse import quote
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
# Liebermann's additions (additions.txt): new headwords go in after the one he names
ADDED, EXTRA = {}, {}
for line in open(os.path.join(SRC, 'additions.txt'), encoding='utf-8'):
    if line.startswith('#') or not line.strip():
        continue
    f = line.rstrip('\n').split('|')
    if f[0] == 'new':
        _, hw, en, targets, source, page, after = f
        at = next(i for i, t in enumerate(toc) if re.sub(r'[_†]', '', t) == re.sub(r'[_†]', '', after))
        toc.insert(at + 1, ('†' if targets else '') + hw)
        eng.insert(at + 1, [('†' if targets else '') + hw, en])
        ADDED[re.sub(r'_', '', hw)] = (source, int(page), targets)
    else:
        _, hw, words, source = f
        EXTRA[hw] = (words, source)
tocnorms = {norm(x) for x in toc}
EN = {re.sub(r'[_†]', '', t): e.strip() for t, (_, e) in zip(toc, eng)}   # headword -> its English

# English for cross-reference names that link to no headword of that name (crossref-english.txt)
XEN = [l.rstrip('\n').split('|', 1) for l in open(os.path.join(SRC, 'crossref-english.txt'), encoding='utf-8')
       if l.strip() and not l.startswith('#')]

def unlinked_en(item):
    """An unlinked reference, escaped, with the English after its name where one is given."""
    for words, en in XEN:
        at = item.find(words)
        if at >= 0 and (at == 0 or not item[at - 1].isalpha()) and not item[at + len(words):at + len(words) + 1].isalpha():
            end = at + len(words)
            return esc(item[:end]) + f' <span class="sg-en">({esc(en)})</span>' + esc(item[end:])
    return esc(item)

def en_of(target):
    """The English after a linked cross-reference, as after the headword itself (none for names)."""
    e = EN.get(target, '')
    return f' <span class="sg-en">({esc(e)})</span>' if e else ''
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

# --- cross-references -------------------------------------------------------
def fold(s):
    s = s.lower().replace('æ', 'ae').replace('ð', 'd').replace('þ', 'th').replace('ß', 'ss')
    return ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))

HW = {}   # folded name -> headword
def add_name(name, hw):
    name = name.strip()
    if len(name) >= 2:
        HW.setdefault(fold(name), hw)
for t in toc:
    hw = re.sub(r'[_†]', '', t)
    first = hw.split(',')[0].split(':')[0].strip()
    add_name(hw, hw)
    add_name(first, hw)
    base = first.split(' ')[0]
    for part in hw.split(',')[1:]:              # Eadward I., ~ II.: Eadward II.
        part = part.strip()
        if part.startswith('~ '):
            add_name(base + ' ' + part[2:], hw)
    m = re.match(r'^(.*?)\((.*?)\)(.*)$', first)
    if m:                                       # Rat(serholung): Rat, Ratserholung
        add_name(m.group(1) + m.group(3), hw)
        add_name(m.group(1) + m.group(2) + m.group(3), hw)
    add_name(re.sub(r'[\[\]]', '', first), hw)

# Second-best names: the first word of a longer headword (Freilassung Unfr.)
for t in toc:
    hw = re.sub(r'[_†]', '', t)
    w = hw.split(',')[0].split(':')[0].split(' ')[0].strip('.')
    if len(w) >= 4:
        HW.setdefault(fold(w), hw)
ENDINGS = ('es', 'en', 'er', 'e', 'n', 's', 'r')
# Names Liebermann spells differently from the headword they point to
ALIAS = {'Poenitentiale': 'Pönitentialbuch', 'Bittfahrt': 'Bittfahrtstage', 'Taufpate': 'Taufverwandte',
         'Zauberei': 'Zauber', 'Abendmahl(swein)': 'Abendmahlswein', 'Königs-Domäne': 'Königsdomäne',
         'Halbpf.': 'Halbpfennig', 'ehel. Güterrecht': 'eheliches Güterrecht', 'sceat': 'sceatt',
         'Cö-': 'Cölibat', 'Einzel~': 'Einzelverkauf', 'York: Erzbischof': 'York', 'infangen-': 'infangenþeof',
         'Pseudo~': 'Pseudo-Theodor', 'Bürge': 'Bürgschaft', 'Geistl.': '', 'Mannschaft': 'Mannschaftseid'}

def find(name):
    name = name.strip()
    if name in ALIAS:
        name = ALIAS[name]
        if not name:
            return None
    tries = [name]
    m = re.match(r'^(.*?)\((.*?)\)(.*)$', name)
    if m:                                       # Ehe(frau): Ehefrau, Ehe
        tries += [m.group(1) + m.group(2) + m.group(3), m.group(1) + m.group(3)]
    for n in tries:
        f = fold(n)
        if f in HW:
            return HW[f]
        if len(f) >= 4:                         # Zeuge/Zeugen, bescholtene/bescholten
            for e in ENDINGS:
                if f.endswith(e) and len(f) - len(e) >= 4 and f[:-len(e)] in HW:
                    return HW[f[:-len(e)]]
                if f + e in HW:
                    return HW[f + e]
    return None

def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

REFTAIL = re.compile(r'^(?:\d|[IVX]+\b|Z\.|n\.|ff?\.|[a-z]\b|[A-Z]\b|—|\.|s\.\s*d\.)')
def link_item(item, hw, prev):
    """One comma-separated item: link the leading name if it is a headword."""
    lead = re.match(r'^(\s*(?:\([^)]*\)\s*)?(?:Ggs\.:?(?:\s*s\.)?|[Vv]gl\.)?\s*)', item).group(1)
    rest = item[len(lead):]
    if not rest or rest.startswith('Wb'):
        return esc(item), prev
    words = rest.split(' ')
    # the name is the words before the first section number
    k = len(words)
    for i, w in enumerate(words):
        if i and REFTAIL.match(w):
            k = i
            break
    for j in range(k, 0, -1):
        name = ' '.join(words[:j])
        cand = name.replace('~', hw.split(',')[0].split('(')[0].strip().lower() if name[0].isupper() and not name.startswith('~') else hw.split(',')[0].split('(')[0].strip())
        target = find(cand) or find(name.rstrip('.'))
        if not target and name.startswith('-') and prev:
            suf = name[1:]
            for n in range(len(prev), 2, -1):
                target = find(prev[:n] + suf)
                if target:
                    break
        if target and target != hw:
            tail = ' '.join(words[j:])
            return esc(lead) + f'<a href="sachglossar.html?h={quote(target)}">{esc(name)}</a>' + en_of(target) + (' ' + esc(tail) if tail else ''), (target if not name.startswith('-') else prev)
    base = words[0].strip('.,')
    return unlinked_en(item), (base if not base.startswith('-') else prev)

def link_targets(text, hw):
    parts, cur, depth = [], '', 0              # split at , and ; outside brackets
    for c in text:
        depth += (c == '(') - (c == ')')
        if c in ',;' and depth <= 0:
            parts += [cur, c]
            cur = ''
        else:
            cur += c
    parts.append(cur)
    out, prev = [], None
    for i, p in enumerate(parts):
        if p in (',', ';'):
            out.append(p)
            continue
        if p.strip().endswith('-') and i + 2 < len(parts):
            # Königs-, Handfrieden: the prefix borrows the end of the next name
            nxt = parts[i + 2].strip().split(' ')[0]
            pre = p.strip()[:-1].split(' ')[-1]
            t = next((find(pre + nxt[n:]) for n in range(len(nxt) - 2) if find(pre + nxt[n:])), None)
            if t and t != hw:
                lead = p[:p.rstrip().rfind(pre)]
                out.append(esc(lead) + f'<a href="sachglossar.html?h={quote(t)}">{esc(pre)}-</a>' + en_of(t))
                continue
        html_, prev = link_item(p, hw, prev)
        out.append(html_)
    return ''.join(out)

xref = {}
for line in open(os.path.join(SRC, 'crossrefs.txt'), encoding='utf-8'):
    if line.startswith('#') or not line.strip():
        continue
    h, t = line.rstrip('\n').split('|', 1)
    xref[h] = t
for h, (_, _, t) in ADDED.items():
    if t:
        xref[h] = t
missing = [re.sub(r'[_†]', '', t) for t in toc if t.startswith('†') and re.sub(r'[_†]', '', t) not in xref]
assert not missing, f'crossrefs.txt lacks {missing[:5]}'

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
        item['see'] = link_targets(xref[item['hw']], item['hw'])
    if item['hw'] in ADDED:                 # a headword Liebermann added in his Berichtigungen
        source, item['page'], targets = ADDED[item['hw']]
        item.pop('to', None)
        item['added'] = source
        if ref:
            item['see'] += lcorr_tag('add', source, '', item['hw'] + ' s. ' + targets)
    if item['hw'] in EXTRA:                 # words he added to a cross-reference
        words, source = EXTRA[item['hw']]
        item['see'] += link_targets(words, item['hw']) + lcorr_tag('add', source, '', words)
    out.append(item)

head = {'note': 'Headwords of Liebermann, Gesetze der Angelsachsen II.2 (Rechts- und Sachglossar), with the printed page each starts on. Built by tools/build-sachglossar.py.',
        'scan': 'https://archive.org/details/diegesetzederang02liebuoft/page/{page}/mode/2up'}
with open(os.path.join(ROOT, 'data', 'sachglossar.json'), 'w', encoding='utf-8') as f:
    f.write(json.dumps(head, ensure_ascii=False)[:-1] + ',\n"entries": [\n')
    f.write(',\n'.join(json.dumps(x, ensure_ascii=False) for x in out))
    f.write('\n]}\n')
n_links = sum(x.get('see', '').count('<a ') for x in out)
print(n_links, 'links in the cross-references')
print(len(out), 'headwords,', sum(1 for x in out if x.get('ref')), 'cross-references,', sum(1 for a in anchors if a), 'placed from the running heads')
