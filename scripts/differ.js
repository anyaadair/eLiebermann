// "Translations differ": clauses whose translations disagree in sense (data/translation-differences.json).
// A red "!" that opens to say how they differ and who holds which reading: a badge on the clause page,
// a small mark beside the clause in the law-code list (the summary), the full text and the Laws search.
// Loaded with the Wulfstan badges (scripts/wulfstan.js calls Differ.load).
(function () {
    'use strict';
    let loading = null;
    let data = { clauses: {} };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    // the notes may italicise words (<i>…</i>): escaped, then only the italics let through
    const rich = s => esc(s).replace(/&lt;(\/?)i&gt;/g, '<$1i>');
    const plain = s => String(s || '').replace(/<\/?i>/g, '');

    function load(root) {
        if (!loading) loading = fetch((root || '') + 'data/translation-differences.json')
            .then(r => r.ok ? r.json() : null).catch(() => null)
            .then(d => { if (d && d.clauses) data = d; return data; });
        return loading;
    }
    const note = id => data.clauses[id] || null;
    const has = id => !!note(id);
    const LABEL = 'Translations differ';
    // On the clause page: the badge, open to read
    function badge(id) {
        const n = note(id);
        if (!n) return '';
        return `<details class="differ-badge" id="translations-differ"><summary><span class="differ-mark" aria-hidden="true">!</span> ${LABEL}</summary>` +
            `<div class="differ-badge__body"><p>${rich(n.text)}</p><p class="differ-src">Liebermann’s reading is taken from his German. The comparison was made for eLiebermann in 2026 with Claude, a large language model made by Anthropic, from every translation of the clause, and checked by the editor in samples.</p></div></details>`;
    }
    // In a list of clauses: the "!" alone; it opens the note in place (and says it on hover)
    function mark(id) {
        const n = note(id);
        if (!n) return '';
        return `<details class="differ-mini"><summary title="${esc(LABEL + ': ' + plain(n.text))}" aria-label="${LABEL}"><span class="differ-mark">!</span></summary>` +
            `<div class="differ-mini__body"><strong>${LABEL}.</strong> ${rich(n.text)}</div></details>`;
    }
    window.Differ = { load, has, badge, mark, LABEL };
})();
