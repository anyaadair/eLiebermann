/*
 * eLiebermann: shared code for dictionary entries.
 *
 * - ELieb.slugify()        headword -> file name (entries/<slug>.xml)
 * - ELieb.linkAbbreviations() adds links to law codes, abbreviations and works cited
 * - ELieb.buildEntryXml()  builds an entry as TEI from the contribution form
 * - ELieb.renderTei()      turns TEI into HTML for entry pages and previews
 * - ELieb.readEntry()      reads the main fields of an entry (dictionary list)
 *
 * The entry format is documented in docs/SCHEMA.md.
 * Works in the browser (window.ELieb) and in Node (require), where a DOM
 * implementation such as jsdom is passed in with ELieb.useDom(window).
 */
(function (root) {
    'use strict';

    const TEI_NS = 'http://www.tei-c.org/ns/1.0';
    let DOM = typeof window !== 'undefined' ? window : null;

    const LANGUAGES = {
        ang: 'Old English',
        la: 'Latin',
        fro: 'French',
        de: 'Grammatical term'
    };

    /**
     * The little tag after a headword in lists: "OE" for Old English (with
     * "Old English" as its tooltip), and the full name for the others.
     */
    // Languages the reader has chosen to hide ("Hide Old English", "Hide Latin" etc. on the
    // Dictionary page). Remembered in this browser, so the entry pages' Previous
    // and Next links and the search suggestions skip them too.
    const HIDE_KEY = 'eliebermann.hiddenLanguages';
    function hiddenLanguages() {
        // ("prop", the old "Hide OE Proper Nouns" button, is no longer offered: a remembered choice is ignored)
        // ("sp", spellings, was offered for a while: ignored too)
        try { return new Set(JSON.parse(localStorage.getItem(HIDE_KEY) || '[]').filter(l => l !== 'prop' && l !== 'sp')); } catch (e) { return new Set(); }
    }
    function setHiddenLanguages(set) {
        try { localStorage.setItem(HIDE_KEY, JSON.stringify([...set])); } catch (e) { /* not remembered */ }
    }
    // Latin and French text (Anglo-Norman, Old French) is marked data-lang="la", never
    // lang="la": EB Garamond draws u as V for text whose language is Latin, and some
    // browsers treat other Romance tags the same way, while Liebermann prints u. Always
    // use these two for a language from the TEI; tools/check-u-not-v.js stops a deploy
    // that sets lang= on such text directly.
    const NO_LANG = /^(?:la|lat|xno|fro|frm|fr|anglo-norman)(?:-|$)/i;
    function langAttr(lang) {
        if (!lang || lang === 'und') return '';
        return NO_LANG.test(lang) ? ` data-lang="${escapeXml(lang)}"` : ` lang="${escapeXml(lang)}"`;   // check-u-not-v: ok
    }
    function setLang(el, lang) {
        if (!lang || lang === 'und') return;
        if (NO_LANG.test(lang)) el.dataset.lang = lang; else el.lang = lang;   // check-u-not-v: ok
    }

    // An Old English headword that begins with a capital letter (after any
    // bracket or hyphen) is a proper noun: Ine, Cent, [E]aldred, Æðel-.
    // Capitalised by Liebermann but not proper nouns (decided by the editor,
    // October 2026): adjectives of nationality, common nouns built from a
    // name, names of weekdays and months, and two prayers.
    const NOT_PROPER = new Set([
        // adjectives
        'Englisc', 'Denisc', 'Frencisc', 'Fræncisc', 'Wi[e]lisc', 'Wealisc', 'Wilisc', 'Norðmandiscere', 'Cristen',
        // common nouns built from a name
        'Wi[e]liscmonn', 'Wi[e]liscealoð', 'Cristendom', 'Romfeoh', 'Angolwitena',
        // weekdays and months
        'Sunnandæg', 'Sunnanæfen', 'Sunnanniht', 'Tiwesdæg', 'Wodnesdæg', 'Frigedæg', 'Sæternesdæges', 'Lunae',
        'A[u]gust', 'Agust', 'Septembri', 'Iunio', 'Mæge', 'Mai[us]', 'Martige', 'Rugernes',
        // prayers
        'Credo', 'Pater noster',
        // Latin and French (suggestion #164): months, chants and prayers of the Mass,
        // adjectives, and common nouns built from a name
        'Aprilis', 'Octobri', 'Alleluia', 'Christeleison', 'Graduale', 'Offertorium', 'Postcommunio', 'Secreta', 'Agnus (Dei)',
        'Chaldaicus', 'Israheliticus', 'Virgilianus', 'Epicureus', 'Christianitas', 'Christicola', 'Christienté',
        'Denagildum', 'Englecherie'
    ]);

    function isProperNoun(headword, lang) {
        // Old English, Latin and French names (a capitalised headword); not the grammatical entries in German
        if (!['ang', 'la', 'fro', 'xno'].includes(lang || 'ang')) return false;
        if (NOT_PROPER.has(String(headword || '').trim())) return false;
        const first = String(headword || '').replace(/^[\s\[\(\-~]+/, '').charAt(0);
        return first !== '' && first !== first.toLowerCase() && first === first.toUpperCase();
    }

    // "prop" in the hidden set hides proper nouns ("Hide Proper Nouns"). A spelling entry
    // goes with its language.
    const isShown = (lang, hidden, headword) => {
        const h = hidden || hiddenLanguages();
        return !h.has(lang || 'ang') && !(h.has('prop') && isProperNoun(headword, lang));
    };

    // The kinds of entry a reader can choose to see: the Dictionary page and the
    // sidebar of the entry pages share them (and the choice, hiddenLanguages).
    const KINDS = [['ang', 'Old English', 'Old English', 'OE'], ['la', 'Latin', 'Latin', 'L'], ['fro', 'French', 'French', 'F'],
        ['de', 'Grammatical terms', 'Grammar', 'Gr']];

    /**
     * Bubbles for choosing which kinds of entry to see: "All", then one per kind. With
     * All on, pressing a kind shows only that kind; after that, each press adds or
     * takes away a kind (taking away the last one goes back to All). Remembered in
     * this browser. short: the sidebar's shorter names. Returns { draw } to redraw.
     */
    function kindFilter(el, onChange, short) {
        const draw = () => {
            const h = hiddenLanguages();
            const all = !KINDS.some(([k]) => h.has(k));
            el.innerHTML = `<button type="button" class="kind-pill" data-kind="" aria-pressed="${all}">All</button>` +
                KINDS.map(([k, name, shortName]) => `<button type="button" class="kind-pill" data-kind="${k}" aria-pressed="${!all && !h.has(k)}" title="${all ? 'Show only ' : 'Show or hide '}${escapeXml(name.toLowerCase())}">${escapeXml(short ? shortName : name)}</button>`).join('');
        };
        el.setAttribute('role', 'group');
        if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', 'Kinds of entry to show');
        el.addEventListener('click', ev => {
            const b = ev.target.closest('[data-kind]');
            if (!b) return;
            const k = b.dataset.kind;
            let h = hiddenLanguages();
            const all = !KINDS.some(([x]) => h.has(x));
            if (!k) h = new Set();
            else if (all) h = new Set(KINDS.map(([x]) => x).filter(x => x !== k));
            else {
                if (h.has(k)) h.delete(k); else h.add(k);
                if (KINDS.every(([x]) => h.has(x))) h = new Set();
            }
            setHiddenLanguages(h);
            draw();
            if (onChange) onChange(h);
        });
        draw();
        return { draw };
    }

    // The short tags after a headword in the sidebar: OE, L, F, Gr, and Sp for a spelling.
    function kindTags(lang, spelling) {
        const k = KINDS.find(([x]) => x === (lang || 'ang'));
        const tag = k ? `<span class="kind-tag ${escapeXml(k[0])}" title="${escapeXml(k[1] === 'Grammatical terms' ? 'Grammatical term' : k[1])}">${k[3]}</span>` : '';
        return tag + (spelling ? '<span class="kind-tag sp" title="A spelling, not a word">Sp</span>' : '');
    }

    function properNounBadge() {
        return '<span class="lang-badge prop" title="Proper noun: a name of a person, place, people or day">Proper Noun</span>';
    }

    // A grammatical entry's language (Old English, Latin, French): what its grammar is about.
    // An entry that treats several languages has several codes ("ang la fro"): one badge each.
    function grammarLangBadge(codes, short) {
        return String(codes).split(/\s+/).filter(Boolean).map(code => {
            const name = LANGUAGES[code] || code;
            return `<span class="lang-badge ${escapeXml(code)}" title="${escapeXml('A grammatical entry on ' + name)}">${escapeXml(short && code === 'ang' ? 'OE' : name)}</span>`;
        }).join(' ');
    }

    // The language tag, then "Proper Noun" for a name (Old English, Latin or French).
    function languageBadge(lang, headword, grammarLang) {
        const name = LANGUAGES[lang] || lang;
        const text = lang === 'ang' ? 'OE' : name;
        return `<span class="lang-badge ${escapeXml(lang)}" title="${escapeXml(name)}">${escapeXml(text)}</span>` +
            (lang === 'de' && grammarLang ? ' ' + grammarLangBadge(grammarLang, true) : '') +
            (isProperNoun(headword, lang) ? ' ' + properNounBadge() : '');
    }

    // Language codes for the names the old entry pages used.
    const LANGUAGE_CODES = {
        'Old English': 'ang',
        'Latin': 'la',
        'French': 'fro',
        'Grammatical Term': 'de',
        'Grammatical term': 'de'
    };

    // Characters that don't fold to a plain letter with Unicode normalisation.
    const FOLD = { 'æ': 'ae', 'Æ': 'Ae', 'þ': 'th', 'Þ': 'Th', 'ð': 'd', 'Ð': 'D', 'ƿ': 'w', 'Ƿ': 'W', 'ȝ': 'g', 'Ȝ': 'G', 'ß': 'ss', 'œ': 'oe', 'Œ': 'Oe', '⁊': 'and', 'ꝥ': 'thaet', 'Ꝥ': 'Thaet' };

    /** Headword -> file name, keeping capitals: "æbylgð" -> "aebylgd", "Abkürzungen" -> "Abkurzungen". */
    function slugify(headword, n) {
        let s = String(headword || '').trim().replace(/[æÆþÞðÐƿǷȝȜßœŒ⁊ꝥꝤ]/g, c => FOLD[c]);
        s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
        s = s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        if (n) s += '-' + n;
        return s;
    }

    /** Sort key for headwords: folded and lower-case, so æ sorts as ae. */
    function sortKey(headword) {
        return slugify(headword).toLowerCase();
    }

    // The alphabet of the list: þ (and ð, which Liebermann files with it) is a
    // letter of its own after t, as in the printed Wörterbuch, where Þ runs
    // from p. 216. Headwords that begin with æ are a letter of their own, Æ,
    // after A.
    const ALPHABET = 'AÆBCDEFGHIJKLMNOPQRSTÞUVWXYZ'.split('');
    const THORN = /[þÞðÐ]|[ꝥꝤ]/g;

    /** True when a headword begins with æ (or æ with an accent or macron), ignoring brackets and hyphens before it. */
    function beginsWithAsh(headword) {
        const first = String(headword || '').replace(/^[^\p{L}]+/u, '').normalize('NFD').charAt(0);
        return first === 'æ' || first === 'Æ';
    }

    /** Key for listing headwords in Liebermann's order: æ as ae, þ after every t, and a word that begins with æ after every word that begins with a. */
    function alphaKey(headword) {
        // "~" sorts after every letter, so "t~" comes after "tz" and before "u", and "a~" after "az" and before "b".
        // Accents and macrons come off first, so that ǣ and ǽ are æ.
        const key = String(headword || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ꝥꝤ]/g, 'þæt').replace(/ł/g, 'l').replace(/Ł/g, 'L').split(THORN)
            .map(part => sortKey(part).replace(/-/g, '')).join('t~');
        return beginsWithAsh(headword) ? key.replace(/^[^a-z]*ae/, 'a~') : key;
    }

    /** The letter of the alphabet a headword is listed under (A–Z, Æ and Þ). */
    function letterOf(headword) {
        const key = alphaKey(headword).replace(/[^a-z~]/g, '');
        if (key.startsWith('t~')) return 'Þ';
        if (key.startsWith('a~')) return 'Æ';
        return /[a-z]/.test(key[0] || '') ? key[0].toUpperCase() : '#';
    }

    function escapeXml(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // A link address from a file, kept only if it is a web or mail address or a
    // path on this site, so a file can't carry a javascript: link.
    function safeUrl(url) {
        const u = String(url || '').trim();
        if (!/^[a-z][a-z0-9+.-]*:/i.test(u.replace(/[\s\u0000-\u001f]/g, ''))) return u;
        return /^(https?|mailto):/i.test(u) ? u : '';
    }

    function useDom(win) { DOM = win; }

    function parseHtml(html) {
        const div = DOM.document.createElement('div');
        div.innerHTML = html || '';
        return div;
    }

    // ------------------------------------------------------------------
    // Linking law codes and abbreviations
    // ------------------------------------------------------------------

    // The terms and their patterns, made once for each set of lists: a page links many
    // passages with the same lists (a clause page: each of Liebermann's notes).
    const termCache = [];
    function abbreviationTerms(markLaw, markforward, bibliography) {
        const key = [markLaw, markforward, bibliography].map(a => a && a.length ? a : null);
        const hit = termCache.find(c => c.key.every((k, i) => k === key[i]));
        if (hit) return hit;
        const terms = [];
        // Sigla marked "Link automatically": "no" (single letters such as L or S, and sigla spelled like a
        // law code, e.g. Wi) are linked by hand only: in running text they are mostly something else.
        // "before a number" (law codes in Liebermann's notes, Erkl.) is linked only when a clause or page
        // number follows ("Grið 7", "Wi Pro 3"); "before a number or word" (Gl) also before a heading ("Gl Ehe 5").
        (markLaw || []).filter(t => t['Link automatically'] !== 'no')
            .forEach(t => terms.push({ text: t['Gesetze Text'].trim(), anchor: t['Anchor'], type: 'law',
                next: { 'before a number': 'number', 'before a number or word': 'word' }[t['Link automatically']] || '' }));
        // "Link automatically": "roman only" (the sic mark "!") is not linked in
        // Liebermann's German, where "!" is an ordinary exclamation mark.
        // "Link automatically": "no" (von, which is mostly ordinary German) is linked by hand only.
        (markforward || []).filter(t => t['Link automatically'] !== 'no').forEach(t => terms.push({ text: t['Gesetze Text'].trim(), anchor: t['Anchor'], type: 'gram', romanOnly: t['Link automatically'] === 'roman only' }));
        // Authors and works cited (data/bibliography.json). A bare name shared by
        // several works (Sweet, Thorpe) is marked "Link automatically": "no".
        // "Link automatically": "before a number" (a bare surname such as Andrews, or Bi for Birch's
        // charters) is linked only when a page, volume or charter number follows: "Andrews 263",
        // "Bi 594", "Davis p. xxiv", "Amira II 203".
        (bibliography || []).filter(t => t['Link automatically'] !== 'no')
            .forEach(t => terms.push({ text: t['Gesetze Text'].trim(), anchor: t['Anchor'], type: 'bib', beforeNumber: t['Link automatically'] === 'before a number' }));
        const byText = new Map();
        terms.filter(t => t.text).forEach(t => { if (!byText.has(t.text)) byText.set(t.text, t); });
        const sorted = [...byText.values()].sort((a, b) => b.text.length - a.text.length);
        if (!sorted.length) return null;

        // A term that begins and ends with a letter or digit must stand as a
        // word of its own; a sign such as "!" (sic) follows a word directly.
        // Neighbouring terms (in the longest-first order) that need the same checks share
        // them, B(?:one|two)A for BoneA|BtwoA, which matches the same: the browser builds
        // a pattern with a check on every term (each a table of all the world's letters)
        // several times more slowly, and on a clause page that was most of its loading time.
        const BEFORE = '(?<![\\p{L}\\p{N}])', AFTER = '(?![\\p{L}\\p{N}])';
        // What may follow a "before a number" term: a page ("p.", "S."), charter ("n.") or volume
        // (I–XX, with ² ³ for an edition) and then the number, roman (lxiv) or arabic.
        const NUMBER_NEXT = '(?=,?\\s+(?:(?:p|pp|S|n|nr|col)\\.\\s*)?(?:[IVX]{1,5}[²³]?,?\\s+)?(?:\\d|[ivxlc]+\\b))';
        const LAW_NEXT = { number: '(?=\\.?,?\\s+(?:(?:Pro|Rb|El|Inscr|Prol)\\.?\\s+)?\\d)', word: '(?=\\.?\\s+(?:\\d|\\p{Lu}))' };
        const makeRegex = list => {
            if (!list.length) return null;
            const runs = [];
            list.forEach(t => {
                const body = t.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
                const before = /^[\p{L}\p{N}]/u.test(t.text), after = /[\p{L}\p{N}]$/u.test(t.text), next = t.next || '';
                const last = runs[runs.length - 1];
                if (last && last.before === before && last.after === after && last.next === next) last.bodies.push(body);
                else runs.push({ before, after, next, bodies: [body] });
            });
            return new RegExp('(' + runs.map(r => (r.before ? BEFORE : '') + '(?:' + r.bodies.join('|') + ')' + (r.after ? AFTER : '') + (r.next ? LAW_NEXT[r.next] : '')).join('|') + ')', 'gu');
        };
        // Law codes and manuscript sigla are printed in roman type; italic is
        // Liebermann's German, where "Abt" means abbot, not Æthelberht.
        const allTerms = makeRegex(sorted.filter(t => t.type !== 'bib'));
        const italicTerms = makeRegex(sorted.filter(t => t.type === 'gram' && !t.romanOnly));
        // Authors and works (several hundred, roman or italic) are looked up by the word a citation begins
        // with ("Kemble", "Mon", "Zeu"), and only those few tried there: one pattern of them all, tried at
        // every letter of the notes, made a clause page several times slower to link.
        const byWord = new Map();
        sorted.filter(t => t.type === 'bib').forEach(t => {
            const w = (/^[\p{L}\p{N}]+/u.exec(t.text) || [''])[0];
            if (!w) return;
            if (!byWord.has(w)) byWord.set(w, []);
            byWord.get(w).push(t);
        });
        const bibAt = (text, index, word) => {
            const list = byWord.get(word);
            if (!list) return null;
            for (const t of list) {
                if (!t.re) t.re = new RegExp(t.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
                    + (/[\p{L}\p{N}]$/u.test(t.text) ? AFTER : '') + (t.beforeNumber ? NUMBER_NEXT : ''), 'uy');
                t.re.lastIndex = index;
                const m = t.re.exec(text);
                if (m) return { index, text: m[0], term: t };
            }
            return null;
        };
        const lookup = text => byText.get(text.replace(/\s+/g, ' '));
        // Works cited as author and title ("Kemble Saxons", "Stevenson Crawford char."), for the name
        // that ends one piece of text when the title begins the next: "Kemble <i>Saxons</i> II 100".
        // Tried from the start of "Kemble Saxons II 100", longest first.
        const titled = new Map();     // first word of the name -> the works, longest first
        sorted.filter(t => t.type === 'bib' && /\s/.test(t.text) && !t.beforeNumber).forEach(t => {
            const text = t.text.replace(/\s+/g, ' '), first = text.split(' ')[0];
            if (!titled.has(first)) titled.set(first, []);
            titled.get(first).push({ text, term: t, open: /[\p{L}\p{N}]$/u.test(text) });
        });
        const titledLookup = s => {
            s = s.replace(/\s+/g, ' ');
            const list = titled.get(s.split(' ')[0]);
            const t = list && list.find(t => s.startsWith(t.text) && !(t.open && /^[\p{L}\p{N}]/u.test(s.slice(t.text.length))));
            return t ? { term: t.term, length: t.text.length } : null;
        };
        const titledFirst = w => titled.has(w);
        const made = { key, allTerms, italicTerms, lookup, titledLookup, titledFirst, bibAt, hasBib: byWord.size > 0 };
        termCache.push(made);
        if (termCache.length > 4) termCache.shift();
        return made;
    }

    /**
     * Wraps known law codes (markLaw), abbreviations (markforward) and the
     * authors and works Liebermann cites (bibliography) in links. Works on text only, so it never links inside an existing link,
     * never nests links, and leaves the superscript language marker (L, F)
     * at the start of an entry alone.
     */
    function linkAbbreviations(html, markLaw, markforward, bibliography) {
        const made = abbreviationTerms(markLaw, markforward, bibliography);
        if (!made) return html;
        const { allTerms, italicTerms, lookup, titledLookup, titledFirst, bibAt, hasBib } = made;

        const container = parseHtml(html);
        const languageMarker = findLanguageMarker(container);
        const walker = DOM.document.createTreeWalker(container, DOM.NodeFilter.SHOW_TEXT);
        const textNodes = [];
        while (walker.nextNode()) textNodes.push(walker.currentNode);

        // The author's name at the end of a piece of text, with the title in the next ("Kemble <i>Saxons</i>",
        // "Stevenson in <i>EHR</i>", "Weinhold (<i>Dt. Frauen</i>"): the name links to that work, not to the
        // work a bare "Kemble" stands for. Up to four words of name ("Haddan and Stubbs", "J. Stevenson").
        const NAME_AT_END = /((?:[\p{Lu}][\p{L}’'\-]*\.?\s+(?:(?:and|und|u\.)\s+)?){0,3}[\p{Lu}][\p{L}’'\-]*)(\s*\(?\s*(?:in\s+)?)$/u;
        const titleNodes = new Set();
        const titledName = (i, text) => {
            const tail = text.slice(-80), offset = text.length - tail.length;
            const m = NAME_AT_END.exec(tail);
            if (!m) return null;
            const words = m[1].split(/\s+/);
            if (!words.some(titledFirst)) return null;
            const node = textNodes[i];
            const block = node.parentElement.closest('p, li, div, td, dd');
            let next = '';
            for (let j = i + 1; j < textNodes.length && next.length < 120; j++) {
                if (textNodes[j].parentElement.closest('p, li, div, td, dd') !== block) break;
                next += textNodes[j].nodeValue;
            }
            if (!/^\S/.test(next)) return null;
            const joins = /in\s*$/.test(m[2]) ? [' ', ' in '] : [' '];   // "Kern in Anglia 28" or "Stevenson EHR"
            for (let k = 0; k < words.length; k++) {
                if (!titledFirst(words[k])) continue;
                const name = words.slice(k).join(' ');
                const hit = joins.map(j => Object.assign(titledLookup(name + j + next) || {}, { join: j })).find(h => h.term);
                if (hit && hit.length > name.length + 1) {
                    const start = offset + m.index + m[1].length - name.length;
                    // The title's own text is not linked again ("Maitland <i>Domesday</i>" is not also Domesday Book).
                    let rest = hit.length - name.length - (hit.join || ' ').length;
                    for (let j = i + 1; j < textNodes.length && rest > 0; j++) {
                        // Only a piece of text wholly inside the title; " 1913, 770; Kemble …" after "EHR" keeps its links.
                        if (textNodes[j].nodeValue.length <= rest) titleNodes.add(textNodes[j]);
                        rest -= textNodes[j].nodeValue.length;
                    }
                    return { start, end: offset + m.index + m[1].length, term: hit.term };
                }
            }
            return null;
        };

        textNodes.forEach((node, i) => {
            if (node.parentElement.closest('a, strong, b, [data-page], .lcorr')) return;
            if (languageMarker && languageMarker.contains(node)) return;
            if (titleNodes.has(node)) return;
            const whole = node.nodeValue;
            const named = titledName(i, whole);
            const text = named ? whole.slice(0, named.start) : whole;
            const regex = node.parentElement.closest('em, i') ? italicTerms : allTerms;
            // Matches, leftmost first and at one place the longest: law codes and abbreviations from the
            // pattern, works cited by their first word.
            const found = [];
            let m;
            if (regex) {
                regex.lastIndex = 0;
                while ((m = regex.exec(text))) {
                    const term = lookup(m[1]);
                    if (term) found.push({ index: m.index, text: m[1], term });
                }
            }
            if (hasBib) {
                const WORD = /(?<![\p{L}\p{N}])[\p{L}\p{N}]+/gu;
                while ((m = WORD.exec(text))) {
                    const hit = bibAt(text, m.index, m[0]);
                    if (hit) found.push(hit);
                }
            }
            if (!found.length && !named) return;
            found.sort((x, y) => x.index - y.index || y.text.length - x.text.length);
            const frag = DOM.document.createDocumentFragment();
            let last = 0;
            found.forEach(f => {
                if (f.index < last) return;
                const term = f.term;
                if (f.index > last) frag.appendChild(DOM.document.createTextNode(text.slice(last, f.index)));
                const a = DOM.document.createElement('a');
                if (term.type === 'law') {
                    a.setAttribute('href', 'lawAbb.html#' + encodeURIComponent(term.anchor));
                    a.textContent = f.text;
                } else if (term.type === 'bib') {
                    a.setAttribute('href', 'bibAbb.html#' + encodeURIComponent(term.anchor));
                    a.textContent = f.text;
                } else {
                    a.setAttribute('href', 'gramAbb.html#' + encodeURIComponent(term.anchor));
                    const abbr = DOM.document.createElement('abbr');
                    abbr.textContent = f.text;
                    a.appendChild(abbr);
                }
                frag.appendChild(a);
                last = f.index + f.text.length;
            });
            if (last < text.length) frag.appendChild(DOM.document.createTextNode(text.slice(last)));
            if (named) {
                const a = DOM.document.createElement('a');
                a.setAttribute('href', 'bibAbb.html#' + encodeURIComponent(named.term.anchor));
                a.textContent = whole.slice(named.start, named.end);
                frag.appendChild(a);
                if (named.end < whole.length) frag.appendChild(DOM.document.createTextNode(whole.slice(named.end)));
            }
            node.parentNode.replaceChild(frag, node);
        });
        return container.innerHTML;
    }

    /** The superscript L or F that opens Latin and French entries, if any. */
    function findLanguageMarker(container) {
        const first = container.querySelector('p') || container;
        let el = first.firstChild;
        while (el && el.nodeType === 3 && !el.nodeValue.trim()) el = el.nextSibling;
        if (el && el.nodeType === 1 && el.tagName === 'SUP' && /^\s*[LF]{1,2}\s*$/.test(el.textContent)) return el;
        return null;
    }

    // ------------------------------------------------------------------
    // Reading the form: language and headword
    // ------------------------------------------------------------------

    /** Language code from the formatting of the entry (see docs/SCHEMA.md). */
    function detectLanguage(html) {
        const container = parseHtml(html);
        const marker = findLanguageMarker(container);
        if (marker) return marker.textContent.trim()[0] === 'L' ? 'la' : 'fro';
        const first = (container.querySelector('p') || container).firstElementChild;
        if (first && first.tagName === 'STRONG' && first.firstElementChild && first.firstElementChild.tagName === 'EM') return 'de';
        return 'ang';
    }

    /** Headword and homograph number ("II) abbod ..." -> {headword: "abbod", n: 2}). */
    function detectHeadword(text) {
        let s = String(text || '').replace(/\s+/g, ' ').trim();
        let n = null;
        const hom = s.match(/^(I{1,3}|IV|V)\)\s+/);
        if (hom) {
            n = { I: 1, II: 2, III: 3, IV: 4, V: 5 }[hom[1]];
            s = s.slice(hom[0].length);
        }
        s = s.replace(/^[LF]{1,2}\s+/, '');
        const word = (s.split(' ')[0] || '').replace(/[.,;:]+$/, '');
        return { headword: word, n };
    }

    // ------------------------------------------------------------------
    // HTML (from the editor) -> TEI
    // ------------------------------------------------------------------

    /** Inline HTML -> TEI. Paragraph breaks become <lb/>. */
    function inlineToTei(container, opts) {
        opts = opts || {};
        const marker = opts.languageMarker ? findLanguageMarker(container) : null;
        let out = '';
        let firstBlock = true;

        function walk(node) {
            if (node.nodeType === 3) {
                out += escapeXml(node.nodeValue.replace(/ /g, ' ').replace(/[‎‏]/g, ''));
                return;
            }
            if (node.nodeType !== 1) return;
            if (node === marker) {
                out += '<lbl type="language">' + escapeXml(node.textContent.trim()) + '</lbl> ';
                return;
            }
            const tag = node.tagName;
            const kids = () => node.childNodes.forEach(walk);
            switch (tag) {
                case 'P': case 'DIV':
                    if (!firstBlock && out.trim()) out += '<lb/>';
                    firstBlock = false;
                    kids();
                    break;
                case 'BR':
                    // Quill marks an empty paragraph with a lone <br>.
                    if (node.parentNode.childNodes.length > 1) out += '<lb/>';
                    break;
                case 'STRONG': case 'B': wrap('<hi rend="bold">', '</hi>'); break;
                case 'EM': case 'I': wrap('<hi rend="italic">', '</hi>'); break;
                case 'SUP': wrap('<hi rend="superscript">', '</hi>'); break;
                case 'SUB': wrap('<hi rend="subscript">', '</hi>'); break;
                case 'ABBR': wrap('<abbr>', '</abbr>'); break;
                case 'A': link(); break;
                case 'SPAN':
                    if (node.getAttribute('data-page')) out += '<pb n="' + escapeXml(node.getAttribute('data-page')) + '"/>';
                    else kids();
                    break;
                default: kids();
            }

            function wrap(open, close) {
                const before = out.length;
                out += open;
                kids();
                if (out.length === before + open.length) out = out.slice(0, before); // drop empty
                else out += close;
            }

            function link() {
                const href = node.getAttribute('href') || '';
                let m;
                if ((m = href.match(/lawAbb\.html#(.+)$/))) {
                    out += '<ref type="lawCode" target="law:' + escapeXml(decodeURIComponent(m[1])) + '">';
                    flat(); out += '</ref>';
                } else if ((m = href.match(/bibAbb\.html#(.+)$/))) {
                    out += '<ref type="bibl" target="bib:' + escapeXml(decodeURIComponent(m[1])) + '">';
                    flat(); out += '</ref>';
                } else if ((m = href.match(/gramAbb\.html#(.+)$/))) {
                    out += '<ref type="abbreviation" target="gram:' + escapeXml(decodeURIComponent(m[1])) + '"><abbr>';
                    out += escapeXml(node.textContent.replace(/ /g, ' ').trim()) + '</abbr></ref>';
                } else if ((m = href.match(/entry\.html\?id=([^&#]+)/)) && node.classList.contains('ref-entry')) {
                    // a word Liebermann refers to, linked to its entry (tools/link-headwords.py)
                    out += '<ref type="entry" target="entry:' + escapeXml(decodeURIComponent(m[1])) + '">';
                    flat(); out += '</ref>';
                } else if (/^https?:/.test(href)) {
                    out += '<ref target="' + escapeXml(href) + '">'; flat(); out += '</ref>';
                } else {
                    kids();
                }
            }

            // Inside a link, keep formatting but drop any nested links.
            function flat() {
                node.childNodes.forEach(function inner(n) {
                    if (n.nodeType === 1 && n.tagName === 'A') { n.childNodes.forEach(inner); return; }
                    walk(n);
                });
            }
        }

        container.childNodes.forEach(walk);
        return out.replace(/(<lb\/>\s*)+$/, '').replace(/\s+/g, ' ').trim();
    }

    /** True when the editor holds nothing but empty paragraphs. */
    function isEmptyHtml(html) {
        return !parseHtml(html).textContent.replace(/ /g, ' ').trim();
    }

    /** A definition: one <def>, or numbered <sense>s when it is a list. */
    function sensesToTei(html, indent) {
        if (isEmptyHtml(html)) return '';
        const container = parseHtml(html);
        const items = [...container.querySelectorAll('li')].filter(li => li.textContent.trim());
        if (items.length) {
            return items.map((li, i) => `${indent}<sense n="${i + 1}">\n${indent}  <def>${inlineToTei(li)}</def>\n${indent}</sense>`).join('\n');
        }
        return `${indent}<def>${inlineToTei(container)}</def>`;
    }

    // ------------------------------------------------------------------
    // Law code citations: "Af 41. 43 B" in Liebermann's text -> Af 41, Af 43 B
    // ------------------------------------------------------------------

    // Manuscripts and versions (Quadripartitus, Instituta Cnuti…). After a
    // passage they name the reading cited (Af 41 B); they are not codes, and
    // they are left out of the citation list.
    // Liebermann's grammatical labels that come before a number ("pl 3", "op 3",
    // "sbj 3"): person and number, not a spelling followed by a clause.
    const GRAM_LABELS = new Set(['pl', 'sg', 'op', 'sbj', 'sbjf', 'ipf', 'pf', 'pc', 'ptt', 'pt', 'prs', 'prd', 'praes',
        'fut', 'inf', 'imp', 'no', 'nom', 'gn', 'dt', 'ac', 'instr', 'obl', 'voc', 'nt', 'fm', 'msc', 'm', 'f', 'st',
        'praed', 'sbst', 'attr', 'adj', 'adv', 'spl', 'spla', 'cj', 'prp', 'prn', 'sb', 'gen', 'akk', 'dat']);
    const SIGLA = new Set(['MsA', 'B', 'Bu', 'C', 'D', 'E', 'F', 'G', 'G2', 'H', 'Hk', 'I', 'K', 'Ld', 'O', 'Ot',
        'So', 'Vt', 'Io', 'Isp', 'Dm', 'R', 'Quadr', 'InCn', 'ConsCn', 'WlEdmr', 'Wb', 'LatVersion']);
    // "L" after a passage (msAbb: LatVersion) is the Latin version Liebermann prints
    // beside the text. Where the laws database has that version as a text of its
    // own, the citation goes to it: "VI Atr 2 L" is VI Atr Lat 2.
    const LATIN_VERSION = { VIAtr: { of: 'VI Atr', anchor: 'VIAtrLat', label: 'VI Atr Lat' } };
    // Parts of a code: Af El 49 (Introduction), Af Rb 41 (rubric).
    const QUALIFIERS = new Set(['El', 'Rb', 'retr']);
    // Texts that the laws database keeps as one clause: cited by name alone ("Pax"), they go to it.
    const SINGLE_CLAUSE = new Set(['Pax', 'Wal', 'Erc']);
    // A passage: 41, 2,1, 70,21a, Insc., Prol., Test. (the witnesses at the end of a writ), Expl. (the closing words: IX Atr Expl, Ps Cn for Expl), or a line (Zeile) of a text
    // Liebermann numbers by lines, such as Nor grið Z. 6.
    const PASSAGE = String.raw`(?:\d+[a-z]{0,2}(?:,\d+[a-z]{0,2})*|Inscr?\.?|Prol? \d+[a-z]?(?:,\d+[a-z]?)*(?![\d,])|Pro[lt]?\.?|Epil\.?|Expl\.?|Test\.?|Z\.\s?\d+)`;
    // A spelling (or phrase of up to three words) then a passage of the code already
    // running: see scanCitations. Groups: 1 everything before the number, 2 the
    // spelling, 3 the number. The number must end the citation.
    // a word of the spelling, or Liebermann's "verschr." (miswritten) after it: "þæt verschr. 24,1 A"
    // (an apostrophe within a word, as in Old French "l’ewe", is part of it)
    const SPELLING_WORD = String.raw`(?:verschr\.|[\p{Ll}~æðþǣ][\p{L}~\-]*(?:[’'][\p{L}~\-]+)*[’']?)`;   // (an abbreviated spelling ends in an apostrophe: lib' 3,2, MD #186)
    const SPELLING_PASSAGE = new RegExp(String.raw`^(\s*(?:;|\|(?:\s*[\p{L}\d .]{1,15}:)?|(?:\s*u\.\s*oft|\s*[;|]\s*` + SPELLING_WORD + String.raw`)?\s*\d{1,2}[a-z]?\)[^;|:()\[\]\u0001-\u0004]{0,40}:)\s*(` + SPELLING_WORD + String.raw`(?:\s+(?:\[[^\]\d]*\]\s+)?` + SPELLING_WORD + String.raw`:?){0,5}(?:\s+\[[^\]\d]*\])?)\s+)(` + PASSAGE + String.raw`)(?![\p{L}\d])(?=\s*(?:$|[;|‖=\[\u0001\u0004]|\.\s*(?:$|[\d;|‖(—\u0001\u0004])|\((?!\d)|ff?\.|—|,\s|u\.\s*(?:oft|öfter)|\d{1,2}[a-z]?\)|\p{L}\)|[IVX]+\)))`, 'u');

    // a numbered meaning, its German (in italic) and a spelling (not in italic), then a passage
    // of the code already running: "4) Zeit bei, zu, an a la tierce fiee 44,1" (see scanCitations)
    const SENSE_GLOSS_PASSAGE = new RegExp(String.raw`^(\s*\d{1,2}[a-z]?\)\s*)(\p{L}[^;|:\u0001-\u0004\d()\[\]=]{1,80}?)\s+(` + PASSAGE + String.raw`)(?![\p{L}\d])(?=\s*(?:$|[;|‖=\[\u0001\u0004]|\.\s*(?:$|[\d;|‖(—\u0001\u0004])|\((?!\d)|ff?\.|—|,\s(?!\d)|\d{1,2}[a-z]?\)))`, 'u');

    // after ";", "|" or a numbered meaning (each perhaps followed by a German remark and ";"), a
    // phrase mixing a spelling (not in italic) and Liebermann's German (in italic), then a passage of
    // the code already running: "| ~ pour de mort aus Todesfurcht 37", "2) wegen; ~ ço deshalb 38",
    // "| bezüglich, betreffend; manbote ~ franc, ~ serf 7" (see scanCitations, which checks the italic)
    const MIXED_PASSAGE = new RegExp(String.raw`^(\s*(?:;|\||\d{1,2}[a-z]?\))(?:\s*([^;|\u0001-\u0004\d()\[\]=]{1,40});)?\s*)((?:[^;|:\u0001-\u0004\d()\[\]=]|\[[^\]\d;|\u0001-\u0004]*\]){1,120}?)\s+(` + PASSAGE + String.raw`)(?![\p{L}\d])(?=\s*(?:$|[;|‖=\[\u0001\u0004]|\.\s*(?:$|[\d;|‖(—\u0001\u0004])|\((?!\d)|ff?\.|—|,\s(?!\d)|\d{1,2}[a-z]?\)))`, 'u');
    // a spelling just before a manuscript's siglum, after a passage: "38; per Io": the run goes on
    const SPELLING_BEFORE_SIGLUM = new RegExp(String.raw`^\s*[;|]\s*` + SPELLING_WORD + String.raw`(?:\s+` + SPELLING_WORD + String.raw`){0,2}\s*$`, 'u');

    const SENSE_SPELLING = new RegExp(String.raw`^` + SPELLING_WORD + String.raw`(?:\s+` + SPELLING_WORD + String.raw`){0,5}$`, 'u');

    // a remark in Liebermann's German between a semicolon and a passage (see scanCitations)
    const GLOSS_PASSAGE = new RegExp(String.raw`^(\s*;\s*)(\p{L}[^;|:\u0001-\u0004\d()\[\]=]{1,60}?)\s+(` + PASSAGE + String.raw`)(?![\p{L}\d])(?=\s*(?:$|[;|‖=\[\u0001\u0004]|\.\s*(?:$|[\d;|‖(—\u0001\u0004])|\((?!\d)|ff?\.|—|,\s(?!\d)))`, 'u');

    /**
     * The law code passages cited in an entry's TEI text (the inside of
     * <dictScrap>), in order and without repeats: [{ text: 'Af 41 B', anchor: 'Af' }].
     * Follows Liebermann's style, where "II Cn 13,1. 77,1" is two passages of
     * II Cnut. A number that isn't straight after a code (after a word, a
     * semicolon or a bar) is left out, since it can't be told apart reliably.
     */
    function extractCitations(teiText) {
        const unescape = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
        // Law code refs become \u0001anchor\u0002label\u0003; superscripts
        // (footnotes, variants) and line or page breaks become a stop (\u0004).
        // A raised number straight after a citation ("ECf 20,3²") is the number of
        // Liebermann's footnote there: it is kept as the citation's note.
        const raised = [];
        // A clause linked by hand where Liebermann's order defeats the rules ("23,5 Hn", consecutio):
        // <ref type="clause" target="clause:Hn_23-5" n="Hn 23,5">23,5</ref>; n is the citation as listed
        const byHand = [];
        // The end of a range linked by hand carries rend="range-from:Iudex 9,1": the clauses between are filled in
        teiText = String(teiText || '').replace(/<ref type="clause" target="clause:([^"]+)" n="([^"]+)"(?: rend="range-from:([^"]+)")?>([\s\S]*?)<\/ref>/g, (m, id, n, from, inner) => {
            byHand.push(Object.assign({ text: unescape(n), anchor: id.split('_')[0] }, from ? { rangeFrom: unescape(from) } : {}));
            return inner.replace(/<[^>]*>/g, '').replace(/./g, ' ');
        });
        const flat = String(teiText || '')
            .replace(/<hi rend="superscript">([\s\S]*?)<\/hi>/g, (m, t) => { raised.push(t.replace(/<[^>]*>/g, '').trim()); return '\u0004'; })
            .replace(/<(lb|pb)\b[^>]*\/>/g, ' ')
            .replace(/<ref type="lawCode" target="law:([^"]*)">([\s\S]*?)<\/ref>/g, (m, a, l) => `\u0001${a}\u0002${l.replace(/<[^>]*>/g, '')}\u0003`)
            .replace(/<[^>]*>/g, '');
        const text0 = unescape(flat);
        // Which characters are italic (Liebermann's German): the same text with the letters of
        // italic passages turned into \u0007, compared with text0. Used only when it lines up.
        const italicFlat = unescape(String(teiText || '')
            // a cited work ("vgl. Sievers 304") is not part of the German, even when its name is in italic
            .replace(/<ref type="bibl"[^>]*>[\s\S]*?<\/ref>/g, m => m.replace(/<\/?hi\b[^>]*>/g, ''))
            .replace(/<hi rend="italic">((?:(?!<\/?hi\b)[\s\S])*?)<\/hi>/g, (m, inner) => /<ref type="lawCode"/.test(inner) ? m
                : inner.replace(/(^|>)([^<]*)/g, (x, gt, t) => gt + t.replace(/&[a-z]+;|\p{L}/gu, '\u0007')))
            .replace(/<hi rend="superscript">([\s\S]*?)<\/hi>/g, '\u0004')
            .replace(/<(lb|pb)\b[^>]*\/>/g, ' ')
            .replace(/<ref type="lawCode" target="law:([^"]*)">([\s\S]*?)<\/ref>/g, (m, a, l) => `\u0001${a}\u0002${l.replace(/<[^>]*>/g, '')}\u0003`)
            .replace(/<[^>]*>/g, ''));
        const italic = italicFlat.length === text0.length ? [...italicFlat].map(c => c === '\u0007') : null;
        const noteAt = end => {
            if (text0[end] !== '\u0004') return '';
            const n = raised[(text0.slice(0, end).match(/\u0004/g) || []).length] || '';
            return /^\d+$/.test(n) ? n : '';
        };
        const out = [], seen = new Set();
        const newAt = new Map();   // where in out the citation found at a position went, if it was new there
        scanCitations(text0, (text, anchor, start, end, replaces, rangeFrom) => {
            const note = noteAt(end);
            const c = note ? { text, anchor, note } : { text, anchor };
            // the end of a range ("Rect 4,1c—3"): the clauses between are filled in by tools/link-citations.py
            if (rangeFrom) c.rangeFrom = rangeFrom;
            if (replaces) {
                // "VI Atr 32. 32,1 L": a citation found earlier is the Latin version's
                if (newAt.has(start)) {
                    const i = newAt.get(start);
                    if (seen.has(text) && out[i].text !== text) out[i] = null; else out[i] = c;
                    seen.add(text);
                    return;
                }
                // the passage was cited before ("VI Atr 18 … VI Atr 18 L"): the earlier one stays
                if (!seen.has(text)) { seen.add(text); out.push(c); }
                return;
            }
            if (!seen.has(text)) { seen.add(text); newAt.set(start, out.push(c) - 1); }
            // cited before, and here the end of a range ("Rect 6,1 … 4,3—6,1"): the range is kept, so that its
            // clauses between are filled in too
            else if (rangeFrom) { const o = out.find(x => x && x.text === text); if (o && !o.rangeFrom) o.rangeFrom = rangeFrom; }
        }, italic);
        byHand.forEach(c => { if (!seen.has(c.text)) { seen.add(c.text); out.push(c); } });
        return out.filter(Boolean);
    }

    /**
     * The rules of extractCitations(), on text already flattened (law code
     * refs as \u0001anchor\u0002label\u0003, stops as \u0004). Calls
     * found(text, anchor, start, end) for every passage, repeats included;
     * start and end are where its number stands in the flat text.
     */
    function scanCitations(flat, found0, italic) {
        // "Ine 62 Rb", "Af 6 Rb": the rubric of that chapter (Liebermann's Ine Rb 62), not the chapter itself.
        // Only for the codes whose rubrics the laws database has, one by one.
        const RUBRIC_AFTER = new Set(['Ine', 'Af']);
        const found = (text, anchor, start, end, ...rest) => {
            const m = /^(Ine|Af) (\d+[a-z]?(?:,\d+[a-z]?)?)$/.exec(text);
            if (m && RUBRIC_AFTER.has(anchor) && /^\s*\u0001Rb\u0002/.test(flat.slice(end))) text = m[1] + ' Rb ' + m[2];
            // "ECf 11,2 retr": the same passage in the revised text, ECf retr 11,2
            const r = /^ECf (\d+[a-z]?(?:,\d+[a-z]?)?)$/.exec(text);
            if (r && anchor === 'ECf' && /^\s*\u0001retr\u0002/.test(flat.slice(end))) { text = 'ECf retr ' + r[1]; anchor = 'ECfRetr'; }
            return found0(text, anchor, start, end, ...rest);
        };
        // A bracket with no number in it, such as a manuscript reading
        // ("Af 5,4 (geänd. aus noman H). 43 B"), does not end a run of
        // citations: it is read as spaces, so "43" is still Af 43. (Its
        // manuscript letter would otherwise stop the run.) The text keeps its
        // length, so the positions passed to found() stay right.
        // A bracket that cites a law code ("(mide- I Cn Pro)") is kept.
        flat = flat.replace(/\([^()\d]*\)/g, m => {
            const codes = [...m.matchAll(/\u0001([^\u0002]*)\u0002/g)].map(c => c[1]);
            return codes.every(a => SIGLA.has(a)) ? ' '.repeat(m.length) : m;
        });
        let code = null, last = null, open = false;   // open: only spaces since the last passage
        // run: the passages of the code just named, in a row ("VI Atr 32. 32,1"), so that an
        // "L" after them makes them all the Latin version's
        let run = [];
        const hist = [];   // every passage found, with its code: for a bracket that closes (closeBracket)
        const add = (text, start, end, inRow = true, rangeFrom = '') => {
            last = { text: text.replace(/\s+/g, ' ').trim(), anchor: code.anchor, start, end };
            hist.push({ last, code: { anchor: code.anchor, label: code.label } });
            if (code.fresh || !inRow) run = [];
            run.push(last);
            found(last.text, last.anchor, start, end, false, rangeFrom);
        };
        // The London collection's additions to ECf (Leges Anglorum Londoniis collectae, s. XIII)
        // are numbered by the clause they follow, a capital letter and a paragraph:
        // "Lond ECf 32 B 4", "32 B 5a", "11,1 A". Liebermann goes on with the same clause
        // after ";" ("32 A; A 7; C; E 2"), with the same section for a bare number after ";"
        // or "." ("11,1 B 1 f.; 4; 8" is B 1, B 4, B 8; "32 B 5a. 10" is B 10), and with a new
        // clause after "." when it has a comma or a letter ("11,1 A 5. 12,10 A. 32 A"). The letters are not manuscripts (they are not linked in the TEI).
        const ECF_CLAUSE = String.raw`\d+[a-z]?(?:,\d+[a-z]?)?`;
        const ECF_PARA = String.raw`\d+[a-z]?(?![\d)\p{L}]|,\d)`;
        const ecfSections = (rest, at) => {
            let m = new RegExp(String.raw`^(\.?\s+)(${ECF_CLAUSE})\s+([A-E])(?![\p{L}\d)])(?:\s+(${ECF_PARA}))?`, 'u').exec(rest);
            if (!m) return null;
            let clause = m[2], letter = m[3];
            add(code.label + ' ' + clause + ' ' + letter + (m[4] ? ' ' + m[4] : ''), at + m[1].length, at + m[0].length, false);
            let i = m[0].length;
            const para = (n, from, to, rangeFrom) => add(code.label + ' ' + clause + ' ' + letter + ' ' + n, at + from, at + to, false, rangeFrom);
            for (;;) {
                let r = rest.slice(i);
                // a spelling with its own paragraph in brackets: "B 1 (-tum 8). 10" is B 1, B 8, B 10
                const br = /^\s*\([^()\d]*?\s(\d+[a-z]?)\)/.exec(r);
                if (br && letter) { para(br[1], i, i + br[0].length); i += br[0].length; r = rest.slice(i); }
                const sep = /^(?:\s*ff?\.)?\s*([;.—–-])\s*/.exec(r);
                if (!sep) break;
                const after = r.slice(sep[0].length);
                let k;
                // "32 A 3—6": a range of paragraphs (its end is cited too, as elsewhere)
                if (/[—–]/.test(sep[1]) && letter && last && (k = new RegExp(String.raw`^(${ECF_PARA})`, 'u').exec(after))) {
                    para(k[1], i + sep[0].length, i + sep[0].length + k[0].length, last.text);
                    i += sep[0].length + k[0].length;
                    continue;
                }
                if ((k = new RegExp(String.raw`^([A-E])(?![\p{L}\d)])(?:\s+(${ECF_PARA}))?`, 'u').exec(after))) {
                    letter = k[1];
                    add(code.label + ' ' + clause + ' ' + letter + (k[2] ? ' ' + k[2] : ''), at + i + sep[0].length, at + i + sep[0].length + k[0].length, false);
                } else if (sep[1] === ';' && letter && (k = new RegExp(String.raw`^(${ECF_PARA})`, 'u').exec(after))) {
                    add(code.label + ' ' + clause + ' ' + letter + ' ' + k[1], at + i + sep[0].length, at + i + sep[0].length + k[0].length, false);
                } else if (sep[1] === '.' && (k = new RegExp(String.raw`^(${ECF_CLAUSE})(?:\s+([A-E])(?![\p{L}\d)])(?:\s+(${ECF_PARA}))?)?(?![\d)])`, 'u').exec(after))) {
                    if (letter && !k[2] && /^\d+[a-z]?$/.test(k[1]) && parseInt(k[1], 10) <= 15) {
                        // "32 B 5a. 10": a bare number (up to 15) after a section is its next
                        // paragraph; a larger one is a clause of ECf ("32 A 8. 34")
                        add(code.label + ' ' + clause + ' ' + letter + ' ' + k[1], at + i + sep[0].length, at + i + sep[0].length + k[0].length, false);
                        i += sep[0].length + k[0].length;
                        continue;
                    }
                    clause = k[1]; letter = k[2] || '';
                    add(code.label + ' ' + clause + (letter ? ' ' + letter + (k[3] ? ' ' + k[3] : '') : ''), at + i + sep[0].length, at + i + sep[0].length + k[0].length, false);
                } else break;
                i += sep[0].length + k[0].length;
            }
            return i;
        };
        // "Leis Wl 29,1 (30); de lour cense 29": a bracket after a passage closes, and the run goes on (MD, #202).
        // -> true when the ")" at position at is such a bracket.
        const closeBracket = (rest, at) => {
            if (!last || !/^\)(?=\s*[;|.,])/.test(rest)) return false;
            const o = flat.lastIndexOf('(', at);
            if (o < 0 || flat.lastIndexOf(')', at - 1) > o || last.start < o) return false;
            const before = [...hist].reverse().find(h => h.last.start < o);
            if (!before || flat.slice(before.last.end, o).replace(/[\s.]|ff?\.|\u0004/g, '') !== '') return false;
            // only where the bracket cites the same code ("29,1 (30)"): after "(= I Cn 19,3)" Liebermann may go on
            // with either code ("EGu 6—8 (= II Cn 45,3). 46. 48" is II Cn), so the run stops there, as before
            if (before.code.anchor !== last.anchor) return false;
            code = { anchor: before.code.anchor, label: before.code.label, fresh: false };
            last = before.last;
            return true;
        };
        const passages = (text, pos) => {
            let rest = text, at = pos, m;
            if (code && code.anchor === 'ECf' && code.fresh) {
                const used = ecfSections(rest, at);
                if (used) { rest = rest.slice(used); at += used; code.fresh = false; }
            }
            // The passage follows after a space (Af 41) or, for Liebermann's "Cn 1020,11"
            // and "Iud Dei X,17", straight after a comma; "V As. Pro 2" has a full stop.
            // A number before ")" is usually a sense number ("2)"), but not straight after
            // a code inside an open bracket: "(? nihtæ Ine Rb 73)".
            const inBracket = flat.lastIndexOf('(', at) > flat.lastIndexOf(')', at);
            const sense = code && code.fresh && inBracket ? '' : '(?<!(?:^|[^\\d,(])\\d{1,2}[a-z]?(?=\\)))';
            if (code && (m = new RegExp(`^(\\.?\\s+|,(?=\\d))(${PASSAGE})(?![\\p{L}\\d])${sense}`, 'u').exec(rest)) && (!last || !open || last.anchor !== code.anchor || code.fresh)) {
                const n = m[2].replace(/\.$/, ''), s = at + m[1].length;
                add(code.label + (m[1] === ',' ? ',' : ' ') + n.replace(/^Prol?\.?\s*(?=\d)/, 'Pro '), s, s + n.length);
                rest = rest.slice(m[0].length); at += m[0].length; code.fresh = false;
            } else if (code && code.fresh && !/^\s*$/.test(rest)) {
                // "Pax", "Wal": a text with a single clause in the laws database, cited without a number
                if (SINGLE_CLAUSE.has(code.anchor)) { add(code.label, at, at); code.fresh = false; }
                code = null;   // a code with no passage after it, e.g. "VI As" in a sentence
            }
            for (;;) {
                // "Leis Wl 29,1 (30); de lour cense 29": the bracket round a passage closes, and the run goes on (MD, #202)
                if (closeBracket(rest, at)) { rest = rest.slice(1); at += 1; continue; }
                // "Rect 4,1c—3", "II Cn 71a—71,4": a range; its end is cited too, written out
                // (4,1c—3 ends at 4,3; 71a—71,4 at 71,4). Not the dash before a numbered meaning ("Forf 3,2 — 1)").
                let rg;
                if (code && last && last.anchor === code.anchor && (rg = new RegExp(`^\\s*[—–]\\s*(${PASSAGE})(?![\\p{L}\\d)\\u0001-\\u0008])`, 'u').exec(rest))) {
                    const n = rg[1].replace(/\.$/, ''), s = at + rg[0].length - rg[1].length;
                    const first = last.text.slice(code.label.length).trim();
                    const full = /,/.test(n) || !/,/.test(first) || !/^\d/.test(n) ? n : first.replace(/,[^,]*$/, '') + ',' + n;
                    add(code.label + ' ' + full, s, s + n.length, true, last.text);
                    rest = rest.slice(rg[0].length); at += rg[0].length;
                    continue;
                }
                // "20,3²." (a superscript note number), "2 ff. 45", "14 f. 18 f.", "Abt 3. (73)"
                while (code && last && (m = new RegExp(`^\\u0004?(?:\\s*ff?\\.)?(?:\\s*\\([^()]*\\))?\\s*\\.?(?:\\s+\\(?|\\s*\\()(${PASSAGE})(?![\\p{L}\\d])(?<!(?:^|[^\\d,(])\\d{1,2}[a-z]?(?=\\)))`, 'u').exec(rest))) {
                    if (/\($/.test(m[0].slice(0, m[0].length - m[1].length)) && !/^\s*(?:$|\)|[.;=,]|\u0001|ff?\.)/.test(rest.slice(m[0].length))) break;
                    const n = m[1].replace(/\.$/, ''), s = at + m[0].length - m[1].length;
                    // after a line ("Z. 6. 9"), a bare number is another line
                    const line = /^\d+$/.test(n) && / Z\. ?\d+$/.test(last.text) ? 'Z. ' : '';
                    add(code.label + ' ' + line + n, s, s + n.length);
                    rest = rest.slice(m[0].length); at += m[0].length;
                }
                if (closeBracket(rest, at)) { rest = rest.slice(1); at += 1; continue; }   // the bracket closes (above)
                // a range after a passage that follows the first ("EGu 6. 6,1—4"): back to the range rule above
                if (code && last && last.anchor === code.anchor && new RegExp(`^\\s*[—–]\\s*(?:${PASSAGE})(?![\\p{L}\\d)\\u0001-\\u0008])`, 'u').test(rest)) continue;   // (not "— 1)", a numbered meaning)
                // Liebermann's "58,1; 2" is 58,1 and 58,2: after a clause with a comma, a
                // semicolon and a bare number name another subsection of the same clause.
                const sub = code && last && last.anchor === code.anchor && /^(.* )(\d+[a-z]{0,2}),\d+[a-z]{0,2}$/.exec(last.text);
                if (sub && (m = /^(\s*;\s*)(\d+[a-z]{0,2})(?![\p{L}\d,)])(?=\.?\s*(?:$|[.;|‖=(\[\u0001\u0004\d]|ff?\.))/u.exec(rest))) {
                    const n = m[2], s = at + m[1].length;
                    add(sub[1] + sub[2] + ',' + n, s, s + n.length, false);
                    rest = rest.slice(m[0].length); at += m[0].length;
                    continue;
                }
                // Liebermann's "Hn 13,12. 70,21a; boclond 13,1": after a semicolon, a
                // spelling (lower case, one word) then a number is another passage of
                // the same code. So too after "|" between grammatical forms, with or
                // without a label: "Geþyncðo 2; sele 3 | hirede 3", "Rect 20 | dt: ~ce
                // 18,1"; and after a numbered meaning, which goes on with the code before it:
                // "sacerdon 4,2 u. oft 2) -an für -um: lareowan 21". The spelling may be a
                // phrase of up to three words ("of eardan 3", "gast þin halig 3,2", "þridde
                // siðe [instr] 83,2"). A grammatical abbreviation is not a spelling ("| pl 1; we",
                // "| pl 3: ~að"). The number must end the citation (punctuation, a
                // manuscript letter, a sense number "2)", or the end), so "to 3 tunan",
                // "ofer 5 ~", "im 12. Jh." and "an 7 (9) nihtum" are not read as passages.
                if (code && last && last.anchor === code.anchor && (m = SPELLING_PASSAGE.exec(rest)) && !/north\./.test(m[1]) && !m[2].replace(/\[[^\]]*\]/g, ' ').split(/\s+/).some(w => GRAM_LABELS.has(w))) {
                    const n = m[3].replace(/\.$/, ''), s = at + m[1].length;
                    add(code.label + ' ' + n, s, s + n.length, false);
                    rest = rest.slice(m[0].length); at += m[0].length;
                    continue;
                }
                // "Hl 1. 3. 7; im Ggs. zum ‘Besitzer’ 16,3": after a semicolon, a remark in
                // Liebermann's German (all its words in italic) and then a number is another
                // passage of the same code (Hl 16,3).
                if (italic && code && last && last.anchor === code.anchor && (m = GLOSS_PASSAGE.exec(rest))) {
                    const g0 = at + m[1].length, gloss = m[2];
                    // not a page of a book ("dazu Rubr. S. 544")
                    // nor a section of another entry ("s. u. n. 6": see below, section 6)
                    if (!/(?:^|\s)S\.?$/.test(gloss.trim()) && !/(?:^|\s)n\.(?:\s|$)/.test(gloss) && [...gloss].every((ch, i) => !/\p{L}/u.test(ch) || italic[g0 + i])) {
                        const n = m[3].replace(/\.$/, ''), s = at + m[0].length - m[3].length;
                        // "Cn 1020,4; Feindseligkeit 5": Cn 1020,5, written as the passage before it
                        const sep = last.text.charAt(code.label.length) === ',' ? ',' : ' ';
                        add(code.label + sep + n, s, s + n.length, false);
                        rest = rest.slice(m[0].length); at += m[0].length;
                        continue;
                    }
                }
                // "4) Zeit bei, zu, an a la tierce fiee 44,1": after a numbered meaning, its German
                // (in italic) and then a spelling (not in italic) and a number: a passage of the
                // same code (Leis Wl 44,1). The German comes first and the spelling after it.
                if (italic && code && last && last.anchor === code.anchor && (m = SENSE_GLOSS_PASSAGE.exec(rest))) {
                    const g0 = at + m[1].length, chars = [...m[2]];
                    const letters = chars.map((ch, i) => /\p{L}/u.test(ch) ? i : -1).filter(i => i >= 0);
                    const k = letters.findIndex(i => !italic[g0 + i]);
                    // the spelling: words in lower case, as elsewhere (not "III 13,3", a code by its numeral)
                    const spelling = k > 0 ? chars.slice(letters[k]).join('').trim() : '';
                    if (k > 0 && letters.slice(k).every(i => !italic[g0 + i]) && SENSE_SPELLING.test(spelling)) {
                        const n = m[3].replace(/\.$/, ''), s = at + m[0].length - m[3].length;
                        add(code.label + ' ' + n, s, s + n.length, false);
                        rest = rest.slice(m[0].length); at += m[0].length;
                        continue;
                    }
                }
                // "| ~ pour de mort aus Todesfurcht 37. 37,1", "2) wegen; ~ ço deshalb 38": a spelling
                // and Liebermann's German, in either order, then a passage of the same code (Leis Wl 38).
                // Every word not in italic must be a spelling (lower case or ~, not a grammatical label),
                // there must be at least one, and a German remark before ";" must be all italic.
                if (italic && code && last && last.anchor === code.anchor && (m = MIXED_PASSAGE.exec(rest))) {
                    const pre = m[2] || '', p0 = at + (pre ? m[1].lastIndexOf(pre) : 0);
                    const body = m[3], b0 = at + m[1].length;
                    const words = [...body.matchAll(/[\p{L}~][\p{L}~’'\-.]*/gu)].map(w => ({ w: w[0], i: w.index, it: [...w[0]].every((ch, j) => !/\p{L}/u.test(ch) || italic[b0 + w.index + j]) }));
                    const plain = words.filter(w => !w.it);
                    const preItalic = [...pre].every((ch, j) => !/\p{L}/u.test(ch) || italic[p0 + j]);
                    // not a section of another entry ("s. up n. 3": see up, section 3)
                    // (one inside square brackets is an aside: "[s. fz. cunseil] 46,5" is Hn 46,5), nor a part of
                    // the passage just cited ("Rect 16; ~te ebd. Insc": the heading of Rect 16)
                    const inBrackets = i => body.lastIndexOf('[', i) > body.lastIndexOf(']', i);
                    const ok = plain.length && preItalic
                        && !words.some(w => w.w === 'n.' || w.w === 'ebd.' || (/^(?:s|vgl|Vgl|o|u)\.$/.test(w.w) && !inBrackets(w.i)))
                        && plain.every(w => new RegExp('^' + SPELLING_WORD + '[,]?$', 'u').test(w.w.replace(/[.,]$/, '')) && !GRAM_LABELS.has(w.w.replace(/[.,:]$/, '')))
                        // a word partly in italic is not a spelling
                        && words.every(w => w.it || [...w.w].every((ch, j) => !/\p{L}/u.test(ch) || !italic[b0 + w.i + j]));
                    // not a page ("S. 375") or a year ("um 1200"): no clause is numbered so high
                    if (ok && (!/^\d/.test(m[4]) || parseInt(m[4], 10) <= 120) && !/(?:^|\s)S\.?$/.test(body.trim())) {
                        const n = m[4].replace(/\.$/, ''), s = at + m[0].length - m[4].length;
                        add(code.label + ' ' + n, s, s + n.length, false);
                        rest = rest.slice(m[0].length); at += m[0].length;
                        continue;
                    }
                }
                break;
            }
            // a footnote mark after the last passage ("48⁵ A³. 61,1") does not end the run
            // nor does "f." / "ff." (and following) before a manuscript ("3,2 f. I (Var. liveres). 42,1", MD #186)
            const restS = /^\u0004\s*$/.test(rest) ? ' ' : /^\s*ff?\.\s*$/.test(rest) && last ? ' ' : rest;
            open = !!last && !(code && code.fresh) && /^\s*$/.test(restS);
            if (!open && !(code && code.fresh)) code = code && (/^[\s.]*$/.test(restS) || (last && last.anchor === code.anchor && SPELLING_BEFORE_SIGLUM.test(restS))) ? code : null;
        };
        const re = /\u0001([^\u0002]*)\u0002([^\u0003]*)\u0003/g;
        let m = re.exec(flat);
        passages(m ? flat.slice(0, m.index) : flat, 0);
        // "Cons Cn: I 11. II 13,1": the Consiliatio Cnuti cited by its own parts, I and II
        // (its versions of I and II Cnut), the numerals linked to I/II Cnut
        let consNext = false;
        while (m) {
            const anchor = m[1];
            const part = m[2].trim();
            const cons = (consNext || (code && code.anchor === 'ConsCn')) && (anchor === 'ICn' || anchor === 'IICn') && /^I{1,2}$/.test(part);
            consNext = false;
            // A code Liebermann gives by its numeral alone ("III Atr 3,2. IV 1",
            // linked to IVAtr by tools/series-citations.py) is written out in
            // full in the list: "IV Atr", "Iud Dei VII", "VIIa Atr".
            let label = m[2].trim();
            if (/^(?:VIIa|[IVX]+)$/.test(label) && anchor !== label) {
                label = anchor.replace(/([a-z])([A-Z])/g, '$1 $2');
                // "VIAtr" -> "VI Atr"; "VIIa Atr" already has its space (not "VI Ia Atr")
                if (!/\s/.test(label)) label = label.replace(/^(VIIa|[IVX]+)(?=[A-Z][a-z])/, '$1 ');
            }
            // "Quadr Ded 11. Arg 3": a part of the Quadripartitus named alone is listed in full
            if (anchor === 'Quadr' + label) label = 'Quadr ' + label;
            const pos = m.index + m[0].length;
            const next = re.exec(flat);
            let text = flat.slice(pos, next ? next.index : flat.length);
            m = next;
            if (anchor === 'LatVersion' && code && code.fresh) {
                // "VI Atr L 3,1. 4", "Leis Wl L 21,3": L before the numbers, so they
                // are passages of the Latin version (for VI Atr, VI Atr Lat 3,1).
                const lv = LATIN_VERSION[code.anchor];
                if (lv && code.label === lv.of) code = { anchor: lv.anchor, label: lv.label, fresh: true };
                passages(text.replace(/^:/, ' '), pos);
                continue;
            }
            // "In Cn III 48": the Instituta Cnuti cited by its own book and chapter, not
            // "In" after a passage of I or II Cnut (II Cn 15,1b In)
            const book = anchor === 'InCn' && /^(\s+)(I{1,3})(\s+)(?=\d)/.exec(text);
            if (book) {
                code = { anchor, label: label + ' ' + book[2], fresh: true };
                last = null;
                passages(text.slice(book[0].length - 1), pos + book[0].length - 1);
                continue;
            }
            if (SIGLA.has(anchor)) {
                // a footnote mark on the manuscript ("A³. 61,1") is read as a space
                text = text.replace(/^\u0004/, ' ');
                // "Af 41 B": the reading of manuscript B. The citation list names the
                // passage (Af 41), not the manuscript, so the letter is not added to it.
                const attached = open && last && !/^\s*:/.test(text);
                if (anchor === 'ConsCn' || anchor === 'Quadr' && /^\s*:/.test(text) || anchor === 'InCn' && /^\s*:/.test(text)) code = null;
                if (anchor === 'ConsCn' && /^\s*:?\s*$/.test(text)) { consNext = true; open = false; continue; }
                // "VI Atr 2 L", "VI Atr 32. 32,1 L": the citations just found, in a row, are the
                // Latin version's (VI Atr Lat 2); found() is told each replaces the one found
                // at that place (fifth argument).
                const latin = anchor === 'LatVersion' && attached && LATIN_VERSION[last.anchor];
                if (latin && last.text.startsWith(latin.of + ' ')) {
                    run.filter(r => r.anchor === last.anchor && r.text.startsWith(latin.of + ' ')).forEach(r => {
                        const lat = { text: latin.label + r.text.slice(latin.of.length), anchor: latin.anchor, start: r.start, end: r.end };
                        found(lat.text, lat.anchor, lat.start, lat.end, true);
                        if (r === last) last = lat;
                    });
                    run = [];
                }
                // keep the run going so "Af 41 B. 43" still reads as Af 43
                open = attached && /^\s*$/.test(text);
                // "Ine Bu 21,1. 23": a manuscript between the code and its number.
                // After a passage and its manuscript the run goes on with ". 43", "; rihtwere 53",
                // "| folgæres 20a", "(58 B)", "14 B ff." or "Insc A. Pro."; the paren of a manuscript reading
                // ("Had 3 O (~dran D). 4") has already become spaces.
                if (code && code.fresh && /^\s+\d/.test(text)) { passages(text, pos); }
                else if (code && last && /^\s*(?:\.\s*\(?(?:\d|Pro[lt]?\b|Insc|Epil|Test\b)|[;|]|\(\d|ff?\.|\d{1,2}[a-z]?\)\s)/.test(text)) { passages(text, pos); } else if (!/^\s*$/.test(text)) { code = code && /^[\s.]*$/.test(text) ? code : null; }
                continue;
            }
            if (QUALIFIERS.has(anchor)) {
                if (code && (code.fresh || open)) { code = { anchor: code.anchor, label: code.label + ' ' + label, fresh: true }; last = null; }
                // "ECf 35,1d; retr 35,1e", "Wl art 2. retr 2": after passages of ECf or Wl art, "retr" is the revised
                // text of the same code (ECf retr, Wl art retr), not a continuation (MD, #182)
                else if (anchor === 'retr' && !(code && code.fresh) && (code || last) && /^(?:ECf|WlArt)$/.test((code || last).anchor) && !/retr/.test((code || last).label || (code || last).text || '')) {
                    const base = (code || last).anchor;
                    code = { anchor: base + 'Retr', label: base === 'ECf' ? 'ECf retr' : 'Wl art retr', fresh: true }; last = null;
                }
                passages(text, pos);
                continue;
            }
            code = cons ? { anchor: 'ConsCn', label: 'Cons Cn ' + part, fresh: true } : { anchor, label, fresh: true };
            passages(text, pos);
        }
    }

    /**
     * Links the clause numbers in an entry as shown on its page: in "Ine 8",
     * "Ine" stays the link to the law code (with its popup) and "8" becomes a
     * link to the clause. The passages are found by the same rules as the
     * citation list under the entry, and a number is linked only when that
     * list has a clause for it: clauses is { 'Ine 8': 'law.html?id=Ine_8' }.
     */
    /** A small arrow link, after a word that has a link of its own: to the entry or clause it also points to. */
    function jumpLink(href, title) {
        return `<a class="jump-link" href="${escapeXml(href)}" title="${escapeXml(title)}" aria-label="${escapeXml(title)}"><svg viewBox="0 0 10 10" width="1em" height="1em" aria-hidden="true" focusable="false"><path d="M2.5 7.5 7.5 2.5M3.8 2.5h3.7v3.7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`;
    }

    // ---- The form a citation is for ("gn: ~ses Rect 4,1c" → gærses), so that the clause page can mark it ----
    const foldForm = w => String(w || '').toLowerCase().replace(/[æǣǽ]/g, 'ae').replace(/[þðꝥ]/g, 'th').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // the headword as a word: "m[i]ht" → miht, "[-blendan]" → blendan, "æfwerdelsan, æfw[i]erdlan" → æfwerdelsan
    const plainHeadword = h => String(h || '').split(',')[0].replace(/[\[\]()\-\d¹²³⁴⁵⁶⁷⁸⁹⁰\s]/g, '');
    // Liebermann's ~ is the headword, or as much of it as stays the same: the last letter of that part is
    // repeated after the ~ and written once (under gærs, ~ses is gærses; under abbod, ~des is abbodes)
    // -> the likeliest spellings, best first, joined by commas ("~olde" under forhealde: forhealdeolde,
    // forhealdolde, forhealolde, forheaolde); the clause page tries each in turn
    function expandTilde(tok, hw) {
        const t = tok.replace(/[\[\]()\-]/g, '');
        const at = t.indexOf('~');
        if (at < 0 || !hw) return t;
        let pre = t.slice(0, at), post = t.slice(at + 1).replace(/~/g, '');
        const lc = s => s.toLowerCase();
        const out = [];
        // "abr~" under aberendlic: the beginning written out, joining the headword at a letter it shares
        // (abr + endlic = abrendlic); "abb~" under abatissa: abbatissa
        if (pre && !post) {
            const last = lc(pre.slice(-1)), lead = lc(pre.slice(0, -1));
            // (k for c at the start is the same word: ky~, kin~ under cyning are kyning, kining)
            const sameFirst = lc(hw[0]) === lc(pre[0]) || /^(ck|kc)$/.test(lc(hw[0]) + lc(pre[0]));
            for (let j = 1; j <= hw.length - 2; j++) if (lc(hw[j]) === last && sameFirst && lead.length <= j + 1 && pre.length + hw.length - j - 1 >= hw.length - 2) out.push(pre + hw.slice(j + 1));
            // a prefix of its own before the letter shared (geb~ under abide = gebide, oðb~ under aberste = oðberste)
            if (!out.length && pre.length >= 2 && !/[aeiouyæ]/i.test(last)) for (let j = 1; j <= 2 && j <= hw.length - 3; j++) if (lc(hw[j]) === last) { out.push(pre + hw.slice(j + 1)); break; }
        }
        // (a beginning that respells the headword's own, joined above, is not also a prefix: ky~ is not kycyning)
        const respelt = out.length && pre && !post && (lc(hw[0]) === lc(pre[0]) || /^(ck|kc)$/.test(lc(hw[0]) + lc(pre[0])));
        if (pre && pre.slice(-1).toLowerCase() === hw[0].toLowerCase()) pre = pre.slice(0, -1);
        if (!post) { if (!respelt) out.push(pre + hw); return [...new Set(out)].join(','); }
        // Liebermann repeats the last letter of the part of the word that stays the same: the ending
        // begins with it, and it is written once (under abbod, ~des = abbodes; under abatre, ~te = abate;
        // under abbodesse, ~dissan = abbodissan). These readings come first, nearest the end first.
        if (hw.slice(-1).toLowerCase() === post[0].toLowerCase()) out.push(pre + hw + post.slice(1));
        // (an ending that begins with a double letter joins at the first of a double: under gesettan, ~tte = gesette)
        const dbl = post.length > 1 && lc(post[0]) === lc(post[1]);
        for (let j = hw.length - 2; j >= 3; j--) {
            if (lc(hw[j]) !== lc(post[0]) || pre.length + j + post.length < hw.length - 2) continue;
            if (dbl && lc(hw[j - 1]) === lc(hw[j])) continue;
            out.push(pre + hw.slice(0, j) + post);
        }
        // otherwise the ending is added, or replaces the last letters of the headword
        for (let k = 0; k <= Math.min(2, hw.length - 3); k++) out.push(pre + hw.slice(0, hw.length - k) + post);
        // no word has a letter three times running (under beodan, ~nne is beodanne, never beodannne)
        const kept = out.filter(w => !/(\p{L})\1\1/iu.test(w));
        return [...new Set(kept.length ? kept : out)].join(',');
    }
    // A spelling of the headword that does not begin like it (aht, oht, owiht, ahte for awuht): the same first
    // letter, or a vowel for a vowel, and the same consonants after it (w and the vowels aside), allowing one
    // difference in a word of three consonants, two in a longer one.
    function closeForm(tok, hw) {
        const a = foldForm(tok).replace(/[^a-z]/g, ''), b = foldForm(hw).replace(/[^a-z]/g, '');
        if (a.length < 2 || b.length < 3 || a.length > b.length + 3) return -1;
        const V = /[aeiouy]/;
        if (!(a[0] === b[0] || (V.test(a[0]) && V.test(b[0])))) return -1;
        const sk = w => w.slice(1).replace(/[aeiouyw]/g, '').replace(/(.)\1/g, '$1');
        const x = sk(a), y = sk(b);
        if (!y.length) return -1;
        const d = Array.from({ length: x.length + 1 }, (_, i) => [i]);
        for (let j = 1; j <= y.length; j++) d[0][j] = j;
        for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
        const dist = d[x.length][y.length];
        return dist <= (y.length >= 4 ? 2 : y.length === 3 ? 1 : 0) ? dist : -1;
    }
    // a word that is a form of the headword: it begins with the same letters (a ge- aside)
    function relatedForm(tok, hw) {
        const a = foldForm(tok).replace(/[^a-z]/g, ''), b = foldForm(hw).replace(/[^a-z]/g, '');
        if (!b) return false;
        // a one-letter headword (a, á): the word itself, or a short form of it (al, as, aa), nothing longer
        if (b.length === 1 && /^\p{L}$/u.test(String(hw).normalize('NFC'))) return a === b || (a.length <= 3 && a.startsWith(b) && a.length > 1 && /^[a-z]+$/.test(a));
        if (a.length < 2) return false;
        // a two-letter headword ending in a vowel (be, to, he, ne): another two-letter word with the same first
        // letter and a vowel after it is a spelling of it (bi, by, bæ for be); longer words are not (German bei)
        if (b.length === 2 && a.length === 2 && /[aeiouy]/.test(b[1])) return a[0] === b[0] && /[aeiouy]/.test(a[1]);
        const strip = w => (w.length > 4 && w.startsWith('ge') ? w.slice(2) : w);
        const n = Math.min(3, b.length);
        return a.slice(0, n) === b.slice(0, n) || strip(a).slice(0, n) === strip(b).slice(0, n);
    }
    /**
     * Reading back from a citation (at flat[i]) to the form it is cited for: past other citations,
     * law codes and sigla, numbers, Liebermann's German (italic) and anything in brackets (a
     * manuscript's reading), to the first word with a ~ or that is a form of the headword. At a
     * "|" (a new grammatical form) with no form found, nothing; at the start of a numbered sense
     * or of the entry, the headword itself.
     */
    // Liebermann's passages in square brackets, of more than one word ("[ævre II Atr 8,4 allemal; æfra
    // Ger 4 je; afre I Cn 1 A]"): [start, end] of each. Brackets inside a word (m[i]ht, [-aboht]) are not.
    const bracketPassages = flat => [...flat.matchAll(/(?<![\p{L}])\[([^\[\]]*\s[^\[\]]*)\]/gu)].map(m => [m.index, m.index + m[0].length]);
    // affix: an entry for a letter, a spelling or an ending ("-a", "a-", "-cc"): the example word just
    // before a citation is the cited form ("handhabbenda IV As 6 Q")
    // Liebermann's words for "translated / explained as" before the Latin of the Quadripartitus, the Instituta
    // etc. ("übersetzt terra testamentalis Q: Af 41", "Erklärt als allodium II Cn 15,1b In"): after one of
    // these, the cited form is the Latin word or words just before the citation, not an English form further back
    const GLOSS_MARK = /^(?:übersetzt|übs|erklärt|Erklärt|glossirt|glossiert)$/;   // not "übsnd" (übersetzend), which follows the Latin
    // words that belong to a citation, not to the text ("I Atr Insc. 1,14", "Pro 3", "Rb 41")
    const CLAUSE_WORD = /^(?:Insc|Inscr|Pro|Prol|Prolog|Rb|El|Epil|Epilog|Test|Cons)$/;
    // words that end a run of Latin but are not themselves the translation (sigla, numerals, "id est")
    const NOT_GLOSS = /^(?:[IVXLC]+|id|est|vel|sc|scil|Ip|Hunt|Var|Lond|Quadr|Inst|Hs|Hss|ff?|Z)$/;
    // glosses: look for the Latin translation of an Old English headword (not in Latin or French entries)
    // A verb whose forms do not look like its headword (beon: bið, is, sie, wæs, syndon): the forms, in groups that
    // stand for one another (data/link-highlights.json, "_forms"). Any of them before a citation is the cited form,
    // and its link looks for every form of its group (sy: sie, si, sig …). Set by linkClauseNumbers.
    let paradigm = null;
    const paradigmGroup = t => {
        if (!paradigm) return null;
        const w = foldForm(t).replace(/[\[\]\-]/g, '');
        const g = paradigm.find(x => x.some(f => foldForm(f) === w));
        return g ? [...new Set([t.replace(/[\[\]\-]/g, ''), ...g])].join(',') : null;
    };
    function formBefore(flat, i, ital, bold, breaks, hw, affix, glosses) {
        const toks = [...flat.slice(0, i).matchAll(/\u0001[^\u0003]*\u0003|[\p{L}~'’\[\]\-]*[\p{L}~][\p{L}~'’\[\]\-]*|\d+|[()|‖—]/gu)];
        // the plain words nearest the citation ("terra testamentalis"), in case a GLOSS_MARK comes before them
        const gloss = []; let glossDone = false;
        const endGloss = () => { if (gloss.length) glossDone = true; };
        const glossForm = () => {
            const words = gloss.map(w => w.replace(/[\[\]\-]/g, '')).filter(Boolean);
            const long = [...words].filter(w => w.length > 3).sort((x, y) => y.length - x.length);
            // Latin is inflected (libera terra Q, the clause has liberas terras): after the words themselves,
            // their beginnings, without the last letter or two (not shorter than five letters)
            const stems = long.flatMap(w => [w.length > 6 ? w.slice(0, -2) : '', w.length > 5 ? w.slice(0, -1) : '']).filter(x => x.length >= 5).map(x => x + '*');
            // last, the headword itself, in case the clause has the Old English but not this Latin
            return [...new Set([words.length > 1 ? '"' + words.join(' ') + '"' : '', ...long, words.length === 1 ? words[0] : '', ...stems, hw, hw.length > 4 ? hw.slice(0, -1) + '*' : hw.length > 2 ? hw + '*' : ''].filter(Boolean))].join(',');
        };
        // A citation inside a bracketed passage is for a form inside it (or else the headword); one
        // outside it reads past the whole passage, as if it were not there.
        const groups = bracketPassages(flat);
        const inside = groups.find(([a, b]) => a < i && i < b);
        let depth = 0, last = i, plain = 0;   // plain: words of the text read past so far
        // the words of the passage before the citation (back to the citation before it) that are spellings of
        // the headword not beginning like it ("ne stande for aht gelte für nichts II Cn 37": aht). If no form
        // of the headword is found in the passage, the nearest closest of them is the form cited.
        const near = []; let seen = false, shut = false;
        const best = () => near.slice().sort((p, q) => p[1] - q[1])[0];
        const orHw = f => { const c = best(); return c ? c[0] + (f ? ',' + f : '') : f; };
        for (let k = toks.length - 1; k >= 0; k--) {
            const t = toks[k][0], at = toks[k].index;
            if (inside && at < inside[0]) return hw;
            if (!inside && groups.some(([a, b]) => a <= at && at < b)) continue;
            // a new paragraph (a numbered sense set on its own line) between here and the last word read
            for (const b of breaks) if (b > at && b <= last) return hw;
            last = at;
            if (t[0] === '\u0001') { if (seen && near.length) return orHw(hw); if (seen) shut = true; endGloss(); continue; }
            if (t === ')') { depth++; endGloss(); continue; }
            if (t === '(') { depth = Math.max(0, depth - 1); continue; }
            if (depth) continue;
            // "|" starts a new grammatical form ("| gen: ~des") or a new meaning ("| jedesmal VI Atr 20"):
            // with no form found, a new meaning is for the headword itself; a form with a label, nothing
            if (t === '|' || t === '‖') return orHw(/:/.test(flat.slice(at, i)) ? '' : hw);
            // the long dash starts a new part of the entry (the meanings after the forms, "— (Recht) erlangen
            // Ine 8"): a form from the part before it is not carried over
            if (t === '—') { if (/\d$/.test(flat.slice(0, at)) && /^\d/.test(flat.slice(at + 1))) continue; return orHw(hw); }   // (not a range, "Af 56—60")
            if (/^\d+$/.test(t)) { if (seen && near.length) return orHw(hw); if (seen) shut = true; if (bold[at]) return hw; endGloss(); continue; }
            if (!ital[at] && !bold[at] && CLAUSE_WORD.test(t)) { endGloss(); plain++; continue; }
            if (!ital[at] && NOT_GLOSS.test(t)) endGloss();
            if (glosses && ital[at] && gloss.length && GLOSS_MARK.test(t)) return glossForm();
            // Liebermann's German between the Latin and the word before it (a meaning, "Katholicismus"):
            // not a list of translations; only "als" ("erklärt als") may stand between
            if (ital[at] && gloss.length && !/^(?:als|durch)$/.test(t)) { gloss.length = 0; glossDone = true; }
            // a bold italic label ("sg:", "pl:", "op:") with no form after it: the headword itself is cited
            if (bold[at] && ital[at]) return orHw(hw);
            if (bold[at]) return orHw(t.length > 1 ? expandTilde(t, hw) : hw);   // the headword, or "a)" of a sense
            if (ital[at]) continue;
            // "für geb~ II Cn 35 Ld": abide stands there for gebide, so the clause (here MS Ld) has the headword
            if (t.includes('~') && k > 0 && ital[toks[k - 1].index] && /^für$/i.test(toks[k - 1][0])) return hw;
            if (t.includes('~')) return expandTilde(t, hw);
            // the word just before the citation, when it follows a grammatical label ("ptt pc: aboren",
            // "dt: …"; short abbreviations, not a German meaning such as "kaufen:"), whatever it looks like
            const group = paradigmGroup(t);
            if (group) return group;
            if (!plain && labelBefore(toks, k, flat, ital, at)) return t.replace(/[\[\]\-]/g, '');
            if (!plain && affix && t.length > 1 && !/^[IVXLC]+$/.test(t)) return t.replace(/[\[\]\-]/g, '');   // not a numeral (III)
            // in a bracketed passage of spellings, the word before the citation is the spelling
            // cited, whatever it looks like ("ævre II Atr 8,4", "afre I Cn 1 A")
            if (inside) return t.replace(/[\[\]\-]/g, '');
            if (relatedForm(t, hw)) return t.replace(/[\[\]\-]/g, '');
            if (!shut) { seen = true; const c = closeForm(t, hw); if (c >= 0) near.push([t.replace(/[\[\]\-]/g, ''), c]); }
            // (Latin words only: an Old English spelling given after "übs" is not a translation)
            if (!glossDone && gloss.length < 4 && t.length > 1 && !/[þðæƿäöüß]/i.test(t) && !NOT_GLOSS.test(t)) gloss.unshift(t); else endGloss();
            plain++;
        }
        return orHw(hw);
    }
    // Is the word toks[k] (at flat[at]) straight after a grammatical label such as "dt:", "pl ac:", "ptt pc:"?
    function labelBefore(toks, k, flat, ital, at) {
        const prev = toks[k - 1];
        if (!prev || !ital[prev.index] || !/^\s*:\s*$/.test(flat.slice(prev.index + prev[0].length, at))) return false;
        // the label's words: the italic words before the colon, each a short abbreviation
        for (let j = k - 1; j >= 0 && ital[toks[j].index]; j--) {
            if (toks[j][0].length > 5) return false;
            if (j > 0 && !ital[toks[j - 1].index]) break;
        }
        return true;
    }

    // Another manuscript's spelling given straight after a citation: a word (or ~word) followed only by
    // manuscript sigla, then ";", "|", ")" or the end: "Ine 23,2; abbud H B", "III Eg 6,1 (beran D G 2)",
    // "Leis Wl 18,1; ~te I", "II Cn 2; abr~ A". -> its spellings, joined by commas, or ''
    const CODE_TOKEN = '\u0001[^\u0002\u0003]*\u0002[^\u0003]*\u0003';
    const VARIANT = new RegExp('^(?:\\s*' + CODE_TOKEN + ')*\\s*[;(]\\s*([\\p{L}~\'’\\[\\]\\-]*[\\p{L}~][\\p{L}~\'’\\[\\]\\-]*)((?:\\s*' + CODE_TOKEN + ')+)\\s*(?=$|[;|)‖.,])', 'du');
    // the reading of the other manuscripts, "übr." (übrige): "~de Af 42,1 H; gebodie übr.", "(gebodum übr.)"
    const VARIANT_OTHERS = new RegExp('^(?:\\s*' + CODE_TOKEN + ')*\\s*[;(]\\s*([\\p{L}~\'’\\[\\]\\-]*[\\p{L}~][\\p{L}~\'’\\[\\]\\-]*)\\s+übr\\.?', 'du');
    function variantAfter(flat, end, ital, hw) {
        if (end == null) return '';
        // one spelling after another ("Af 8,1 H; owiht E; nawiht B"): each is looked for
        const out = [];
        for (let at = end, n = 0; n < 4; n++) {
            const m = VARIANT.exec(flat.slice(at)) || VARIANT_OTHERS.exec(flat.slice(at));
            if (!m || ital[at + m.indices[1][0]]) break;
            const w = oneVariant(m[1], hw);
            if (w) out.push(w);
            at += m[0].length;
        }
        return [...new Set(out.join(',').split(',').filter(Boolean))].join(',');
    }
    function oneVariant(w, hw) {
        if (/^-/.test(w)) return '';   // an ending ("-ige"), not a word
        if (w.includes('~')) return expandTilde(w, hw);
        // "Wyl-": the beginning of a spelling, looked for as a beginning (four letters or more)
        if (/-$/.test(w)) { w = w.replace(/[\[\]\-]/g, ''); return w.length >= 4 ? w + '*' : ''; }
        w = w.replace(/[\[\]\-]/g, '');
        // a word, not a stray letter or ending ("c", "te")
        return w.length >= 3 || hw.length === 1 ? w : '';
    }


    function linkClauseNumbers(container, clauses, opts) {
        const hw = plainHeadword((opts || {}).headword);
        if (!container || !clauses || !Object.keys(clauses).length) return 0;
        const isCode = el => el.localName === 'a' && /(?:lawAbb|msAbb)\.html#/.test(el.getAttribute('href') || '');
        // The text as extractCitations() sees it, with where each character came from.
        let flat = '';
        const from = [];   // from[i] = [textNode, offset] or null
        const ital = [];   // ital[i]: the character is in italic (Liebermann's German)
        const bold = [];   // bold[i]: in bold (the headword, the numbers of the senses)
        const breaks = []; // where a paragraph begins
        let inItalic = 0, inBold = 0;
        const put = (str, node, offset) => {
            for (let i = 0; i < str.length; i++) { flat += str[i]; from.push(node ? [node, offset + i] : null); ital.push(inItalic > 0); bold.push(inBold > 0); }
        };
        const walk = node => {
            node.childNodes.forEach(n => {
                if (n.nodeType === 3) return put(n.nodeValue, n, 0);
                if (n.nodeType !== 1) return;
                if (isCode(n)) {
                    let anchor = '';
                    try { anchor = decodeURIComponent(n.getAttribute('href').split('#')[1] || ''); } catch (e) { /* keep '' */ }
                    return put('\u0001' + anchor + '\u0002' + n.textContent + '\u0003', null, 0);
                }
                if (n.localName === 'a' && (n.classList.contains('ed-note-ref') || n.classList.contains('jump-link'))) return;
                if (n.localName === 'a') return put(n.textContent, null, 0);
                if (n.localName === 'sup' && !n.classList.contains('lang-marker')) return put('\u0004', null, 0);
                if (n.localName === 'br' || n.classList.contains('pb')) return put(' ', null, 0);
                // A paragraph ends a citation: without the break, "II As 20,5"
                // at the end of one sense ran into the next sense's "2)" and
                // was read as 20,52.
                const block = /^(p|div|li|ol|ul)$/.test(n.localName);
                const it = n.localName === 'em' || n.localName === 'i';
                const bd = n.localName === 'strong' || n.localName === 'b';
                if (block) { put(' ', null, 0); breaks.push(flat.length); }
                if (it) inItalic++;
                if (bd) inBold++;
                walk(n);
                if (it) inItalic--;
                if (bd) inBold--;
                if (block) put(' ', null, 0);
            });
        };
        walk(container);
        const hits = [];
        scanCitations(flat, (text, anchor, start, end, replaces, rangeFrom) => {
            // a citation that replaces the one just found (VI Atr 2 L): drop that one's link
            if (replaces) { const i = hits.findIndex(h => h.flatStart === start && h.text !== text); if (i >= 0) hits.splice(i, 1); }
            // the end of a range ("Leis Wl 1,1—5"): one link over the whole range, to its first clause (Anya
            // Adair, Nov. 2026). The clauses of the range are all in the list of citations under the entry.
            const prev = hits[hits.length - 1];
            if (rangeFrom && prev && prev.text === rangeFrom) {
                const b0 = from[end - 1];
                if (b0 && b0[0] === prev.node) { prev.end = b0[1] + 1; prev.flatEnd = end; prev.range = text; return; }
            }
            const href = clauses[text];
            // "Z. 6" (line 6): "Z." keeps its own link; the number is linked.
            if (/^Z\./.test(flat.slice(start, end))) start += flat.slice(start, end).search(/\d/);
            const a = from[start], b = from[end - 1];
            if (href && a && b && a[0] === b[0]) hits.push({ node: a[0], start: a[1], end: b[1] + 1, href, text, flatStart: start, flatEnd: end });
        }, ital);
        // each clause link carries the form it is cited for (law.html?id=…&find=gærses), and other
        // manuscripts' spellings Liebermann gives straight after it (&also=abbud)
        // an entry for a letter, a spelling or an ending: the example word before a citation is the
        // form cited, and the headword itself (a letter) is never looked for
        const spelling = !!(opts || {}).spelling;
        const affix = spelling || /^\s*-|-\s*$/.test(String((opts || {}).headword || '').split(',')[0]);
        const oneLetter = /^\p{L}$/u.test(hw.normalize('NFC'));
        // Liebermann's grammatical entries (Accent, Declination …) cite hundreds of forms, each the
        // word before its citation and often not clearly marked off: their links open the clause
        // without marking a word (the entry page says so)
        paradigm = Array.isArray((opts || {}).forms) && (opts || {}).forms.length ? opts.forms : null;
        if (hw && !(opts || {}).noFind) {
            hits.forEach(h => { h.form = formBefore(flat, h.flatStart, ital, bold, breaks, hw, affix, (opts || {}).lang === 'ang'); });
            // A second spelling of the headword given straight after it ("adlegiare, all~": allegiare) is
            // looked for too, wherever a link looks for the headword's own forms
            const altHead = new RegExp('^[^\\p{L}]*(?:[FL]{1,2}\\s+)?' + hw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '((?:\\s*,\\s*[\\p{L}\\[\\]\\-]*~)+)', 'u').exec(flat.slice(0, 200));
            const alts = altHead ? altHead[1].split(',').map(x => x.trim()).filter(x => /^\p{L}/u.test(x)).map(x => expandTilde(x, hw).split(',').sort((a, b) => a.length - b.length)[0]).filter(x => x && x !== hw) : [];
            if (alts.length) hits.forEach(h => { h.altHw = alts.join(','); });
            // A citation with no spelling of its own before it falls back on the headword ("bei, an, neben
            // Abt 51" in be). If the entry gives a spelling for that same clause elsewhere ("Form: … bi Abt 51"),
            // that spelling is looked for too, after the headword (a clause cited for þæt and again for se
            // keeps se, where se is there).
            const given = new Map();
            hits.forEach(h => { if (h.form && h.form !== hw && !given.has(h.text)) given.set(h.text, h.form.split(',')[0]); });
            hits.forEach(h => { if (h.form === hw && given.has(h.text)) h.form = hw + ',' + given.get(h.text); });
        }
        // After the long dash that ends the forms ("— Bed.: 1) gebieten Af El 49. II Ew 1. VI As 8,9"), a
        // citation is given for a meaning, not a spelling: every form the entry gave before the dash is looked
        // for too (beboden in VI As 8,9, bebead in Af El 49,7)
        if (hw && !(opts || {}).noFind) {
            const dash = (() => { const re = /—/g; let m; while ((m = re.exec(flat))) if (!(/\d$/.test(flat.slice(0, m.index)) && /^\d/.test(flat.slice(m.index + 1)))) return m.index; return -1; })();
            if (dash > 0) {
                // (not a word that stands only in Liebermann's German: "[fehlt bis EGu …: Ine Pro]" in lagu)
                const plainSomewhere = f => { let i = -1, seen = false; while ((i = flat.indexOf(f, i + 1)) >= 0) { seen = true; if (!ital[i]) return true; } return !seen; };   // (a ~ form is not in the text as such)
                const forms = [...new Set(hits.filter(h => h.flatStart < dash && h.form).map(h => h.form.split(',')[0]))].filter(f => f && f !== hw && !/[*"]/.test(f) && plainSomewhere(f));
                if (paradigm) {
                    // (a verb such as beon: a meaning cited with a form of its own (þær bið gewrit) looks for that form's
                    // group; one cited with none (bist unscyldig Af El 2; gebrocen Abt 37) for every form)
                    const all = [...new Set(forms.concat(paradigm.flat()))];
                    hits.forEach(h => { if (h.flatStart > dash && !paradigmGroup((h.form || '').split(',')[0])) h.dashForms = all.join(','); });
                } else if (forms.length) hits.forEach(h => { if (h.flatStart > dash) h.dashForms = forms.slice(0, 12).join(','); });
            }
        }
        if (hw && !(opts || {}).noFind) hits.forEach(h => {
            let form = h.form;
            if (spelling && form === hw) form = '';
            // a Latin or French word cited for the Old English it translates ("bannum setzt Q für gebodu VI As 4"):
            // the clause has both, and both are marked (every spelling a link gives that is found is marked)
            if (form && (opts || {}).lang && (opts || {}).lang !== 'ang' && !spelling && !oneLetter && !form.split(',').includes(hw) && /^\p{L}{3,}$/u.test(hw)) form += ',' + hw;
            // (the headword's second spelling is looked for as the headword is, with its other endings: allegiet)
            if (form && h.altHw) form += ',' + h.altHw;
            const sep = () => (h.href.includes('?') ? '&' : '?');
            if (form && (oneLetter ? /\p{L}/u : /\p{L}.*\p{L}/u).test(form.split(',')[0])) h.href += sep() + 'find=' + encodeURIComponent(form);
            const also = [variantAfter(flat, h.flatEnd, ital, hw), h.dashForms].filter(Boolean).join(',');
            if (also) h.href += sep() + 'also=' + encodeURIComponent(also);
            // short forms such as is, si, sie are Latin and French words too: only the Old English is marked
            if (paradigm && (form || also)) h.href += sep() + 'in=ang';
        });
        // Wrap from the last to the first, so earlier offsets stay right.
        hits.reverse().forEach(h => {
            const tail = h.node.splitText(h.start);
            tail.splitText(h.end - h.start);
            const link = container.ownerDocument.createElement('a');
            link.className = 'ref-clause';
            link.href = h.href;
            link.title = h.text + ' in the laws database';
            // a range opens its first clause; the entry page's tooltip says so (the clauses in it are listed under the entry)
            if (h.range) link.dataset.rangeEnd = h.range;
            tail.parentNode.replaceChild(link, tail);
            link.appendChild(tail);
        });
        return hits.length;
    }

    /**
     * Splits markup at Liebermann's numbered meanings: a bold number followed
     * by ")", such as <hi rend="bold">2</hi>) in TEI or <strong>2</strong>)
     * in HTML. Only numbers outside any other element count. Returns
     * { head, senses: [{ n, body }] }: head is the text before the first
     * number (the headword and its forms), and each body runs from after the
     * ")" to the next number, without the marker. No numbers: senses is [].
     */
    function splitSenses(markup, html) {
        const text = String(markup || '');
        const marker = html ? /<(strong|b)>(\d+[a-z]?)<\/\1>\)/g : /<hi rend="bold">(\d+[a-z]?)<\/hi>\)/g;
        const cuts = [];
        let m;
        while ((m = marker.exec(text))) {
            const before = text.slice(0, m.index);
            const opened = (before.replace(/<(br|hr|img|wbr|input)\b[^>]*>/gi, '').match(/<[A-Za-z][^>]*[^/]>|<[A-Za-z]>/g) || []).length;
            const closed = (before.match(/<\/[^>]+>/g) || []).length;
            if (opened === closed) cuts.push({ at: m.index, end: m.index + m[0].length, n: html ? m[2] : m[1] });
        }
        if (!cuts.length) return { head: text, senses: [] };
        return {
            head: text.slice(0, cuts[0].at),
            senses: cuts.map((c, i) => ({ n: c.n, body: text.slice(c.end, i + 1 < cuts.length ? cuts[i + 1].at : text.length) }))
        };
    }

    /**
     * Splits an entry's HTML into Liebermann's outline. He divides an entry
     * with bold markers followed by ")": capital letters A), B); Roman
     * numerals I), II); numbers 1), 2); small letters a), b). Their order
     * varies from entry to entry (A) above I) in Gleitlaut, I) above A) in
     * mid), so each kind of marker takes the depth at which it first
     * appears, and returning to a kind closes the deeper ones.
     * Returns { head, parts: [{ marker, kind, depth, body }] }. Markers
     * inside another element, and a Roman numeral before the headword (it
     * numbers words spelled alike), stay in the text. I, V and X count as
     * capital letters only when they continue a run of letters (H) then I)).
     */
    function splitOutline(html) {
        const text = String(html || '');
        const marker = /<(strong|b)>([^<]{1,5})<\/\1>\)/g;
        const cuts = [];
        let lastUpper = '', lastLower = '', lastRoman = '';
        let m;
        while ((m = marker.exec(text))) {
            const before = text.slice(0, m.index);
            const opened = (before.replace(/<(br|hr|img|wbr|input)\b[^>]*>/gi, '').match(/<[A-Za-z][^>]*[^/]>|<[A-Za-z]>/g) || []).length;
            const closed = (before.match(/<\/[^>]+>/g) || []).length;
            if (opened !== closed) continue;
            const v = m[2];
            let kind = '';
            if (/^\d+[a-z]?$/.test(v)) kind = 'number';
            else if (/^[IVX]+$/.test(v) && !(v.length === 1 && lastUpper && String.fromCharCode(lastUpper.charCodeAt(0) + 1) === v)) kind = 'roman';
            else if (/^[A-Z]$/.test(v)) kind = 'upper';
            else if (/^[a-z]$/.test(v)) kind = 'lower';
            // Liebermann's sub-letters: "a) … aa) … b)", "b) bb) bc)" (a point under a) or b)),
            // "A) Ab) AA) B) Ba)", and "V) VA)": a step under the letter or numeral they start with
            else if (/^[a-z]{2}$/.test(v) && v[0] === lastLower) kind = 'lower2';
            else if (/^[A-Z][A-Za-z]$/.test(v) && v[0] === lastUpper) kind = 'upper2';
            else if (/^[IVX]+[A-Z]$/.test(v) && v.slice(0, -1) === lastRoman) kind = 'roman2';
            if (!kind) continue;
            if (kind === 'upper') lastUpper = v;
            if (kind === 'lower') lastLower = v;
            if (kind === 'roman') lastRoman = v;
            // A Roman numeral with nothing but a language label before it
            // numbers the headword (I) lac, II) lac).
            // But not when a II) follows in the same entry (se: I) se … II) se as relative).
            if (kind === 'roman' && !before.replace(/<[^>]+>/g, '').replace(/^\s*[LF]?\s*$/, '').trim()
                && !/<(strong|b)>II<\/\1>\)/.test(text.slice(m.index + m[0].length))) continue;
            cuts.push({ at: m.index, end: m.index + m[0].length, marker: v, kind });
        }
        if (!cuts.length) return { head: text, parts: [] };
        // A coarser kind never goes below finer ones only: Wi[e]lisc lists
        // meanings a)–d) and then I) adj, II) sbst, which are not inside d).
        // I) and A) rank alike: Liebermann puts A) B) under IV) (þæt) and I) II) under A) (other entries).
        const rank = { upper: 0, roman: 0, number: 2, lower: 3, upper2: 1, roman2: 1, lower2: 4 };
        const stack = [];
        const PARENT = { lower2: 'lower', upper2: 'upper', roman2: 'roman' };
        const parts = cuts.map((c, i) => {
            const body = text.slice(c.end, i + 1 < cuts.length ? cuts[i + 1].at : text.length);
            if (PARENT[c.kind]) {
                const at = stack.lastIndexOf(PARENT[c.kind]);
                if (at >= 0) {
                    stack.length = at + 1;
                    stack.push(c.kind);
                    return { marker: c.marker, kind: c.kind, depth: at + 1, body };
                }
            }
            let depth = stack.indexOf(c.kind);
            if (depth === -1 && stack.length && stack.every(k => rank[k] > rank[c.kind])) stack.length = 0;
            if (depth === -1) { stack.push(c.kind); depth = stack.length - 1; }
            else stack.length = depth + 1;
            return { marker: c.marker, kind: c.kind, depth, body: text.slice(c.end, i + 1 < cuts.length ? cuts[i + 1].at : text.length) };
        });
        return { head: text.slice(0, cuts[0].at), parts };
    }

    /**
     * Splits one division of a grammatical entry (HTML) where Liebermann's
     * layout runs on but a new list begins: before "‖" (kind 'strong'), before
     * a case heading after "|" ("| <em>Genetiv</em>") or after a bold Singular
     * or Plural ("<strong><em>Plural</em></strong> <em>Nominativ</em>") (kind
     * 'case'), and before a Greek sub-list "α)" (kind 'greek'). The "|" and "‖"
     * at a break are dropped: the new line takes their place. Only breaks
     * outside any element count. Returns [{ kind, html }], the first 'first'.
     */
    function splitBreaks(html) {
        const text = String(html || '');
        const CASE = String.raw`(?:<[^>]+>)*(?:Nominativ|Nomin\.|Genetiv|Gen\.|Dativ|Accusativ|Accus\.|Instrumental|Instr\.|Vocativ|Locativ)`;
        const re = new RegExp(String.raw`‖\s*|\|\s*(?=<(?:em|i)>${CASE})|(?<=<(?:strong|b)><(?:em|i)>(?:Singular|Plural|Dual)</(?:em|i)></(?:strong|b)>)\s*(?=<(?:em|i)>${CASE})|(?<=^|[\s>])(?=(?:<(?:em|i)>)?[α-ω](?:<\/(?:em|i)>)?\))`, 'gu');
        // The elements open at a position: a break inside italic or bold is
        // allowed (it is closed before the break and opened again after it);
        // inside anything else (a link, an abbreviation) it is not.
        const openAt = pos => {
            const stack = [];
            for (const t of text.slice(0, pos).matchAll(/<(\/?)([A-Za-z]+)\b[^>]*?(\/?)>/g)) {
                if (t[3] || /^(br|hr|img|wbr|input)$/i.test(t[2])) continue;
                if (t[1]) stack.pop(); else stack.push(t[0]);
            }
            return stack;
        };
        const cuts = [];
        let m;
        while ((m = re.exec(text))) {
            if (m[0] === '' && re.lastIndex === m.index) re.lastIndex++;
            const open = openAt(m.index);
            if (!open.every(t => /^<(em|i|strong|b)>$/.test(t))) continue;
            const kind = m[0].startsWith('‖') ? 'strong' : !m[0].trim() && /^(?:<(?:em|i)>)?[α-ω]/.test(text.slice(m.index)) ? 'greek' : 'case';
            if (cuts.length && cuts[cuts.length - 1].end > m.index) continue;
            cuts.push({ at: m.index, end: m.index + m[0].length, kind, open });
        }
        const close = open => open.slice().reverse().map(t => '</' + t.slice(1, -1) + '>').join('');
        const out = [];
        let prevOpen = [];
        [{ at: 0, end: 0, kind: 'first', open: [] }].concat(cuts).forEach((c, i, all) => {
            const next = all[i + 1];
            let body = text.slice(c.end, next ? next.at : text.length);
            body = c.open.join('') + body + (next ? close(next.open) : '');
            out.push({ kind: c.kind, html: body.replace(/<(em|i|strong|b)>\s*<\/\1>/g, '') });
        });
        return out.filter((p, i) => i === 0 || p.html.replace(/<[^>]+>/g, '').trim());
    }

    /** The numbered meanings of an entry's TEI text as a <dictScrap type="senses">, or ''. */
    function sensesXml(entryTei, indent) {
        const { senses } = splitSenses(entryTei);
        if (!senses.length) return '';
        const pad = indent || '        ';
        return `<dictScrap type="senses">\n${senses.map(s => `${pad}  <sense n="${s.n}">${s.body.trim()}</sense>`).join('\n')}\n${pad}</dictScrap>`;
    }

    /**
     * The law code citation list for an entry: every passage cited in its
     * text, linked to the code on the law code list, followed by any
     * citations added by hand ([{text, url}]) that aren't already in it.
     * Returns <xr type="lawCode"> elements, one per citation.
     */
    function citationXr(entryTei, extra) {
        const found = extractCitations(entryTei);
        const have = new Set(found.map(c => c.text));
        // n: Liebermann's footnote at the passage ("ECf 20,3²"), shown as "note 2"
        const xr = found.map(c => `<xr type="lawCode"${c.note ? ` n="${escapeXml(c.note)}"` : ''}${c.rangeFrom ? ` rend="range-from:${escapeXml(c.rangeFrom)}"` : ''}><ref target="law:${escapeXml(c.anchor)}">${escapeXml(c.text)}</ref></xr>`);
        (extra || []).filter(l => l.text || l.url).forEach(l => {
            const text = (l.text || l.url).replace(/\s+/g, ' ').trim();
            if (!l.url && have.has(text)) return;
            have.add(text);
            xr.push(`<xr type="lawCode"><ref${l.url ? ` target="${escapeXml(l.url)}"` : ''}>${escapeXml(text)}</ref></xr>`);
        });
        return xr;
    }

    /**
     * Builds an entry as a TEI document.
     * data: { headword, n, lang, page, facsimile, entryHtml, definitionHtml,
     *         translationHtml, seeAlso: [{text, slug}], compare: [{text, slug}], derivatives: [{text, slug}], links: {bt, doe,
     *         wiktionary, lawCode: [{text, url}]}, change: {when, text},
     *         earlierChanges: [{when, text}], xref, spelling }
     * editorNotes: editorial notes kept as they are, each a TEI string
     * '<note type="editorial">…</note>'.
     * spelling: true for a spelling entry (a letter or letters, not a word),
     * written as <usg type="dom">spelling</usg>.
     * xref: true for a cross-reference entry (one that only points to another
     * headword), written as <entry type="xref">.
     */
    function buildEntryXml(data) {
        const slug = data.slug || slugify(data.headword, data.n);
        const lang = data.lang || 'ang';
        const entryTei = inlineToTei(parseHtml(data.entryHtml), { languageMarker: true });
        const numbered = sensesXml(entryTei);
        const definition = sensesToTei(data.definitionHtml, '          ');
        const translation = sensesToTei(data.translationHtml, '          ');
        const today = new Date().toISOString().slice(0, 10);
        const changes = (data.earlierChanges || []).concat([data.change || { when: today, text: 'Created with the contribution form.' }]);

        const xr = [];
        (data.seeAlso || []).filter(s => s.text).forEach(s => {
            xr.push(`<xr type="see"><ref target="entry:${escapeXml(s.slug || slugify(s.text))}">${escapeXml(s.text)}</ref></xr>`);
        });
        // Liebermann's "vgl." (compare): the headwords named after it
        (data.compare || []).filter(s => s.text).forEach(s => {
            xr.push(`<xr type="compare"><ref target="entry:${escapeXml(s.slug || slugify(s.text))}">${escapeXml(s.text)}</ref></xr>`);
        });
        // Liebermann's "Der." (derivatives and compounds): the headwords named after it
        (data.derivatives || []).filter(s => s.text).forEach(s => {
            xr.push(`<xr type="derivative"><ref target="entry:${escapeXml(s.slug || slugify(s.text))}">${escapeXml(s.text)}</ref></xr>`);
        });
        const linkTypes = [['bt', 'bosworthToller'], ['doe', 'doe'], ['wiktionary', 'wiktionary']];
        linkTypes.forEach(([key, type]) => {
            ((data.links || {})[key] || []).filter(l => l.text || l.url).forEach(l => {
                const target = l.url ? ` target="${escapeXml(l.url)}"` : '';
                xr.push(`<xr type="${type}"><ref${target}>${escapeXml(l.text || l.url)}</ref></xr>`);
            });
        });
        xr.push(...citationXr(entryTei, (data.links || {}).lawCode));

        const page = data.page ? `<biblScope unit="page">${escapeXml(data.page)}</biblScope>` : '';
        const facs = data.facsimile ? `\n            <ptr type="facsimile" target="${escapeXml(data.facsimile)}"/>` : '';
        const entryAttrs = (data.xref ? ' type="xref"' : lang === 'de' ? ' type="grammatical"' : '') + (data.n ? ` n="${data.n}"` : '');

        return `<?xml version="1.0" encoding="UTF-8"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader>
    <fileDesc>
      <titleStmt>
        <title>${escapeXml(data.headword)}</title>
      </titleStmt>
      <publicationStmt>
        <publisher>eLiebermann: An Online Dictionary of Pre-Conquest English Law</publisher>
        <idno type="slug">${escapeXml(slug)}</idno>
      </publicationStmt>
      <sourceDesc>
        <bibl>
          <author>Felix Liebermann</author>, <title>Die Gesetze der Angelsachsen</title>, <biblScope unit="volume">2.1</biblScope> (Wörterbuch)${page ? ', ' + page : ''}${facs}
        </bibl>
      </sourceDesc>
    </fileDesc>
    <encodingDesc>
      <listPrefixDef>
        <prefixDef ident="law" matchPattern="(.+)" replacementPattern="lawAbb.html#$1"/>
        <prefixDef ident="gram" matchPattern="(.+)" replacementPattern="gramAbb.html#$1"/>
        <prefixDef ident="bib" matchPattern="(.+)" replacementPattern="bibAbb.html#$1"/>
        <prefixDef ident="entry" matchPattern="(.+)" replacementPattern="entry.html?id=$1"/>
      </listPrefixDef>
    </encodingDesc>
    <revisionDesc>
${changes.map(c => `      <change when="${escapeXml(c.when)}">${escapeXml(c.text)}</change>`).join('\n')}
    </revisionDesc>
  </teiHeader>
  <text>
    <body>
      <entry xml:lang="${lang}"${entryAttrs}>
        <form type="lemma">
          <orth>${escapeXml(data.headword)}</orth>
        </form>${data.spelling ? `
        <usg type="dom">spelling</usg>` : ''}
        <dictScrap type="liebermann">${entryTei}</dictScrap>${numbered ? `
        ${numbered}` : ''}${(data.editorNotes || []).map(n => '\n        ' + n).join('')}${definition ? `
        <sense type="liebermann" xml:lang="de">
${definition}
        </sense>` : ''}${translation ? `
        <sense type="translation" xml:lang="en">
${translation}
        </sense>` : ''}${xr.map(x => '\n        ' + x).join('')}
      </entry>
    </body>
  </text>
</TEI>
`;
    }

    // ------------------------------------------------------------------
    // TEI -> HTML
    // ------------------------------------------------------------------

    /**
     * Renders a TEI element's content as HTML.
     * root: path from the current page to the site root ("" or "../").
     */
    function renderTei(el, root) {
        root = root || '';
        let out = '';
        el.childNodes.forEach(node => { out += renderNode(node, root); });
        return out;
    }

    function resolveTarget(target, root) {
        if (!target) return '';
        const m = target.match(/^(law|gram|bib|entry|clause):(.+)$/);
        if (m) {
            if (m[1] === 'law') return root + 'lawAbb.html#' + encodeURIComponent(m[2]);
            if (m[1] === 'gram') return root + 'gramAbb.html#' + encodeURIComponent(m[2]);
            if (m[1] === 'bib') return root + 'bibAbb.html#' + encodeURIComponent(m[2]);
            if (m[1] === 'clause') return root + 'law.html?id=' + encodeURIComponent(m[2]);
            return root + 'entry.html?id=' + encodeURIComponent(m[2]);
        }
        return safeUrl(target);
    }


    // ------------------------------------------------------------------
    // Liebermann's own corrections (his Berichtigungen), shown in the text
    // with a small "L. corr." tag. In TEI:
    //   <choice><sic>old</sic><corr resp="#liebermann" source="III 354">new</corr></choice>
    //   <add resp="#liebermann" source="III 354">new</add>      (an addition)
    //   <del resp="#liebermann" source="III 354">old</del>      (a deletion)
    // source = the volume and page of the Berichtigungen.
    // ------------------------------------------------------------------
    // The scan of the page where Liebermann printed the correction. Vol. III's scan on archive.org
    // is addressed by leaf (n361 = the spread showing pp. 352–353), not by printed page.
    function berichtigungenScan(vol, page) {
        const p = parseInt(page, 10);
        if (vol === 'III' && p) return `https://archive.org/details/diegesetzederang03liebuoft/page/n${p - (p % 2) + 9}/mode/2up`;
        if (vol === 'I') return `https://archive.org/details/diegesetzederang01liebuoft/page/${encodeURIComponent(page)}/mode/2up`;
        if (vol === 'II') return `https://archive.org/details/diegesetzederang02liebuoft/page/${encodeURIComponent(page)}/mode/2up`;
        return '';
    }
    const ROMAN_YEAR = { I: '1903', II: '1906–12', III: '1916' };
    /** The tag and its note, as HTML. kind: 'corr' | 'add' | 'addmark' | 'del' | 'delmark';
        old: the words as first printed, now: the words as corrected (both plain text). */
    function lcorrTag(kind, source, old, now) {
        const m = /^\s*(I{1,3})\s+([0-9IVXLCivxlc]+)/.exec(source || '');
        const vol = m ? m[1] : '', page = m ? m[2] : '';
        const see = vol ? `See his <i>Berichtigungen</i>, <cite>Gesetze</cite> ${vol} (${ROMAN_YEAR[vol]}), p. ${escapeXml(page)}.` : 'See his <i>Berichtigungen</i>.';
        const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
        // in the quote, leave out the joining punctuation round an addition ("; ", " — ")
        const q = t => `“${escapeXml(clean(t).replace(/^[\s;,:—–-]+/, '').replace(/[\s;,:—–]+$/, ''))}”`;
        let head, body;
        if (kind === 'add') { head = 'Added by Liebermann'; body = `Liebermann added ${q(now)}. ${see}`; }
        else if (kind === 'addmark') { head = 'Added by Liebermann'; body = `The first printing left out the footnote mark${now ? ' ' + escapeXml(clean(now)) : ''} here; Liebermann added it. ${see}`; }
        else if (kind === 'delmark') { head = 'Deleted by Liebermann'; body = `The first printing had a footnote mark${old ? ' ' + escapeXml(clean(old)) : ''} here; Liebermann struck it out. ${see}`; }
        else if (kind === 'del') { head = 'Deleted by Liebermann'; body = (clean(old) ? `The first printing had ${q(old)} here; Liebermann struck it out. ` : 'Liebermann struck out words here. ') + see; }
        else { head = 'Corrected by Liebermann'; body = (clean(old) ? `The first printing had ${q(old)}. ` : '') + `Liebermann corrected it to ${q(now)}. ${see}`; }
        const url = berichtigungenScan(vol, page);
        const link = url ? `<span class="lcorr-pop__link"><a href="${escapeXml(url)}" target="_blank" rel="noopener">See the correction in the scan ↗</a></span>` : '';
        return `<span class="lcorr" tabindex="0" role="button" aria-label="${escapeXml(head)}: ${escapeXml(body.replace(/<[^>]+>/g, ''))}">L. corr.<span class="lcorr-pop" role="tooltip"><span class="lcorr-pop__head">${head}</span>${body}${link}</span></span>`;
    }
    // Open the note of an "L. corr." tag leftwards when it would run off the right of the screen.
    if (typeof document !== 'undefined' && document.addEventListener) {
        const place = e => {
            const tag = e.target && e.target.closest && e.target.closest('.lcorr');
            if (!tag) return;
            const pop = tag.querySelector('.lcorr-pop');
            if (!pop) return;
            tag.classList.remove('lcorr--left');
            const r = tag.getBoundingClientRect(), w = Math.min(336, window.innerWidth * 0.8);
            if (r.left + w > document.documentElement.clientWidth - 8) tag.classList.add('lcorr--left');
        };
        document.addEventListener('mouseover', place);
        document.addEventListener('focusin', place);
    }
    /** For TEI <choice>/<add>/<del> by Liebermann: { kind, source, old, keep } or null. */
    function lcorrOf(node) {
        const name = node.localName;
        const byL = el => el && /(^|\s)#liebermann(\s|$)/.test(el.getAttribute('resp') || '');
        if (name === 'choice') {
            const corr = [...node.children].find(c => c.localName === 'corr');
            const sic = [...node.children].find(c => c.localName === 'sic');
            if (!byL(corr)) return null;
            return { kind: 'corr', source: corr.getAttribute('source') || '', old: sic ? sic.textContent : '', now: corr.textContent, keep: corr };
        }
        if ((name === 'add' || name === 'del') && byL(node)) {
            // a deleted footnote mark: a <ptr> or a superscript and nothing else
            const els = [...node.children], txt = node.textContent.trim();
            const onlyMark = name === 'del' && els.length === 1 && (els[0].localName === 'ptr' || els[0].getAttribute('rend') === 'superscript')
                && [...node.childNodes].every(c => c.nodeType !== 3 || !c.nodeValue.trim());
            // an added footnote mark (one the first printing left out)
            const onlyAddMark = name === 'add' && els.length === 1 && (els[0].localName === 'ptr' || els[0].getAttribute('rend') === 'superscript')
                && [...node.childNodes].every(c => c.nodeType !== 3 || !c.nodeValue.trim());
            if (onlyAddMark) return { kind: 'addmark', source: node.getAttribute('source') || '', old: '', now: els[0].localName === 'ptr' ? (els[0].getAttribute('n') || '') : txt, keep: node };
            if (onlyMark) return { kind: 'delmark', source: node.getAttribute('source') || '', old: els[0].localName === 'ptr' ? (els[0].getAttribute('n') || '') : txt, keep: null };
            return { kind: name, source: node.getAttribute('source') || '', old: name === 'del' ? node.textContent : '', now: name === 'add' ? node.textContent : '', keep: name === 'add' ? node : null };
        }
        return null;
    }

    function renderNode(node, root) {
        if (node.nodeType === 3) return escapeXml(node.nodeValue);
        if (node.nodeType !== 1) return '';
        const name = node.localName;
        const inner = () => renderTei(node, root);
        const attr = a => node.getAttribute(a) || '';
        const lc = lcorrOf(node);
        if (lc) return (lc.keep ? renderTei(lc.keep, root) : '') + lcorrTag(lc.kind, lc.source, lc.old, lc.now);
        switch (name) {
            case 'hi': {
                const rend = attr('rend');
                if (rend === 'bold') return '<strong>' + inner() + '</strong>';
                if (rend === 'italic') return '<em>' + inner() + '</em>';
                if (rend === 'spaced') return '<span class="spaced">' + inner() + '</span>';
                if (rend === 'superscript') {
                    // A raised number after a citation ("Hn 29,4³⁹") is the number of
                    // Liebermann's footnote at that passage in vol. I, usually a manuscript reading.
                    const n = node.textContent.trim();
                    // But a raised number followed by "/" and a lowered one is a
                    // fraction (¹/₁₀ = one tenth), not a footnote.
                    const next = node.nextSibling;
                    const after = next && next.nextSibling;
                    if (next && next.nodeType === 3 && next.nodeValue === '/' && after && after.nodeType === 1
                        && after.localName === 'hi' && after.getAttribute('rend') === 'subscript') {
                        return `<sup class="frac" title="the fraction ${n}/${after.textContent.trim()}">` + inner() + '</sup>';
                    }
                    if (/^\d+$/.test(n)) return `<sup class="fn-ref" title="Liebermann’s footnote ${n} at this passage in vol. I, where he discusses the manuscript readings">` + inner() + '</sup>';
                    // "A⁴·⁷", "S. 671⁶·⁸·⁴⁸": several of his footnotes at once
                    if (/^\d+(?:\.\s*\d+)+$/.test(n)) {
                        const ns = n.split(/\.\s*/);
                        const list = ns.slice(0, -1).join(', ') + ' and ' + ns[ns.length - 1];
                        return `<sup class="fn-ref" title="Liebermann’s footnotes ${list} at this passage in vol. I, where he discusses the manuscript readings">` + inner() + '</sup>';
                    }
                    // "Iud Dei I 23ᶜ", "Hn 7,7ᵇ": a lettered footnote, after a number
                    const prev = node.previousSibling;
                    if (/^[a-z]$/.test(n) && prev && prev.nodeType === 3 && /\d$/.test(prev.nodeValue)) {
                        return `<sup class="fn-ref" title="Liebermann’s footnote ${n} at this passage in vol. I">` + inner() + '</sup>';
                    }
                    return '<sup>' + inner() + '</sup>';
                }
                if (rend === 'subscript') return '<sub>' + inner() + '</sub>';
                return '<span>' + inner() + '</span>';
            }
            case 'lbl':
                if (attr('type') === 'language') {
                    const label = { L: 'Latin', F: 'French', LF: 'Latin and French', FL: 'French and Latin' }[node.textContent.trim()] || 'French';
                    return `<sup class="lang-marker" title="${label}"><strong>${inner()}</strong></sup>`;
                }
                return '<span class="lbl">' + inner() + '</span>';
            case 'ref': {
                const target = resolveTarget(attr('target'), root);
                if (!target) return '<span class="ref">' + inner() + '</span>';
                const ext = /^https?:/.test(target) ? ' target="_blank" rel="noopener"' : '';
                // <ref type="entry" subtype="jump" target="entry:Declination"/>: after a word linked to the
                // abbreviations list ("s. Decl."), a small arrow to the entry it also points to
                if (attr('subtype') === 'jump') return jumpLink(target, 'Go to the entry');
                const cls = attr('type') ? ` class="ref-${escapeXml(attr('type'))}"` : '';
                // a clause linked by hand (<ref type="clause" … n="Ine 70,1">) is named like the
                // links the rules make, so the entry page treats both alike
                const tip = attr('type') === 'clause' && attr('n') ? ` title="${escapeXml(attr('n'))} in the laws database" data-hand="1"` : '';
                return `<a href="${escapeXml(target)}"${cls}${tip}${ext}>${inner()}</a>`;
            }
            case 'ptr': {
                // <ptr type="editorNote" target="#edn-1"/> in Liebermann's text: a marker
                // that takes the reader to the editor's note with that xml:id below.
                if (attr('type') === 'editorNote') {
                    const id = attr('target').replace(/^#/, '');
                    return `<a class="ed-note-ref" href="#${escapeXml(id)}" id="${escapeXml(id)}-ref" title="See the editor’s note below">note ↓</a>`;
                }
                const target = resolveTarget(attr('target'), root);
                return `<a href="${escapeXml(target)}" target="_blank" rel="noopener">${escapeXml(target)}</a>`;
            }
            case 'abbr': return '<abbr>' + inner() + '</abbr>';
            case 'lb': return '<br>';
            case 'pb': return `<span class="pb" title="Page ${escapeXml(attr('n'))} of the printed volume">[p. ${escapeXml(attr('n'))}]</span>`;
            case 'p': { const pr = node.getAttribute('rend'); return (pr ? `<p class="${escapeXml(pr)}">` : '<p>') + inner() + '</p>'; }
            // <head rend="sub"> is a subheading within a section (site pages).
            case 'head': {
                const hid = node.getAttribute('xml:id') ? ' id="' + escapeXml(node.getAttribute('xml:id')) + '"' : '';   // a heading others link to
                return attr('rend') === 'sub' ? '<h3' + hid + '>' + inner() + '</h3>' : '<h2' + hid + '>' + inner() + '</h2>';
            }
            case 'list': {
                const tag = attr('rend') === 'numbered' ? 'ol' : 'ul';
                return `<${tag}>` + inner() + `</${tag}>`;
            }
            case 'item': return '<li>' + inner() + '</li>';
            case 'title': return '<cite>' + inner() + '</cite>';
            case 'quote': return '<q>' + inner() + '</q>';
            case 'div': { const did = node.getAttribute('xml:id') || node.getAttributeNS('http://www.w3.org/XML/1998/namespace', 'id'); return (did ? `<section id="${escapeXml(did)}">` : '<section>') + inner() + '</section>'; }
            case 'foreign': return `<i${langAttr(node.getAttribute('xml:lang') || '')}>` + inner() + '</i>';
            default: return inner();
        }
    }

    // ------------------------------------------------------------------
    // Reading entries
    // ------------------------------------------------------------------

    function first(doc, name) {
        return doc.getElementsByTagNameNS(TEI_NS, name)[0] || null;
    }

    function childrenNamed(el, name) {
        return [...el.children].filter(c => c.localName === name);
    }

    /** The main fields of an entry, for lists and entry pages. */
    function readEntry(doc) {
        const entry = first(doc, 'entry');
        if (!entry) return null;
        const orth = first(entry, 'orth');
        const lang = entry.getAttribute('xml:lang') || 'ang';
        const senses = childrenNamed(entry, 'sense');
        const definition = senses.find(s => s.getAttribute('type') === 'liebermann') || null;
        const translation = senses.find(s => s.getAttribute('type') === 'translation') || null;
        const idno = first(doc, 'idno');
        const scope = [...doc.getElementsByTagNameNS(TEI_NS, 'biblScope')].find(b => b.getAttribute('unit') === 'page');
        const facs = [...doc.getElementsByTagNameNS(TEI_NS, 'ptr')].find(p => p.getAttribute('type') === 'facsimile');
        const changes = [...doc.getElementsByTagNameNS(TEI_NS, 'change')];
        return {
            headword: orth ? orth.textContent.trim() : '',
            n: entry.getAttribute('n') || '',
            // A cross-reference entry: it only points to another headword.
            xref: entry.getAttribute('type') === 'xref',
            // A spelling entry: a letter or letters, not a word (<usg type="dom">spelling</usg>).
            spelling: childrenNamed(entry, 'usg').some(u => u.getAttribute('type') === 'dom' && u.textContent.trim() === 'spelling'),
            // An entry written for eLiebermann, not in Liebermann's Wörterbuch (<usg type="notInLiebermann"/>)
            notInLiebermann: childrenNamed(entry, 'usg').some(u => u.getAttribute('type') === 'notInLiebermann'),
            // An entry Liebermann added in his Berichtigungen (<usg type="addedByLiebermann" n="III 353"/>): where he printed it
            addedBy: (childrenNamed(entry, 'usg').find(u => u.getAttribute('type') === 'addedByLiebermann') || { getAttribute: () => '' }).getAttribute('n') || '',
            // Notes by the eLiebermann editors (<note type="editorial">), e.g. where Liebermann's pointer needs correcting.
            editorNotes: childrenNamed(entry, 'note').filter(n => n.getAttribute('type') === 'editorial'),
            slug: idno ? idno.textContent.trim() : '',
            lang,
            language: LANGUAGES[lang] || lang,
            // Liebermann's mark "FL" (or "LF"): the word is French and Latin; the second language's code
            // or the editors' <usg type="alsoLang" n="la"/>: a word in another language as well (leidgrevei: English, with a Latin ending)
            alsoLang: (() => { const u = childrenNamed(entry, 'usg').find(x => x.getAttribute('type') === 'alsoLang');
                if (u && u.getAttribute('n')) return u.getAttribute('n');
                const l = entry.getElementsByTagNameNS(TEI_NS, 'lbl')[0];
                const t = l && l.getAttribute('type') === 'language' ? l.textContent.trim() : '';
                if (t.length === 2) return t[1] === 'L' ? 'la' : t[1] === 'F' ? 'fro' : '';
                // or a second marker inside the headword line ("F li., ᴸlib.": French li., Latin lib.)
                const sup = Array.from(entry.getElementsByTagNameNS(TEI_NS, 'hi')).find(h => h.getAttribute('rend') === 'superscript' && /^[LF]$/.test(h.textContent.trim())
                    && h.nextSibling && h.nextSibling.nodeType === 1 && h.nextSibling.getAttribute('rend') === 'bold');
                const code = sup ? (sup.textContent.trim() === 'L' ? 'la' : 'fro') : '';
                return code && code !== lang ? code : ''; })(),
            // a grammatical entry: the language(s) it is about (<usg type="lang" n="ang">, or several: n="ang la fro");
            // Liebermann marks French (F) and Latin (L); the others are about Old English
            grammarLang: (childrenNamed(entry, 'usg').find(u => u.getAttribute('type') === 'lang') || { getAttribute: () => '' }).getAttribute('n') || '',
            entry,
            original: childrenNamed(entry, 'dictScrap').find(d => d.getAttribute('type') !== 'senses') || null,
            definition,
            translation,
            xr: childrenNamed(entry, 'xr'),
            page: scope ? scope.textContent.trim() : '',
            facsimile: facs ? facs.getAttribute('target') : '',
            changes: changes.map(c => ({ when: c.getAttribute('when') || '', text: c.textContent.trim() })),
            // (the English translation, if any, is kept in the file but not shown)
            gloss: definition ? definition.textContent.replace(/\s+/g, ' ').trim() : ''
        };
    }

    /**
     * Loads the law codes (data/markLaw.json), manuscript sigla
     * (data/manuscripts.json), abbreviations (data/markforward.json) and works
     * cited (data/bibliography.json) for linkAbbreviations(), once per page.
     * Resolves to { markLaw, markforward, bibliography }; a file that can't be read gives [].
     */
    let abbreviations = null;
    function loadAbbreviations(root) {
        const get = file => fetch((root || '') + 'data/' + file)
            .then(r => { if (!r.ok) throw new Error(file + ': ' + r.status); return r.json(); })
            .catch(err => { console.error(err); return []; });
        if (!abbreviations) {
            // Manuscript sigla (data/manuscripts.json) are linked like law codes,
            // so they are added to markLaw here.
            abbreviations = Promise.all([get('markLaw.json'), get('manuscripts.json'), get('markforward.json'), get('bibliography.json')])
                .then(([markLaw, manuscripts, markforward, bibliography]) => ({ markLaw: markLaw.concat(manuscripts), markforward, bibliography }));
        }
        return abbreviations;
    }

    /**
     * Texts that Liebermann prints only in pieces, beside the codes they translate, and that the
     * site also gives as one continuous, reconstructed text. Shown on the Laws page under the code
     * and at the top of its law-code page.
     */
    const RECONSTRUCTED = {
        'In Cn': { href: 'instituta.html', title: 'Instituta Cnuti, read in order',
            note: 'Reassembled in order from the columns where it is printed beside its source passages in Cnut, Alfred, Ine, Edgar and the texts on rank.' },
        'Cons Cn': { href: 'consiliatio.html', title: 'Consiliatio Cnuti, read in order',
            note: 'Reassembled in order from the columns where it is printed beside its source passages in I and II Cnut, VIII Æthelred, Be blaserum, Forfang and the Hundred Ordinance.' }
    };

    /**
     * "Cite this page" on dictionary entries and clauses: the form given on the About page, filled in,
     * with a button that copies it. kind: 'entry' or 'clause'; label: the headword or the citation;
     * after: where it is in Liebermann ("II.1, p. 26"); url: the address to cite, when it is not
     * this page's address without its extra settings (the full text of a code: law.html?code=…).
     */
    // (keep the version in step with site_version in _config.yml and the About page)
    const SITE = { version: '0.9', url: 'https://anyaadair.github.io/eLiebermann/' };
    function citeThis(kind, label, after, url) {
        const work = kind === 'entry' ? 'eLiebermann Legal Dictionary' : 'eLiebermann Lawcodes Database';
        const here = url || SITE.url + location.pathname.split('/').pop() + location.search.replace(/&.*$/, '');
        const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
        const text = `“${label}”, in ${work}, ed. Anya Adair, version ${SITE.version}, ${here} (accessed ${today})` + (after ? `; after Felix Liebermann, Die Gesetze der Angelsachsen, ${after}.` : '.');
        const html = `“${escapeXml(label)}”, in <i>${work}</i>, ed. Anya Adair, version ${SITE.version}, ${escapeXml(here)} (accessed ${today})` + (after ? `; after Felix Liebermann, <i>Die Gesetze der Angelsachsen</i>, ${escapeXml(after)}.` : '.');
        return `<section class="cite-this"><div class="cite-this__head"><h2>Cite this page</h2>`
            + `<span class="cite-this__tools"><button type="button" class="cite-this__copy" data-copy-cite>Copy the citation</button> `
            + `<a href="${(window.SITE_ROOT || '')}about.html#citing">More on citing eLiebermann</a></span></div>`
            + `<p class="cite-this__text" data-cite="${escapeXml(text)}">${html}</p></section>`;
    }
    // (only in a browser: the tools load this file in Node, where there is no page)
    if (typeof document !== 'undefined') document.addEventListener('click', ev => {
        const btn = ev.target.closest && ev.target.closest('[data-copy-cite]');
        if (!btn) return;
        const box = btn.closest('.cite-this').querySelector('[data-cite]');
        const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy the citation'; }, 1800); };
        const select = () => { const r = document.createRange(); r.selectNodeContents(box); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); btn.textContent = 'Selected: press Ctrl+C or ⌘C'; };
        (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(box.dataset.cite).then(done, select) : (select(), null));
    });

    /**
     * The subject index's other names (data/subject-thesaurus.json): so that a keyword search for
     * "murder" offers Homicide. loadThesaurus(root) gives { term: [other names] } (cached);
     * keywordMatches(terms, typed, also, fold) gives [{ k, via }] for the terms whose own name or
     * one of whose other names matches what was typed: those that begin with it first, then those
     * that contain it. via is the other name that matched, if it was not the term's own name.
     */
    let thesaurusLoading = null;
    function loadThesaurus(root) {
        if (!thesaurusLoading) thesaurusLoading = fetch((root || '') + 'data/subject-thesaurus.json')
            .then(r => r.ok ? r.json() : { terms: {} }).catch(() => ({ terms: {} }))
            .then(d => Object.fromEntries(Object.entries(d.terms || {}).map(([k, v]) => [k, (v.also || []).map(a => a.replace(/\*/g, ''))])));
        return thesaurusLoading;
    }
    function keywordMatches(terms, typed, also, fold) {
        const t = fold(typed);
        if (!t) return [];
        const starts = [], has = [];
        terms.forEach(k => {
            const own = fold(k);
            if (own.startsWith(t)) { starts.push({ k }); return; }
            const other = (also[k] || []).find(a => fold(a).startsWith(t));
            if (other) { starts.push({ k, via: other }); return; }
            if (own.includes(t)) { has.push({ k }); return; }
            const part = (also[k] || []).find(a => fold(a).includes(t));
            if (part) has.push({ k, via: part });
        });
        return starts.concat(has);
    }

    const api = {
        RECONSTRUCTED, citeThis, loadThesaurus, keywordMatches, SITE_URL: SITE.url,
        TEI_NS, LANGUAGES, LANGUAGE_CODES, langAttr, setLang, languageBadge, grammarLangBadge, properNounBadge, isProperNoun, hiddenLanguages, setHiddenLanguages, isShown, KINDS, kindFilter, kindTags,
        useDom, slugify, sortKey, alphaKey, letterOf, ALPHABET, escapeXml, safeUrl,
        linkAbbreviations, loadAbbreviations, extractCitations, linkClauseNumbers, formBefore, expandTilde, jumpLink, citationXr, splitSenses, splitOutline, splitBreaks, sensesXml, detectLanguage, detectHeadword,
        inlineToTei, isEmptyHtml, buildEntryXml,
        renderTei, resolveTarget, readEntry, lcorrTag, lcorrOf
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.ELieb = api;
})(this);
