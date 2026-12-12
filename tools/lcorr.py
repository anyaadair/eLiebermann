"""The "L. corr." tag for Liebermann's Berichtigungen, for the Python builders
(mirrors ELieb.lcorrTag and berichtigungenScan in scripts/eliebermann.js)."""
import html, re

BER_YEAR = {'I': '1903', 'II': '1906–12', 'III': '1916'}

def ber_scan(vol, page):
    """The scan of the page of the Berichtigungen (mirrors berichtigungenScan in scripts/eliebermann.js).
    Vol. III's scan on archive.org is addressed by leaf: n361 = the spread showing pp. 352–353."""
    if vol == 'III' and page.isdigit():
        p = int(page)
        return f'https://archive.org/details/diegesetzederang03liebuoft/page/n{p - p % 2 + 9}/mode/2up'
    if vol in ('I', 'II'):
        return f'https://archive.org/details/diegesetzederang0{len(vol)}liebuoft/page/{page}/mode/2up'
    return ''

def lcorr_tag(kind, source, old, now):
    """The "L. corr." tag and its note (mirrors ELieb.lcorrTag in scripts/eliebermann.js)."""
    vol, _, page = source.partition(' ')
    see = f'See his <i>Berichtigungen</i>, <cite>Gesetze</cite> {vol} ({BER_YEAR.get(vol, "")}), p. {html.escape(page)}.'
    # in the quote, leave out the joining punctuation round an addition ('; ', ' — ')
    q = lambda t: '“' + html.escape(re.sub(r'^[\s;,:—–-]+|[\s;,:—–]+$', '', t)) + '”'
    if kind == 'add':
        head, body = 'Added by Liebermann', f'Liebermann added {q(now)}. {see}'
    elif kind == 'addmark':
        head, body = 'Added by Liebermann', f'The first printing left out the footnote mark {html.escape(now)} here; Liebermann added it. {see}'
    elif kind == 'delmark':
        head, body = 'Deleted by Liebermann', f'The first printing had a footnote mark {html.escape(old)} here; Liebermann struck it out. {see}'
    elif kind == 'del':
        head, body = 'Deleted by Liebermann', f'The first printing had {q(old)} here; Liebermann struck it out. {see}'
    else:
        head, body = 'Corrected by Liebermann', (f'The first printing had {q(old)}. ' if old else '') + f'Liebermann corrected it to {q(now)}. {see}'
    url = ber_scan(vol, page)
    link = f'<span class="lcorr-pop__link"><a href="{html.escape(url)}" target="_blank" rel="noopener">See the correction in the scan ↗</a></span>' if url else ''
    label = html.escape(head + ': ' + re.sub(r'<[^>]+>', '', body), quote=True)
    return (f'<span class="lcorr" tabindex="0" role="button" aria-label="{label}">L. corr.'
            f'<span class="lcorr-pop" role="tooltip"><span class="lcorr-pop__head">{head}</span>{body}{link}</span></span>')
