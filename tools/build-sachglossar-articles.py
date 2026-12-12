#!/usr/bin/env python3
"""Build data/sachglossar-articles.json from the transcribed articles of Liebermann's
Rechts- und Sachglossar in docs/sachglossar/articles/*.txt.

Each file is one article, transcribed from the page images (not the OCR):
  # Headword            first line: the headword as in docs/sachglossar/contents.txt
  # pages: 374-375      the printed pages it runs over
  **Eid.** ...          the opening (headword in bold, then any 'Vgl.' list)
  §1a) ...              one line for each of Liebermann's numbered sections
Markup inside the text:
  _..._                 italics (Liebermann's Old English, Latin, French and titles)
  ~                     his swung dash, standing for the headword
  ^N                    his bold N: from here on, the Norman period
  ^g                    a superscript letter, † or * (a footnote reference to volume I: I 584^g)
  [[Hn 5,29|5, 29]]     a law citation: the citation in full, then the text as printed;
                        linked to its clause page when the clause is found
  {{Meineid|Mein~}}     a cross-reference to another headword, then the text as printed
  ⟦...⟧                 an editor's note (ours, not Liebermann's): shown as [Ed.: ...]
  ⟨L III 354‖new‖old⟩    a correction Liebermann made in his Berichtigungen (here vol. III, p. 354):
                        the corrected text, then the words as first printed. An addition leaves
                        "old" empty (⟨L III 354‖new‖⟩), a deletion leaves "new" empty. Shown as the
                        new text and a small "L. corr." tag whose note gives the old.
  | a | b |             lines starting with "|" form a table (Markdown pipe table: a row
                        above a |---| line is a header; empty rows are skipped), added to the section before it
"""
import importlib.util, json, os, re, glob, html
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('lc', os.path.join(ROOT, 'tools', 'link-citations.py'))
lc = importlib.util.module_from_spec(spec); spec.loader.exec_module(lc)
clauses = lc.Clauses(os.path.join(ROOT, 'oe-laws', 'index.json'), os.path.join(ROOT, 'data', 'markLaw.json'))
spell = {}
for r in json.load(open(os.path.join(ROOT, 'data', 'markLaw.json'), encoding='utf-8')):
    spell.setdefault(' '.join(r['Gesetze Text'].split()), r['Anchor'])
SPELL = sorted(spell, key=len, reverse=True)
heads = {e['hw'] for e in json.load(open(os.path.join(ROOT, 'data', 'sachglossar.json'), encoding='utf-8'))['entries']}

missed = []
def cite(m):
    full, shown = m.group(1), m.group(2)
    code = next((s for s in SPELL if full == s or full.startswith(s + ' ')), None)
    cid = None
    if code:
        how, cid = clauses.find(spell[code], full)
    if not cid:
        missed.append(full)
        return f'<span class="sg-cite" title="{html.escape(full)}">{shown}</span>'
    return f'<a class="sg-cite" href="law.html?id={cid}" title="{html.escape(full)}">{shown}</a>'

def xref(m):
    target, shown = m.group(1), m.group(2) or m.group(1)
    if target in heads:
        return f'<a class="sg-xref" href="sachglossar-article.html?h={html.escape(target)}">{shown}</a>'
    return shown

BER_YEAR = {'I': '1903', 'II': '1906–12', 'III': '1916'}

def ber_scan(vol, page):
    """The scan of the page of the Berichtigungen (mirrors berichtigungenScan in scripts/eliebermann.js).
    Vol. III's scan on archive.org is addressed by leaf: n361 = the spread showing pp. 352–353."""
    if vol == 'III' and page.isdigit():
        p = int(page)
        return f'https://archive.org/details/diegesetzederang03liebuoft/page/n{p - p % 2 + 9}/mode/2up'
    if vol in ('I', 'II'):
        return f'https://archive.org/details/diegesetzederang0{len(vol)}liebuoft/page/{page}/mode/2up'
    return ''

def plain(t):
    """Words as printed, for the note: markup taken out."""
    t = re.sub(r'\[\[[^|\]]*\|([^\]]*)\]\]', r'\1', t)
    t = re.sub(r'\{\{([^|}]*)(?:\|([^}]*))?\}\}', lambda m: m.group(2) or m.group(1), t)
    t = re.sub(r'⟦.*?⟧', '', t)
    t = re.sub(r'\*\*|_|\^', '', t).replace('~', '⁓')
    return ' '.join(t.split())

def lcorr_tag(kind, source, old, now):
    """The "L. corr." tag and its note (mirrors ELieb.lcorrTag in scripts/eliebermann.js)."""
    vol, _, page = source.partition(' ')
    see = f'See his <i>Berichtigungen</i>, <cite>Gesetze</cite> {vol} ({BER_YEAR.get(vol, "")}), p. {html.escape(page)}.'
    # in the quote, leave out the joining punctuation round an addition ('; ', ' — ')
    q = lambda t: '“' + html.escape(re.sub(r'^[\s;,:—–-]+|[\s;,:—–-]+$', '', t)) + '”'
    if kind == 'add':
        head, body = 'Added by Liebermann', f'Liebermann added {q(now)}. {see}'
    elif kind == 'delmark':
        head, body = 'Deleted by Liebermann', f'The first printing had a footnote mark {html.escape(old)} here; Liebermann struck it out. {see}'
    elif kind == 'del':
        head, body = 'Deleted by Liebermann', f'The first printing had {q(old)} here; Liebermann struck it out. {see}'
    else:
        head, body = 'Corrected by Liebermann', (f'The first printing had {q(old)}. ' if old else '') + f'Liebermann corrected it to {q(now)}. {see}'
    url = ber_scan(vol, page)
    link = f'<span class="lcorr-pop__link"><a href="{html.escape(url)}" target="_blank" rel="noopener">See the correction in the scan ↗</a></span>' if url else ''
    label = html.escape(head + ': ' + re.sub(r'<[^>]+>', '', body), quote=True)
    return (f'<span class="lcorr" tabindex="0" role="button" aria-label="{label}">L. corr.'
            f'<span class="lcorr-pop" role="tooltip"><span class="lcorr-pop__head">{head}</span>{body}{link}</span></span>')

def render(s):
    tags = []
    def lc(m):
        source, new, old = m.group(1).strip(), m.group(2), m.group(3)
        kind = 'del' if not new.strip() else 'add' if not old.strip() else 'corr'
        if kind == 'del' and re.fullmatch(r'\s*\^\S+\s*', old):     # only a footnote mark struck out
            kind = 'delmark'
        tags.append(lcorr_tag(kind, source, plain(old), plain(new)))
        return new + f'\x00{len(tags) - 1}\x00'
    s = re.sub(r'⟨L ([IV]+ [0-9IVXLC]+)‖(.*?)‖(.*?)⟩', lc, s)
    s = _render(s)
    return re.sub(r'\x00(\d+)\x00', lambda m: tags[int(m.group(1))], s)

def _render(s):
    s = html.escape(s, quote=False)
    # italics and bold first: the clause ids that the links add contain underscores
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'_(.+?)_', r'<i>\1</i>', s)
    s = re.sub(r'\[\[([^|\[\]]+)\|([^\]]+)\]\]', cite, s)
    s = re.sub(r'\{\{([^|}]+)(?:\|([^}]+))?\}\}', xref, s)
    s = s.replace('^N', '<span class="sg-n" title="Norman period">N</span>')
    s = re.sub(r'\^([a-z]|†+|\*+)', r'<sup>\1</sup>', s)
    s = re.sub(r'⟦(.*?)⟧', r'<span class="sg-ed" title="Editor’s note, not Liebermann’s">[Ed.: \1]</span>', s)
    s = s.replace('~', '⁓')
    return s

out = {}
for path in sorted(glob.glob(os.path.join(ROOT, 'docs', 'sachglossar', 'articles', '*.txt'))):
    lines = [l.rstrip('\n') for l in open(path, encoding='utf-8') if l.strip()]
    hw = lines[0].lstrip('# ').strip()
    pages = [int(x) for x in re.findall(r'\d+', lines[1])]
    assert hw in heads, hw
    head, sections, rows = '', [], []
    body = lines[2:] + ['']
    for l in body:
        if l.startswith('|'):
            cells = [c.strip() for c in l.strip().strip('|').split('|')]
            if all(re.fullmatch(r':?-+:?', c) for c in cells):
                if len(rows) == 1: rows[0] = ('th', rows[0][1])   # the row above a |---| line is a header
            elif any(cells):
                rows.append(('td', cells))
            continue
        if rows:
            t = '<table class="sg-table">' + ''.join('<tr>' + ''.join(f'<{k}>{render(c)}</{k}>' for c in r) + '</tr>' for k, r in rows) + '</table>'
            rows = []
            if sections: sections[-1]['html'] += t
            else: head += t
        if not l: continue
        m = re.match(r'§(\S+)\)\s*(.*)', l)
        if m:
            sections.append({'n': m.group(1), 'html': render(m.group(2))})
        else:
            head += render(l)
    out[hw] = {'pages': pages, 'head': head, 'sections': sections}
json.dump(out, open(os.path.join(ROOT, 'data', 'sachglossar-articles.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'articles;', 'citations not found:', missed)
