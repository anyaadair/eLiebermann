/*
 * Liebermann's "Gesetze" is a book title, so it is set in italics wherever the site names it in
 * running text that a script or a page writes as plain words: "Gesetze I, p. 3", "Gesetze III",
 * "Liebermann’s Gesetze" (the badge "Not in Liebermann’s Gesetze"). Runs once on the page and then on
 * everything the page's scripts add later. Words already in italics, and form fields, are left alone.
 * Loaded on every page by _layouts/default.html.
 */
(function () {
    'use strict';
    const RE = /\bGesetze(?=\s+(?:I{1,3}|[123])\b)|(?<=Liebermann[’']s\s)Gesetze\b/g;
    const SKIP = /^(I|EM|CITE|SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|TITLE|CODE|PRE)$/;
    function skipped(node) {
        for (let n = node.parentNode; n && n.nodeType === 1; n = n.parentNode) {
            if (SKIP.test(n.nodeName) || n.isContentEditable) return true;
            const st = n.getAttribute('style') || '';
            if (/font-style:\s*italic/.test(st)) return true;
        }
        return false;
    }
    function fix(root) {
        if (!root || (root.nodeType !== 1 && root.nodeType !== 3)) return;
        const texts = [];
        if (root.nodeType === 3) texts.push(root);
        else {
            const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let t; (t = w.nextNode());) if (t.nodeValue.indexOf('Gesetze') !== -1) texts.push(t);
        }
        texts.forEach(t => {
            const s = t.nodeValue;
            RE.lastIndex = 0;
            if (!RE.test(s) || skipped(t)) return;
            RE.lastIndex = 0;
            const frag = document.createDocumentFragment();
            let last = 0, m;
            while ((m = RE.exec(s))) {
                frag.appendChild(document.createTextNode(s.slice(last, m.index)));
                const i = document.createElement('i');
                i.textContent = m[0];
                frag.appendChild(i);
                last = m.index + m[0].length;
            }
            frag.appendChild(document.createTextNode(s.slice(last)));
            t.parentNode.replaceChild(frag, t);
        });
    }
    function start() {
        fix(document.body);
        new MutationObserver(list => list.forEach(r => {
            if (r.type === 'characterData') fix(r.target);
            else r.addedNodes.forEach(fix);
        })).observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
