#!/usr/bin/env python3
"""
Links the law code citations at the foot of dictionary entries to the clause
files in oe-laws/ (the Old English laws database).

    python3 tools/link-citations.py --letter A --dry-run   # report only
    python3 tools/link-citations.py --letter A             # make the links
    python3 tools/link-citations.py --letter all           # every letter

Each dictionary entry ends with a list of law code citations, such as
    <xr type="lawCode"><ref target="law:Ine">Ine 23,2</ref></xr>
For a citation whose clause has a file in oe-laws/, this changes the target to
    <ref target="clause:Ine_23-2">Ine 23,2</ref>
which the site turns into a link to law.html?id=Ine_23-2. The citation text is
not changed, and citations that find no clause are left as they were (they
still link to the law code list). Running it again is safe: citations already
linked are skipped.

Only entries whose headword is filed under --letter are touched (default A;
"all" for every entry).
The citations written in the entry text itself are not touched.

A citation finds its clause in three steps, and the report says which:
  exact       the code's Anchor and clause number match a clause file ("Ine 23,2")
  ms-letter   the same, once a manuscript letter after the number is ignored ("9 Q")
  subclause   the number has no file of its own but its parts do ("Abt 1" goes
              to 1[a]); it goes to the first part
  and-following  "Swer 7ff." or "7 f." (and following): to the first clause, Swer 7
  instituta   an I or II Cn clause that only the Instituta Cnuti has ("II Cn 15,1b
              In"): to the Instituta's clause file, In Cn II 15,1b
  prologue    "I As Pro 3", a section of a prologue that has a single file: to it
  parent clause  "I Cn 1c", a lettered subsection with no file: to its clause, I Cn 1
  Instituta column  "In Cn II 30,6": books I and II of the Instituta follow Cnut's numbers, so to
              the I or II Cn clause, whose page has the Instituta column (II 59a–i, I 5,2e: Alfred)
  correction  a slip of Liebermann's, linked by hand in data/citation-corrections.json
  range end   "Leis Wl 11,1—13": no Leis Wl 11,13, so the range ends at Leis Wl 13 (listed so)

Writes docs/oe-laws-link-report.md (use --no-report to skip) and needs only
Python 3.
"""
import argparse
import glob
import html
import json
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict

FOLD = {'æ': 'ae', 'Æ': 'Ae', 'þ': 'th', 'Þ': 'Th', 'ð': 'd', 'Ð': 'D', 'ƿ': 'w', 'Ƿ': 'W',
        'ȝ': 'g', 'Ȝ': 'G', 'ß': 'ss', 'œ': 'oe', 'Œ': 'Oe', '⁊': 'and', 'ꝥ': 'thaet', 'Ꝥ': 'Thaet'}

XR = re.compile(r'<xr type="lawCode"(?P<n>(?: (?:n|rend)="[^"]*")*)><ref target="law:(?P<anchor>[^"]+)">(?P<text>[^<]*)</ref></xr>')
# "Rect 4,1c—3": the end of a range (tools/update-entries.js marks it rend="range-from:…"), and the
# clauses between its two ends that this script fills in (subtype="range")
RANGE_END = re.compile(r'<xr type="lawCode"(?: n="[^"]*")? rend="range-from:(?P<start>[^"]*)"><ref target="clause:(?P<end>[^"]+)">')
RANGE_FILL = re.compile(r'[ \t]*<xr type="lawCode" subtype="range"><ref target="clause:[^"]+">[^<]*</ref></xr>\n')
PREFIX_LAW = re.compile(r'^(?P<indent>[ \t]*)<prefixDef ident="law"[^>]*/>[ \t]*\n', re.M)
PREFIX_CLAUSE = '<prefixDef ident="clause" matchPattern="(.+)" replacementPattern="law.html?id=$1"/>'


# ---- which letter an entry is filed under (same rules as ELieb.letterOf; Æ is a letter of its own) ----

def slugify(text):
    s = ''.join(FOLD.get(c, c) for c in str(text).strip())
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^A-Za-z0-9]+', '-', s).strip('-')


def begins_with_ash(headword):
    first = unicodedata.normalize('NFD', re.sub(r'^[^\W\d_]*', lambda m: m.group(0), re.sub(r'^[\W\d_]+', '', str(headword)))[:1])
    return first[:1] in ('æ', 'Æ')


def alpha_key(headword):
    s = ''.join(c for c in unicodedata.normalize('NFD', str(headword)) if not unicodedata.combining(c))
    s = re.sub('[ꝥꝤ]', 'þæt', s).replace('ł', 'l').replace('Ł', 'L')
    parts = re.split('[þÞðÐ]|[ꝥꝤ]', s)
    key = 't~'.join(slugify(p).lower().replace('-', '') for p in parts)
    return re.sub(r'^[^a-z]*ae', 'a~', key) if begins_with_ash(headword) else key


def letter_of(headword):
    key = re.sub('[^a-z~]', '', alpha_key(headword))
    if key.startswith('t~'):
        return 'Þ'
    if key.startswith('a~'):
        return 'Æ'
    return key[0].upper() if key and key[0].isalpha() else '#'


def headword_of(text):
    m = re.search(r'<orth>(.*?)</orth>', text, re.S)
    return html.unescape(m.group(1)).strip() if m else ''


# ---- clause files -----------------------------------------------------------

def norm_clause(clause):
    """Clause number as dictionary citations and clause files can both be
    compared: commas read as full stops, brackets, spaces, capitals and a
    final full stop ignored."""
    s = re.sub(r'[\s\[\]]+', '', clause.replace(',', '.')).lower().rstrip('.,')
    s = re.sub(r'^([a-z]+)\.', r'\1', s)   # "El. 49" and "El 49", "Prol. 1" and "Prol 1" are one thing
    s = re.sub(r'(\d)\.([a-z])(?![a-z])', r'\1\2', s)   # the catalogue's "Rect 4.a" is Liebermann's "4a"
    # Liebermann's "Pro 2" is the catalogue's "Prol. 2" or "Prolog"; his "Prot" (Protokoll, the
    # address at the head of a writ: Hn mon Prot) is its "Prol." too, and his "Hn Pro 1" its "Prooem 1"
    return re.sub(r'^pro(?:l|log|t|oem)?(?=[\d.]|$)', 'pro', s)


class Clauses:
    def __init__(self, catalogue_path, mark_law_path):
        self.dir = os.path.dirname(catalogue_path) or '.'
        self.by_anchor = defaultdict(dict)       # anchor -> {clause key: clause id}
        self.raw = {}                            # (anchor, clause key) -> the key as the catalogue writes it
        self.ids = defaultdict(list)             # anchor -> clause ids in the database's order
        self.citation = {}                       # clause id -> its citation ("Rect 4.2")
        self.order = defaultdict(list)           # anchor -> clause keys in file order
        # Instituta Cnuti chapters printed beside the law they translate (data/incn-columns.json)
        self.incn_columns = {}
        try:
            cols = json.load(open(os.path.join(self.dir, '..', 'data', 'incn-columns.json'), encoding='utf-8'))['columns']
            self.incn_columns = {norm_clause(k): v[0] for k, v in cols.items()}
        except OSError:
            pass
        # texts in the database that have no Anchor of their own in the catalogue
        CODE_ANCHOR = {'VI Atr Lat': 'VIAtrLat', 'Quadr II Praef': 'QuadrIIPraef'}
        # the rubrics of Alfred and Ine: catalogued as "Af Rb" / "Ine Rb" with no
        # anchor; cited "Af Rb 44", which is Af (the code) + "Rb 44"
        RUBRICS = {'Af Rb': 'Af', 'Ine Rb': 'Ine'}
        for c in json.load(open(catalogue_path, encoding='utf-8')):
            if not c['anchor'] and c.get('code') in RUBRICS:
                c = dict(c, anchor=RUBRICS[c['code']])
                if re.match(r'^Ine Prol', c['clause']):
                    # the rubric to Ine's prologue, cited "Ine Rb Pro"
                    c = dict(c, clause='Rb Prol.', citationKeys=['Ine Rb Prol.'])
                if re.match(r'^Af Einl', c['clause']):
                    # the rubric to the Introduction (Af El 49,6), cited "Af Rb El 49,6"
                    c = dict(c, clause='Rb El 49.6', citationKeys=['Af Rb El 49.6'])
            if not c['anchor'] and c.get('code') in CODE_ANCHOR:
                c = dict(c, anchor=CODE_ANCHOR[c['code']])
                c['citationKeys'] = [c['code'].replace(' ', '') + ' ' + k[len(c['code']) + 1:] if k.startswith(c['code'] + ' ') else k for k in c['citationKeys']]
            if not c['anchor']:
                continue
            if c['id'] not in self.citation:
                self.ids[c['anchor']].append(c['id'])
                self.citation[c['id']] = c['citation']
            # a key begins with the anchor ("IAs 2"), or with the code as the database spells it
            # ("Wl art Fz 1"; Liebermann also prints Wl art Frz and Wl art Fr; anchor WlArtFz)
            keys = [k[len(c['code']) + 1:] if c.get('code') and k.startswith(c['code'] + ' ') and not k.startswith(c['anchor'] + ' ')
                    else k[len(c['anchor']) + 1:] for k in c['citationKeys']]
            if re.match(r'^[A-Za-z]', c['clause']) and not c['clause'].startswith('Rb '):
                # A clause numbered after a word, such as Alfred's Introduction
                # ("Af El. 49,1") or a prologue ("XAtr Prol. 1"): the catalogue
                # splits "Prol. 1" into the keys "prol" and "1", and "1" would
                # wrongly claim clause 1, so use the clause as printed instead,
                # part by part. "Prol., 2" (V As, EGu) is section 2 of the
                # prologue, cited "Pro 2", not clause 2, which has a file of its own.
                keys = [k for k in (k.strip() for k in c['clause'].split(',')) if k]
                if len(keys) == 2 and re.match(r'^Prol', keys[0]) and re.match(r'^\d', keys[1]):
                    keys = ['Prol. ' + keys[1]]
            # "Ine Prol." (Ine's prologue, catalogued with the code's name again): Liebermann's "Ine Pro"
            keys = [re.sub(r'^' + re.escape(c['anchor']) + r' (?=Prol)', '', k) for k in keys]
            for k in keys:
                key = norm_clause(k)
                # The London collection's sections of ECf ("35,1 A", Lond ECf) and ECf's own lettered
                # paragraphs ("35,1a") read the same once capitals are ignored: the section is also kept
                # under a key of its own, and the paragraph has the plain key (Limisei, Radulfus: ECf 35,1a)
                lond = re.search(r'\d\s+[A-E](?:\s|$)', k)
                if lond:
                    self.by_anchor[c['anchor']].setdefault('lond:' + key, c['id'])
                if key and key in self.by_anchor[c['anchor']] and not lond and re.search(r'\d[a-z]$', k.strip()) \
                        and self.raw.get((c['anchor'], key), '') and re.search(r'\d\s+[A-E](?:\s|$)', self.raw[(c['anchor'], key)]):
                    self.by_anchor[c['anchor']][key] = c['id']
                    self.raw[(c['anchor'], key)] = k
                if key and key not in self.by_anchor[c['anchor']]:
                    self.by_anchor[c['anchor']][key] = c['id']
                    self.raw[(c['anchor'], key)] = k
                    self.order[c['anchor']].append(key)
        self.spellings = defaultdict(list)       # anchor -> its printed spellings
        self.sigla = set()
        for row in json.load(open(mark_law_path, encoding='utf-8')):
            text = ' '.join(row['Gesetze Text'].split())
            self.spellings[row['Anchor']].append(text)
            if len(text) <= 3:
                self.sigla.add(text)

    def find(self, anchor, text):
        """-> (how, clause id or None). 'how' is the way it matched, or why not."""
        files = self.by_anchor.get(anchor)
        if not files:
            return 'code not in database', None
        t = ' '.join(text.split())
        rest = None
        for spelling in sorted(self.spellings.get(anchor, []), key=len, reverse=True):
            if t == spelling:
                rest = ''
                break
            if t.startswith(spelling + ' ') or t.startswith(spelling + ','):    # Af 41 and Cn 1020,11
                rest = t[len(spelling):].strip(' ,')
                break
        if rest is None:
            return 'citation not understood', None
        if not rest:
            # "Pax": a text that the database keeps as a single clause
            if len(files) == 1:
                return 'the text\'s only clause', list(files.values())[0]
            return 'no clause number', None
        key = norm_clause(rest)
        # "Lond ECf 35,1 A": a section of the London collection, not ECf's paragraph 35,1a
        if re.search(r'\d\s+[A-E](?:\s|$)', rest) and 'lond:' + key in files:
            return 'exact', files['lond:' + key]
        # "In Cn III 31": a chapter printed as a column beside the law it translates (Alfred …):
        # to that clause, where the Latin is, rather than to the pointer in the Instituta's own list
        if anchor == 'InCn' and key in self.incn_columns:
            return 'Instituta column', self.incn_columns[key]
        if key in files:
            return 'exact', files[key]
        # "In Cn II 30,6": books I and II of the Instituta are numbered to match I and II Cnut
        # (Liebermann, TRHS 1893, § 5), and the Latin is printed as a column on the I or II Cn page.
        # Interpolations from Alfred are printed on the Alfred page (I p. 612).
        if anchor == 'InCn':
            book = re.match(r'^(ii?)(\d.*)$', key)
            if book:
                ALFRED = {'i5.2e': '20', 'ii59a': '15', 'ii59b': '16', 'ii59c': '17', 'ii59d': '38', 'ii59e': '38.1',
                          'ii59f': '38.2', 'ii59g': '39', 'ii59h': '39.1', 'ii59i': '39.2'}
                if key in ALFRED and ALFRED[key] in self.by_anchor.get('Af', {}):
                    return 'Instituta column on the Alfred page', self.by_anchor['Af'][ALFRED[key]]
                cn = self.by_anchor.get({'i': 'ICn', 'ii': 'IICn'}[book.group(1)], {})
                if book.group(2) in cn:
                    return 'Instituta column on the ' + book.group(1).upper() + ' Cn page', cn[book.group(2)]
        # "Cons Cn II 13,1": the Consiliatio's text of I and II Cnut is printed (and kept in
        # the database) with I and II Cnut, so it is on the I/II Cn clause page; only
        # passages that are its own (II 19,2a–d …) have a Cons Cn page, found above
        cons = re.match(r'^(I{1,2})\s+(\S.*)$', rest) if anchor == 'ConsCn' else None
        if cons:
            how, cid = self.find({'I': 'ICn', 'II': 'IICn'}[cons.group(1)], cons.group(1) + ' Cn ' + cons.group(2))
            return ('Cons Cn, on the ' + cons.group(1) + ' Cn page: ' + how if cid else how), cid
        ff = re.match(r'^(\S*?\d+[a-z]??)\s*ff?\.?$', rest)    # "Swer 7ff.", "7 f.": and following; to the first
        if ff and norm_clause(ff.group(1)) in files:
            return 'and-following', files[norm_clause(ff.group(1))]
        z = re.match(r'^Z\.?\s*(\d+)$', rest)      # "Nor grið Z. 6": line 6 of a text numbered by lines
        if z:
            for k in (z.group(1), 'line' + z.group(1)):
                if k in files:
                    return 'line', files[k]
        m = re.match(r'^(.*\S)\s+([A-Z][A-Za-z]{0,2})\.?$', rest)
        if m and m.group(2) in self.sigla:
            key = norm_clause(m.group(1))
            if key in files:
                return 'ms-letter', files[key]
        for k in self.order[anchor]:
            if k.startswith(key) and len(k) > len(key) and not k[len(key)].isdigit():
                return 'subclause', files[k]
        # "II Cn 15,1b In": a clause that only the Instituta Cnuti has, so the
        # Old English code has no file for it; Liebermann prints it with the
        # Instituta (I p. 612), filed as InCn "II 15.1b".
        part = {'ICn': 'i', 'IICn': 'ii'}.get(anchor)
        if part and part + key in self.by_anchor.get('InCn', {}):
            return 'instituta', self.by_anchor['InCn'][part + key]
        # "Hn Lond Test": the witnesses (Testes) of a writ, which the laws database keeps
        # at the end of its Epilog ("Test. … episcopo Wintoniensi …")
        if key == 'test' and 'epil' in files:
            return 'witnesses (in the Epilog)', files['epil']
        # "I As Pro 3": a section of a prologue that has one page for all of it
        if re.match(r'^pro\d', key) and 'pro' in files:
            return 'prologue', files['pro']
        # "I Cn 1c": a lettered subsection with no page of its own is on its clause's page
        parent = re.match(r'^(.*\d)[a-z]{1,2}$', key)
        if parent and parent.group(1) in files:
            return 'parent clause', files[parent.group(1)]
        # "V As 3,1": a numbered paragraph that the database keeps inside its chapter's row (V As 3
        # holds 3 and 3,1). Only when Liebermann's German in that row carries the paragraph's
        # number ("(3, 1. Und jedermann …"), so the paragraph is really there.
        num = re.match(r'^(.*\d)\.(\d+[a-z]?)$', key)
        if num and num.group(1) in files:
            cid = files[num.group(1)]
            if self.holds_paragraph(cid, num.group(1), num.group(2)):
                return 'paragraph in its chapter', cid
        return 'clause not found', None

    def holds_paragraph(self, cid, chapter, para):
        try:
            with open(os.path.join(self.dir, cid + '.xml'), encoding='utf-8') as f:
                s = f.read()
        except OSError:
            return False
        de = ' '.join(re.findall(r'<ab type="translation" xml:lang="de"[^>]*>(.*?)</ab>', s, re.S))
        de = re.sub(r'<[^>]+>', '', de)
        return re.search(r'(?<![\d,])' + re.escape(chapter) + r',\s?' + re.escape(para) + r'(?![\d])', de) is not None


# ---- main -------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--letter', default='A', help='link the entries filed under this letter ("all" for every entry)')
    ap.add_argument('--dry-run', action='store_true', help='report only; change no files')
    ap.add_argument('--entries', default='entries')
    ap.add_argument('--catalogue', default='oe-laws/index.json')
    ap.add_argument('--mark-law', default='data/markLaw.json')
    ap.add_argument('--report', default='docs/oe-laws-link-report.md')
    ap.add_argument('--no-report', action='store_true')
    ap.add_argument('--corrections', default='data/citation-corrections.json')
    args = ap.parse_args()

    clauses = Clauses(args.catalogue, args.mark_law)
    # Liebermann's slips, linked by hand to the right clause: data/citation-corrections.json,
    # one row per entry and citation as listed ({"entry", "citation", "clause", "why"}). A row may also
    # give a "label", the citation as it should be listed, where the citation finder spells it wrongly
    # (the end of a range, "Leis Wl 11,1—13": not 11,13 but Leis Wl 13)
    corrections = {}
    labels = {}
    if os.path.exists(args.corrections):
        for row in json.load(open(args.corrections, encoding='utf-8')):
            corrections[(row['entry'], row['citation'])] = row['clause']
            if row.get('label'):
                labels[(row['entry'], row['citation'])] = row['label']
    outcome = Counter()
    missed = defaultdict(Counter)            # reason -> {"Anchor text": count}
    entries_seen = entries_changed = entries_with_citations = entries_fully_linked = 0
    no_prefix = []
    samples = []

    for path in sorted(glob.glob(os.path.join(args.entries, '*.xml'))):
        with open(path, encoding='utf-8', newline='') as f:
            text = f.read()
        if args.letter.lower() != 'all' and letter_of(headword_of(text)) != args.letter.upper():
            continue
        entries_seen += 1
        changed_here = 0
        results_here = []

        slug = os.path.basename(path)[:-4]

        def link(m):
            nonlocal changed_here
            # (a row with "entry": "*" holds for every entry)
            fixed = corrections.get((slug, html.unescape(m.group('text')))) or corrections.get(('*', html.unescape(m.group('text'))))
            how, clause_id = ('correction', fixed) if fixed else clauses.find(m.group('anchor'), html.unescape(m.group('text')))
            label = labels.get((slug, html.unescape(m.group('text'))))
            # The end of a range written as a bare number after a subsection ("Leis Wl 11,1—13", "V Atr 1,1—5")
            # is read by the citation finder as another subsection (11,13; 1,5). Where there is no such
            # subsection but there is a clause of that number, the range ends at the clause: linked and listed so.
            if not fixed and how != 'exact' and 'range-from:' in (m.group('n') or ''):
                alt = re.sub(r'(\s)\d+[a-z]?,(\d+[a-z]*)$', r'\1\2', html.unescape(m.group('text')))
                if alt != html.unescape(m.group('text')):
                    how2, id2 = clauses.find(m.group('anchor'), alt)
                    if how2 == 'exact':
                        how, clause_id, label = 'range end', id2, alt
            outcome[how] += 1
            results_here.append(how)
            if clause_id is None:
                missed[how]['%s | %s' % (m.group('anchor'), html.unescape(m.group('text')))] += 1
                return m.group(0)
            changed_here += 1
            if len(samples) < 12 and how != 'exact':
                samples.append((how, m.group('text'), clause_id))
            return '<xr type="lawCode"%s><ref target="clause:%s">%s</ref></xr>' % (m.group('n') or '', clause_id, html.escape(label, quote=False) if label else m.group('text'))

        new = XR.sub(link, text)
        # a range end now listed under the clause it ends at ("Leis Wl 13") may already be cited on its own:
        # the plain citation goes, the range end (which brings the clauses between) stays
        ends = set(re.findall(r'<xr type="lawCode"(?: n="[^"]*")? rend="range-from:[^"]*">(<ref target="clause:[^"]+">[^<]*</ref>)</xr>', new))
        if ends:
            new = re.sub(r'[ \t]*<xr type="lawCode"(?: n="[^"]*")?>(<ref target="clause:[^"]+">[^<]*</ref>)</xr>\n', lambda m: '' if m.group(1) in ends else m.group(0), new)
        # the clauses between the two ends of a range, in the database's order
        new = RANGE_FILL.sub('', new)
        for rm in list(RANGE_END.finditer(new)):
            end_id = rm.group('end')
            sm = re.search(r'<ref target="clause:([^"]+)">%s</ref>' % re.escape(rm.group('start')), new)
            anchor = next((a for a, ids in clauses.ids.items() if end_id in ids), None)
            if not sm or not anchor:
                continue
            ids = clauses.ids[anchor]
            if sm.group(1) not in ids:
                continue
            i, j = ids.index(sm.group(1)), ids.index(end_id)
            have = set(re.findall(r'<ref target="clause:([^"]+)">', new))
            fill = ''
            for cid in ids[i + 1:j]:
                if cid in have:
                    continue
                label = re.sub(r'(?<=\d)\.(?=\d)', ',', clauses.citation[cid]).rstrip('.')
                fill += '        <xr type="lawCode" subtype="range"><ref target="clause:%s">%s</ref></xr>\n' % (cid, html.escape(label, quote=False))
            if fill:
                at = new.rfind('\n', 0, rm.start()) + 1
                new = new[:at] + fill + new[at:]
                changed_here += 1
        # a citation already linked (target="clause:...") is not matched by XR, so
        # count it as linked rather than leaving it out of the figures
        already = len(re.findall(r'<xr type="lawCode"(?: (?:n|rend)="[^"]*")*><ref target="clause:', text))
        if already:
            outcome['already linked'] += already
            results_here += ['already linked'] * already
        if results_here:
            entries_with_citations += 1
            if all(r in ('exact', 'ms-letter', 'subclause', 'and-following', 'instituta', 'prologue', 'parent clause', 'paragraph in its chapter', 'correction', 'already linked') for r in results_here):
                entries_fully_linked += 1
        if changed_here:
            if 'ident="clause"' not in new:
                m = PREFIX_LAW.search(new)
                if m:
                    new = new[:m.end()] + '%s%s\n' % (m.group('indent'), PREFIX_CLAUSE) + new[m.end():]
                else:
                    no_prefix.append(path)
            entries_changed += 1
            if not args.dry_run:
                with open(path, 'w', encoding='utf-8', newline='') as f:
                    f.write(new)

    total = sum(outcome.values())
    linked = sum(outcome[k] for k in ('exact', 'ms-letter', 'subclause', 'and-following', 'instituta', 'prologue', 'parent clause', 'paragraph in its chapter', 'correction', 'already linked'))
    with_clause = linked + outcome['clause not found'] + outcome['citation not understood']
    lines = []
    out = lines.append
    scope = 'All entries' if args.letter.lower() == 'all' else 'Entries filed under %s' % args.letter.upper()
    out('%s: %d (with a law code citation list: %d)' % (scope, entries_seen, entries_with_citations))
    out('Citations in their lists: %d' % total)
    for k in ('exact', 'ms-letter', 'subclause', 'and-following', 'instituta', 'prologue', 'parent clause', 'paragraph in its chapter', 'correction', 'already linked'):
        if outcome[k]:
            out('  linked, %-14s %6d' % (k, outcome[k]))
    out('  LINKED TO A CLAUSE:      %6d  (%.0f%% of all citations; %.0f%% of those with a clause number to a code in the database)'
        % (linked, 100.0 * linked / max(total, 1), 100.0 * linked / max(with_clause, 1)))
    for k in ('clause not found', 'citation not understood', 'no clause number', 'code not in database'):
        if outcome[k]:
            out('  not linked, %-24s %6d' % (k, outcome[k]))
    out('Entries changed: %d; entries whose whole list is linked: %d' % (entries_changed, entries_fully_linked))
    if no_prefix:
        out('WARNING: no law prefixDef to add the clause prefix after in: %s' % ', '.join(no_prefix[:5]))
    print('\n'.join(lines))
    print('(dry run: no files changed)' if args.dry_run else '(entries updated)')

    if not args.no_report:
        with open(args.report, 'w', encoding='utf-8', newline='\n') as f:
            f.write('# Law code citations linked to clause files\n\n')
            f.write('Made by `tools/link-citations.py --letter %s`. It is replaced each time the tool runs.\n\n```\n%s\n```\n\n' % (args.letter.upper(), '\n'.join(lines)))
            for reason, title in (('clause not found', 'The code is in the database but no clause file has that number'),
                                  ('code not in database', 'The code has no clause files'),
                                  ('citation not understood', 'The citation text does not start with a spelling of its code'),
                                  ('no clause number', 'The citation is a code with no clause number')):
                if not missed[reason]:
                    continue
                f.write('## %s\n\n' % title)
                by_code = Counter()
                for cite, n in missed[reason].items():
                    by_code[cite.split(' | ')[0]] += n
                f.write('By code: %s\n\n' % ', '.join('%s (%d)' % (a, n) for a, n in by_code.most_common(15)))
                f.write('Citations (with how many times each occurs):\n\n')
                for cite, n in sorted(missed[reason].items(), key=lambda kv: (-kv[1], kv[0]))[:60]:
                    f.write('- %s%s\n' % (cite.split(' | ', 1)[1], ' ×%d' % n if n > 1 else ''))
                f.write('\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
