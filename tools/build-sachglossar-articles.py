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

def render(s):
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
