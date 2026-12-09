/*
 * Laws page: reading a search for a law code and clause.
 *
 * A reader can type the law code as Liebermann abbreviates it ("Af 5", "II Cn 30,1"), by its
 * name ("Alfred 5", "II Cnut 30.1", "2 Cnut 30", "Cnut II 30", "Aethelred", "Grately"), with
 * a or ae for æ and th for þ and ð, and with small misspellings ("Alfrd", "Ethelbert").
 * A comma, a colon or a full stop in a clause number all mean the same (Liebermann's 23,2 is 23.2).
 *
 *   const s = LawSearch.build(codes);         // codes: oe-laws/codes.json
 *   s.read('Alfred 5')  -> { codes: ['Af'], clause: '5', exact: true }  (or null: not a law code)
 *   LawSearch.clauseKeys(clauseRow)           -> ['5'], ['el49.1'], ['1a'], ['prol', 'prol1'] …
 *   LawSearch.clauseMatches(keys, '5')        -> true for 5, 5.1, 5a; not for 50
 *
 * Works in the browser (window.LawSearch) and in Node (require).
 */
(function (root) {
    'use strict';

    // Plain lower-case letters for comparing: æ and ae both as a (so Æthelred, Aethelred and
    // Athelred are the same; Ethel- too), þ and ð as th, ⁊ as and, accents and apostrophes removed.
    // In a clause number a comma or colon between digits is a full stop; other punctuation is a space.
    function loose(s) {
        s = String(s || '').toLowerCase()
            .replace(/[æǣǽ]/g, 'ae').replace(/[þð]/g, 'th').replace(/⁊/g, ' and ')
            .replace(/['’‘`]/g, '')
            .normalize('NFD').replace(/[̀-ͯ]/g, '')
            .replace(/ae/g, 'a').replace(/\bethel/g, 'athel')
            .replace(/(\d)\s*[,:]\s*(?=\d)/g, '$1.')
            .replace(/[^a-z0-9.]+/g, ' ')
            .replace(/\.(?!\d)|(^|[^0-9])\./g, '$1 ');
        return s.replace(/\s+/g, ' ').trim();
    }

    const STOP = new Set(['and', 'of', 'the', 'to', 'in', 'on', 'for', 's']);
    const tokens = s => loose(s).split(' ').filter(t => t && !STOP.has(t));
    const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viia: '7a', viii: 8, ix: 9, x: 10 };
    // Clause words, in the forms Liebermann and the database use.
    const WORDS = [[/^(prologue|prolog|prol|pr)$/, 'prol'], [/^(inscriptio|inscr|insc)$/, 'inscr'], [/^(epilogue|epilog|epil)$/, 'epil'],
                   [/^(rubrics|rubric|rubr|rb)$/, 'rubr'], [/^(einl|el)$/, 'el']];
    const word = t => { for (const [re, w] of WORDS) if (re.test(t)) return w; return t; };

    function lev(a, b) {
        if (Math.abs(a.length - b.length) > 2) return 3;
        let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
        for (let i = 1; i <= a.length; i++) {
            const cur = [i];
            for (let j = 1; j <= b.length; j++)
                cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            prev = cur;
        }
        return prev[b.length];
    }
    // Two words are the same if equal, or (for names of five letters or more) one or two letters apart.
    function same(a, b) {
        if (a === b) return true;
        if (/th/.test(a + b) && a.replace(/th/g, 'd') === b.replace(/th/g, 'd')) return true;   // Grið as Grid
        if (!/^[a-z]+$/.test(a) || !/^[a-z]+$/.test(b) || Math.min(a.length, b.length) < 5) return false;
        return lev(a, b) <= (Math.min(a.length, b.length) >= 8 ? 2 : 1);
    }

    // The ways a law code may be named: its abbreviation, its name, the king's name with the
    // code's number before or after it, the place in its name, other spellings of the king.
    function names(c) {
        const out = new Set();
        const add = s => { const t = tokens(s); if (t.length) out.add(t.join(' ')); };
        const withNumber = s => {          // "II Æthelstan" -> also "2 Æthelstan", "Æthelstan II"
            add(s);
            const m = loose(s).match(/^(i|ii|iii|iv|v|vi|vii|viia|viii|ix|x) (.+)$/);
            if (m) { add(ROMAN[m[1]] + ' ' + m[2]); add(m[2] + ' ' + m[1]); }
        };
        withNumber(c.code);
        // other forms Liebermann prints for the code ("Wl art Frz", "Wl art Fr" for Wl art Fz: oe-laws/codes.json aliases)
        (c.aliases || []).forEach(withNumber);
        if (c.anchor) add(c.anchor);
        const name = String(c.name || '');
        const main = name.replace(/\s*\(([^)]*)\)/g, '').trim();
        withNumber(main);
        main.split(/:\s*/).forEach(add);                                  // "William I: London Charter"
        add(main.replace(/[’']s\b/g, '').replace(/\b(code|laws|law|letter|ordinance)\b/gi, ''));
        add(main.replace(/^(the\s+)?(treaty|laws|code)\s+(of\s+)?/i, ''));                // "Alfred and Guthrum"
        (name.match(/\(([^)]*)\)/g) || []).forEach(p => {                  // "(Grately)", "(I Edgar)"
            p = p.slice(1, -1);
            if (!/^in /i.test(p)) withNumber(p);
        });
        const year = name.match(/\b(10\d\d)\b/);                           // "Cnut 1018"
        if (year && c.king) add(c.king + ' ' + year[1]);
        // "Alfred's Domboc", "Ine's Laws", "Hlothhere and Eadric's Code" can be called "Alfred", "Ine", "Hlothhere".
        const own = main.match(/^(.+?)[’']s (code|laws|domboc)$/i);
        if (own) { add(own[1]); add(own[1].split(/ and /)[0]); }
        // Other spellings: Canute and Knut for Cnut; William and Henry for Wl and Hn.
        [...out].forEach(n => {
            if (/\bcnut\b/.test(n)) { out.add(n.replace(/\bcnut\b/, 'canute')); out.add(n.replace(/\bcnut\b/, 'knut')); }
            if (/\bwl\b/.test(n)) out.add(n.replace(/\bwl\b/, 'william'));
            if (/\bhn\b/.test(n)) out.add(n.replace(/\bhn\b/, 'henry'));
        });
        return [...out].map(n => n.split(' '));
    }

    // Does the start of the query name this code? 'exact': all of the name's words were typed,
    // and `used` query words are the code; 'partial': the query stops part-way through the name.
    function readName(q, n) {
        for (let i = 0; i < n.length; i++) {
            if (i >= q.length) return { kind: 'partial', used: q.length };
            if (same(q[i], n[i])) continue;
            if (i === q.length - 1 && n[i].startsWith(q[i]) && /[a-z]/.test(q[i])) return { kind: 'partial', used: q.length };
            return null;
        }
        return { kind: 'exact', used: n.length };
    }

    // A clause number as the database writes it, or as a reader types it, in one form:
    // "El. 49,1" -> "el49.1", "1[a]" -> "1a", "Prolog." -> "prol", "Prologue 2" -> "prol2".
    function clauseKey(s) {
        return loose(String(s || '').replace(/\[([a-z])\]/gi, '$1').replace(/\[[^\]]*\]/g, ''))
            .split(' ').filter(Boolean).map(word).join('').replace(/\.$/, '');
    }
    const CLAUSE = /^(prol|inscr|epil|rubr|el)?(\d+[a-z]?(\.\d+[a-z]?)*)?$/;

    // The keys a clause row can be found by ("Rect 3, 3.1, 3.2" by each number).
    function clauseKeys(c) {
        let s = String(c.clause || '').trim();
        if (c.code && s.toLowerCase().startsWith(c.code.toLowerCase() + ' ')) s = s.slice(c.code.length + 1);  // "Ine Prol.", "Iudex 1"
        s = s.replace(/^(\d+(?:\.\d+)*)\s*[-–]\s*\d.*$/, '$1');                                              // "12-12.2"
        const parts = s.split(/,\s+|,(?=\s*\d)/).map(p => p.trim()).filter(Boolean);
        const keys = new Set([clauseKey(s)]);
        const lead = parts.length > 1 && /^[a-z]/i.test(parts[0]) && !/\d/.test(parts[0]) ? clauseKey(parts[0]) : '';
        parts.forEach(p => { keys.add(clauseKey(p)); if (lead && /^\d/.test(p)) keys.add(lead + clauseKey(p)); });
        keys.delete('');
        return [...keys];
    }
    // "5" finds 5, 5.1, 5a, but not 50; "prol" finds every prologue clause.
    const clauseMatches = (keys, want) => !want || keys.some(k =>
        (k.startsWith(want) && (k.length === want.length || !/\d/.test(k[want.length]))) ||
        (/^(prol|inscr|epil)$/.test(want) && k.includes(want)));        // "Alfred Prol" finds Af El. Prol.

    function build(codes) {
        const all = codes.map(c => ({ code: c.code, names: names(c) }));

        // The law code(s) and clause a query names, or null when it names none.
        function read(query) {
            const q = loose(query).split(' ').filter(t => t && !STOP.has(t));
            if (!q.length) return null;
            let best = [], bestScore = -1;
            all.forEach(c => {
                let mine = -1;
                c.names.forEach(n => {
                    const r = readName(q, n);
                    if (!r) return;
                    const rest = clauseKey(q.slice(r.used).join(' '));
                    if (!CLAUSE.test(rest)) return;
                    // exact names first, longer names before shorter ones, a clause number fully read
                    const score = (r.kind === 'exact' ? 1000 : 0) + r.used * 10;
                    if (score > mine) { mine = score; c._rest = rest; c._kind = r.kind; }
                });
                if (mine < 0) return;
                if (mine > bestScore) { best = [c]; bestScore = mine; } else if (mine === bestScore) best.push(c);
            });
            if (!best.length) return null;
            return { codes: best.map(c => c.code), clause: best[0]._kind === 'exact' ? best[0]._rest : '', exact: best[0]._kind === 'exact' };
        }
        return { read };
    }

    // ---- Word search (the Laws page, a law code's page, a clause page) ----
    // Letters as the word search compares them: lower case, accents off, æ as ae, þ and ð as
    // th, ƿ as w, ȝ as g, ⁊ as "and"; with spelling tolerance also the usual variations of
    // Old English (i, y, ie; e, æ, ea, eo; single and double letters; c and k; u and v).
    // There are two kinds of tolerance, kept apart on purpose:
    //  - 'user' (or true): what a reader gets by ticking "Spelling tolerance";
    //  - 'link': what is used to mark the form a dictionary entry's citation is for, when a
    //    clause is opened from the entry (law.html?find=). Liebermann gives the spelling as it
    //    stands, so this one is conservative: change it only for differences that are certain.
    // For now the two are the same; they may part as the reader's tolerance grows.
    const sfold = s => String(s || '').toLowerCase().replace(/⁊/g, ' and ').replace(/[æǣǽ]/g, 'ae').replace(/[þðꝥ]/g, 'th')
        .replace(/ƿ/g, 'w').replace(/ȝ/g, 'g').replace(/ß/g, 'ss').replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '');
    const LOOSEN = {
        // Liebermann prints v where the editions have u (ævre, æure)
        user: word => word.replace(/v/g, 'u').replace(/ie|y/g, 'i').replace(/ea|eo|io|ae/g, 'e').replace(/k/g, 'c').replace(/([b-df-hj-np-tv-z])\1+/g, '$1'),
        // (a word of three letters keeps its two vowels: beo is not be, heo not he, bie not bi; upp is still up)
        link: word => { const l = word.replace(/v/g, 'u').replace(/ie|y/g, 'i').replace(/ea|eo|io|ae/g, 'e').replace(/k/g, 'c').replace(/([b-df-hj-np-tv-z])\1+/g, '$1'); return l.replace(/\W/g, '').length <= 2 && word.replace(/\W/g, '').length > 2 ? word.replace(/v/g, 'u').replace(/y/g, 'i').replace(/k/g, 'c').replace(/([b-df-hj-np-tv-z])\1+/g, '$1') : l; }
    };
    const looseMode = loose => loose === 'link' ? 'link' : loose ? 'user' : '';
    const loosen = (word, loose = 'user') => LOOSEN[looseMode(loose) || 'user'](word);
    // a word may have Liebermann's square brackets inside it, round letters he supplied (b[a]st[ar]dis,
    // [cyric]frið, [mæ]r[þ]e): they are part of the word, and left out when it is compared
    // (and an accent or other mark written as a character of its own after its letter, i + ´ = í, is part of it)
    const WORD = /\[?[\p{L}\p{M}\p{N}⁊]+(?:\[[\p{L}\p{M}]{1,8}\]?[\p{L}\p{M}\p{N}⁊]*|\][\p{L}\p{M}\p{N}⁊]+)*(?:['’][\p{L}\p{M}]+)?/gu;
    const wordsCache = new Map();
    // A word folded: plain letters and digits need only lower case, which is most words.
    const PLAIN = /^[A-Za-z0-9]*$/;
    const foldWord = w => PLAIN.test(w) ? w.toLowerCase() : sfold(w).replace(/[^a-z0-9]/g, '');
    // A word of a text without loosening (see wordsOf). Its map, where each of its folded
    // letters came from, is worked out only when a match inside the word needs it.
    function Word(w, at) { this.w = w; this.f = foldWord(w); this.at = at; this.len = w.length; }
    Object.defineProperty(Word.prototype, 'map', { get() {
        const map = [];
        if (PLAIN.test(this.w)) for (let i = 0; i <= this.w.length; i++) map.push(i);
        else {
            for (let i = 0; i < this.w.length; i++) {
                const piece = foldWord(this.w[i]);
                for (let j = 0; j < piece.length; j++) map.push(i);
            }
            map.push(this.w.length);
        }
        Object.defineProperty(this, 'map', { value: map });
        return map;
    } });
    // A text's words, folded (and loosened), with where each stands in the text. Without
    // loosening, each word also keeps where each of its folded letters came from (map), so
    // that a match inside a word ("gyld" in "XIIgylde") can be marked by itself.
    function wordsOf(text, loose) {
        const mode = looseMode(loose);
        const key = (mode === 'link' ? 'K' : mode ? 'L' : 'S') + text;
        let r = wordsCache.get(key);
        if (!r) {
            r = [...String(text).matchAll(WORD)].map(m => mode
                ? { f: loosen(foldWord(m[0]), mode), at: m.index, len: m[0].length }
                : new Word(m[0], m.index));
            if (wordsCache.size > 60000) wordsCache.clear();
            wordsCache.set(key, r);
        }
        return r;
    }
    // "ceap*", "*bot", "\"on cyninges hand\"", plain words -> a list of terms, each a list of
    // word tests. whole: plain words must be whole words, and ceap* / *bot must begin / end a
    // word; otherwise ("parts of words") a word may be found anywhere inside a longer one
    // ("gyld" and "gyld*" both find the gylde of XIIgylde). A test gives the part of the
    // folded word that matches, [start, end], or null.
    function parseWords(text, loose, whole) {
        const terms = [];
        const norm = x => { let f = sfold(x).replace(/[^a-z0-9*]/g, ''); if (loose) f = loosen(f.replace(/\*/g, '\u0001'), loose).replace(/\u0001/g, '*'); return f; };
        const test = (raw, w) => {
            const t = norm(raw);
            if (!t.replace(/\*/g, '')) return null;
            const pre = t.endsWith('*'), suf = t.startsWith('*'), core = t.replace(/\*/g, '');
            if (!w) {
                return f => {
                    const i = suf && !pre ? f.lastIndexOf(core) : f.indexOf(core);
                    if (i < 0) return null;
                    // with a wildcard the rest of the word (after, or before) is part of the match
                    return [suf ? (pre ? 0 : 0) : i, pre ? f.length : i + core.length];
                };
            }
            if (pre && suf) return f => { const i = f.indexOf(core); return i < 0 ? null : [0, f.length]; };
            if (pre) return f => f.startsWith(core) ? [0, f.length] : null;
            if (suf) return f => f.endsWith(core) ? [0, f.length] : null;
            return f => f === core ? [0, f.length] : null;
        };
        // the same words without loosening, for the texts that are searched as they stand (Liebermann's German
        // notes: "beon*" loosened is "ben*", which must not mark "benutzt")
        if (loose) terms.strict = parseWords(text, false, whole);
        for (const m of String(text).matchAll(/"([^"]+)"|(\S+)/g)) {
            if (m[1]) {
                const seq = m[1].split(/\s+/).map(x => test(x, true)).filter(Boolean);
                if (seq.length) terms.push(seq);
            } else {
                const t = test(m[2], whole !== false);
                if (t) terms.push([t]);
            }
        }
        return terms;
    }
    // where each term matches in a text: [start, end] for each term found, null for one missing
    function findIn(text, terms, loose) {
        const ws = wordsOf(text, loose);
        const hits = [];
        for (const seq of terms) {
            let found = false;
            for (let i = 0; i + seq.length <= ws.length; i++) {
                const parts = seq.map((t, j) => t(ws[i + j].f));
                if (!parts.every(Boolean)) continue;
                found = true;
                const first = ws[i], last = ws[i + seq.length - 1];
                // a single word matched in part: just that part, where the word keeps its letters' places
                if (seq.length === 1 && first.map && (parts[0][0] > 0 || parts[0][1] < first.f.length)) {
                    hits.push([first.at + first.map[parts[0][0]], first.at + first.map[parts[0][1]]]);
                } else {
                    hits.push([first.at, last.at + last.len]);
                }
            }
            if (!found) hits.push(null);
        }
        return hits;
    }
    // Marks the words matching the terms in the text of an element (each text node on its
    // own): <mark class="find-hit">. Returns the marks, in order. unmark() takes them away.
    function unmark(root) {
        root.querySelectorAll('mark.find-hit').forEach(m => { const t = document.createTextNode(m.textContent); m.replaceWith(t); });
        root.normalize();
    }
    // Not looked in: the page's labels and lists of sources, manuscripts and notes' introductions
    // (else "liber*" would mark every "Liebermann")
    const NO_FIND = 'script, style, button, .no-find, .entry-header, .clause-section, .clause-compare__who, .clause-source, .lnotes__intro, .lnotes__where, .source-line';
    function mark(root, terms, looseFor) {
        unmark(root);
        const out = [];
        if (!terms.length) return out;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode: n => n.data.trim() && !n.parentElement.closest(NO_FIND) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        // A word may run across the end of one piece of text into the next, as where Liebermann prints the
        // letters he supplies for an abbreviation in italics (bearnu<i>m</i>, deadu<i>m</i>): such pieces are
        // searched as one. Only plain inline wrappers (italics, bold, spans) may lie between them, not a
        // footnote mark (⁊<sup>b</sup>) or a break.
        const INLINE = /^(I|EM|B|STRONG|U|SPAN)$/;
        const joined = (a, b) => {
            if (!/\p{L}$/u.test(a.data) || !/^\p{L}/u.test(b.data)) return false;
            const r = document.createRange();
            r.setStart(a, a.data.length); r.setEnd(b, 0);
            if (r.toString() !== '') return false;
            const els = r.cloneContents().querySelectorAll('*');
            for (const e of els) if (!INLINE.test(e.tagName) || e.matches('[class*="note"], [class*="ref"], .part-mark')) return false;
            for (let e = a.parentElement; e && !e.contains(b); e = e.parentElement) if (!INLINE.test(e.tagName) || e.matches('[class*="note"], [class*="ref"]')) return false;
            for (let e = b.parentElement; e && !e.contains(a); e = e.parentElement) if (!INLINE.test(e.tagName) || e.matches('[class*="note"], [class*="ref"]')) return false;
            return true;
        };
        const runs = [];
        nodes.forEach((n, k) => { if (k && joined(nodes[k - 1], n)) runs[runs.length - 1].push(n); else runs.push([n]); });
        const wrap = (n, pieces) => {   // pieces: [start, end, first?, word] within n
            const frag = document.createDocumentFragment();
            let at = 0;
            pieces.forEach(([a, b, first, word]) => {
                frag.appendChild(document.createTextNode(n.data.slice(at, a)));
                const m = document.createElement('mark');
                m.className = 'find-hit';
                m.textContent = n.data.slice(a, b);
                if (word) m.dataset.word = word;
                frag.appendChild(m);
                if (first) out.push(m);
                at = b;
            });
            frag.appendChild(document.createTextNode(n.data.slice(at)));
            n.replaceWith(frag);
        };
        runs.forEach(run => {
            const n = run[0];
            const holder = n.parentElement.closest('[lang], [data-lang]');
            const lang = holder ? (holder.getAttribute('data-lang') || holder.getAttribute('lang')) : '';
            const loose = looseFor ? looseFor(lang, holder) : false;
            if (loose === null) return;   // not looked for in this language
            const text = run.map(x => x.data).join('');
            const ranges = findIn(text, !loose && terms.strict ? terms.strict : terms, loose).filter(Boolean).sort((a, b) => a[0] - b[0]);
            if (!ranges.length) return;
            // the hits, cut at the edges of the pieces of text
            const per = run.map(() => []);
            let at = 0;
            ranges.forEach(([a, b]) => {
                if (a < at) return;
                at = b;
                let off = 0, first = true;
                run.forEach((x, k) => {
                    const s = Math.max(a, off), e = Math.min(b, off + x.data.length);
                    if (s < e) { per[k].push([s - off, e - off, first, run.length > 1 ? text.slice(a, b) : '']); first = false; }
                    off += x.data.length;
                });
            });
            run.forEach((x, k) => { if (per[k].length) wrap(x, per[k]); });
        });
        return out;
    }
    // The small "i" beside "Spelling tolerance": its title shows the list on mouseover; a click
    // (or a tap, on a phone) shows or hides it under the box.
    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('.info-tip[data-info]');
        if (!b) return;
        const box = document.getElementById(b.dataset.info);
        if (!box) return;
        box.hidden = !box.hidden;
        b.setAttribute('aria-expanded', String(!box.hidden));
    });
    const words = { sfold, loosen, wordsOf, parseWords, findIn, mark, unmark };

    const api = { build, loose, clauseKey, clauseKeys, clauseMatches, words };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.LawSearch = api;
})(typeof window !== 'undefined' ? window : this);
