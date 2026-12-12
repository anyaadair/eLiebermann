#!/usr/bin/env python3
"""Build the checklist docs/berichtigungen/README.md from docs/berichtigungen/vol*.json.

Each JSON file holds one of Liebermann's lists of corrections (Berichtigungen),
transcribed entry by entry. Each item has:
  id      e.g. III-352-05 (volume and page of the list, number on the page)
  band    the volume corrected: I, II or III
  entry   the correction as printed (_italic_, ^superscript)
  target  where on the site it applies (filled in by --targets as a first guess;
          correct it by hand when the correction is put in)
  status  open | done | not-on-site | no-change
  pr      the pull request that applied it
  note    anything to say about it

  python3 tools/berichtigungen/build-list.py            # write the checklist
  python3 tools/berichtigungen/build-list.py --targets  # also guess empty targets
"""
import collections
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DOCS = os.path.join(ROOT, 'docs', 'berichtigungen')
REPO = 'https://github.com/anyaadair/eLiebermann'

# Vol. I front matter that is on the site (foreword pages), by Roman page
FOREWORDS = {
    'foreword-vol1-vorrede.html': 'v vi vii viii',
    'foreword-vol1-ueberlieferung.html': 'xv xvi xvii',
    'foreword-vol1-vergessenheit.html': 'xliii xliv',
    'foreword-vol1-bearbeitung.html': 'xlv xlvi xlvii xlviii xlix l li lii liii',
}


def load_site():
    clauses = collections.defaultdict(list)          # Liebermann vol. I page -> clause ids
    for f in glob.glob(os.path.join(ROOT, 'oe-laws', '*.xml')):
        s = open(f, encoding='utf-8').read()
        for n in dict.fromkeys(re.findall(r'<pb n="([^"]+)" ed="#liebermann"/>', s)):
            clauses[n].append(os.path.basename(f)[:-4])
    entries = json.load(open(os.path.join(ROOT, 'data', 'entries.json'), encoding='utf-8'))
    wb = collections.defaultdict(list)                # vol. II page -> Wörterbuch headwords
    for e in entries:
        wb[str(e.get('page', ''))].append(e['hw'])
    arts = json.load(open(os.path.join(ROOT, 'data', 'sachglossar-articles.json'), encoding='utf-8'))
    sg = collections.defaultdict(list)                # vol. II page -> Sachglossar articles
    for hw, a in arts.items():
        p = a['pages']
        for n in range(p[0], p[-1] + 1):
            sg[n].append(hw)
    return clauses, wb, arts, sg


def clause_label(cid):
    code, _, num = cid.partition('_')
    code = re.sub(r'^([IVX]+a?)(?=[A-Z])', r'\1 ', code)          # IIAs -> II As
    code = re.sub(r'^(Cn)(\d)', r'\1 \2', code).replace('LeisWl', 'Leis Wl').replace('ECfRetr', 'ECf retr')
    return f"{code} {num.replace('-', ',')}"


def guess(item, site):
    clauses, wb, arts, sg = site
    e = item['entry']
    m = re.match(r'S\.\s*([0-9]+|[IVXLC]+)', e) or re.match(r'Sp\.\s*([0-9]+)', e)
    if not m:
        return ''
    page = m.group(1)
    band = item['band']
    named = re.search(r'_(?:zu|hinter|vor)_\s+([^:_|]+?)(?:\s+(?:Z\.|n\.|_setze|_zitiere|_füge|_streiche|\d)|:|$)', e)
    named = named.group(1).strip().rstrip(',') if named else ''
    if band == 'I':
        if not page.isdigit():
            for f, pages in FOREWORDS.items():
                if page.lower() in pages.split():
                    return f'Vol. I foreword page ({f})'
            return f'Vol. I p. {page} (front matter, not on the site)'
        cands = clauses.get(page, [])
        c = re.search(r'\bc\.\s*(\d+[a-z]?)(?:,\s*(\d+[a-z]?))?', e)
        if c and cands:
            want = c.group(1) + ('-' + c.group(2) if c.group(2) else '')
            hit = [x for x in cands if x.split('_', 1)[1] == want] or \
                  [x for x in cands if x.split('_', 1)[1].split('-')[0] == c.group(1)]
            if hit:
                return ', '.join(clause_label(x) for x in hit[:4])
        if cands:
            codes = list(dict.fromkeys(x.split('_')[0] for x in cands))
            return f"Vol. I p. {page}: {', '.join(codes)} ({clause_label(cands[0])} …)"
        return f'Vol. I p. {page}'
    if band == 'II':
        n = int(page) if page.isdigit() else 0
        if 0 < n <= 260:
            hws = wb.get(page, [])
            if named and named in hws:
                return f'Wörterbuch: {named}'
            return f"Wörterbuch p. {page}" + (f" ({hws[0]} – {hws[-1]})" if hws else '')
        if named and named in arts:
            return f'Sachglossar: {named}'
        here = sg.get(n, [])
        if named and here:
            return f"Sachglossar p. {page} (new headword {named}? near {here[0]})"
        return f"Sachglossar p. {page}" + (f": {', '.join(here)}" if here else '')
    if band == 'III':
        return f'Vol. III p. {page} (Erklärungen)'
    return ''


def md_entry(s):
    s = s.replace('|', '¦')                                  # keep table cells intact
    s = re.sub(r'\^(\S+?)(?=[\s.,;:)\]]|$)', r'<sup>\1</sup>', s)
    return s


def main():
    site = load_site() if '--targets' in sys.argv else None
    out = ['# Liebermann’s Berichtigungen: checklist', '',
           'Liebermann’s own lists of corrections to the *Gesetze*. Each correction is put into the site with a small tag saying where Liebermann made it, and ticked off here with the pull request that did it. This page is made by `tools/berichtigungen/build-list.py` from the JSON files in this folder: edit those, not this page.', '',
           '**Status:** ☐ to do · ☑ done · ⊘ not on the site (the passage corrected is not part of eLiebermann) · ○ nothing to change (the site already has the right reading)', '']
    for path in sorted(glob.glob(os.path.join(DOCS, 'vol*.json'))):
        d = json.load(open(path, encoding='utf-8'))
        if site:
            for it in d['items']:
                if not it.get('target'):
                    it['target'] = guess(it, site)
            json.dump(d, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            open(path, 'a').write('\n')
        items = d['items']
        c = collections.Counter(it['status'] for it in items)
        out += [f"## {d['source']}", '',
                f"{len(items)} corrections: {c.get('done', 0)} done, {c.get('not-on-site', 0)} not on the site, {c.get('no-change', 0)} needing no change, **{c.get('open', 0)} to do**.", '']
        band = None
        for it in items:
            if it['band'] != band:
                band = it['band']
                n = sum(1 for x in items if x['band'] == band)
                out += ['', f"### Zu Band {band} ({n})", '', '| | No. | Correction, as printed | Applies to (a first guess until done) | Done in |', '|---|---|---|---|---|']
            mark = {'done': '☑', 'not-on-site': '⊘', 'no-change': '○'}.get(it['status'], '☐')
            pr = f"[#{it['pr']}]({REPO}/pull/{it['pr']})" if it.get('pr') else ''
            note = f" — {it['note']}" if it.get('note') else ''
            out.append(f"| {mark} | {it['id']} | {md_entry(it['entry'])} | {it.get('target', '').replace('|', '¦')}{note} | {pr} |")
        out.append('')
    open(os.path.join(DOCS, 'README.md'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')


if __name__ == '__main__':
    main()
