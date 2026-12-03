"""
Gera docs/mr.png (diagrama do modelo relacional) lendo database/01_esquema.sql.
Uso: python database/gerar_diagrama.py   (precisa só do Pillow: pip install pillow)
"""
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
SQL = (RAIZ / 'database' / '01_esquema.sql').read_text(encoding='utf-8')

# ------------------------------------------------------------------ leitura do esquema
tabelas = {}
for nome, corpo in re.findall(r'CREATE TABLE (\w+) \((.*?)\n\);', SQL, re.S):
    cols, pk, fks = [], set(), {}
    for linha in corpo.split('\n'):
        l = linha.strip().rstrip(',')
        if not l or l.startswith('--'):
            continue
        m = re.match(r'PRIMARY KEY \(([^)]+)\)', l)
        if m:
            pk |= {c.strip() for c in m.group(1).split(',')}
            continue
        m = re.search(r'FOREIGN KEY \((\w+)\)\s+REFERENCES (\w+)\((\w+)\)', l)
        if m:
            fks[m.group(1)] = m.group(2)
            continue
        if l.startswith('CONSTRAINT') or l.startswith('CHECK') or l.startswith('UNIQUE'):
            continue
        m = re.match(r'(\w+)\s+([A-Za-z_]+(?:\(\d+(?:,\d+)?\))?)', l)
        if m:
            tipo = m.group(2)
            if 'PRIMARY KEY' in l:
                pk.add(m.group(1))
            nulo = 'NOT NULL' not in l and 'PRIMARY KEY' not in l
            cols.append((m.group(1), tipo, nulo))
    tabelas[nome] = {'cols': cols, 'pk': pk, 'fks': fks}

# ------------------------------------------------------------------ layout (coluna, ordem)
LAYOUT = [
    ['cliente_telefone', 'cliente'],
    ['aparelho', 'modelo', 'marca'],
    ['ordem_servico', 'historico_status', 'pagamento'],
    ['os_servico', 'servico', 'os_peca', 'peca'],
    ['funcionario', 'tecnico_categoria', 'categoria', 'fornecedor'],
]
LARG, CAB, LIN, GAP_X, GAP_Y, MARGEM, TOPO = 330, 40, 26, 150, 46, 60, 130
AZUL, AZUL_CLARO, FUNDO, TEXTO, TEXTO2, BORDA = '#1D4ED8', '#3B82F6', '#F5F7FA', '#1F2933', '#6B7280', '#CBD5E1'

def fonte(nome, tam):
    for f in (nome, 'arial.ttf'):
        try:
            return ImageFont.truetype(f'C:/Windows/Fonts/{f}', tam)
        except OSError:
            continue
    return ImageFont.load_default()

F_TIT = fonte('segoeuib.ttf', 19)
F_COL = fonte('consola.ttf', 16)
F_COLB = fonte('consolab.ttf', 16)
F_TIPO = fonte('consola.ttf', 14)
F_GRANDE = fonte('segoeuib.ttf', 34)
F_SUB = fonte('segoeui.ttf', 18)

pos = {}
altura_total = 0
for ci, coluna in enumerate(LAYOUT):
    y = TOPO
    for t in coluna:
        h = CAB + LIN * len(tabelas[t]['cols']) + 10
        pos[t] = (MARGEM + ci * (LARG + GAP_X), y, h)
        y += h + GAP_Y
    altura_total = max(altura_total, y)

W = MARGEM * 2 + len(LAYOUT) * LARG + (len(LAYOUT) - 1) * GAP_X
H = altura_total + 70
img = Image.new('RGB', (W, H), FUNDO)
d = ImageDraw.Draw(img)

def linha_y(t, col):
    x, y, _ = pos[t]
    i = [c[0] for c in tabelas[t]['cols']].index(col)
    return y + CAB + LIN * i + LIN // 2

# ------------------------------------------------------------------ relacionamentos (desenhados antes das caixas)
desvios = {}
for t, info in tabelas.items():
    for col, ref in info['fks'].items():
        xf, _, _ = pos[t]
        xp, _, _ = pos[ref]
        yf = linha_y(t, col)
        yp = linha_y(ref, next(iter(sorted(tabelas[ref]['pk'])) if len(tabelas[ref]['pk']) == 1 else tabelas[ref]['cols'][0][0]))
        if xf == xp:  # mesma coluna: contorna pela esquerda
            k = desvios.setdefault(xf, 0); desvios[xf] += 1
            xo = xf - 22 - 12 * k
            pts = [(xf, yf), (xo, yf), (xo, yp), (xf, yp)]
            fim_dir = 1
        else:
            dir_ = 1 if xp > xf else -1
            x1 = xf + LARG if dir_ > 0 else xf
            x2 = xp if dir_ > 0 else xp + LARG
            k = desvios.setdefault((x1, x2), 0); desvios[(x1, x2)] += 1
            xm = (x1 + x2) // 2 + (k - 1) * 14 * dir_
            pts = [(x1, yf), (xm, yf), (xm, yp), (x2, yp)]
            fim_dir = dir_
        d.line(pts, fill=AZUL_CLARO, width=3, joint='curve')
        # lado N (pé de galinha) na FK, lado 1 (traço) na PK
        x0, y0 = pts[0]
        s = 1 if pts[1][0] > x0 else -1
        d.line([(x0 + 14 * s, y0), (x0, y0 - 8)], fill=AZUL_CLARO, width=3)
        d.line([(x0 + 14 * s, y0), (x0, y0 + 8)], fill=AZUL_CLARO, width=3)
        xe, ye = pts[-1]
        s2 = 1 if pts[-2][0] > xe else -1
        d.line([(xe + 10 * s2, ye - 8), (xe + 10 * s2, ye + 8)], fill=AZUL_CLARO, width=3)

# ------------------------------------------------------------------ caixas
for t, (x, y, h) in pos.items():
    info = tabelas[t]
    d.rounded_rectangle([x + 3, y + 4, x + LARG + 3, y + h + 4], 14, fill='#E2E8F0')
    d.rounded_rectangle([x, y, x + LARG, y + h], 14, fill='white', outline=BORDA, width=2)
    d.rounded_rectangle([x, y, x + LARG, y + CAB], 14, fill=AZUL)
    d.rectangle([x, y + CAB - 14, x + LARG, y + CAB], fill=AZUL)
    d.text((x + 14, y + 9), t, font=F_TIT, fill='white')
    for i, (c, tipo, nulo) in enumerate(info['cols']):
        yy = y + CAB + 6 + LIN * i
        e_pk, e_fk = c in info['pk'], c in info['fks']
        marca = 'PK' if e_pk and not e_fk else ('PK FK' if e_pk else ('FK' if e_fk else ''))
        if marca:
            cor = '#B45309' if 'PK' in marca else AZUL
            d.text((x + 12, yy + 2), marca, font=F_TIPO, fill=cor)
        d.text((x + 70, yy), c, font=F_COLB if e_pk else F_COL, fill=TEXTO)
        tipo_txt = tipo.lower() + ('' if nulo else '')
        tw = d.textlength(tipo_txt, font=F_TIPO)
        d.text((x + LARG - 12 - tw, yy + 2), tipo_txt, font=F_TIPO, fill=TEXTO2 if nulo else TEXTO)

d.text((MARGEM, 34), 'Zezinho Assistência: modelo relacional', font=F_GRANDE, fill=AZUL)
d.text((MARGEM, 80), f'{len(tabelas)} tabelas · PK em laranja, FK em azul · tipo em cinza = aceita NULL · '
       'linha: lado N (pé de galinha) na FK, lado 1 (traço) na PK · gerado de database/01_esquema.sql',
       font=F_SUB, fill=TEXTO2)

saida = RAIZ / 'docs' / 'mr.png'
img.save(saida, optimize=True)
(RAIZ / 'public' / 'mr.png').write_bytes(saida.read_bytes())
print(saida, img.size, len(tabelas), 'tabelas')
