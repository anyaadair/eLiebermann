/*
 * The search panel on the left of the law code and clause pages (the Laws page has its
 * own, larger one): bubbles, suggestion lists, matches in context, and the highlighting
 * of the kind of search in use. Needs scripts/eliebermann.js and scripts/law-search.js.
 *
 *   LawPanel.pills(el, [[key, label]], isOn(key), onClick(key))
 *   LawPanel.suggestBox(input, listEl, typed => [{ value, html }], pick(value))
 *   LawPanel.kwic(text, [[start, end]], lang)        -> HTML, the matches marked
 *   LawPanel.watch(panel, used)                      highlights the section in use
 *   LawPanel.fields(textEntry, where)                -> [[label, text, lang]] from data/laws-text
 *   LawPanel.loadTexts(prefix)                       -> one law code's texts (data/laws-text/<prefix>.json)
 */
(function () {
    'use strict';
    const esc = s => ELieb.escapeXml(s);

    function pills(el, items, isOn, onClick) {
        el.innerHTML = items.map(([k, label, title]) => `<button type="button" class="kind-pill" data-k="${esc(k)}" aria-pressed="${isOn(k)}"${title ? ` title="${esc(title)}"` : ''}>${esc(label)}</button>`).join('');
        el.onclick = e => { const b = e.target.closest('[data-k]'); if (b) onClick(b.dataset.k); };
    }

    function suggestBox(input, list, items, pick) {
        let shown = [], active = -1;
        const close = () => { list.hidden = true; active = -1; };
        const draw = () => {
            shown = items(input.value.trim());
            if (!shown.length) { close(); return; }
            list.innerHTML = shown.map((x, i) => `<li role="option" aria-selected="${i === active}"><a href="#" data-i="${i}">${x.html}</a></li>`).join('');
            list.hidden = false;
        };
        input.addEventListener('input', () => { active = -1; draw(); });
        input.addEventListener('focus', draw);
        input.addEventListener('blur', () => setTimeout(close, 150));
        input.addEventListener('keydown', e => {
            if (list.hidden) { if (e.key === 'Enter' && shown.length) { e.preventDefault(); pick(shown[0].value); } return; }
            if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % shown.length; draw(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); active = active <= 0 ? shown.length - 1 : active - 1; draw(); }
            else if (e.key === 'Escape') close();
            else if (e.key === 'Enter') { e.preventDefault(); pick(shown[Math.max(0, active)].value); close(); }
        });
        list.addEventListener('mousedown', e => e.preventDefault());
        list.addEventListener('click', e => { const a = e.target.closest('[data-i]'); if (a) { e.preventDefault(); pick(shown[+a.dataset.i].value); close(); } });
        return { refresh: draw };
    }

    // The matching words in context: about a dozen words either side of the first match.
    function kwic(text, ranges, lang) {
        const first = ranges.reduce((a, b) => (b[0] < a[0] ? b : a));
        let s = Math.max(0, first[0] - 90), e = Math.min(text.length, first[1] + 110);
        if (s > 0) s = text.indexOf(' ', s) + 1 || s;
        if (e < text.length) e = text.lastIndexOf(' ', e) > first[1] ? text.lastIndexOf(' ', e) : e;
        const inside = ranges.filter(r => r[0] >= s && r[1] <= e).sort((a, b) => a[0] - b[0]);
        let out = '', at = s;
        inside.forEach(([a, b]) => { if (a < at) return; out += esc(text.slice(at, a)) + '<mark>' + esc(text.slice(a, b)) + '</mark>'; at = b; });
        out += esc(text.slice(at, e));
        const l = lang && !/^(en|de|notes)$/.test(lang) ? ELieb.langAttr(lang) : '';
        return `${s > 0 ? '… ' : ''}<span${l}>${out}</span>${e < text.length ? ' …' : ''}`;
    }

    // The section of the panel in use (something typed in it, or the cursor in it) stands out;
    // the sections that apply to every search too; the other kinds of search fade a little.
    function watch(panel, used) {
        let focused = '';
        const mark = () => {
            const u = used();
            const on = m => u[m] || focused === m;
            const any = Object.keys(u).some(on);
            panel.querySelectorAll('.panel-sec--method').forEach(el => {
                el.classList.toggle('is-active', on(el.dataset.method));
                el.classList.toggle('is-idle', any && !on(el.dataset.method));
            });
            panel.querySelectorAll('.panel-sec--shared').forEach(el => el.classList.toggle('is-shared', any));
        };
        panel.querySelectorAll('.panel-sec--method').forEach(el => {
            el.addEventListener('focusin', () => { focused = el.dataset.method; mark(); });
            el.addEventListener('focusout', () => setTimeout(() => { if (!el.contains(document.activeElement) && focused === el.dataset.method) { focused = ''; mark(); } }, 0));
        });
        return mark;
    }

    const TRANSLATORS = { robertson: 'Robertson', whitelock: 'Whitelock', attenborough: 'Attenborough', rabin: 'Rabin',
        'jurasinski-and-oliver': 'Jurasinski and Oliver', oliver: 'Oliver', kennedy: 'Kennedy', gobbitt: 'Gobbitt',
        wormald: 'Wormald', adair: 'Adair', claude: 'English of Liebermann’s German', unattributed: 'Translator not recorded' };
    const WHERE = [['orig', 'Original texts'], ['en', 'English translations'], ['de', 'Liebermann’s German'], ['notes', 'Notes']];
    function fields(t, where) {
        const out = [];
        if (!t) return out;
        if (where.has('orig')) t.t.forEach(([lang, label, text]) => out.push([label, text, lang]));
        if (where.has('en')) t.e.forEach(([src, text]) => out.push([(TRANSLATORS[src] || src) + ' (English)', text, 'en']));
        if (where.has('de') && t.g) out.push(['Liebermann (German)', t.g, 'de']);
        if (where.has('notes') && t.n) out.push(['Notes', t.n, 'notes']);
        return out;
    }

    let textsLoading = null, dictLoading = null;
    const root = () => window.SITE_ROOT || '';
    // one law code's texts and notes, by the start of its clause ids (tools/build-laws-index.js)
    const loadTexts = prefix => textsLoading || (textsLoading = fetch(root() + 'data/laws-text/' + encodeURIComponent(prefix) + '.json').then(r => r.ok ? r.json() : {}).catch(() => ({})));
    const loadDict = () => dictLoading || (dictLoading = fetch(root() + 'data/dict-citations.json').then(r => r.ok ? r.json() : {}).catch(() => ({})));

    // "Go to a clause": the clause a typed number means. The number is read part by part, so that
    // 4 is clause 4 (not 45 or 14), 45 is 45, and 45.1, "45,1" and "45 1" are all 45.1; while a number
    // is being typed, a clause that begins with it as a whole part comes first (45 → 45.1, 45a),
    // then any clause beginning with it, so that 4.5 is never taken for 45.
    const clauseKey = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[\s,;:]+/g, '.').replace(/\.+/g, '.').replace(/^\.|\.$/g, '');
    // A clause label that stands for several clauses: a range ("I 13—17.3": all from I 13 to I 17.3),
    // a list ("I 12a; b" = I 12a and I 12b; "3, 3.1, 3.2"), or both. Each number is split into a
    // part ("I", "II", "Rb I", "El") and a key for ordering: [[13], [17, 'a'] …], Prol before 1.
    const numKey = n => n === 'prol' ? [[-1, '']] : n.split('.').filter(Boolean).map(x => { const m = x.match(/^(\d+)([a-z]*)$/); return m ? [+m[1], m[2]] : [Infinity, x]; });
    const cmp = (a, b) => {
        for (let i = 0; i < Math.max(a.length, b.length); i++) {
            if (!a[i]) return -1; if (!b[i]) return 1;
            if (a[i][0] !== b[i][0]) return a[i][0] < b[i][0] ? -1 : 1;
            if (a[i][1] !== b[i][1]) return a[i][1] < b[i][1] ? -1 : 1;
        }
        return 0;
    };
    // "I 5.2d" -> { part: 'i', key }; a bare letter ("b") or number ("17.3") takes the part (and number) before it
    function parseNum(raw, prev) {
        const t = clauseKey(raw).replace(/^prol\b\.?/, 'prol');
        const m = t.match(/^((?:[a-z]+\.)*?)(prol|\d[\d.a-z]*)$/);
        if (m) return { part: m[1] ? m[1].replace(/\.$/, '') : (prev ? prev.part : ''), key: numKey(m[2]) };
        if (prev && /^[a-z]$/.test(t)) { const key = prev.key.map(x => x.slice()); key[key.length - 1][1] = t; return { part: prev.part, key }; }
        return null;
    }
    const parsed = new Map();
    function spans(label) {
        if (parsed.has(label)) return parsed.get(label);
        const out = []; let prev = null;
        String(label || '').split(/\s*;\s*|,\s+|\.\s+(?=\d)/).forEach(item => {
            const [a, b] = item.split(/\s*[—–]\s*|(?<=\d[a-z]?)-(?=\d)/);
            const from = parseNum(a, prev); if (!from) return;
            const to = b ? parseNum(b, from) : from;
            if (!to) return;
            out.push({ part: from.part, from: from.key, to: to.key }); prev = to;
        });
        parsed.set(label, out);
        return out;
    }
    const covers = (c, want) => want && spans(c.clause || '').some(s => s.part === want.part && cmp(s.from, want.key) <= 0 && cmp(want.key, s.to) <= 0);
    function findClause(list, typed) {
        const t = clauseKey(typed);
        if (!t) return null;
        const k = c => clauseKey(c.clause || c.citation);
        const want = parseNum(typed, null);
        return list.find(c => k(c) === t)
            || list.find(c => covers(c, want))
            || list.find(c => k(c).startsWith(t) && /^[.a-z]/.test(k(c).slice(t.length)))
            || list.find(c => k(c).startsWith(t))
            || list.find(c => k(c).replace(/\./g, '') === t.replace(/\./g, ''));
    }

    // Bring an element to the middle of the window, but never so far down that the end of the
    // page comes into view: the side panel is "sticky" only while its column reaches the bottom
    // of the window, and would otherwise be pushed up, away from the reader's cursor. The reader
    // can still scroll to the end of the page.
    function scrollToMiddle(el, smooth) {
        if (!el) return;
        if (window.ELiebScroll) return window.ELiebScroll.toMiddle(el, smooth);
        const r = el.getBoundingClientRect();
        let y = window.scrollY + r.top + r.height / 2 - window.innerHeight / 2;
        const layout = el.closest('.laws-layout');
        if (layout) y = Math.min(y, window.scrollY + layout.getBoundingClientRect().bottom - window.innerHeight);
        window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
    }

    // ---- The three ways of reading a law code (Anya, Dec 2026) ----
    // A switch at the top of the code page, the full text and the clause page:
    //   Introduction and summary  lawcode.html?code=Ine   the code's introduction, dates and sources; one text and translation for each clause
    //   Full text  law.html?code=Ine            every text and translation of every clause
    //   Clause     law.html?id=Ine_23-2         one clause, with its keywords, dictionary entries, manuscripts
    // Each tab carries the reader's place (#Ine_23-2), so the other views open at the same clause.
    // A text of one clause (Nor Grið, Æwb) has no Full text: its clause page is the whole of it.
    //   LawPanel.viewSwitch({ root, code, active: 'summary'|'full'|'clause', clause: { id, citation } | null, single })
    //   LawPanel.setSwitchClause(nav, { id, citation })   the place, as the reader scrolls
    const viewUrl = (root, view, code, id) => view === 'summary' ? root + 'lawcode.html?code=' + encodeURIComponent(code) + (id ? '#' + encodeURIComponent(id) : '')
        : view === 'full' ? root + 'law.html?code=' + encodeURIComponent(code) + (id ? '#' + encodeURIComponent(id) : '')
        : root + 'law.html?id=' + encodeURIComponent(id);
    // the third tab always says what a clause page holds (Anya, Dec 2026)
    const CLAUSE_HINT = 'The full information on one clause: every text and translation, notes, cross-references, keywords, dictionary entries, manuscripts, Liebermann’s page scan and how to cite it';
    const VIEWS = [
        ['summary', 'Introduction and summary', 'Editor’s introduction, proposed dates, MS witnesses, editions list, and a single text of the code with facing translation'],
        ['full', 'Full text of code', 'Every available text and translation of all the clauses, set out as a complete code'],
        ['clause', 'Clause', CLAUSE_HINT]
    ];
    function viewSwitch(o) {
        const nav = document.createElement('nav');
        nav.className = 'view-switch';
        nav.setAttribute('aria-label', 'Ways of reading ' + o.code);
        nav.dataset.root = o.root; nav.dataset.code = o.code; nav.dataset.active = o.active;
        nav.innerHTML = VIEWS.filter(([k]) => !(o.single && k === 'full')).map(([k, name, hint]) =>
            `<a class="view-switch__tab" data-view="${k}"${k === o.active ? ' aria-current="page"' : ''} title="${esc(hint)}">`
            + `<span class="view-switch__name">${esc(name)}</span><span class="view-switch__hint">${esc(hint)}</span></a>`).join('');
        setSwitchClause(nav, o.clause || null);
        // Once the switch has scrolled up out of sight, a small copy of it (names only) is shown at the top of
        // the window. The switch itself never changes its size or place, and the copy is laid over the page
        // (position: fixed), so showing it moves nothing: no browser can be set scrolling to and fro by it.
        const mini = nav.cloneNode(true);
        mini.className = 'view-switch view-switch--mini';
        mini.hidden = true;
        mini.setAttribute('aria-hidden', 'true');
        mini.querySelectorAll('a').forEach(a => a.setAttribute('tabindex', '-1'));
        // and, at its end, a way back to the top of the page (the code's introduction, the clause's title)
        const up = document.createElement('button');
        up.type = 'button';
        up.className = 'view-switch__top';
        up.title = 'Back to the top of the page';
        up.setAttribute('aria-label', 'Back to the top of the page');
        up.innerHTML = '<span aria-hidden="true">↑</span><span class="view-switch__top-word"> Top</span>';
        up.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
        mini.appendChild(up);
        nav._mini = mini;
        requestAnimationFrame(() => {
            if (!nav.parentNode || !('IntersectionObserver' in window)) return;
            document.body.appendChild(mini);
            const place = () => { const r = nav.getBoundingClientRect(); mini.style.left = r.left + 'px'; mini.style.width = r.width + 'px'; };
            const top = () => (window.ELiebScroll ? ELiebScroll.headHeight() : 0);
            const watch = () => new IntersectionObserver(([e]) => {
                const gone = !e.isIntersecting && e.boundingClientRect.bottom < top() + 2;
                if (gone) place();
                mini.style.top = top() + 'px';
                mini.hidden = !gone;
            }, { rootMargin: `-${Math.round(top())}px 0px 0px 0px` });
            let io = watch(); io.observe(nav);
            window.addEventListener('resize', () => { io.disconnect(); io = watch(); io.observe(nav); place(); });
        });
        return nav;
    }
    function setSwitchClause(nav, c) {
        if (!nav) return;
        if (nav._mini) setSwitchClause(nav._mini, c);
        const { root, code, active } = nav.dataset;
        nav.querySelectorAll('.view-switch__tab').forEach(a => {
            const k = a.dataset.view;
            if (k === 'clause') {
                // Only the name changes ("Clause", "Ine 23.2"), on one line, and never the description: the switch
                // must keep its height, or the page jumps as the reader scrolls past the first clause (Anya, Dec 2026)
                a.querySelector('.view-switch__name').innerHTML = c ? esc(c.citation) : 'Clause<span class="view-switch__choose"> · choose one below</span>';
                a.querySelector('.view-switch__hint').textContent = CLAUSE_HINT;
                if (c && active !== 'clause') { a.href = viewUrl(root, k, code, c.id); a.removeAttribute('aria-disabled'); }
                else if (!c) { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); }
                else a.href = viewUrl(root, k, code, c.id);
            } else a.href = viewUrl(root, k, code, c && c.id);
        });
    }
    // The clause the reader is at: the last of the elements (in page order) whose top has passed a line
    // half way down the window. Calls back when it changes.
    function followClause(getEls, onChange) {
        let last = null, queued = false;
        const check = () => {
            queued = false;
            const line = window.innerHeight / 2;
            let at = null;
            for (const el of getEls()) { if (el.getBoundingClientRect().top <= line) at = el; else break; }
            const id = at ? at.dataset.clauseId || at.id : null;
            if (id !== last) { last = id; onChange(id); }
        };
        window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(check); } }, { passive: true });
        return check;
    }

    window.LawPanel = { pills, suggestBox, kwic, watch, fields, WHERE, loadTexts, loadDict, findClause, scrollToMiddle, viewSwitch, setSwitchClause, viewUrl, followClause };
})();
