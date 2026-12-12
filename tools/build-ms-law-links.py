#!/usr/bin/env python3
"""Build data/manuscript-law-links.json: how the "Laws in it" column of msAbb.html links.

The column gives Liebermann's list of the laws in each manuscript (data/manuscripts.json,
"Laws in it"). scripts/abbreviations.js links each code to its Introduction and summary
(lawcode.html?code=...). This file holds what it cannot work out for itself:

  aliases   Liebermann's spelling of a code -> the site's code ("Norðleod" -> "Norðleoda")
  series    for "Iud Dei" and "Excom", the numbered texts each siglum witnesses on the site,
            read from the witness lists of oe-laws/IudDei*.xml and Excom*.xml
            (a manuscript not found there links to the ordeal texts on the Laws page)
  special   decisions by the editor for one manuscript (Anya, Dec 2026):
            G  "Af" opens Alfred's introduction (G breaks off within it), with "Rb" for the
               rubric list; "Ine" opens Ine's rubric list (G has no text of Ine's laws)
            D  "VI Atr" opens VI Atr, where Liebermann prints D, with "Cn 1018", the text D has

Run after the ordeal or excommunication texts change:  python3 tools/build-ms-law-links.py
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI']

ALIASES = {
    'Norðgrið': 'Nor Grið', 'Norðleod': 'Norðleoda', 'Sacr cor': 'Prom. Reg.', 'VII a Atr': 'VIIa Atr',
    'Wl art Franz': 'Wl art Fz', 'ECf retr Franz': 'ECf retr', 'Wl art Lond retr': 'Wl art retr',
    'Lond ECf': 'ECf', 'ECf retr Lond interp': 'ECf retr', 'ECf retr Lond interpol': 'ECf retr',
    'Praef ad CHn cor': 'CHn cor', 'Quadr': 'Quadr Ded',
}

SPECIAL = {
    'G': {
        'Af': {'code': 'Af', 'title': 'G has Alfred’s introduction only, breaking off within it, and the rubric list',
               'extra': [{'label': 'Rb', 'code': 'Af Rb', 'title': 'Alfred’s rubric list, which G has in full'}]},
        'Ine': {'code': 'Ine Rb', 'title': 'G has Ine’s rubric list only, not his laws'},
    },
    'D': {
        'VI Atr': {'code': 'VI Atr', 'title': 'Liebermann prints D beside VI Atr; the text is Cn 1018',
                   'extra': [{'label': 'Cn 1018', 'code': 'Cn 1018', 'title': 'Wulfstan’s text for the agreement of 1018, which is what D has'}]},
    },
}


def series():
    out = {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'oe-laws', '*.xml'))):
        m = re.match(r'(IudDei|Excom)([IVX]+)_', os.path.basename(f))
        if not m:
            continue
        name = 'Iud Dei' if m.group(1) == 'IudDei' else 'Excom'
        x = open(f, encoding='utf8').read()
        for ab in re.findall(r'<witness [^>]*><abbr>([^<]+)</abbr>', x):
            sig = re.split(r'\s*\(', ab)[0].strip()
            if sig.startswith(name):
                continue
            nums = out.setdefault(sig, {}).setdefault(name, [])
            if m.group(2) not in nums:
                nums.append(m.group(2))
    for d in out.values():
        for k in d:
            d[k].sort(key=ROMAN.index)
    return out


data = {'aliases': ALIASES, 'series': series(), 'special': SPECIAL}
with open(os.path.join(ROOT, 'data', 'manuscript-law-links.json'), 'w', encoding='utf8') as fh:
    json.dump(data, fh, ensure_ascii=False, indent=1)
    fh.write('\n')
print('series for', len(data['series']), 'sigla')
