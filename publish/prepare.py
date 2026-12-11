#!/usr/bin/env python3
"""
Turn a throwaway copy of the workshop into the public version, before it is built.

Run by the Publish button (.github/workflows/publish.yml) on its own fresh copy.
It CHANGES AND DELETES FILES in the folder it is run in, so it refuses to run
unless it is told that the folder is a throwaway copy:

    python3 publish/prepare.py --throwaway-copy

What it does (the list of what to leave out is publish/rules.txt):
  0. replaces the texts of works still in copyright (data/in-copyright.json) by
     where to find them, and leaves out their notes;
  1. leaves out editions and translations entirely ("source" rules: drafts);
  2. leaves out whole clause files ("clause" rules);
  3. leaves out pages and folders ("file" and "folder" rules), and their menu items;
  4. makes the public changes: the site's address, no "View the TEI file" or
     "Edit on GitHub" links, no notes saying which workshop file a list comes from;
  5. asks search engines to stay away while "search-engines no".

Every text change is checked: if the text to be changed is not found (because a page
was rewritten), the script stops with an error rather than publish the wrong thing.
"""
import json
import os
import re
import shutil
import sys

from lxml import etree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEI = 'http://www.tei-c.org/ns/1.0'
XMLID = '{http://www.w3.org/XML/1998/namespace}id'
PUBLIC_URL = 'https://eliebermann.org/'

report = []


def say(msg):
    report.append(msg)
    print(msg)


def read_rules():
    rules = {'source': [], 'clause': [], 'file': [], 'folder': [], 'search-engines': []}
    with open(os.path.join(ROOT, 'publish', 'rules.txt'), encoding='utf-8') as f:
        for n, line in enumerate(f, 1):
            line = line.split('#', 1)[0].strip()
            if not line:
                continue
            parts = line.split(None, 1)
            if len(parts) != 2 or parts[0] not in rules:
                sys.exit(f'publish/rules.txt line {n}: not understood: {line!r}')
            rules[parts[0]].append(parts[1].strip())
    return rules


def path(*p):
    return os.path.join(ROOT, *p)


def read(p):
    with open(path(p), encoding='utf-8') as f:
        return f.read()


def write(p, text):
    with open(path(p), 'w', encoding='utf-8') as f:
        f.write(text)


def replace(p, old, new, count=1, regex=False):
    """Replace text in a file, and stop if it is not there the expected number of times."""
    text = read(p)
    if regex:
        found = len(re.findall(old, text, flags=re.S))
    else:
        found = text.count(old)
    if found != count:
        sys.exit(f'{p}: expected to find {count} of {old!r} but found {found}. '
                 'The page has changed: update publish/prepare.py.')
    text = re.sub(old, new, text, flags=re.S) if regex else text.replace(old, new)
    write(p, text)


# ---- 1. Sources --------------------------------------------------------------

def strip_sources(ids):
    if not ids:
        return
    wanted = set(ids)
    pattern = re.compile(r'(xml:id|source|ref|ed)="#?(%s)"' % '|'.join(re.escape(i) for i in ids))
    changed = 0
    removed_total = 0
    for name in sorted(os.listdir(path('oe-laws'))):
        if not name.endswith('.xml'):
            continue
        p = path('oe-laws', name)
        with open(p, encoding='utf-8') as f:
            if not pattern.search(f.read()):
                continue
        tree = etree.parse(p)
        root = tree.getroot()
        gone_ids = set()
        removed = 0

        def drop(el):
            nonlocal removed
            for d in el.iter():
                if d.get(XMLID):
                    gone_ids.add(d.get(XMLID))
            parent = el.getparent()
            if parent is None:
                return
            # keep the text that followed the element
            if el.tail:
                prev = el.getprevious()
                if prev is not None:
                    prev.tail = (prev.tail or '') + el.tail
                else:
                    parent.text = (parent.text or '') + el.tail
            parent.remove(el)
            removed += 1

        for el in list(root.iter()):
            if not isinstance(el.tag, str):
                continue
            if el.getparent() is None:
                continue
            local = etree.QName(el).localname
            if local == 'bibl' and el.get(XMLID) in wanted:
                drop(el)
                continue
            # attributes that point to a source: source="#a #b", ed="#a"
            hit = False
            for attr in ('source', 'ed'):
                v = el.get(attr)
                if v is None:
                    continue
                toks = v.split()
                keep = [t for t in toks if t.lstrip('#') not in wanted]
                if len(keep) != len(toks):
                    if keep:
                        el.set(attr, ' '.join(keep))
                    else:
                        hit = True
            if hit:
                drop(el)
                continue
            if local == 'name' and (el.get('ref') or '').lstrip('#') in wanted:
                rs = el.getparent()
                drop(rs if etree.QName(rs).localname == 'respStmt' else el)

        # pointers to notes that went with the texts
        for el in list(root.iter('{%s}ptr' % TEI)):
            if (el.get('target') or '').lstrip('#') in gone_ids and el.getparent() is not None:
                drop(el)

        tree.write(p, xml_declaration=True, encoding='UTF-8')
        changed += 1
        removed_total += removed
    say(f'Sources left out ({", ".join(ids)}): {removed_total} elements removed from {changed} clause files.')


# ---- 1b. Works in copyright (data/in-copyright.json) ------------------------
# Their texts become an empty <ab type="withheldText" subtype="editionText|translation">
# that keeps only the page breaks, so the clause page can say where to find them
# (law.html, withheldBox). Their footnotes and notes go. Dates, places and the
# cross-references cited from them stay, and so does the <bibl> with the reference.
# law.html's withholdInCopyright() does the same in the browser (the "public view"
# on the test site): keep the two the same.

WITHHELD_TEXTS = ('editionText', 'translation')
WITHHELD_NOTES = ('editorNote', 'textual', 'translator')


def withhold_in_copyright():
    works = json.loads(read('data/in-copyright.json'))['works']
    ids = set(works)
    pattern = re.compile(r'source="#(%s)"' % '|'.join(re.escape(i) for i in ids))
    files = texts = notes = 0
    for name in sorted(os.listdir(path('oe-laws'))):
        if not name.endswith('.xml'):
            continue
        p = path('oe-laws', name)
        with open(p, encoding='utf-8') as f:
            if not pattern.search(f.read()):
                continue
        tree = etree.parse(p)
        root = tree.getroot()
        gone = set()
        changed = False
        for el in list(root.iter('{%s}ab' % TEI, '{%s}note' % TEI)):
            src = (el.get('source') or '').split()
            if len(src) != 1 or src[0].lstrip('#') not in ids:
                continue
            kind = el.get('type')
            if etree.QName(el).localname == 'ab' and kind in WITHHELD_TEXTS:
                pbs = [etree.fromstring(etree.tostring(pb, with_tail=False)) for pb in el.iter('{%s}pb' % TEI)]
                tail = el.tail
                el.clear()
                el.tail = tail
                el.set('type', 'withheldText')
                el.set('subtype', kind)
                el.set('source', src[0])
                for pb in pbs:
                    el.append(pb)
                texts += 1
                changed = True
            elif etree.QName(el).localname == 'note' and kind in WITHHELD_NOTES:
                for d in el.iter():
                    if d.get(XMLID):
                        gone.add(d.get(XMLID))
                parent = el.getparent()
                if el.tail:
                    prev = el.getprevious()
                    if prev is not None:
                        prev.tail = (prev.tail or '') + el.tail
                    else:
                        parent.text = (parent.text or '') + el.tail
                parent.remove(el)
                notes += 1
                changed = True
        for ptr in list(root.iter('{%s}ptr' % TEI)):
            targets = [t.lstrip('#') for t in (ptr.get('target') or '').split()]
            if targets and all(t in gone for t in targets):
                parent = ptr.getparent()
                if ptr.tail:
                    prev = ptr.getprevious()
                    if prev is not None:
                        prev.tail = (prev.tail or '') + ptr.tail
                    else:
                        parent.text = (parent.text or '') + ptr.tail
                parent.remove(ptr)
        if changed:
            tree.write(p, xml_declaration=True, encoding='UTF-8')
            files += 1
    say(f'Works in copyright ({len(ids)}, data/in-copyright.json): {texts} texts and translations '
        f'replaced by their references, {notes} of their notes left out, in {files} clause files.')


# ---- 2. Clause files ---------------------------------------------------------

def strip_clauses(ids):
    if not ids:
        return
    idx_path = 'oe-laws/index.json'
    index = json.loads(read(idx_path))
    before = len(index)
    index = [c for c in index if c.get('id') not in ids]
    for cid in ids:
        f = path('oe-laws', cid + '.xml')
        if not os.path.exists(f):
            sys.exit(f'publish/rules.txt: clause {cid} has no file oe-laws/{cid}.xml')
        os.remove(f)
    with open(path(idx_path), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
    say(f'Clause files left out: {", ".join(ids)} ({before - len(index)} removed from the list of clauses).')


# ---- 3. Files and folders, and their menu items ------------------------------

def strip_files(files, folders):
    for p in files:
        if not os.path.isfile(path(p)):
            sys.exit(f'publish/rules.txt: there is no file {p}')
        os.remove(path(p))
    for p in folders:
        if not os.path.isdir(path(p)):
            sys.exit(f'publish/rules.txt: there is no folder {p}')
        shutil.rmtree(path(p))
    gone = set(files)
    # remove menu items (a "- title:" line followed by "url:") that point to a removed page
    nav = read('_data/navigation.yml').split('\n')
    out = []
    i = 0
    while i < len(nav):
        line = nav[i]
        nxt = nav[i + 1] if i + 1 < len(nav) else ''
        m = re.match(r'\s*url:\s*(\S+)', nxt)
        if re.match(r'\s*- title:', line) and m and (
                m.group(1) in gone or any(m.group(1).startswith(d.rstrip('/') + '/') for d in folders)):
            i += 2
            continue
        out.append(line)
        i += 1
    write('_data/navigation.yml', '\n'.join(out))
    say(f'Pages and folders left out: {", ".join(files + [d + "/" for d in folders]) or "none"}.')


# ---- 4. Public changes -------------------------------------------------------

def public_changes():
    # the site's address, used in the citation forms
    replace('_config.yml', 'site_url: "https://anyaadair.github.io/eLiebermann/"', f'site_url: "{PUBLIC_URL}"')
    replace('scripts/eliebermann.js', "url: 'https://anyaadair.github.io/eLiebermann/'", f"url: '{PUBLIC_URL}'")
    with open(path('_config.yml'), 'a', encoding='utf-8') as f:
        f.write('\n# Added by publish/prepare.py: this is the public version.\npublic_site: true\n')

    # links to the XML files and to GitHub
    replace('entry.html',
            r'\n\s*<a href="\$\{root\}entries/\$\{encodeURIComponent\(slug\)\}\.xml">View the TEI file</a> ·'
            r'\n\s*<a href="https://github\.com/anyaadair/eLiebermann/blob/main/entries/[^"]*">Edit on GitHub</a>',
            '', regex=True)
    replace('entry.html',
            r'Its XML may be malformed: <a href="\$\{root\}entries/\$\{encodeURIComponent\(slug\)\}\.xml">view the file</a>\.',
            'Please try again later.', regex=True)
    replace('StatutaVetera/manuscript.html',
            r'<p class="source-line"><a href="\$\{root\}tei/[^"]*">View the TEI file</a> ·\s*'
            r'<a href="https://github\.com/anyaadair/eLiebermann/blob/main/tei/[^"]*">Edit on GitHub</a></p>',
            '', regex=True)
    replace('law.html',
            "        const src = el('p', 'source-line');\n"
            "        // Where the file was made from and its list of changes (<change>) stay in the file, private (Anya, Nov 2026).\n"
            "        const a = el('a', null, 'View the TEI file');\n"
            "        a.href = root + 'oe-laws/' + encodeURIComponent(row.file);\n"
            "        src.appendChild(a);\n"
            "        target.appendChild(src);\n",
            '')

    # notes for the team saying which workshop file a list comes from
    for p in ('lawAbb.html', 'gramAbb.html', 'bibliography.html', 'bibAbb.html'):
        replace(p, r'\n[ \t]*<p class="small muted">The lists? comes? from <a href="https://github\.com/anyaadair/eLiebermann/blob/[^\n]*</p>',
                '', regex=True)
    replace('visualisations/index.html',
            r'The tools are made from the clause and entry files by <code>visualisations/build\.py</code> \(see the '
            r'<a href="https://github\.com/anyaadair/eLiebermann/tree/main/visualisations">README</a>\), and are rebuilt when the data changes\. ',
            '', regex=True)

    # nothing left should point into the workshop on GitHub
    left = []
    for d, _, names in os.walk(ROOT):
        if any(x in d for x in ('/.git', '/node_modules', '/tools', '/docs', '/publish', '/.github')):
            continue
        for n in names:
            if n.endswith(('.html', '.js')):
                rel = os.path.relpath(os.path.join(d, n), ROOT)
                if 'github.com/anyaadair/eLiebermann/' in read(rel):
                    left.append(rel)
    if left:
        sys.exit('Still pointing to the workshop on GitHub: ' + ', '.join(left) +
                 '. Add a change for them in publish/prepare.py.')
    say('Public changes made: address set to ' + PUBLIC_URL + '; TEI and GitHub links removed.')


# ---- 5. Search engines -------------------------------------------------------

def search_engines(values):
    allow = (values[-1] if values else 'no').lower() == 'yes'
    if allow:
        write('robots.txt', 'User-agent: *\nAllow: /\n')
        say('Search engines: allowed.')
        return
    write('robots.txt', 'User-agent: *\nDisallow: /\n')
    replace('_layouts/default.html', '<head>', '<head>\n    <meta name="robots" content="noindex, nofollow">')
    say('Search engines: asked to stay away (robots.txt and a "noindex" tag on every page).')


def main():
    if '--throwaway-copy' not in sys.argv:
        sys.exit(__doc__)
    rules = read_rules()
    withhold_in_copyright()
    strip_sources(rules['source'])
    strip_clauses(rules['clause'])
    strip_files(rules['file'], rules['folder'])
    public_changes()
    search_engines(rules['search-engines'])
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a', encoding='utf-8') as f:
            f.write('## What the public version leaves out\n\n' + '\n'.join('- ' + r for r in report) + '\n')


if __name__ == '__main__':
    main()
