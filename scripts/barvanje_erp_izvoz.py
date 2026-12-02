"""ERP izvoz: UP izdelki brez zapisa barvanja v kosovnici + dokazi iz naročil/prevzemov kooperacije.
Uporaba: py scripts/barvanje_erp_izvoz.py data artifacts/Barvanje_ERP_posodobitev.xlsx"""
import openpyxl, sys, collections, re, unicodedata, datetime
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
sys.stdout.reconfigure(encoding='utf-8')
DATA, OUT = sys.argv[1], sys.argv[2]

def rows(f):
    wb = openpyxl.load_workbook(f'{DATA}/{f}', read_only=True)
    return [tuple(r) for r in wb.active.iter_rows(values_only=True)]

# --- kosovnice ---
kr = rows('Kosovnice.xlsx'); h = {x: i for i, x in enumerate(kr[0])}
trees = collections.defaultdict(list)
for r in kr[1:]: trees[r[h['Izdelek']]].append(r)
roots = {t[0][h['Proiz.šifra']]: k for k, t in trees.items() if t and t[0][h['Nivo']] == 1}
names = {r[h['Proiz.šifra']]: r[h['Naziv']] for r in kr[1:] if r[h['Proiz.šifra']]}
SIF, NIV, NAZ, KOL = h['Proiz.šifra'], h['Nivo'], h['Naziv'], h['Količina']

def children_map():
    """ident -> lista neposrednih otrok (prva pojavitev)"""
    out = {}
    for t in trees.values():
        for i, r in enumerate(t):
            s = r[SIF]
            if not s or s in out: continue
            ch = []
            for q in t[i+1:]:
                if q[NIV] <= r[NIV]: break
                if q[NIV] == r[NIV] + 1: ch.append(q[SIF])
            out[s] = ch
    return out
CH = children_map()
jeOvoj = lambda s: s and s.startswith('097') and len(CH.get(s, [])) == 1 and re.search('barvan', names.get(s) or '', re.I)

def deli(s):
    """vse pojavitve v kosovnici: (ident, pot)"""
    st, out = [], []
    for r in trees[roots[s]]:
        st = st[:r[NIV]-1] + [r[SIF]]
        if r[NIV] > 1: out.append((r[SIF], ' / '.join(st[1:])))
    return out
ids = lambda s: collections.Counter(x for x, _ in deli(s))

# --- identi (status) ---
ir = rows('Identi.xlsx'); ih = {x: i for i, x in enumerate(ir[0])}
status = {r[ih['Proizvodna šifra']]: r[ih['Status']] for r in ir[1:]}

BARVA = re.compile(r'\bUP\s?\d?\b|\bRAL\s?\d{4}\b|\bDB[\s-]?\d{3}\b', re.I)
barva = lambda n: (lambda m: re.sub(r'[\s-]', '', m.group(0)).upper() if m else '')(BARVA.search(n or ''))
osnova_naziv = lambda n: re.sub(r'\s+', ' ', BARVA.sub('', n or '')).strip(' -+')

# --- naročila barvanja (ELSTAB + vsak opis z barvanjem) ---
nr = rows('Narocila_dobavitelju_avtomatski.xlsx'); nh = {x: i for i, x in enumerate(nr[0])}
PAINT = re.compile(r'barv|\bRAL\b|grey|gray|grafit|\bUP[12]\b|DB ?703|helios|globoki mat', re.I)
nar = []
for r in nr[1:]:
    opis = ' '.join(str(r[nh[c]] or '') for c in ['Naziv identa', 'Dodatni naziv', 'Kratek opis', 'Opomba postavke'])
    if r[nh['Dobavitelj']] == 1465 or (str(r[nh['PROIZVODNA ŠIFRA']] or '').startswith('123') and PAINT.search(opis)):
        nar.append(dict(vir='Naročilo dobavitelju', dobavitelj=r[nh['Naziv']], datum=r[nh['Datum']], st=r[nh['ŠTEVILKA']],
                        sifra=r[nh['PROIZVODNA ŠIFRA']], naziv=r[nh['Naziv identa']], opis=(r[nh['Kratek opis']] or r[nh['Dodatni naziv']] or ''), kol=r[nh['KOLIČINA']]))
pr = rows('Prevzem_kooperacija.xlsx'); ph = {x: i for i, x in enumerate(pr[0])}
for r in pr[1:]:
    r = r + (None,) * 60
    if 'ELSTAB' in str(r[14] or '').upper():
        nar.append(dict(vir='Prevzem kooperacije', dobavitelj=r[14], datum=r[3], st=r[2], sifra=r[26], naziv=r[28], opis=(r[29] or r[31] or ''), kol=r[35]))
print('vrstic barvanja', len(nar))

# --- UP končni izdelki ---
up = sorted(s for s in roots if s and s[:3] in ('100', '110') and barva(names.get(s)))
byBase = collections.defaultdict(list)
for s in roots:
    if s and s[:3] in ('100', '110') and not barva(names[s]): byBase[(s.split('.')[0], osnova_naziv(names[s]).lower())].append(s)

# dokaz z identom: ident -> [naročila]
poIdentu = collections.defaultdict(list)
for n in nar:
    if n['sifra'] and not str(n['sifra']).startswith('123'): poIdentu[n['sifra']].append(n)

# prosto besedilo -> predlogi po nazivih kosov
def norm(t):
    t = unicodedata.normalize('NFKD', str(t or '').lower()); t = ''.join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r'([a-z])[\s-]+(\d)', r'\1\2', t)       # "htb 5", "oc-b-05" -> "htb5", "b05"
    return set(re.findall(r'[a-z0-9]+', t))
STOP = norm('barvanje barvati barva ral 9005 9004 9006 grey gray grafit grafir db 703 29 80077 ness s2305l fe f e helios 41 7 4 globoki mat poli inver up1 up2 up komplet kosov kos vse povrsine stranice za in z s 500 c temperaturno obstojno')
SYN = {'stikalna': 'upravljalna', 'sprednja': 'prednja', 'spredna': 'prednja', 'kondenza': 'kondenzata'}
def sig(t): return {SYN.get(x, x) for x in norm(t)} - STOP
def prva(t):
    for x in re.findall(r'[a-z]+', ''.join(c for c in unicodedata.normalize('NFKD', str(t or '').lower()) if not unicodedata.combining(c))):
        x = SYN.get(x, x)
        if len(x) > 3 and x not in STOP and x not in ('unikat',): return x

def ovoji(s): return sorted({x for x, _ in deli(s) if jeOvoj(x)})

pregled, kandidati, prosto = [], [], []
dele_po_izdelku = {}
for s in up:
    n = names[s]; vrstic = len(trees[roots[s]]) - 1
    dvojcki = [x for x in byBase[(s.split('.')[0], osnova_naziv(n).lower())]]
    ov = ovoji(s)
    enaka = ''
    if dvojcki:
        A = ids(dvojcki[0]); B = ids(s)
        enaka = 'DA' if A == B else 'NE'
    podstavek = bool(re.match(r'(unikat\s*-\s*)?podstavek', n, re.I))
    nivo2 = [r[SIF] for r in trees[roots[s]] if r[NIV] == 2]
    vsebuje = nivo2 if len(nivo2) == 1 and nivo2[0] and nivo2[0][:3] in ('100', '110') else []
    cel_nar = [x for x in poIdentu.get(s, [])]
    d = deli(s); dele_po_izdelku[s] = d
    zdokazom = {}
    for x, pot in d:
        if x[:3] in ('096', '097', '098') and not jeOvoj(x) and x in poIdentu: zdokazom.setdefault(x, pot)
    if ov:
        ukrep = 'Urejeno - barvanje je v kosovnici'
    elif vsebuje:
        ukrep = f'Urejeno - barvan cel izdelek (vsebuje {vsebuje[0]})'
    elif vrstic < 10:
        ukrep = 'Kosovnica nepopolna - dopolni celotno kosovnico'
    elif podstavek:
        ukrep = 'Ni potrebno - podstavek se barva cel (aplikacija upošteva)'
    else:
        ukrep = 'Dodaj ovoje 097 "- barvanje" za barvane kose'
    vsebina = ', '.join(sorted({str(r[NAZ])[:25] for r in trees[roots[s]] if r[NIV] == 2}))[:120] if vrstic < 10 else ''
    pregled.append([s, n, status.get(s), barva(n), vrstic, ', '.join(dvojcki[:3]), enaka, len(ov), 'DA' if podstavek else 'NE',
                    len(cel_nar), max((x['datum'] for x in cel_nar if x['datum']), default=None), len(zdokazom), ukrep, vsebina])
    if not ov and not podstavek and vrstic >= 10:
        for x, pot in zdokazom.items():
            nn = poIdentu[x]
            kandidati.append([s, n, barva(n), x, names.get(x), pot, 'Naročilo / prevzem z identom', 'visoka', len(nn), max((y['datum'] for y in nn if y['datum']), default=None), '; '.join(sorted({str(y['opis'])[:60] for y in nn if y['opis']}))[:200]])

# prosto besedilo (123-10001 ali brez identa)
odprti = [s for s in up if not ovoji(s) and not re.match(r'(unikat\s*-\s*)?podstavek', names[s], re.I) and len(trees[roots[s]]) > 10]
deli_vseh = collections.defaultdict(set)
for s in odprti:
    for x, pot in dele_po_izdelku[s]:
        if x and x[:3] in ('096', '097') and not jeOvoj(x): deli_vseh[x].add(s)
sig_del = {x: sig(names.get(x)) for x in deli_vseh}
for n_ in nar:
    if n_['sifra'] and not str(n_['sifra']).startswith('123'): continue
    tekst = f"{n_['naziv'] or ''} {n_['opis']}".strip(' -')
    q = sig(tekst); samost = prva(re.sub(r'^\d{3}-\S+\s*', '', tekst))
    druzina = {t for t in q if re.search(r'\d', t) or t in ('htb', 'ocb', 'pvb', 'fd', 'sch', 'oca', 'pv', 'fbm', 'fbs', 'tl', 'tp')}
    zad = []
    if q and druzina:
        for x, sx in sig_del.items():
            hit = q & sx
            if not (hit & druzina) or samost not in sx: continue
            sc = len(hit) / len(q)
            if sc >= 0.75: zad.append((sc, x))
    zad.sort(reverse=True)
    prosto.append([n_['datum'], n_['dobavitelj'], n_['st'], n_['sifra'], tekst[:150], n_['kol'],
                   '; '.join(f'{x} {names.get(x)} ({sc:.0%})' for sc, x in zad[:3]) or ('brez oznake družine - ni mogoče povezati' if not druzina else 'ni ujemanja')])
    for sc, x in zad[:3]:
        for s in sorted(deli_vseh[x]):
            kandidati.append([s, names[s], barva(names[s]), x, names.get(x), next(p for y, p in dele_po_izdelku[s] if y == x), 'Prosto besedilo naročila', 'nizka - preveri', 1, n_['datum'], tekst[:200]])

# povzetek po kosih (en ovoj na kos in barvo)
po_kosu = collections.defaultdict(lambda: {'barve': set(), 'izdelki': set(), 'vir': set()})
for k in kandidati:
    e = po_kosu[(k[3], k[2])]; e['izdelki'].add(k[0]); e['vir'].add(k[7])
kosi = [[x, names.get(x), b, 'visoka' if 'visoka' in e['vir'] else 'nizka - preveri', len(e['izdelki']), ', '.join(sorted(e['izdelki']))] for (x, b), e in sorted(po_kosu.items())]

# obstoječi ovoji (vzorec)
obst = []
for x in sorted({y for s in roots for y in [s] if y} | set()):
    pass
vsi_ovoji = sorted({r[SIF] for r in kr[1:] if jeOvoj(r[SIF])})
obst = [[x, names[x], CH[x][0], names.get(CH[x][0]), barva(names[x])] for x in vsi_ovoji]

# --- zapis ---
wb = openpyxl.Workbook(); wb.remove(wb.active)
# Slog kot Excel za tisk v aplikaciji (src/lib/excelSlog.ts): svetla glava z oranžno črto,
# tanke sive črte, stanja v barvi celice, A4 ležeče na širino strani, številke strani.
from openpyxl.styles import Border, Side
CRTA = Side(style='thin', color='DCDCDF'); ORANZNA = Side(style='medium', color='CA5010')
BARVE = [  # (vzorec v besedilu, ozadje, pisava)
    (re.compile(r'^(Dodaj|Kosovnica nepopolna)', re.I), 'FEF2F2', 'B91C1C'),
    (re.compile(r'^nizka', re.I), 'FFFBEB', 'B45309'),
    (re.compile(r'^(Urejeno|visoka)', re.I), 'ECFDF3', '15803D'),
    (re.compile(r'^Ni potrebno', re.I), 'EEEEF0', '4D4D53'),
]
POUDARJENI = {'Stanje', 'Ukrep v ERP', 'Zanesljivost'}
def list_(ime, naslov, opis, glava, vrstice, sirine):
    ws = wb.create_sheet(ime)
    ws.sheet_view.showGridLines = False
    ws['A1'] = naslov; ws['A1'].font = Font(name='Calibri', bold=True, size=15, color='1C1C1F'); ws.row_dimensions[1].height = 24
    ws['A2'] = opis; ws['A2'].font = Font(name='Calibri', size=9, color='6B6B72'); ws['A2'].alignment = Alignment(wrap_text=True, vertical='top')
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=len(glava)); ws.row_dimensions[2].height = 40
    for c in range(1, len(glava) + 1): ws.cell(2, c).border = Border(bottom=ORANZNA)
    ws.append([]); ws.append(glava); ws.row_dimensions[4].height = 30
    for c in ws[4]:
        c.font = Font(name='Calibri', bold=True, size=9.5, color='1C1C1F'); c.fill = PatternFill('solid', fgColor='EEEEF0')
        c.alignment = Alignment(wrap_text=True, vertical='center'); c.border = Border(bottom=ORANZNA)
    for v in vrstice: ws.append([x if not isinstance(x, datetime.datetime) else x.date() for x in v])
    for i, w in enumerate(sirine, 1): ws.column_dimensions[get_column_letter(i)].width = w
    for row in ws.iter_rows(min_row=5):
        for c in row:
            if isinstance(c.value, datetime.date): c.number_format = 'dd.mm.yyyy'
            c.font = Font(name='Calibri', size=9.5, color='1C1C1F')
            c.alignment = Alignment(vertical='top', wrap_text=sirine[c.column - 1] >= 40 if c.column <= len(sirine) else False,
                                    horizontal='right' if isinstance(c.value, (int, float)) else 'left')
            c.border = Border(bottom=CRTA)
            if c.column <= len(glava) and glava[c.column - 1] in POUDARJENI and isinstance(c.value, str):
                for vz, oz, pi in BARVE:
                    if vz.search(c.value): c.fill = PatternFill('solid', fgColor=oz); c.font = Font(name='Calibri', size=9.5, bold=True, color=pi); break
    ws.freeze_panes = 'B5'
    if vrstice: ws.auto_filter.ref = f'A4:{get_column_letter(len(glava))}{4+len(vrstice)}'
    ws.page_setup.paperSize = ws.PAPERSIZE_A4; ws.page_setup.orientation = 'landscape'
    ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins.left = ws.page_margins.right = 0.4; ws.page_margins.top = 0.5; ws.page_margins.bottom = 0.6
    ws.print_options.horizontalCentered = True; ws.print_title_rows = '4:4'
    ws.oddFooter.left.text = f'FINES d.o.o. | Barvanje v kosovnicah - posodobitev ERP | {ime}'; ws.oddFooter.left.size = 8
    ws.oddFooter.right.text = 'Stran &P / &N'; ws.oddFooter.right.size = 8
    return ws

st = collections.Counter(re.sub(r' \(vsebuje .*\)', '', p[-2]) for p in pregled)
akt = lambda p: str(p[2] or '').upper().startswith('AKTIVEN')
pov = [[k, v, sum(1 for p in pregled if p[-2].startswith(k) and akt(p))] for k, v in st.most_common()]
pov += [[], ['Kosi s predlogom ovoja (visoka zanesljivost)', sum(1 for k in kosi if k[3] == 'visoka'), ''],
        ['Kosi s predlogom ovoja (nizka - preveri)', sum(1 for k in kosi if k[3] != 'visoka'), ''],
        ['Vrstic naročil / prevzemov barvanja (2018-2026)', len(nar), ''],
        ['  od tega prosto besedilo (123-10001)', len(prosto), ''],
        ['  od tega prosto besedilo povezano s kosom', sum(1 for p in prosto if '%)' in p[-1]), '']]
list_('Povzetek', 'Barvanje v kosovnicah - kaj posodobiti v ERP',
      'Barvan kos naj bo v kosovnici zapisan kot 097 "<naziv kosa> - barvanje <barva>" z enim otrokom: nebarvanim kosom (vzor: 097-10317 → 097-10178). Potem predelava in planiranje samodejno vesta, kaj se barva. Podstavki se barvajo kot cel izdelek in ovojev ne potrebujejo. '
      f'Viri: Kosovnice.xlsx, Identi.xlsx, Narocila_dobavitelju_avtomatski.xlsx, Prevzem_kooperacija.xlsx (izvoz {datetime.date.today():%d.%m.%Y}).',
      ['Stanje', 'Št. UP izdelkov', 'od tega AKTIVNIH'], pov, [55, 16, 18])
list_('UP izdelki', 'Končni izdelki z barvo v nazivu (UP1/UP2/RAL/DB)',
      'Ena vrstica na izdelek. "Kosovnica enaka" = enaki identi kot nebarvana izvedba (barvanje iz kosovnice ni razvidno). "Naročen cel" = izdelek je bil kot celota naročen v barvanje. "Kosi z dokazom" = kosi iz kosovnice, ki so bili z lastno šifro poslani na barvanje.',
      ['Šifra', 'Naziv', 'Status', 'Barva', 'Vrstic kosovnice', 'Nebarvana izvedba', 'Kosovnica enaka', 'Ovojev barvanja', 'Podstavek', 'Naročen cel v barvanje (krat)', 'Zadnjič', 'Kosi z dokazom', 'Ukrep v ERP', 'Vsebina kratke kosovnice'],
      sorted(pregled, key=lambda p: (p[-2].startswith('Urejeno'), p[-2].startswith('Ni potrebno'), not akt(p), p[0])), [17, 50, 14, 8, 10, 22, 10, 10, 10, 12, 11, 10, 52, 60])
list_('Predlog ovojev', 'Kosi, za katere je predlagan nov ovoj 097 "- barvanje"',
      'En ovoj na kos in barvo. Visoka zanesljivost: kos je bil z lastno šifro naročen/prevzet pri barvanju. Nizka: povezan iz prostega besedila naročila 123-10001 - obvezno preveri.',
      ['Kos (nebarvan)', 'Naziv kosa', 'Barva', 'Zanesljivost', 'Št. izdelkov', 'Izdelki'], sorted(kosi, key=lambda k: (k[3] != 'visoka', k[0])), [17, 55, 8, 16, 10, 90])
list_('Kandidati po izdelkih', 'Barvani kosi po UP izdelkih (dokazi)', 'Izdelek → kos v kosovnici → vir dokaza.',
      ['Izdelek', 'Naziv izdelka', 'Barva', 'Kos', 'Naziv kosa', 'Pot v kosovnici', 'Vir', 'Zanesljivost', 'Št. naročil', 'Zadnjič', 'Opis naročila'],
      sorted(kandidati, key=lambda k: (k[0], k[7] != 'visoka', k[3])), [17, 40, 8, 17, 45, 60, 26, 14, 10, 11, 60])
list_('Prosto besedilo', 'Naročila barvanja brez šifre kosa (123-10001)', 'Teh vrstic ni mogoče sistemsko povezati s kosovnico; predlog je po ujemanju naziva in oznake družine.',
      ['Datum', 'Dobavitelj', 'Številka', 'Šifra', 'Opis', 'Količina', 'Predlog kosa (ujemanje)'], sorted(prosto, key=lambda p: p[0] or datetime.datetime.min, reverse=True), [11, 18, 11, 11, 70, 9, 90])
list_('Obstoječi ovoji', 'Vzorec: že urejeni ovoji barvanja v ERP', '097 z nazivom "barvanje" in enim otrokom.',
      ['Ovoj (barvan)', 'Naziv', 'Nebarvan kos', 'Naziv kosa', 'Barva'], obst, [17, 60, 17, 55, 8])
wb.save(OUT)
print('UP', len(up), st, 'kosi', len(kosi), 'kandidati', len(kandidati), 'prosto', len(prosto))
