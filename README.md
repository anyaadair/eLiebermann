# eLiebermann: An Online Dictionary of Pre-Conquest English Law

**Live site:** https://anyaadair.github.io/eLiebermann/

> ### Looking for the dictionary? You probably want the website, not this page.
>
> This page is the technical documentation for the people who build and maintain the site.
>
> - **Look up a word:** [Dictionary](https://anyaadair.github.io/eLiebermann/dictionary.html)
> - **Abbreviations:** [Law codes and manuscripts](https://anyaadair.github.io/eLiebermann/lawAbb.html) · [Grammatical abbreviations](https://anyaadair.github.io/eLiebermann/gramAbb.html) · [Authors and works cited](https://anyaadair.github.io/eLiebermann/bibAbb.html)
> - **Bibliography:** [works cited and further reading](https://anyaadair.github.io/eLiebermann/bibliography.html)
> - **Suggest a change:** *Suggest a change* at the foot of any entry, or *Report a problem* at the foot of any law clause

---

## Contents

- [Overview](#overview)
- [How the site works](#how-the-site-works)
- [Repository layout](#repository-layout)
- [Adding entries](#adding-entries)
- [Running the site locally](#running-the-site-locally)
- [Transcription notes to review](#transcription-notes-to-review)
- [Roadmap](#roadmap)
- [Statuta Vetera (a separate project)](#statuta-vetera-a-separate-project)
- [Source](#source)

---

## Overview

eLiebermann is a digital edition of the *Wörterbuch*, the dictionary in Felix Liebermann's *Die Gesetze der Angelsachsen* (1903–1916), the standard edition of the laws of England before the Norman Conquest. The repository also hosts [Statuta Vetera](#statuta-vetera-a-separate-project), a separate project.

It is a static website hosted on **GitHub Pages** and built with **Jekyll**, using the `jekyll-theme-cayman` theme with a custom layout. It has no server or database of its own:

- **Entries** are TEI XML files in `entries/`, one per headword. The browser fetches them and renders them on the fly. The format is in [docs/SCHEMA.md](docs/SCHEMA.md).
- **Changes** are suggested with the *Suggest a change* box on each entry page and the *Report a problem* box on each law clause page (`scripts/suggest-change.js`); each suggestion arrives as an issue in the private repository `anyaadair/eLiebermann-suggestions` (through the Cloudflare Worker in `tools/suggest-worker/`). New entries are added as TEI files in `entries/`. Whole Word documents are imported with `tools/import-docx.js` (the browser import page is kept in the code but is not on the site for now). Sending submissions straight to the site is on the [roadmap](#roadmap).

The project is deliberately a **perpetual work in progress**. Entries that don't exist yet are invitations to contribute, not defects.

Nothing is published until it is committed to `main`. GitHub Pages rebuilds the site automatically after each commit, usually within a minute or two.

## How the site works

```
 Visitor ──▶ index / dictionary / entry.html?id=… / lawAbb / gramAbb / StatutaVetera/…
                 │                     │                  │
                 ▼                     ▼                  ▼
          data/entries.json     entries/<id>.xml    data/markLaw.json, data/markforward.json
          (list for search,     (fetched and        (law codes and abbreviations)
           built on deploy)      rendered in the
                                 browser)

 Reader ──▶ "Suggest a change" / "Report a problem" ──▶ Cloudflare Worker ──▶ issue in eLiebermann-suggestions
                   ▼
                 editor changes the TEI file in entries/ (or oe-laws/) on GitHub ──▶ site rebuilds
```

- **Entry pages** (`entry.html?id=abbod`) fetch `entries/abbod.xml` and render it with `ELieb.renderTei()`. The `id` can also be a headword (`entry.html?id=æbære`). If there is no file, the page offers to start one.
- **The Dictionary page** reads `data/entries.json`, which `tools/build-index.js` writes on every deploy from the files in `entries/`. If it's missing (for example in a local build where you didn't run the script), the page falls back to a plain list of file names.
- **Abbreviation links.** When an entry is made, `ELieb.linkAbbreviations()` links every law code, manuscript siglum and abbreviation listed in `data/markLaw.json`, `data/manuscripts.json` and `data/markforward.json`, and every author or work in `data/bibliography.json`, longest match first, and stores the links in the TEI. Law codes are only linked in roman type, since Liebermann's italics are German.
- **Clause numbers.** In Liebermann's text on an entry page, the number of a cited clause (the *8* of *Ine 8*) links to that clause in the laws database, as the citation list under the entry does; the law code before it keeps its own link and popup. The numbers are found by the same rules as the citation list (`ELieb.scanCitations`, used by `extractCitations` and `linkClauseNumbers`), and only numbers that the list links to a clause are linked.
- **Abbreviation popups.** On an entry page, clicking a law code, manuscript siglum or grammatical abbreviation opens a small popup with its German expansion and English translation (and, for a grammatical abbreviation, its note), read by the link's Anchor from `data/markLaw.json` or `data/markforward.json` (`scripts/lawpopup.js`). Hovering previews it on a computer. Ctrl/Cmd-click, or any failure to load the data, still goes to the list. Fix a wrong popup by fixing its row in the data file.
- **Site pages are TEI too.** The text of Home, About and Editorial Principles is in `pages/Home.xml`, `pages/About.xml` and `pages/Editorial.xml`, so it can be edited like an entry.
- **Statuta Vetera.** The manuscript search reads every file in `tei/`; the list of files is written into the page when the site is built, so it makes no GitHub API calls. The viewer's volumes and their commentary folders are in `_data/statutes_volumes.yml`.

## Repository layout

| Path | What it is |
|---|---|
| `_config.yml` | Jekyll config: theme, folders, the page-scan address, per-folder defaults. |
| `_layouts/default.html` | Site shell: banner, menu, section menu, work-in-progress notice, footer. Pages list the scripts they need in their front matter. |
| `_data/navigation.yml` | The main menu and the second-row menus for each section. |
| `_data/statutes_volumes.yml` | Volumes of the Statutes of the Realm for the viewer. |
| `style.css` | The one stylesheet. Colours and fonts are variables at the top. |
| `index.html`, `about.html` | Home and About. Their text is in `pages/`. |
| `dictionary.html` | A–Z list and search. |
| `entry.html` | Shows one entry. |
| `bibliography.html` | The Bibliography: Liebermann's volumes, his citations (`data/bibliography.json`), the editions, translations and studies used on the clause pages, and further reading (`data/works.json`), with search and filters. |
| `import.html` | Bulk import of a Word document in the browser. Not on the site for now (`published: false`); see [docs/IMPORT.md](docs/IMPORT.md). |
| `abbreviations.html`, `lawAbb.html`, `msAbb.html`, `gramAbb.html`, `bibAbb.html` | The abbreviation lists: law codes, manuscripts, grammatical abbreviations, and authors and works cited (`scripts/abbreviations.js`). |
| `guide.html` | How to read an entry: Liebermann's own explanation of the dictionary (vol. II.1, p. IV) in English, with a key to his citations. |
| `entries/*.xml` | **The dictionary.** One TEI file per entry. See [docs/SCHEMA.md](docs/SCHEMA.md). |
| `pages/*.xml` | Text of the site pages, as TEI. |
| `data/markLaw.json`, `data/manuscripts.json`, `data/markforward.json`, `data/bibliography.json` | Law codes; manuscript sigla; grammatical abbreviations; authors and works cited (Full Citation, with titles between `<i>` and `</i>`). Edit these to add a spelling that isn't linked. Manuscript sigla are linked like law codes (`law:H`, to `lawAbb.html#H`), and `lawAbb.html` sends a manuscript's link on to `msAbb.html`. |
| `scripts/eliebermann.js` | Shared code: file names, linking, building TEI from the form, rendering TEI. |
| `scripts/docx-import.js` | Splits a Word document into entries. See [docs/IMPORT.md](docs/IMPORT.md). |
| `scripts/lawpopup.js`                               | The abbreviation popups (law codes, manuscripts, grammatical) on entry pages.                                                                                                                            |
| `scripts/site-page.js` | Shows the TEI site pages. |
| `StatutaVetera/` | Manuscript search (`index.html`), manuscript page, Statutes of the Realm viewer (`sidebyside.html`), manuscript TEI generator (`tei-gen.html`). |
| `tei/*.xml` | Statuta Vetera manuscript descriptions. |
| `oe-laws/*.xml`, `oe-laws/index.json` | The Old English laws database: one TEI file per clause (2,293 of them) and a catalogue of them. Each clause has Liebermann's text(s), his German and an English rendering of it, a modern edition and translations, each labelled with its manuscript. Shown one clause at a time by `law.html`; the letter A entries link to it. See [docs/OE-LAWS.md](docs/OE-LAWS.md). |
| `commentaryN/` | Commentary for the viewer, one HTML file per page (`12.html`), in the folder named for its volume in `_data/statutes_volumes.yml`. None yet. |
| `tools/import-docx.js` | Bulk import on your own computer. |
| `tools/laws-from-database.py` | Makes `oe-laws/` from the full laws database spreadsheet, on your own computer, keeping every clause's file name. See [docs/OE-LAWS.md](docs/OE-LAWS.md#making-the-files-again). |
| `tools/laws-from-xlsx.py`, `tools/law-code-from-xlsx.py` | The earlier scripts (the first layout, and one law code at a time). Not needed now, but `laws-from-database.py` uses their helpers. |
| `tools/link-citations.py` | Links the law code citations in entries (one letter at a time) to clause files in `oe-laws/`. See [docs/OE-LAWS.md](docs/OE-LAWS.md). |
| `tools/build-laws-index.js` | Writes the lists the law pages read: `data/laws.json` (every clause with its keywords and a line of its text) for the Laws and Subjects pages; `data/laws-text.json` and `data/laws-notes.json` for the Laws page's word search (the notes only for a search in them); and one file per law code in `data/laws/` (the law code page), `data/clauses/` (a clause page: the code's clauses, their openings and the entries citing them) and `data/laws-text/` (the law code page's word search), each named by the start of the code's clause ids (`Hn_1` → `Hn.json`), so a page loads only its own code. Runs on every deploy. |
| `tools/add-crib.py` | Adds an English crib, made with an LLM (Claude, 2026), to law clauses with no translation: `<ab type="translation" source="#claude-crib" ana="#fromLatin">` (or `#fromOldEnglish`, `#fromFrench`) beside each text, with the same manuscript, and a note in the file's header saying what it is. Reads JSON cribs made by following `tools/crib/BRIEF.md` (texts extracted with `tools/crib/extract.py`), or `--incn` for the Instituta Cnuti crib in `data/incn-crib.json`. Leaves alone any clause that already has a translation. |
| `tools/see-also.py` | Makes each entry's "See also" links from Liebermann's own cross-references (*s. WORD*, *s. d.*). Writes a report of what it could not link, `docs/see-also-report.md`. |
| `tools/link-headwords.py` | Makes the words after *s.*, before *s. d.* and after *vgl.* in Liebermann's text links to their entries (`<ref type="entry">`), matched as by `see-also.py`; a bracketed word is linked part by part. Run after `see-also.py` (all three kinds: plain, `--compare`, `--derivatives`), then `update-entries.js` on the changed entries. |
| `tools/build-index.js` | Writes `data/entries.json` (the Dictionary page's list) and `data/entries-text.json` (Liebermann's text of each entry, loaded only for *Also search Liebermann's text*). Runs on every deploy. |
| `tools/update-entries.js` | Rewrites the parts of each entry made from Liebermann's text: the numbered meanings and the law code citation list. Run it after adding or changing entries outside the form. |
| `.github/workflows/static.yml` | Builds and deploys the site on every push to `main`. |
| `.github/workflows/check.yml` | Runs the same checks and builds on every pull request, without deploying, so a change that would break the site shows as a red cross on the pull request before it is merged. |
| `tools/check-files.py` | Checks that every XML and JSON file can be read, that `oe-laws/index.json` and the clause files agree, and that every `entry:` and `clause:` link has a target. Runs on every pull request and deploy. |
| `docs/` | Entry format, import rules, the latest import report, the stock-take of October 2026, and the cross-checks against the team's Word transcriptions (`crosscheck-*.md`). |

## Adding entries

**One entry:** write its TEI file (see [docs/SCHEMA.md](docs/SCHEMA.md)) and upload it to [`entries/`](https://github.com/anyaadair/eLiebermann/upload/main/entries).

**A Word document of entries:** run `node tools/import-docx.js` (see [docs/IMPORT.md](docs/IMPORT.md)). Entries already on the site are kept unless you ask to replace them.

**A change:** *Suggest a change* at the foot of an entry opens the form filled in from that entry; the file it makes has the same name, so uploading it replaces the entry. Or edit the XML on GitHub directly.

**A law code, manuscript or abbreviation that isn't linked:** add its spelling to `data/markLaw.json`, `data/manuscripts.json` or `data/markforward.json` with the same Anchor as its main form. Existing entries keep their links as they were made; re-import or re-save an entry to pick up new ones.

## Running the site locally

Needs Ruby and Bundler (for Jekyll) and Node.js (for the entry list).

```sh
bundle install
node tools/build-index.js
bundle exec jekyll serve --baseurl /law
```

Then open http://localhost:4000/law/.

## Transcription notes to review



**Source and status**




- An entry that runs over a page keeps a page marker where the page turns, e.g. ymbrenfæsten (p. 253) and vel (p. 233). The very long entry on, which runs from p. 162 to p. 165, is one entry. (Y, W, V, O)

**Language labels**

- A superscript F or L inside an entry is kept as a language marker, not linked as a manuscript siglum, e.g. the F before *siste* in Zahlwort. (Z, Y)
- Liebermann's German articles are tagged as grammatical terms: Zahlwort, Wortbildung, Wortschatz variirt, both Wortstellung, Verallgemeinernd, Verbum, Vocalverdoppelung, Umlaut, Unpersönliche and Urkundenstil. (Z, W, V, U)
- German articles printed twice (Personalpronomen, Possessivprn., Praeposition) are stored as two entries each, the second being the Latin or French one with a `-2` file name. (P)

**Homographs and file names**

- Homographs printed I), II) … are separate entries with the numeral kept in the text: yfel and yfel-2, and þa, þæt, þe, þon, þy in Þ, and I) sio / II) sio(n), I) set / II) set, scyld- and seo in S, and rad I–V, r[i]san, ryman and riht I/II in R, and the French que I–III in Q. Numbered senses inside one entry stay together, as in the long qui and quod, and so do numbered people under one name (Radulfus, Ricardus, Rodbertus). (Y, Þ, S, R, Q)


**Headwords**


- Some headwords are printed after a plain word (openne **wiðercwide**, se **wodfreca**). The entry text starts with that word, as in the book. (W)

- Wynn is written ƿ only in the w entry, where Liebermann prints the letter form, and in p 1), where the sign after "durch Ähnlichkeit mit" is read as wynn because the sense requires it. Wynn also appears in the manuscript forms sƿic (*spic*), sƿræt (*spræc*) and tƿuelfhindus (*twelfhynde*), in ƿác (*wac*) and ƿeach (*Wealh*), words that Q leaves untranslated or misreads, and in *y* 12) a) (y miswritten for wynn), all of which the scan transcription had misread as thorn; the team transcription has wynn. (W, P, S)

**Printed text: kept or corrected**

- Letters broken in the type are read as the intended letter: e.g. "mögcn" → mögen, "seincs" → seines, "1,.7" → 1,7 (U); "aufhebend" and "Orthographie" (Þ); "Untergebenen" and "doppeltes" (T); "Streitigkeiten" and "einleitend" (S); "eigenem" and "retient" (R); "ceapnnge" → ceapunge in orceapunga, assuming the "nn" is broken type (O). 
- Likely misprints in the book are kept as printed: "derehdner" (voleir) and "-rseunessa" (v), "forhttundan" under Particip, "(þingc)" in oðer and "V G G 2" in oððon, and "As Alm 1.2" in bisceop, surely for 1,2. (V, P, O, B). A note is added about the probable misprint.

- Literal asterisks in references are kept, e.g. *S.* 375*. (W)


**Letter boundaries**

- Þ starts halfway down column 2 of p. 216; the T entries above it belong to T. The team's transcription agrees (*tæcing - þe.docx*: *tyrian* is the last T entry and *þ* the first Þ entry, both on p. 216). (Þ)
- The dictionary list has a section Æ for headwords that begin with æ, after A, as in other Old English dictionaries. This was added to the site's list on request. 


## Roadmap

1. **Contributions straight to the site.** As in [Common Ground](https://github.com/historicalesque/carlton): the form sends each entry to a Google Apps Script, which saves a copy to a Google Sheet in the team's shared Drive and opens a pull request on this repository. Editors pick *Accept* or *Reject* in the Sheet's Decision column, and the script merges or closes the pull request. Needs a Google account for the Sheet and script, and a GitHub token with write access to this repository. Until then, the form and import download files for an editor to add.
2. **A review page** listing submissions, with a before-and-after comparison for corrections to existing entries.
3. **Check the notes in `data/markLaw.json`.** They were one row out and were realigned in October 2026 from the corrected glossary (see the [stock-take](docs/STOCKTAKE.md#data-problems)). The law code list keeps its "Under construction" notice until they have been checked against Liebermann.
4. **Better search:** search inside entries with tolerance for spelling variants (æ/ae, þ/ð), and find every entry that cites a given law code.
5. **Cross-references.** *See also* links are made from Liebermann's *s.* and *s. d.* by `tools/see-also.py`. Since October 2026 it also fills in a ~ from the headword (*s.* anf~ under [-feald] is anfeald), links a prefix such as *s.* heah- to its word, reads Liebermann's bracketed headwords (g[e]noh), picks between entries that share a headword by a following I or II, by language or by Liebermann's F, and otherwise links them all, and tries the usual spelling differences (ceapman / ceapmon). Links found wrong on checking go in its `SKIP` list. Since October 2026 it also reads Liebermann's round brackets in a list as an optional part, linking both words: *s.* (sulh)æcer is æcer and sulhæcer, þær(on, ~to) is þær, þæron and þærto. Words Liebermann cites in another form than the headword (ricsare for ricsares, heall for healle) are matched by hand in its `FORMS` list. `tools/link-headwords.py` then makes the same words links in the text, part by part, and the entry page previews an entry when the pointer rests on such a link. The See and Compare lists are shown in alphabetical order, and spelling entries head theirs “See”. Liebermann's *Der.* (derivatives and compounds) is read the same way, by `see-also.py --derivatives`, into a third list, *Derivatives and Compounds* (`<xr type="derivative">`); the list after *Der.* may go on across “;” and “|”. Report: `docs/derivatives-report.md`. See `docs/see-also-report.md` for what it linked by a guess (to check) and what is left: mostly words with no entry (often German grammatical terms or name stems like Ælf-). Still to do: *s. o.*, *s. u.*, *s. z.*, *s. n.*; and *S.* before Maria, Paulus etc. is marked as *siehe* but means *Sanctus*.
6. **Validation.** A TEI customisation (ODD) for the entry format, and a check on every push that each entry is valid.
7. **The *Rechts- und Sachglossar*** (volume 2, part 2), as part of the Subject Index.
    - [x] **Headword list** (December 2026): `sachglossar.html`, from `data/sachglossar.json`, built by `tools/build-sachglossar.py` from two transcriptions made from the page images (the OCR is too poor): Liebermann's table of contents (`docs/sachglossar/contents.txt`, 2,541 headwords, † for those that only refer on) and the running head of every page (`docs/sachglossar/running-heads.txt`, pp. 263–756). Each headword links to the page of the scan where it begins.
    - [x] Link each subject in the Subject Index to Liebermann's headword(s), and back (`data/subject-sachglossar.json`, the "In Liebermann" line on subject pages).
    - [x] **Liebermann's cross-references** (December 2026): what each of the 1,246 † headwords refers to, read from the page images into `docs/sachglossar/crossrefs.txt` and shown after the headword on the list; names that are headwords are linked to them.
    - [x] Transcribe the articles (in German) from the page images, and link their citations to the clauses. Pilot (December 2026): *Eid*, *Eidbrüder*, *Eidesersatz*; then **all of A** (90 articles, pp. 263–294) **all of B** (97 articles, pp. 294–339), **all of C, D, E and F** (215 articles, pp. 339–420) **all of G, H, I and J** (212 articles, pp. 420–529) **all of K** (104 articles, pp. 529–563), **all of L, M and N** (147 articles, pp. 563–600), **all of O and P** (73 articles, pp. 600–622), **all of Q and R** (58 articles, pp. 622–633), **all of S** (118 articles, pp. 633–677) and **all of T to Z** (180 articles, pp. 677–756), which completes all 1,294 articles (*dreimalig* is in the index of headwords but has no article in the print). Each was transcribed twice independently, the differences settled from the page images, and the result proof-read against the print by a further reader in `docs/sachglossar/articles/` (format described in `tools/build-sachglossar-articles.py`), shown by `sachglossar-article.html?h=…`.
      - [ ] **Check the citations Liebermann prints that are not in our clause list.** Each is transcribed as printed and shows as plain text, not a link. For each, decide whether it is Liebermann's slip (then add an editor's note ⟦…⟧ and point the link at the right clause) or a clause our edition divides differently:
        - [ ] *Bürgschaft* §3: Ine 22, 1 (the passage quoted is Ine 22)
        - [ ] *bescholten* §10a: Northu 7, 1 (we have only Northu 7)
        - [ ] *Beweis* §8i: IV Atr 8, 2 (we have only IV Atr 8)
        - [ ] *Beweis* §9: Iud Dei XII 23 (our XII stops at 22, 3)
        - [ ] *Beweisurteil* opening and §2: ECf 38, 4 (our ECf 38 stops at 38, 3a)
        - [ ] *Beihilfe* §2a: Iud Dei VII 13, 4 (we have VII 13 and 13A; the word quoted, _geþwærudest_, is in 13A)
        - [ ] *Adel* §30b: Hn 30, 1 (we have only Hn 30)
        - [ ] *altes Recht* §4: VI Atr 22, 5 (our VI Atr 22 stops at 22, 4)
        - [ ] *Denalagu* §1c: EGu 6—6, 9 (our EGu 6 stops at 6, 7)
        - [ ] *Diebstahl* §23b: Iud Dei IV 9, 3
        - [ ] *Feuerordal* §8a: VII 8 (our VII Atr stops at 7, 1; VIIa Atr has an 8)
        - [ ] *Finanz* §7: II Atr 4, 3 and III Eg 4, 1 (we have only II Atr 4 and III Eg 4)
        - [ ] *Frieden* §1a and §4: II Ew Pro (linked to II Ew 1, as we have no separate prologue)
        - [ ] *Friedlichkeit* §1: VI 1, 2 (we have only VI Atr 1 and 1, 1; plain text)
        - [ ] *Gefolge* §2b and *Gerichtsbarkeit* §36a, §38b: Hn 58, 1 (we have only Hn 58)
        - [ ] *Genossenschaft* §3: Hn 75, 12 (our Hn 75 stops at 75, 11)
        - [ ] *Gerechtigkeit* §8: Iudex 15, 7 (we have only Iudex 15 and 15, 1)
        - [ ] *Gericht* §11b: Hn 1, 5 (we have only Hn 1; Hn 7, 5 is about joining hundreds)
        - [ ] *Gerichtsbarkeit* §26b: ECf 21, 5 (we have only ECf 21 and 21, 1)
        - [ ] *Gerichtsversäumnis* §2: II Ew 2, 1 (we have only II Ew 2)
        - [ ] *Gesetz* §7b: III Eg Pro and I Cn 26, 5 (our I Cn 26 stops at 26, 4); §12e: IV Atr Pro
        - [ ] *Hand* §7: Iud Dei XVI 10, 1; §9: EGu 6, 8 (our EGu 6 stops at 6, 7)
        - [ ] *Hehlerei* §2: Ine 46, 3 (our Ine 46 stops at 46, 2)
        - [ ] *Heilige* §2: Excom XI 12 (our Excom XI stops at 11)
        - [ ] *Horen* §2: I Cn 1, 1; 3 (we have no sections of I Cn 1; perhaps I Cn 4, 1; 4, 3)
        - [ ] *hundred* §18b: IV Eg 2, 11 and Hu 8, 1
        - [ ] *Johannes d. Ev.*: Iud Dei VI 1, 4; *Jungfrau* §1: Iud Dei VIII 16 (our Iud Dei VI and VIII are divided less finely)
        - [ ] *Klageeid* §2: Swer 8, 2 (we have only Swer 8)
        - [ ] *Kirchengeldverwendung* §7: In Cn III 45, 3 (our list has it only inside the range In Cn III 45, 1—45, 3)
        - [ ] *Kirchenstaatsrecht* §22b: Cons Cn 4 (our Cons Cn has only Pro, I and II)
        - [ ] *Mercier-Schilling* §4: Af 10, 1 (we have only Af 10)
        - [ ] *London* §15: Hn 2 (our Hn goes from 1 to 3)
        - [ ] *Moral* §8: "VI 11, 1 = II Cn 11, 1", linked to VI Atr 11 (we have only VI Atr 11)
        - [ ] *Petrus* §3: VI Atr 1, 3 (we have only VI Atr 1 and 1, 1)
        - [ ] *Prozessualpfand* §4: Hn 34, 14 (our Hn 34 stops at 34, 8); §9: Hn 52, 7 (our Hn 52 stops at 52, 3)
        - [ ] *Pferd* §2: Rect 2a, and *Partikularrecht* §3b: Rect 2b (our Rect 2 is not subdivided; both linked to Rect 2; the Wörterbuch also cites "Rect 2b")
        - [ ] *Schilling* §7: II Cn 3, 2 (we have only II Cn 3)
        - [ ] *Spurfolge* §5c: "4, 5. 5. 7", linked to VI As 4, 5 (our VI As 4 is not subdivided)
        - [ ] *Stadt* §1f: As Alm 3 (we have only As Alm Prol, 1 and 2)
        - [ ] *Königspflicht* §4a: "Quadr II Præf 6 ff. 16, I 543": the "16" is left plain (our Quadr II Praef stops at 14)
        - [ ] *Thegn* §20c: Ps Cn for 34, 2 (we have only Ps Cn for 34)
        - [ ] *Todesstrafe* §3f: I Atr 6 (not in our clause list)
        - [ ] *Urteilfinder* §2t: "Hu 7 = III Eg Pro" (III Eg has no prologue; linked to III Eg 1)
        - [ ] *Vogt* §11b: I As 6 (our I As stops at 5)
        - [ ] *Wergeld* §29: "III 1, 2 f.", that is III As 1, 2 (we have only III As 1 and 1, 1)
      - [ ] **Probable misprints in Liebermann, linked to the clause he seems to mean but shown as printed** (each could have an editor's note):
        - [ ] *Canterbury* §4: "I Cn 32G" linked to I Cn 3, 2
        - [ ] *Cölibat*: "In Cn III 63" linked to In Cn III 60
        - [ ] *Feiertag* §8b: "II Cn 17, 2" linked to I Cn 17, 2 (the parallels V Atr 19 = VI 25, 1 = Hn 62, 1)
        - [ ] *Fasten* §7c: "(I Cn 16a; 1)": the "1" is linked to I Cn 16, 1
        - [ ] *Geistliche* §21a: "II Cn 5, 2b" linked to I Cn 5, 2b (the parallel VIII Atr 22 = I Cn 5, 2a)
        - [ ] *Gewicht* §1: "I Eg 9 Q." linked to Hu 9 (the Hundred Ordinance; Q's "LX solidos")
        - [ ] *Gliederbussen* §9: "Hu 93, 3" linked to Hn 93, 3
        - [ ] *Gott* §4, §5 and *Heidentum* §8: "IX Expl." linked to IX Atr 1, where the Explicit is printed
        - [ ] *Haar* §2: "Iud Dei XI 21, 2" linked to Iud Dei X 21, 2 (where the quoted words are)
        - [ ] *hundred* §25i: "Hu 7, 2" linked to Hn 7, 2 (the quoted list is Hn 7, 2)
        - [ ] *Königstreue* §4: "IX Expl." linked to IX Atr 1, as in Gott and Heidentum
        - [ ] *Kaufzeugen* §6 and *heahgerefa* §3: "II As 10, 12" linked as II As 10 and 12 (there is no II As 10, 12)
        - [ ] *Königswahl* §1a: "s. Königstreue 5a", where the passage meant is Königstreue §5c
        - [ ] *Lathe* §2d: "Hn 7,28" linked to Hn 7, 2 (where _leidgrevei_ is)
        - [ ] *Lehnwesen* §15: "Hn 43, 18" linked to Hn 43, 8 (§15a cites the same passage as 43, 8)
        - [ ] *Mitwissen* §2: "Ine 3. 3. 1": the second part linked to Ine 3, 1
        - [ ] *Münzfälschung* §7f: "IV Atr 5, 4. 16": the "16" linked to III Atr 16 (as in §7c: III Atr 8. 16 = IV 5, 4)
        - [ ] *Meile*, opening: "(aber s. 6b)", where the passage meant is §6d
        - [ ] *Mord* §11a: "Swegen (o. 7b)", where Swegen is in §7c
        - [ ] *Polizei* §2: "VI As 20, 3" linked to II As 20, 3 (the words paraphrased are there; VI As has no chapter 20)
        - [ ] *Pönitenz* §9a and §9h: "II Cn 4a; 1": the "1" linked to II Cn 4, 1 (there is no 4a, 1)
        - [ ] *Psalmen* §4: "VIIa 6, 3. 6": the "6" linked to VIIa Atr 6 (there is no VIIa Atr 6, 6)
        - [ ] *Rückfall* §10b: "II Cn 55" linked to II Cn 35 (the friendless man kept in prison until the ordeal; II Cn 55 is about foreigners' unlawful unions)
        - [ ] *Rechtsweigerung*, opening: "_violenta recti destitutio vel detentio_; 7a" linked to Hn 7, 6, where the phrase is (read as written it would be Hn 83, 7a, which does not exist)
        - [ ] *Sonntag* §5: "VI Atr 22, 11" linked to VI Atr 22, 1 (Sunday work; _servile opus_ in the Latin)
        - [ ] *Stand* §15: "Ine 39, 1" linked to Ine 34, 1 (the scale of compensation; Ine 39 is about leaving one's lord)
        - [ ] *Strafe* §11e: "I As 1, 1" linked to II As 1, 1 (the thief's penalty is not lessened)
        - [ ] *Schutz* §2 (in Liebermann’s own correction, Gesetze III p. 355): “VI Atr 35 L” linked to VI Atr Lat 34, where _munitio_ stands for _mund_ (the Wörterbuch, s.v. munitio, also cites 34)
        - [ ] *Strafvollzug* §5a: "IV Atr 6, 7" linked to IV As 6, 7 (slaves stoning or burning a fellow slave; IV Atr 6 is about coins)
        - [ ] *unfrei* §7: "Abt 24" linked to Abt 88 (binding someone's _esne_, 6 shillings; Abt 24 is binding a free man, and §20c cites "Abt 24. 88" correctly); §17e: "o. 7b", where the point is in §7c
        - [ ] *Urteilschelte* §3b: "II Cn 83, 1; 1 f." (83, 1 cited twice; perhaps "2 f." is meant)
        - [ ] *Zahl* §8: "II 12, 9" linked as II As 12 and II As 9 (a comma for a full stop; there is no II As 12, 9, and both clauses name 20 pence)
        - [ ] *Zehnt* §16: "ECf 8a" linked to ECf 8, 3a (there is no ECf 8a; 8, 3a is the passage on tithes dwindling); §8: "ECf 8, 3", but the words quoted are in ECf 8, 2a in our text
      - [ ] **Oddities in the print, kept as printed** (decide whether any deserve an editor's note ⟦…⟧):
        - [ ] *Fuss*: two sections numbered 8c (the second probably 8d)
        - [ ] *Eineid*: two sections numbered 2a
        - [ ] *friedlos* §1c and §4a: the same charter, Kemble 1312, dated a. 986 and a. 985
        - [ ] *Erbnehmer*: a closing bracket after "Toller" with no opening bracket
        - [ ] *Frau* §7: ";." after "Eideshelferin"
        - [ ] *Frist* §6i: "Weinachten"
        - [ ] *Frieden* §3a: a bracket "(s. Dänen 1; …" that is never closed
        - [ ] *Forst* §6f: the Old English reads _and gealte mannan heora wudas_; check the Anglo-Saxon Chronicle (1087/1088), which may read _geatte_
        - [ ] *dreimalig*: listed in the index of headwords but has no article in the print
        - [ ] *Gefolge*, heading list: "Entlassnng"
        - [ ] *Gefängnis* §9 and *Heer* §6: "ed. Horgrove" (the editor is Hargrove)
        - [ ] *Gericht* §1m: "Earlo 447" (Earle)
        - [ ] *Gerste* §1: a barleycorn is "⅛ Zoll" (it is ⅓ inch); §4: "axymo" (azymo)
        - [ ] *Gesetz* §15: "Witam" (Witan); §15k: "König und ~ neben einander", where Witan seems meant
        - [ ] *Gewährbürge* §4: "Bekagter" (Beklagter)
        - [ ] *Goldmünze* §1a: "¹/₈₂ Römerpfund" (Constantine's solidus is ¹/₇₂)
        - [ ] *Hochverrat* §7a: "þyder mit flotan com" (OE mid)
        - [ ] *Hosen* §1: "rerum etiam" (verum)
        - [ ] *Geldrechnung* and *Heergewäte* §9c: tables printed across the columns, shown as tables
        - [ ] *Kuh* §5: "letzeres" (letzteres)
        - [ ] *Königin* §1a: "his cven æfter him" (cwen, printed correctly in §1d)
        - [ ] *Kirchenstaatsrecht* §5: "episcoporam" (episcoporum)
        - [ ] *Kirchenherr* §5a: "der geistlich Laien Vorgesetzte" (a word seems to be missing)
        - [ ] *Königsrichter* §17: "Amtsprengels" (Amtssprengels, as in §3); "Rechtsperrung" with one s in several K articles
        - [ ] *Kirchenfriede* §6: a bracket "[im Ggs. zum Kirchhofe …" that is never closed
        - [ ] *Kirchenpfennig*: sections jump from §7 to §7b (no 7a)
        - [ ] *Kompensation*: only a cross-reference ("s. Wergeld"), though listed as an article
        - [ ] *læn* §7 and *Nordsee* §2: "s d." and "s Norwegen" with no full stop after the s
        - [ ] *Mausefallen*: "Herrschaftguts"; *London* §9a: "Königschutz"; *London* §54: "Rechtsperrung"; *murdrum* §13: "Königschatz", §10a: "Belastungschwur"
        - [ ] *Mark (Geld)* §3: "²/₈ Röm. Pfund" (⅔ is meant: 160 of 240 pence)
        - [ ] *Mancus* §3: the first list gives only four values (12½ is missing; the bracketed list after it has all five)
        - [ ] *Münzfälschung* §6b: "Gewährsmann. von dem" (a full stop where a comma is needed)
        - [ ] *London* §49: "Lundoniæ vicu concilium"
        - [ ] *Nonne* §12: "Synode a .943"
        - [ ] *Locken*: a bracket "[_hwitloccedu_ …" that is never closed; *Mannschaftseid* §2: the oath's quotation mark is never closed
        - [ ] *Pacht* §4: "Herrschaftguts" (as in *Mausefallen*)
        - [ ] *Partikularrecht* §10a: "Schilling ⅙ weniger" (4 pence against 5 is ⅕ less)
        - [ ] *Pferd* §10: "verbindet sich der ritterlich-kriegerischen Stellung" (a "mit" seems to be missing); §9a: "Birch 1174. 1306. 1317. 1132" out of order
        - [ ] *Priorität* §6a: "(d. s. 11)" for "s. d."
        - [ ] *Polizei* §1G: a second closing bracket "… Pol Mai II 476.]" with no opening one
        - [ ] *Ordal* §1: "(n. 5a)" in roman type (perhaps "u. 5a")
        - [ ] *Rechtsgang* §1f: "_reponsum accipere_" (for _responsum_); §11: "Bewæð 3" (for Becwæð; linked to Becwæð 3); §14: "forspecen" (the Wörterbuch has _forsprecan_)
        - [ ] *Reading*: "_Rading_’" has a closing quotation mark but no opening one
        - [ ] *Sachsen*: "_rex Saxsorum_"; *Sattel* ends "… sind einige gesattelt" with no full stop
        - [ ] *sceatt* §4: "1 ~ etwa ⅗ Pfennig" (by its own sum, 20 sceattas = 12½ Pfg., it is ⅝)
        - [ ] *Schiff* §3: "_Saints_ ed. Sweet I 468" (Ælfric's _Lives of Saints_ was edited by Skeat); §3g: "_u._ 7.a" for 7a
        - [ ] *scot and hlot* §2a: "_devera as ecotz et lotz_" (for _escotz_?)
        - [ ] *Sippe* §1b: "verwandschaftlichem" (no t)
        - [ ] *Servitut* §1a: "Kowalewski _Ökonom. Entwi._" (for Entw.?)
        - [ ] *Sonntag*: §6 is followed by §6b (there is no 6a); *Socman* §3: "43 | In _Broctune_" (meaning of "43 |" unclear)
        - [ ] *Stadt* §5: "Grosstädten"; §10a: "in England, Vielmehr"
        - [ ] *Thegn* §17d: "Hn 35 = 87, 5", but §24: "Hn 35, 1 = 87, 5"
        - [ ] *Tuch* §3: "panes grises" (for _pannos_?)
        - [ ] *unfrei* §17a: "bebehalten" (a syllable doubled across a line break); §17bb: a section numbered 17bb, between 17b and 17c; §12i: "Wilkens _Hansi. GeschBl._" (for Hans.)
        - [ ] *Unzucht* §5: "Ælfric _Homil._ 209" with no volume; §6b: "Eheschließung" printed with ß
        - [ ] *Verknechtung* §13: "Die ~ lässt aus der Strafe …, die er aus EGu sonst abschreibt, fort" (no subject for "er"; Cnut seems meant)
        - [ ] *Verstümmelung* §3d: "letzerem" (letzterem)
        - [ ] *Vertreter*: a section numbered 1cd, between 1c and 1d (for 1cc?)
        - [ ] *vier* §1: "Schilling (_s. d._ 1C)" with a capital C
        - [ ] *Volk* §5b: "der regieren-Klasse" (regierenden Klasse)
        - [ ] *Vorkaufsrecht* §1a: "_cum congnatis meis_" (cognatis)
        - [ ] *Vorladung* §6a: "I Ew 2, 1 = II, 1, 3" (a stray comma after II)
        - [ ] *Waffe* §2: "Heergewaete" (elsewhere Heergewäte)
        - [ ] *Walliser* §10: "Dieses meint wohl unter _lex Britonum_, die er … erwähnt" (a word seems to be missing)
        - [ ] *Wapentake* §1b: "des Kompositum"
        - [ ] *Watlingstrasse* §1: "Den Namen erklärt daher entstanden, dass …" (garbled)
        - [ ] *Weide*: "Kowalewski _Ökonom. Entwi._" (as in *Servitut*)
        - [ ] *Wergeld* §4b: "halt ich"; §5: "EHR 1902, 484—721" (an odd page range)
        - [ ] *Widerstand* §1a: "Staatsteuer"
        - [ ] *Winchester* §4: "In ~ setzt 6 Münzstätten an" (no subject); §4a: a stray quotation mark in "(‘und’ Gewicht’"
        - [ ] *Zahl* §16: "_fif wintra fac_" (OE _fæc_)
        - [ ] *Zehnerschaft*: the heading list has "1i. decanus", but the section is numbered 1h
        - [ ] *Zehnt* §3g: "_o._ d" (a number is missing; perhaps o. 3d)
        - [ ] *Zeugen*: two sections numbered 7c (the second probably 7d)
        - [ ] *Ziege* §2: "bezieht auch auf ~n" ("sich" missing)
        - [ ] *Zweikampf* §1a: "_ornest_" and, a line later, "_orrest_"
        - [ ] *zwiesprachig*: "Angelsachsen 28. a"
      - [x] **Links to check** once the target articles exist:
        - [x] *Raub* §4: "am lichten Tage (_s. d._ 3)" is linked to the headword *Tag*. Correct: *Tag* §3 is the passage about robbery by daylight.
        - [x] *Fisch*: both "Wal" links now go to *Walfisch* (the whale), not to _Wal_ (Liebermann's short title for _Wælreaf_).
8. **The Old English laws database** (`oe-laws/`, 2,293 TEI files made from the laws spreadsheet; see [docs/OE-LAWS.md](docs/OE-LAWS.md)). It has a Laws tab (search and one page per clause), and the dictionary entries for the letter A link to it. To do:
    - Link the citations in the entries for the other letters to their clauses (`tools/link-citations.py --letter B`, and so on), through each file's `citationKey`.
    - Find out why citations to *Ger*, *Hl*, *Abt*, *Af* and *Wi* so often find no clause.
    - Open questions, to answer when there is time:
        - [ ] Six law codes were matched to the law code list by judgement: *Becw*, *Mirc.*, *Nor. Cyricgrið*, *Norðleod.*, *Ord*, *Rom.* Are they right?
        - [ ] Some codes are not on the law code list, so their clauses are not linked: *Cn 1018*, the *Rubrics*, *VI Atr (Latin Paraphrase)*, *Wer*, *Geþyn.*, *Prom. Reg.*, *Rubric List*, *Ymb Æwbricas*. Should they be added to it?
        - [ ] The spreadsheet does not say which language each text is in, and some is Latin, so the texts are marked `xml:lang="und"`. How should Old English and Latin be told apart?
9. **"Norðleod 2lq" under *æðeling*** (p. 8): "Ersetzt durch eorl Norðleod 2lq". The print reads 2lq, and so does the site for now. It is probably a misprint, but not obviously for 21q, since Norðleod has only twelve clauses. It may stand for clause 2 and a manuscript siglum (such as Ld). Check Liebermann's text of Norðleod 2 in volume 1 to see which manuscript has *eorl* for *æðeling*, then correct the entry.
10. **Links to Bosworth-Toller** (and later other Old English dictionaries). Bosworth-Toller's addresses are numbers (`bosworthtoller.com/4773`), so the links are matched from its data dump: [Bosworth-Toller's Anglo-Saxon Dictionary online, version 0.1](https://lindat.mff.cuni.cz/repository/items/da2f3c19-f5a9-48d2-bb8f-eb84a415f954) (LINDAT, CC BY 4.0), file `bosworth_entries_export.csv`. The scripts are in `tools/bosworth-toller/` (see its README).
    - [x] **Match the Old English entries** (October 2026). Each of the 6,105 entries was graded *sure*, *likely* or *unsure*, by spelling (with Liebermann's inflected forms traced to the dictionary form), part of speech, the law codes both dictionaries cite, and Liebermann's own *s.* cross-references. Bosworth-Toller's Supplement entries, and its other spellings of the same word, are linked with the main entry.
    - [x] **Link the sure and likely matches**: about 7,450 links in 3,330 entries, shown under "Other dictionaries".
    - [ ] **Review the matches** on the review page *Bosworth-Toller Matches* (a private page on claude.ai, pinned in the editor's Claude sidebar). Mark wrong sure and likely links, and choose the right entries for the 1,069 unsure ones. Then ask Claude to apply the choices: it reads them from the page, adds and removes links, and opens a pull request.
    - [ ] **About 1,700 entries have no match**: spelling and sound notes (*-cch*, *Æl-*), many names, and words Bosworth-Toller lacks. Most need nothing; check the names.
    - [ ] **Ask Bosworth-Toller for a newer copy** of their data through the contact form on their site (the dump is from 2021), and credit the dataset on the About page.
    - The Dictionary of Old English has the same problem (its addresses are codes such as `?E03539`) and covers only part of the alphabet, so it needs its own list.
11. **Liebermann's introductions to the codes** (vol. III, *Einleitung zu jedem Stück*; about 120 pages, some 100,000 words of German). Not transcribed: the Editorial Principles explain why they are left out.
    - [ ] Add a link to where each introduction begins in the scan of vol. III, say at the foot of the editor's introduction on each law code page, so readers can go to it without our transcribing or translating it.
12. **Liebermann's Berichtigungen** (his lists of corrections to the *Gesetze*), applied to the site one by one. Each is marked in the text with a small amber “L. corr.” tag, whose note gives the words first printed and the page where Liebermann corrected them (TEI: `<choice><sic>…</sic><corr resp="#liebermann" source="III 354">…</corr></choice>`, `<add>` and `<del>` with the same attributes; Sachglossar articles: `⟨L III 354‖new‖old⟩`).
    - [ ] Vol. III, pp. 352–356 (corrections to all three volumes): mostly done; the editor is still deciding about some 30 items. New headwords he adds go in `docs/sachglossar/additions.txt` (Sachglossar) and as entries marked `<usg type="addedByLiebermann" n="III 353"/>` (Wörterbuch)
    - [ ] Vol. I, p. LXII
    - [ ] Vol. II, pp. VII–VIII (corrections to vol. I, and to the Wörterbuch)
    - [ ] Vol. II, pp. 757–758 (corrections to vols. I and II)

## Statuta Vetera (a separate project)

*Statuta Vetera* is a separate project: descriptions of manuscripts of the *Statuta Vetera*, the collections of early English statutes copied for lawyers' use, and a viewer for reading the *Statutes of the Realm* beside commentary. It is hosted here for now, but isn't in the eLiebermann menu or home page. It may move to its own repository later.

- [Manuscripts](https://anyaadair.github.io/eLiebermann/StatutaVetera/): search and filter the manuscript descriptions
- [Statutes of the Realm viewer](https://anyaadair.github.io/eLiebermann/StatutaVetera/sidebyside.html)
- [Manuscript description generator](https://anyaadair.github.io/eLiebermann/StatutaVetera/tei-gen.html): turns a catalogue description into a TEI file for `tei/`

Its files are `StatutaVetera/`, `tei/` (manuscript descriptions, format in [docs/SCHEMA.md](docs/SCHEMA.md#manuscripts-statuta-vetera)) and `_data/statutes_volumes.yml` (the viewer's volumes), with its own menu under `statuta` in `_data/navigation.yml`. To move it out, take those files, the `StatutaVetera` defaults in `_config.yml`, and a copy of `_layouts/default.html` and `style.css`.

Still to do: real commentary for the viewer, scans for volumes 7–11, and links between manuscripts and the statutes they contain.

## Source

Liebermann, F. (Ed.). (2015). *Die Gesetze der Angelsachsen: Herausgegeben im Auftrage der Savigny-Stiftung* (Cambridge Library Collection - Medieval History). Cambridge: Cambridge University Press. doi:10.1017/CBO9781316225127

Scans of the original edition are on [archive.org](https://archive.org/details/diegesetzederang02liebuoft).
