#!/usr/bin/env python3
"""선물 그림(apps/web/src/assets/gifts)을 만든다.

    python3 scripts/gifts/generate.py                  그림 파일을 다시 쓴다
    python3 scripts/gifts/generate.py --sheet out.html 프레임과 작은 그림까지 한 장에 모아 본다
        --dark 어두운 화면으로, --cols 4 한 줄에 네 칸으로, --only moon,ring 고른 종류만

종류마다 <kind>.svg(4프레임, 손그림 흔들림), <kind>-sm.svg(48px 이하용), still/<kind>.svg(정지 그림)를 쓴다.
candy부터 heart-chocolate까지 여덟 가지는 손으로 넣은 파일이라 여기서 만들지 않는다.
"""
import colorsys
import math
import os
import sys
from contextlib import contextmanager

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'apps', 'web', 'src', 'assets', 'gifts')

HEAD = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="{label}">
  <style>
    svg {{ --tod-dd-ink: #2d2b28; }}
    @media (prefers-color-scheme: dark) {{ svg {{ --tod-dd-ink: #ecebe7; }} }}
    .tod-dd-k {{ stroke: var(--color-ink, var(--tod-dd-ink)); }}
    .tod-dd-kf {{ fill: var(--color-ink, var(--tod-dd-ink)); }}
    .tod-dd-a {{ fill: var(--doodle-accent, #e27e73); }}
    .tod-dd-ad {{ fill: color-mix(in srgb, var(--doodle-accent, #e27e73) 72%, #000); }}
{extra}  </style>
'''
# 명암을 넣는 그림만 쓰는 보내는 사람 색의 밝고 어두운 단계
TONE_STYLE = '''    .tod-dd-ax { fill: color-mix(in srgb, var(--doodle-accent, #e27e73) 54%, #000); }
    .tod-dd-am { fill: color-mix(in srgb, var(--doodle-accent, #e27e73) 78%, #fff); }
    .tod-dd-al { fill: color-mix(in srgb, var(--doodle-accent, #e27e73) 52%, #fff); }
    .tod-dd-ap { fill: color-mix(in srgb, var(--doodle-accent, #e27e73) 26%, #fff); }
    .tod-dd-as { stroke: var(--doodle-accent, #e27e73); }
    .tod-dd-ads { stroke: color-mix(in srgb, var(--doodle-accent, #e27e73) 72%, #000); }
'''
ANIM = '''  <style>
    .tod-dd-fr { opacity: 0; animation: tod-dd-flip var(--doodle-duration, 0.9s) step-end infinite;
                 animation-play-state: var(--doodle-play, running); }
    .tod-dd-fr0 { opacity: 1; animation-delay: calc(var(--doodle-duration, 0.9s) * -1); }
    .tod-dd-fr1 { animation-delay: calc(var(--doodle-duration, 0.9s) * -0.75); }
    .tod-dd-fr2 { animation-delay: calc(var(--doodle-duration, 0.9s) * -0.5); }
    .tod-dd-fr3 { animation-delay: calc(var(--doodle-duration, 0.9s) * -0.25); }
    @keyframes tod-dd-flip { 0% { opacity: 1; } 25% { opacity: 0; } 100% { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) {
      .tod-dd-fr { animation: none; }
    }
  </style>
'''
SEEDS = [7, 19, 31, 43]

FILL_CLASS = {
    'accent': 'tod-dd-a',
    'accent-dark': 'tod-dd-ad',
    'accent-deep': 'tod-dd-ax',
    'accent-mid': 'tod-dd-am',
    'accent-light': 'tod-dd-al',
    'accent-pale': 'tod-dd-ap',
    'ink': 'tod-dd-kf',
}
STROKE_CLASS = {None: 'tod-dd-k', 'accent': 'tod-dd-as', 'accent-dark': 'tod-dd-ads'}
# 가장자리 그늘에 쓰는 한 단계 어두운 색
SHADE_OF = {'accent': 'accent-dark', 'accent-dark': 'accent-deep', 'accent-mid': 'accent', 'accent-light': 'accent-mid', 'accent-pale': 'accent-light'}

CREAM, WHITE, SNOW = '#f6efdc', '#fffdf6', '#ffffff'
RED, BERRY = '#dc423f', '#e5514b'
PINK, ROSE = '#fbd0da', '#f4a3b8'
GREEN, LEAF = '#6fbf73', '#4f9a55'
BROWN, CHOCO, WOOD = '#8a5a3c', '#6b4130', '#7a5540'
GOLD, GOLD_D, GOLD_L = '#f4c94f', '#dfa230', '#fdeaa6'
BUN, BISCUIT = '#e5a558', '#e6b873'
SKY, ICE = '#bfe3f2', '#dfe9f3'
# 밝은 면 위에 그리는 눈과 입. 먹 선은 어두운 화면에서 밝아져서 표정에는 쓰지 않는다.
DARK = '#2d2b28'


def f(n):
    return f'{n:.1f}'.rstrip('0').rstrip('.')


def _rgb(color):
    color = color.lstrip('#')
    return [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def _hex(rgb):
    return '#%02x%02x%02x' % tuple(round(max(0, min(1, v)) * 255) for v in rgb)


def darker(color, amount=0.14):
    hue, light, sat = colorsys.rgb_to_hls(*_rgb(color))
    return _hex(colorsys.hls_to_rgb(hue, light * (1 - amount) - 0.02, min(1, sat * 1.08)))


def lighter(color, amount=0.4):
    return _hex([v + (1 - v) * amount for v in _rgb(color)])


def shade_of(fill):
    return SHADE_OF.get(fill) or darker(fill)


def paint(fill):
    return f'class="{FILL_CLASS[fill]}"' if fill in FILL_CLASS else f'fill="{fill}"'


def ell(cx, cy, rx, ry):
    return f'M{f(cx - rx)} {f(cy)} a{f(rx)} {f(ry)} 0 1 0 {f(rx * 2)} 0 a{f(rx)} {f(ry)} 0 1 0 {f(-rx * 2)} 0 Z'


def circ(cx, cy, r):
    return ell(cx, cy, r, r)


def rrect(x, y, w, h, r):
    return (f'M{f(x + r)} {f(y)} H{f(x + w - r)} Q{f(x + w)} {f(y)} {f(x + w)} {f(y + r)} V{f(y + h - r)} '
            f'Q{f(x + w)} {f(y + h)} {f(x + w - r)} {f(y + h)} H{f(x + r)} Q{f(x)} {f(y + h)} {f(x)} {f(y + h - r)} '
            f'V{f(y + r)} Q{f(x)} {f(y)} {f(x + r)} {f(y)} Z')


def star5(cx, cy, big, small, rot=0):
    pts = []
    for i in range(10):
        ang = math.radians(-90 + i * 36 + rot)
        rad = big if i % 2 == 0 else small
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    return 'M' + ' L '.join(f'{f(x)} {f(y)}' for x, y in pts) + ' Z'


def sparkle(x, y, s):
    return (f'M{f(x)} {f(y - s)} Q{f(x)} {f(y)} {f(x + s)} {f(y)} Q{f(x)} {f(y)} {f(x)} {f(y + s)} '
            f'Q{f(x)} {f(y)} {f(x - s)} {f(y)} Q{f(x)} {f(y)} {f(x)} {f(y - s)} Z')


def heart(cx, cy, s):
    """가운데가 (cx, cy)이고 높이가 15s쯤인 하트"""
    return (f'M{f(cx)} {f(cy + 7.5 * s)} C {f(cx - 8 * s)} {f(cy + 1.5 * s)}, {f(cx - 9 * s)} {f(cy - 5.5 * s)}, {f(cx - 5 * s)} {f(cy - 7 * s)} '
            f'C {f(cx - 2.5 * s)} {f(cy - 8 * s)}, {f(cx - 0.7 * s)} {f(cy - 6.5 * s)}, {f(cx)} {f(cy - 4.5 * s)} '
            f'C {f(cx + 0.7 * s)} {f(cy - 6.5 * s)}, {f(cx + 2.5 * s)} {f(cy - 8 * s)}, {f(cx + 5 * s)} {f(cy - 7 * s)} '
            f'C {f(cx + 9 * s)} {f(cy - 5.5 * s)}, {f(cx + 8 * s)} {f(cy + 1.5 * s)}, {f(cx)} {f(cy + 7.5 * s)} Z')


def leaf(cx, cy, ang, length, width):
    """(cx, cy)에서 ang 쪽으로 뻗는 잎 한 장"""
    a = math.radians(ang)
    tx, ty = cx + length * math.cos(a), cy + length * math.sin(a)
    mx, my = cx + length * 0.45 * math.cos(a), cy + length * 0.45 * math.sin(a)
    nx, ny = -math.sin(a) * width, math.cos(a) * width
    return f'M{f(cx)} {f(cy)} Q{f(mx + nx)} {f(my + ny)} {f(tx)} {f(ty)} Q{f(mx - nx)} {f(my - ny)} {f(cx)} {f(cy)} Z'


def drop(x, y, s):
    """위가 뾰족한 씨앗"""
    return (f'M{f(x)} {f(y - 1.6 * s)} C {f(x + 1.1 * s)} {f(y - 0.2 * s)}, {f(x + s)} {f(y + 1.1 * s)}, {f(x)} {f(y + 1.1 * s)} '
            f'C {f(x - s)} {f(y + 1.1 * s)}, {f(x - 1.1 * s)} {f(y - 0.2 * s)}, {f(x)} {f(y - 1.6 * s)} Z')


def cloud(cx, cy, s):
    return (f'M{f(cx - 18 * s)} {f(cy + 8 * s)} C {f(cx - 24 * s)} {f(cy + 8 * s)}, {f(cx - 25 * s)} {f(cy - 2 * s)}, {f(cx - 16 * s)} {f(cy - 3 * s)} '
            f'C {f(cx - 16 * s)} {f(cy - 12 * s)}, {f(cx - 3 * s)} {f(cy - 14 * s)}, {f(cx)} {f(cy - 6 * s)} '
            f'C {f(cx + 6 * s)} {f(cy - 12 * s)}, {f(cx + 18 * s)} {f(cy - 8 * s)}, {f(cx + 16 * s)} {f(cy)} '
            f'C {f(cx + 23 * s)} {f(cy)}, {f(cx + 23 * s)} {f(cy + 8 * s)}, {f(cx + 17 * s)} {f(cy + 8 * s)} Z')


class Pen:
    """한 프레임을 그린다. small이면 선을 1.55배 굵게, 색 채움을 덜 밀고, 가는 무늬(fine)는 뺀다."""

    def __init__(self, uid, small):
        self.uid = uid
        self.small = small
        self.off = 0.9 if small else 1.4
        self.out = []
        self.defs = []
        self.count = 0

    def new_id(self):
        self.count += 1
        return f'{self.uid}-{self.count}'

    def w(self, width):
        return f(width * 1.55) if self.small else f'{width:.1f}'

    @contextmanager
    def g(self, transform):
        self.out.append(f'<g transform="{transform}">')
        yield
        self.out.append('</g>')

    def fill(self, d, fill, opacity=None, fine=False):
        if fine and self.small:
            return
        extra = f' opacity="{opacity}"' if opacity is not None else ''
        self.out.append(f'<path d="{d}" {paint(fill)} stroke="none"{extra}/>')

    def line(self, d, width, color=None, fine=False, opacity=None):
        if fine and self.small:
            return
        stroke = f'class="{STROKE_CLASS[color]}"' if color in STROKE_CLASS else f'stroke="{color}"'
        extra = f' opacity="{opacity}"' if opacity is not None else ''
        self.out.append(f'<path d="{d}" fill="none" {stroke} stroke-width="{self.w(width)}"{extra}/>')

    def flat(self, d, fill, width):
        """명암 없이 색을 살짝 밀어 채우고 먹 선을 두른다. 빼빼로와 작은 별이 쓴다."""
        self.out.append(f'<path d="{d}" {paint(fill)} stroke="none" transform="translate({self.off} {self.off})"/>')
        self.line(d, width)

    @contextmanager
    def body(self, d, fill, width=2.6, rim=(2.6, 3.2), rim_fill=None, outline=True):
        """색을 살짝 밀어 채우고 오른쪽 아래 가장자리에 그늘을 넣는다. with 안에서 그린 것은 이 모양 안으로 잘리고, 끝나면 먹 선을 두른다."""
        cid = self.new_id()
        self.defs.append(f'<clipPath id="{cid}"><path d="{d}"/></clipPath>')
        self.out.append(f'<g transform="translate({self.off} {self.off})"><g clip-path="url(#{cid})">')
        if rim:
            self.out.append(f'<path d="{d}" {paint(rim_fill or shade_of(fill))}/>')
            self.out.append(f'<path d="{d}" {paint(fill)} transform="translate({f(-rim[0])} {f(-rim[1])})"/>')
        else:
            self.out.append(f'<path d="{d}" {paint(fill)}/>')
        yield
        self.out.append('</g></g>')
        if outline:
            self.line(d, width)

    def shape(self, d, fill, width=2.6, rim=(2.6, 3.2), rim_fill=None):
        with self.body(d, fill, width, rim, rim_fill):
            pass

    def tube(self, d, color, inner=3.0, edge=2.0):
        """줄기나 손잡이처럼 굵은 선. 먹 선 위에 색 선을 겹친다."""
        edge_w = edge * (1.55 if self.small else 1)
        self.out.append(f'<path d="{d}" fill="none" class="tod-dd-k" stroke-width="{f(inner + edge_w * 2)}"/>')
        stroke = f'class="{STROKE_CLASS[color]}"' if color in STROKE_CLASS else f'stroke="{color}"'
        self.out.append(f'<path d="{d}" fill="none" {stroke} stroke-width="{f(inner)}"/>')

    def gleam(self, d, width=2.2, opacity=0.85):
        self.line(d, width, SNOW, fine=True, opacity=opacity)

    def spark(self, x, y, s, fill=GOLD, fine=False):
        if fine and self.small:
            return
        d = sparkle(x, y, s)
        self.fill(d, fill)
        self.line(d, 1.5)

    def glow(self, cx, cy, r, color, opacity):
        gid = self.new_id()
        self.defs.append(f'<radialGradient id="{gid}"><stop offset="0" stop-color="{color}" stop-opacity="{opacity}"/>'
                         f'<stop offset="1" stop-color="{color}" stop-opacity="0"/></radialGradient>')
        self.out.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="url(#{gid})"/>')

    def gradient(self, x1, y1, x2, y2, start, end):
        gid = self.new_id()
        self.defs.append(f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">'
                         f'<stop offset="0" stop-color="{start}"/><stop offset="1" stop-color="{end}"/></linearGradient>')
        return f'url(#{gid})'

    def face(self, cx, cy, gap=7.0, blush=True):
        self.fill(circ(cx - gap, cy, 2.3), DARK)
        self.fill(circ(cx + gap, cy, 2.3), DARK)
        self.line(f'M{f(cx - 3.2)} {f(cy + 4.5)} Q{f(cx)} {f(cy + 8)} {f(cx + 3.2)} {f(cy + 4.5)}', 1.8, DARK)
        if blush:
            self.fill(ell(cx - gap - 5.5, cy + 5.5, 3.4, 2.1), 'accent', opacity=0.7)
            self.fill(ell(cx + gap + 5.5, cy + 5.5, 3.4, 2.1), 'accent', opacity=0.7)


PULSE = [1, 0.6, 0.9, 0.65]


def twinkle(p, fr, items):
    """반짝이를 프레임마다 번갈아 키웠다 줄인다. items는 (x, y, 크기, 색, 작은 그림에서 뺄지)다."""
    for i, (x, y, s, fill, fine) in enumerate(items):
        p.spark(x, y, s * PULSE[(fr + i) % 4], fill, fine=fine)


# ---- 먼저 넣은 두 가지. 명암 없이 그린다.

OLD_HEART = 'M60 {b} C 52 {b1}, 51 {b2}, 55 {b3} C 57.5 {b4}, 59.3 {b3}, 60 {b5} C 60.7 {b3}, 62.5 {b4}, 65 {b3} C 69 {b2}, 68 {b1}, 60 {b} Z'


def old_heart(dy):
    return OLD_HEART.format(b=f(89 + dy), b1=f(83 + dy), b2=f(76 + dy), b3=f(74.5 + dy), b4=f(73.5 + dy), b5=f(77 + dy))


def pepero(p, fr):
    sticks = [(47, 24, -9), (60, 14, 0), (73, 22, 9)]
    lift = [0, -1.5, 0, 1][fr]
    for x, top, angle in sticks:
        if x == 60:
            top += lift
        with p.g(f'rotate({angle} {x} 66)'):
            p.flat(f'M{f(x - 4)} {f(top + 30)} H{f(x + 4)} V66 H{f(x - 4)} Z', '#e8c48a', 2.0)
            choco = (f'M{f(x - 4.8)} {f(top + 31)} V{f(top + 4.8)} Q{f(x - 4.8)} {f(top)} {f(x)} {f(top)} '
                     f'Q{f(x + 4.8)} {f(top)} {f(x + 4.8)} {f(top + 4.8)} V{f(top + 33)} '
                     f'Q{f(x + 3.2)} {f(top + 36)} {f(x + 1.6)} {f(top + 32)} Q{f(x - 0.6)} {f(top + 29)} {f(x - 2.4)} {f(top + 33.5)} '
                     f'Q{f(x - 3.6)} {f(top + 35)} {f(x - 4.8)} {f(top + 31)} Z')
            p.flat(choco, '#6b4130', 2.4)
            p.line(f'M{f(x - 2)} {f(top + 6)} V{f(top + 24)}', 1.5, '#9a6a50', fine=True)
    p.flat('M36 62 H84 V100 Q84 105 79 105 H41 Q36 105 36 100 Z', 'accent', 2.6)
    rim = 'M36 62 H84 V70 H36 Z'
    p.fill(rim, 'accent-dark')
    p.line(rim, 2.2)
    p.fill(old_heart(5), '#f6efdc')
    p.line(old_heart(5), 1.8)


def star(p, fr):
    sparkles = [(19, 24, 11), (101, 24, 8), (102, 98, 9.5), (18, 96, 7)]
    pulse = [[1, .6, 1, .7], [.7, 1, .6, 1], [1, .7, 1, .6], [.6, 1, .7, 1]][fr]
    for (x, y, s), k in zip(sparkles, pulse):
        d = sparkle(x, y, s * k)
        p.fill(d, 'accent')
        p.line(d, 1.6)
    with p.g(f'rotate({[-4, 0, 4, 0][fr]} 60 64)'):
        p.flat(star5(60, 64, 42, 20), '#f4cf5e', 2.8)
        p.line('M45 49 Q48 44 53 43', 2.0, '#fff4c9', fine=True)
        p.fill(ell(53, 62, 2.8, 2.8), DARK)
        p.fill(ell(67, 62, 2.8, 2.8), DARK)
        p.line('M55 70 Q60 74.5 65 70', 2.0, DARK)
        p.fill(ell(46, 70, 3.4, 2.2), 'accent', opacity=0.75)
        p.fill(ell(74, 70, 3.4, 2.2), 'accent', opacity=0.75)


# ---- 과일과 먹거리

def strawberry(p, fr):
    with p.g(f'rotate({(-8, -6, -8, -10)[fr]} 60 106)'):
        berry = 'M60 108 C 42 100, 25 80, 29 59 C 32 45, 48 39, 60 45 C 72 39, 88 45, 91 59 C 95 80, 78 100, 60 108 Z'
        with p.body(berry, BERRY, rim=(3.2, 3.8)):
            p.fill(ell(45, 62, 9, 13), '#f0766b', opacity=0.75)
            for x, y in [(50, 60), (62, 56), (74, 60), (42, 72), (55, 70), (68, 70), (80, 72), (48, 84), (61, 83), (73, 84), (60, 96)]:
                p.fill(drop(x, y, 1.7), GOLD_L)
        p.gleam('M36 68 C 35 58, 39 52, 45 50', 2.4)
        for ang, length in [(168, 21), (12, 21), (215, 17), (325, 17)]:
            p.shape(leaf(60, 45, ang, length, 6.5), GREEN, 2.0, rim=(1.2, 1.6))
        p.shape(leaf(60, 47, 270, 15, 6), GREEN, 2.0, rim=(1.2, 1.6))
        p.tube('M60 36 C 60 28, 62 24, 68 20', LEAF, 2.2, 1.8)


def cherry(p, fr):
    with p.g(f'rotate({(-2, 0, 2, 0)[fr]} 66 20)'):
        p.line('M42 70 C 44 50, 54 32, 66 20', 2.4)
        p.line('M80 68 C 79 50, 74 34, 66 20', 2.4)
        p.shape('M66 20 C 72 8, 90 6, 100 16 C 92 28, 76 30, 66 20 Z', GREEN, 2.2, rim=(1.6, 2.2))
        p.line('M71 19 C 80 15, 88 15, 95 16', 1.5, LEAF, fine=True)
        for cx, cy in [(40, 84), (80, 82)]:
            with p.body(circ(cx, cy, 17), RED, rim=(3.4, 4)):
                p.fill(ell(cx - 5, cy - 6, 9, 8), '#ea6a60', opacity=0.7)
            p.gleam(f'M{cx - 10} {cy - 3} C {cx - 10} {cy - 9}, {cx - 6} {cy - 12}, {cx - 2} {cy - 12}', 2.6)
            p.fill(circ(cx - 9, cy + 3, 1.4), SNOW, opacity=0.85, fine=True)
            p.line(f'M{cx - 4} {cy - 15} Q {cx + 1} {cy - 12} {cx + 6} {cy - 15}', 1.6)


def watermelon(p, fr):
    with p.g(f'rotate({(-10, -8, -10, -12)[fr]} 60 76)'):
        with p.body('M10 44 H110 C 110 80, 88 106, 60 106 C 32 106, 10 80, 10 44 Z', '#58a85c', rim=None):
            for x in (26, 44, 62, 80, 98):
                p.line(f'M{x} 106 Q {x - 4} 96 {x + 2} 86', 3.0, '#3f8a4c', opacity=0.8)
            p.fill('M15 40 H105 V44 C 105 77, 85 100, 60 100 C 35 100, 15 77, 15 44 Z', '#eef5cf')
            p.fill('M20 40 H100 V44 C 100 73, 82 94, 60 94 C 38 94, 20 73, 20 44 Z', '#e8605f')
            p.fill('M20 38 H100 V42 C 100 71, 82 91, 60 91 C 38 91, 20 71, 20 42 Z', '#f47b76')
            p.fill('M20 40 H100 V50 H20 Z', SNOW, opacity=0.22)
            for x, y in [(36, 60), (50, 68), (64, 60), (78, 68), (44, 80), (60, 82), (74, 80)]:
                p.fill(drop(x, y, 2), DARK)
        p.gleam('M28 52 H46', 2.0, 0.7)


def onigiri(p, fr):
    p.shape('M12 96 C 30 82, 90 82, 108 96 C 92 110, 28 110, 12 96 Z', GREEN, 2.4, rim=(2, 2.6))
    p.line('M22 96 C 44 92, 76 92, 98 96', 1.5, LEAF, fine=True)
    with p.g(f'rotate({(0, 1.5, 0, -1.5)[fr]} 60 100)'):
        rice = 'M60 16 C 70 16, 80 34, 92 60 C 102 82, 100 100, 80 100 H 40 C 20 100, 18 82, 28 60 C 40 34, 50 16, 60 16 Z'
        with p.body(rice, WHITE, rim=(3, 3.6), rim_fill='#e6dfcd'):
            p.fill('M40 72 H80 V104 H40 Z', '#2f3c35')
            p.fill('M40 72 H46 V104 H40 Z', '#46564c')
            for d in ('M38 36 l 3 -4', 'M80 40 l 3 3', 'M30 76 l 4 -2', 'M88 84 l -4 -2', 'M66 26 l 3 3'):
                p.line(d, 1.6, '#d6cdb8', fine=True)
        p.line('M40 99 V72 H80 V99', 2.2)
        p.face(60, 50)


def taiyaki(p, fr):
    with p.g(f'rotate({(-8, -6, -8, -10)[fr]} 60 62)'):
        p.shape('M44 40 C 52 26, 66 28, 72 42 Z', '#d18c42', 2.2, rim=None)
        p.shape('M48 84 C 56 96, 66 94, 70 84 Z', '#d18c42', 2.2, rim=None)
        fish = ('M14 62 C 20 44, 44 34, 62 38 C 74 40, 82 48, 88 56 L 104 42 C 109 54, 109 70, 104 82 '
                'L 88 68 C 82 78, 72 86, 58 86 C 40 88, 20 80, 14 62 Z')
        with p.body(fish, '#e2a253', rim=(3, 3.6), rim_fill='#c17a33'):
            p.fill(ell(50, 78, 30, 8), '#efbe78', opacity=0.7)
            for row, y in enumerate((48, 58, 68, 78)):
                for x in range(48 + (row % 2) * 5, 86, 10):
                    p.line(f'M{x} {y - 5} q 6 5 0 10', 1.8, '#b8702c')
            p.line('M40 42 Q 48 62 40 82', 2.0, '#b8702c')
        p.line('M92 60 L 102 51 M94 63 H 105 M92 66 L 102 75', 1.8, '#b8702c', fine=True)
        p.fill(circ(28, 57, 3.4), DARK)
        p.fill(circ(27, 56, 1.1), SNOW)
        p.line('M15 65 Q 19 69 23 65', 1.8, DARK)
        p.fill(ell(31, 68, 3.6, 2.2), 'accent', opacity=0.7)
        p.gleam('M32 49 C 42 44, 52 43, 60 45', 2.2, 0.6)


def pizza(p, fr):
    with p.g(f'rotate({(8, 6, 8, 10)[fr]} 60 70)'):
        with p.body('M60 112 L 24 36 C 44 24, 76 24, 96 36 Z', '#f9d36c', rim=(3, 3.4), rim_fill='#eab54a'):
            p.fill('M20 30 H100 V46 C 80 36, 40 36, 20 46 Z', '#e2604a')
            for d in ('M40 54 Q 46 58 44 66', 'M70 50 Q 66 58 72 62', 'M58 84 Q 62 90 58 96'):
                p.line(d, 2.2, '#fff0b8', fine=True)
            for x, y, r in [(50, 52, 6.5), (70, 58, 6), (56, 74, 6), (44, 68, 4)]:
                p.fill(circ(x, y, r), '#b93a33')
                p.fill(circ(x - 0.8, y - 1, r - 1.2), '#dc4f44')
                p.fill(circ(x - 2, y - 2, 1.1), '#f08a78', fine=True)
            p.fill(leaf(64, 44, 20, 11, 4), GREEN)
            p.fill(leaf(62, 90, 250, 10, 3.6), GREEN)
            p.fill(circ(76, 72, 3), DARK)
            p.fill(circ(76, 72, 1.2), '#f9d36c')
        crust = 'M19 34 C 42 14, 78 14, 101 34 C 104 40, 99 46, 94 43 C 76 32, 44 32, 26 43 C 21 46, 16 40, 19 34 Z'
        p.shape(crust, '#e0a45a', rim=(2.4, 3), rim_fill='#c38340')
        p.gleam('M34 28 C 46 22, 60 20, 72 22', 2.0, 0.6)


def burger(p, fr):
    p.shape('M26 88 H94 C 94 102, 84 106, 74 106 H46 C 36 106, 26 102, 26 88 Z', BUN, rim=(2.6, 3.2))
    with p.body(rrect(23, 72, 74, 15, 6.5), '#7a4930', rim=(2.4, 3)):
        for x, y in [(36, 78), (50, 81), (64, 77), (78, 81), (88, 77)]:
            p.fill(circ(x, y, 1.3), '#5c3420', fine=True)
    p.shape('M22 68 H98 L 91 78 L 81 70 L 71 83 L 60 70 L 49 81 L 40 70 L 31 77 Z', GOLD, 2.2, rim=(1.6, 2))
    p.shape(rrect(27, 61, 66, 9, 4), '#e4523f', 2.2, rim=(1.6, 2))
    lettuce = ('M19 58 C 22 51, 29 51, 33 57 C 37 51, 45 51, 49 57 C 53 51, 61 51, 65 57 C 69 51, 77 51, 81 57 '
               'C 85 51, 93 51, 97 57 C 102 58, 102 64, 97 64 H 23 C 17 64, 16 60, 19 58 Z')
    p.shape(lettuce, '#8fcf6f', 2.2, rim=(1.6, 2.2))
    with p.g(f'rotate({(0, -1.5, 0, 1.5)[fr]} 60 54)'):
        p.line('M60 22 V6', 2.2)
        p.shape('M60 5 L 77 10 L 60 16 Z', 'accent', 2.0, rim=None)
        with p.body('M25 54 C 22 32, 42 20, 60 20 C 78 20, 98 32, 95 54 Z', BUN, rim=(3, 3.6)):
            p.fill(ell(46, 32, 14, 6), '#f0bd78', opacity=0.8)
            for x, y, a in [(44, 34, -20), (58, 28, 10), (72, 34, 25), (52, 44, 15), (68, 46, -15), (82, 44, 10)]:
                with p.g(f'rotate({a} {x} {y})'):
                    p.fill(ell(x, y, 2.6, 1.5), WHITE)
        p.gleam('M33 40 C 36 32, 42 27, 50 25', 2.2, 0.7)


def coffee(p, fr):
    for x, bend in ((48, 1), (64, -1)):
        k = bend * (1, -1, 1, -1)[fr]
        p.line(f'M{x} 40 C {x - 5 * k} 34, {x + 5 * k} 30, {x} 24 C {x - 4 * k} 20, {x + 3 * k} 16, {x + k} 12', 2.0)
    p.shape('M14 96 H104 C 102 105, 92 109, 80 109 H38 C 26 109, 16 105, 14 96 Z', CREAM, 2.4, rim=(2, 2.6))
    p.line('M22 100 H96', 1.5, GOLD_D, fine=True)
    p.shape('M82 58 C 106 52, 108 92, 78 90 L 80 82 C 97 84, 96 62, 83 66 Z', 'accent', 2.4, rim=(1.6, 2))
    p.shape('M36 53 C 38 44, 78 44, 80 53 Z', '#f3e2c4', 2.2, rim=None)
    with p.body('M30 52 H86 V78 C 86 92, 76 100, 62 100 H54 C 40 100, 30 92, 30 78 Z', 'accent', rim=(3, 3.6)):
        p.fill('M30 52 H86 V57 H30 Z', SNOW, opacity=0.45)
        p.line('M26 60.5 H90', 1.4, GOLD, fine=True)
    p.fill(heart(57, 78, 1.25), CREAM)
    p.line(heart(57, 78, 1.25), 1.8)
    p.gleam('M37 64 V 80', 2.4, 0.6)


def bubble_tea(p, fr):
    with p.g(f'rotate({(0, 1, 0, -1)[fr]} 60 108)'):
        with p.body('M63 4 L 73 6 L 65 54 L 55 52 Z', 'accent', 2.2, rim=(1.6, 2)):
            for y in (14, 26, 38):
                p.line(f'M52 {y} L 78 {y + 5}', 3.0, SNOW, opacity=0.55)
        p.fill('M34 40 C 34 20, 86 20, 86 40 Z', SNOW, opacity=0.55)
        p.line('M34 40 C 34 20, 86 20, 86 40', 2.2)
        cup = 'M34 44 H86 L 79 108 H41 Z'
        with p.body(cup, '#e7c39a', rim=(2.6, 3.2), rim_fill='#cfa372'):
            p.fill('M30 40 H90 V58 C 82 64, 72 54, 60 60 C 48 66, 40 56, 30 60 Z', '#f8ecd8')
            for i, (x, y) in enumerate([(48, 100), (58, 102), (68, 100), (74, 92), (53, 92), (64, 93), (46, 86), (70, 84), (58, 84)]):
                p.fill(circ(x, y, 4.1), '#33231f')
                p.fill(circ(x - 1.3, y - 1.4, 1.1), '#8a6a5c', fine=True)
            p.fill('M39 46 H45 L 49 104 H44 Z', SNOW, opacity=0.4)
        p.fill(heart(64, 72, 1.0), 'accent')
        p.line(heart(64, 72, 1.0), 1.6)
        p.shape(rrect(30, 38, 60, 8, 3.5), 'accent', 2.2, rim=(1.4, 1.8))


# ---- 달콤한 간식

def cotton_candy(p, fr):
    with p.body('M52 72 L 60 116 L 68 72 Z', WHITE, 2.2, rim=(1.4, 1.6), rim_fill='#e6dfcd'):
        for y in (80, 90, 100):
            p.line(f'M48 {y} L 72 {y - 8}', 2.6, 'accent')
    with p.g(f'rotate({(0, 2, 0, -2)[fr]} 60 72)'):
        fluff = ('M34 64 C 16 60, 14 40, 30 34 C 26 16, 48 8, 58 18 C 68 6, 92 12, 90 30 C 106 34, 108 56, 90 62 '
                 'C 86 74, 70 78, 60 70 C 52 78, 38 76, 34 64 Z')
        with p.body(fluff, 'accent-light', rim=(3.4, 4)):
            p.fill(ell(46, 32, 16, 10), 'accent-pale', opacity=0.9)
            p.fill(ell(74, 30, 10, 6), 'accent-pale', opacity=0.7)
            for d in ('M34 48 C 40 40, 52 40, 56 48 C 58 53, 52 57, 48 53', 'M66 44 C 72 36, 86 38, 86 48', 'M54 62 C 60 56, 70 58, 74 64'):
                p.line(d, 2.0, SNOW, fine=True, opacity=0.9)
    twinkle(p, fr, [(98, 18, 6, SNOW, False), (18, 22, 4.5, SNOW, True), (104, 74, 3.5, SNOW, True)])


def pudding(p, fr):
    p.shape('M18 98 H102 C 100 107, 90 110, 80 110 H40 C 30 110, 20 107, 18 98 Z', 'accent', 2.4, rim=(2, 2.6))
    p.gleam('M28 102 H44', 1.8, 0.6)
    with p.g(f'translate(60 98) skewX({(0, 2.5, 0, -2.5)[fr]}) translate(-60 -98)'):
        custard = 'M42 46 H78 C 82 46, 84 50, 85 56 L 92 98 H28 L 35 56 C 36 50, 38 46, 42 46 Z'
        with p.body(custard, '#f8d76f', rim=(3, 3.4), rim_fill='#e8b548'):
            caramel = ('M26 40 H94 V60 C 88 60, 86 69, 79 67 C 74 65, 75 58, 69 58 C 63 58, 64 67, 57 67 '
                       'C 50 67, 52 58, 45 59 C 40 60, 41 67, 35 65 L 26 60 Z')
            p.fill(caramel, '#a4602c')
            p.fill('M26 40 H94 V50 H26 Z', '#bd7436')
            p.fill('M41 62 L 46 62 L 43 96 L 37 96 Z', SNOW, opacity=0.4)
        p.face(60, 80)
        cream = 'M45 47 C 42 39, 49 34, 54 37 C 53 28, 67 28, 66 37 C 71 34, 78 39, 75 47 Z'
        p.shape(cream, SNOW, 2.2, rim=(1.8, 2.2), rim_fill='#ece4d0')
        p.line('M64 26 C 64 18, 68 14, 74 13', 1.8)
        with p.body(circ(60, 27, 6.5), RED, 2.2, rim=(1.6, 2)):
            pass
        p.fill(circ(58, 25, 1.3), SNOW, opacity=0.85, fine=True)


def ice_cream(p, fr):
    with p.body('M40 64 L 60 114 L 80 64 Z', BISCUIT, rim=(2.4, 2.8), rim_fill='#c9954c'):
        for i in range(-2, 6):
            p.line(f'M{36 + i * 9} 62 L {56 + i * 9} 112', 1.6, '#b9843e', fine=True)
            p.line(f'M{84 - i * 9} 62 L {64 - i * 9} 112', 1.6, '#b9843e', fine=True)
    with p.g(f'rotate({(0, 1.5, 0, -1.5)[fr]} 60 66)'):
        low = ('M39 52 C 38 30, 82 30, 81 52 C 82 62, 76 63, 75 58 C 74 54, 69 55, 69 60 C 69 67, 62 67, 62 60 '
               'C 62 56, 56 56, 56 60 C 55 65, 49 64, 50 58 C 49 54, 44 58, 42 58 C 40 58, 39 55, 39 52 Z')
        with p.body(low, '#f9bccb', rim=(3, 3.4)):
            for x, y, a, c in [(50, 44, 30, GOLD), (68, 42, -40, SKY), (60, 50, 80, SNOW), (74, 50, 20, GOLD)]:
                with p.g(f'rotate({a} {x} {y})'):
                    p.line(f'M{x - 2} {y} H{x + 2}', 2.0, c, fine=True)
        with p.body(circ(60, 27, 15.5), '#fdf0c4', rim=(2.8, 3.2), rim_fill='#ecd591'):
            syrup = ('M46 20 C 49 8, 71 8, 74 20 C 74 24, 70 25, 69 21 C 68 19, 65 20, 65 23 C 64 28, 58 28, 58 23 '
                     'C 57 20, 54 21, 53 23 C 51 26, 46 24, 46 20 Z')
            p.fill(syrup, 'accent')
        p.gleam('M46 32 C 46 28, 48 25, 51 24', 2.2, 0.8)
        p.gleam('M43 48 C 43 42, 46 38, 50 37', 2.2, 0.7)
        with p.g('rotate(24 78 12)'):
            p.shape(rrect(74, 2, 8, 20, 2), BISCUIT, 2.0, rim=(1.2, 1.4), rim_fill='#c9954c')
    p.shape('M35 60 H85 V67 Q 79 72 73 67 Q 66 72 60 67 Q 54 72 47 67 Q 41 72 35 67 Z', '#efc988', 2.2, rim=(1.4, 1.8), rim_fill='#d3a45c')


def cupcake(p, fr):
    with p.body('M35 68 H85 L 78 108 H42 Z', 'accent', rim=None):
        for i in range(5):
            x = 35 + i * 12.5
            p.fill(f'M{f(x)} 66 H{f(x + 6.25)} L {f(42 + (x + 6.25 - 35) * 0.72)} 110 H{f(42 + (x - 35) * 0.72)} Z', 'accent-dark', opacity=0.45)
        p.fill('M35 66 H85 V71 H35 Z', SNOW, opacity=0.3)
    with p.g(f'rotate({(0, 1.5, 0, -1.5)[fr]} 60 68)'):
        tiers = [
            'M29 66 C 24 56, 33 47, 43 51 C 50 42, 70 42, 77 51 C 87 47, 96 56, 91 66 C 92 73, 28 73, 29 66 Z',
            'M39 50 C 35 41, 43 33, 51 37 C 55 30, 66 30, 69 37 C 77 33, 85 41, 81 50 C 81 56, 39 56, 39 50 Z',
            'M49 36 C 46 28, 53 22, 60 15 C 65 22, 74 28, 71 36 C 71 41, 49 41, 49 36 Z',
        ]
        for tier in tiers:
            p.shape(tier, '#fcd5de', 2.4, rim=(2.6, 3), rim_fill='#f2a5b8')
        for d in ('M38 60 C 50 56, 70 56, 82 60', 'M46 45 C 54 42, 66 42, 74 45', 'M55 31 C 58 29, 62 29, 65 31'):
            p.line(d, 1.6, '#f2a5b8', fine=True)
        for x, y, a, c in [(40, 62, 30, GOLD), (54, 64, -30, SKY), (70, 63, 50, 'accent'), (82, 62, -20, GOLD), (48, 47, 60, 'accent'), (66, 48, 10, SKY), (72, 46, -50, GOLD)]:
            with p.g(f'rotate({a} {x} {y})'):
                p.line(f'M{x - 2.2} {y} H{x + 2.2}', 2.2, c, fine=True)
        p.line('M62 12 C 62 6, 66 3, 71 3', 1.8)
        p.shape(circ(60, 14, 6.5), RED, 2.2, rim=(1.6, 2))
        p.fill(circ(58, 12, 1.3), SNOW, opacity=0.85, fine=True)


def cake_slice(p, fr):
    p.shape('M8 95 H112 C 110 105, 100 110, 88 110 H32 C 20 110, 10 105, 8 95 Z', 'accent', 2.4, rim=(2, 2.6))
    p.gleam('M20 100 H38', 1.8, 0.6)
    with p.body('M18 62 L 100 60 V 95 L 18 96 Z', '#f6dc98', rim=(2.6, 3), rim_fill='#e3bd66'):
        p.fill('M10 74 L 110 72 V 78 L 10 80 Z', WHITE)
        p.fill('M10 86 L 110 84 V 88 L 10 90 Z', WHITE)
        for x in (34, 54, 74, 92):
            p.fill(circ(x, 76.5, 3), BERRY)
        drips = ('M10 56 H110 V66 C 104 72, 98 72, 96 66 C 94 62, 86 63, 84 68 C 82 74, 74 74, 72 68 C 70 63, 62 64, 60 69 '
                 'C 58 75, 50 75, 48 69 C 46 64, 38 65, 36 69 C 34 73, 28 72, 27 67 L 10 66 Z')
        p.fill(drips, ROSE)
    top = 'M18 62 L 84 42 L 100 60 Z'
    p.shape(top, PINK, 2.4, rim=(2, 2.4), rim_fill=ROSE)
    with p.g(f'rotate({(0, -2, 0, 2)[fr]} 76 54)'):
        p.shape('M64 55 C 61 48, 68 44, 72 46 C 72 39, 84 39, 84 46 C 90 44, 94 52, 88 56 C 84 59, 68 59, 64 55 Z', SNOW, 2.2, rim=(1.8, 2.2), rim_fill='#ece4d0')
        with p.body('M78 47 C 69 43, 67 32, 74 29 C 76 28, 80 28, 82 29 C 89 32, 87 43, 78 47 Z', BERRY, 2.2, rim=(1.8, 2.2)):
            for x, y in [(74, 36), (80, 35), (77, 41)]:
                p.fill(drop(x, y, 1.1), GOLD_L, fine=True)
        p.shape(leaf(78, 30, 200, 8, 3), GREEN, 1.6, rim=None)
        p.shape(leaf(78, 30, 340, 8, 3), GREEN, 1.6, rim=None)
    p.gleam('M30 62 L 60 53', 2.0, 0.7)


# ---- 꽃과 마음

def sunflower(p, fr):
    p.tube('M60 60 C 57 80, 63 96, 60 114', LEAF, 3.4, 1.9)
    for ang, y in ((205, 96), (-25, 88)):
        d = leaf(60, y, ang, 26, 9)
        p.shape(d, GREEN, 2.2, rim=(1.6, 2))
    with p.g(f'rotate({(0, 4, 0, -4)[fr]} 60 42)'):
        if not p.small:
            for i in range(14):
                p.shape(leaf(60, 42, i * 360 / 14 + 13, 31, 6.5), '#efa53c', 1.8, rim=None)
        for i in range(14):
            p.shape(leaf(60, 42, i * 360 / 14, 28, 6.5), '#fad455', 1.8, rim=(1, 1.3), rim_fill='#f0b53f')
        with p.body(circ(60, 42, 14.5), '#7d4b2b', 2.4, rim=(2.4, 2.8)):
            for i in range(18):
                ang = i * 2.4
                r = 3 + i * 0.62
                p.fill(circ(60 + r * math.cos(ang), 42 + r * math.sin(ang), 1.1), '#a9713f', fine=True)
        p.face(60, 40, 5, blush=False)


def cherry_blossom(p, fr):
    def flower(cx, cy, s, rot, fine=False):
        if fine and p.small:
            return
        for i in range(5):
            with p.g(f'translate({cx} {cy}) rotate({rot + i * 72}) scale({s})'):
                petal = 'M0 -3 C -11 -9, -12 -24, -5 -28 L 0 -23 L 5 -28 C 12 -24, 11 -9, 0 -3 Z'
                with p.body(petal, PINK, 2.0 / s, rim=(1.4, 1.8), rim_fill='#f6b4c5'):
                    p.fill(circ(0, 0, 14), ROSE, opacity=0.6)
        for i in range(5):
            a = math.radians(rot + 36 + i * 72)
            p.line(f'M{cx} {cy} L {f(cx + 9 * s * math.cos(a))} {f(cy + 9 * s * math.sin(a))}', 1.3, GOLD_D, fine=True)
            p.fill(circ(cx + 9 * s * math.cos(a), cy + 9 * s * math.sin(a), 1.5 * s), GOLD, fine=True)
        p.fill(circ(cx, cy, 3.4 * s), GOLD)

    branch = 'M8 104 C 30 96, 50 84, 64 66 C 72 56, 84 44, 100 38 L 103 44 C 88 50, 78 60, 71 70 C 56 90, 34 102, 11 111 Z'
    p.shape(branch, WOOD, 2.2, rim=(1.6, 2))
    p.shape('M26 84 C 20 78, 22 70, 28 68 C 34 70, 36 78, 30 86 Z', ROSE, 2.0, rim=None)
    p.shape(leaf(84, 52, 300, 12, 4), GREEN, 1.8, rim=None)
    flower(90, 30, 0.6, (10, 14, 10, 6)[fr], fine=False)
    flower(50, 56, 1.0, (0, 3, 0, -3)[fr])
    drift = [(18, 30), (20, 34), (23, 38), (21, 42)][fr]
    with p.g(f'translate({drift[0]} {drift[1]}) rotate({40 + fr * 14})'):
        p.shape('M0 -6 C 5 -3, 5 4, 0 7 C -5 4, -5 -3, 0 -6 Z', PINK, 1.6, rim=None)
    drift = [(102, 82), (100, 86), (97, 90), (99, 94)][fr]
    with p.g(f'translate({drift[0]} {drift[1]}) rotate({-30 - fr * 14})'):
        p.shape('M0 -5 C 4 -2, 4 3, 0 6 C -4 3, -4 -2, 0 -5 Z', PINK, 1.6, rim=None)


def clover(p, fr):
    p.tube('M60 58 C 62 78, 70 96, 84 110', LEAF, 3.0, 1.9)
    with p.g(f'rotate({(0, 3, 0, -3)[fr]} 60 56)'):
        for i in range(4):
            with p.g(f'rotate({45 + i * 90} 60 56)'):
                blade = 'M60 56 C 44 48, 40 28, 51 24 C 56 22, 60 26, 60 30 C 60 26, 64 22, 69 24 C 80 28, 76 48, 60 56 Z'
                with p.body(blade, GREEN, 2.4, rim=(2.2, 2.6), rim_fill=LEAF):
                    p.fill(ell(53, 34, 5, 7), '#93d48f', opacity=0.8)
                    p.line('M60 52 V34', 1.5, '#b8e6ae', fine=True)
        p.fill(circ(60, 56, 2.6), LEAF)
    twinkle(p, fr, [(98, 26, 7, GOLD, False), (20, 30, 5, GOLD, True), (26, 96, 4, GOLD, True)])


def love_letter(p, fr):
    with p.g(f'rotate({(-6, -4, -6, -8)[fr]} 60 66)'):
        with p.body(rrect(16, 36, 88, 60, 5), '#fbf3df', rim=(2.6, 3.2), rim_fill='#e6d8b6'):
            p.fill('M10 104 L 60 62 L 110 104 Z', '#f1e4c2')
            p.line('M16 96 L 52 66 M104 96 L 68 66', 2.0)
            for x in range(18, 108, 12):
                p.line(f'M{x} 96 l 5 -6', 3.0, 'accent', opacity=0.75, fine=True)
        with p.body('M17 37 H103 L 60 74 Z', '#fffaea', 2.2, rim=(2, 2.6), rim_fill='#efe2c2'):
            pass
        p.shape(circ(60, 72, 10), 'accent', 2.2, rim=(2, 2.4))
        p.fill(heart(60, 72.5, 0.85), CREAM)
        p.gleam('M52 68 C 53 65, 55 64, 57 63', 1.6, 0.7)
    lift = (0, -2, -4, -2)[fr]
    p.shape(heart(94, 22 + lift, 1.2), 'accent', 2.0, rim=(1.4, 1.8))
    p.shape(heart(108, 40 + lift * 0.6, 0.7), 'accent-light', 1.6, rim=None)
    twinkle(p, fr, [(22, 24, 5, GOLD, True)])


def heart_balloon(p, fr):
    with p.g(f'rotate({(-3, 0, 3, 0)[fr]} 60 116)'):
        sway = (1, -1, 1, -1)[fr]
        p.line(f'M60 88 C {60 - 6 * sway} 96, {60 + 6 * sway} 102, 60 110 C 58 113, 59 116, 61 118', 2.0)
        with p.g('rotate(14 72 104)'):
            p.shape(rrect(64, 98, 16, 11, 2.5), CREAM, 1.8, rim=(1.2, 1.4), rim_fill='#e3d6b4')
            p.fill(heart(72, 103.5, 0.42), 'accent')
        p.shape('M55 86 H65 L 63 93 H57 Z', 'accent-dark', 2.0, rim=None)
        with p.body(heart(60, 48, 4.7), 'accent', 2.8, rim=(4, 4.8)):
            p.fill(ell(42, 36, 13, 10), 'accent-mid', opacity=0.8)
        p.gleam('M33 42 C 33 31, 39 24, 48 23', 3.4, 0.9)
        p.fill(circ(36, 52, 1.8), SNOW, opacity=0.85, fine=True)
    twinkle(p, fr, [(102, 20, 6, GOLD, True), (16, 80, 4, GOLD, True)])


def gift_box(p, fr):
    with p.body(rrect(25, 58, 70, 50, 5), 'accent', rim=(3, 3.6)):
        for row, y in enumerate(range(66, 110, 10)):
            for x in range(30 + (row % 2) * 6, 96, 12):
                p.fill(circ(x, y, 1.8), 'accent-light', fine=True)
        p.fill('M52 54 H68 V112 H52 Z', GOLD)
        p.fill('M64 54 H68 V112 H64 Z', GOLD_D)
    p.line('M52 62 V108 M68 62 V108', 2.0)
    with p.body(rrect(20, 44, 80, 17, 4.5), 'accent', rim=(2.4, 3)):
        p.fill('M52 40 H68 V64 H52 Z', GOLD)
        p.fill('M64 40 H68 V64 H64 Z', GOLD_D)
        p.fill('M20 44 H100 V48 H20 Z', SNOW, opacity=0.3)
    p.line('M52 45 V60 M68 45 V60', 2.0)
    with p.g(f'rotate({(0, 2, 0, -2)[fr]} 60 44)'):
        p.shape('M56 44 C 50 54, 44 58, 38 60 L 40 52 L 34 50 C 44 48, 52 46, 56 44 Z', GOLD, 2.0, rim=(1.2, 1.6), rim_fill=GOLD_D)
        p.shape('M64 44 C 70 54, 76 58, 82 60 L 80 52 L 86 50 C 76 48, 68 46, 64 44 Z', GOLD, 2.0, rim=(1.2, 1.6), rim_fill=GOLD_D)
        p.shape('M60 44 C 52 22, 26 22, 30 38 C 32 48, 50 48, 60 44 Z', GOLD, 2.2, rim=(2, 2.6), rim_fill=GOLD_D)
        p.shape('M60 44 C 68 22, 94 22, 90 38 C 88 48, 70 48, 60 44 Z', GOLD, 2.2, rim=(2, 2.6), rim_fill=GOLD_D)
        p.shape(rrect(54, 37, 12, 11, 4), GOLD, 2.2, rim=(1.6, 2), rim_fill=GOLD_D)
        p.gleam('M38 34 C 40 29, 46 28, 50 30', 1.8, 0.8)
    twinkle(p, fr, [(104, 26, 6, GOLD, True), (14, 34, 4.5, GOLD, True)])


# ---- 특별한 선물

def candle(p, fr):
    flick = (0, 1, 0, -1)[fr]
    p.glow(60, 24, (30, 33, 30, 27)[fr], '#ffcf70', 0.75)
    p.line('M60 50 V38', 2.0)
    with p.g(f'rotate({flick * 5} 60 40)'):
        p.shape('M60 40 C 49 32, 54 19, 60 8 C 66 19, 71 32, 60 40 Z', '#f8a23c', 2.2, rim=(1.6, 2), rim_fill='#ee7f2c')
        p.fill('M60 38 C 54 32, 57 25, 60 19 C 63 25, 66 32, 60 38 Z', '#ffe58a')
    jar = rrect(30, 52, 60, 56, 9)
    with p.body(jar, '#fdf6e3', rim=(3, 3.6), rim_fill='#e6dcc0'):
        p.fill('M30 52 H90 V62 C 80 68, 70 60, 60 64 C 50 68, 40 60, 30 64 Z', '#fffdf4')
        p.fill('M36 56 H41 V104 H36 Z', SNOW, opacity=0.6)
    p.shape(rrect(27, 48, 66, 8, 4), ICE, 2.2, rim=(1.4, 1.8), rim_fill='#c3d3e0')
    with p.body(rrect(41, 70, 38, 26, 4), 'accent', 2.0, rim=(1.8, 2.2)):
        p.fill('M41 70 H79 V74 H41 Z', SNOW, opacity=0.3)
    p.fill(heart(60, 83, 0.95), CREAM)
    p.line(heart(60, 83, 0.95), 1.6)
    twinkle(p, fr, [(98, 30, 5, GOLD, True), (20, 40, 4, GOLD, True)])


def perfume(p, fr):
    bottle = 'M34 58 C 34 49, 42 46, 50 46 H70 C 78 46, 86 49, 86 58 V98 C 86 105, 81 110, 74 110 H46 C 39 110, 34 105, 34 98 Z'
    with p.body(bottle, '#f1f9fb', rim=(3, 3.6), rim_fill='#cfe2ea'):
        p.fill('M28 66 H92 V114 H28 Z', 'accent-light')
        p.fill('M28 66 H92 V70 H28 Z', 'accent-pale')
        p.fill('M76 60 H82 V110 H76 Z', 'accent-mid', opacity=0.6)
        p.fill('M40 52 H46 V106 H40 Z', SNOW, opacity=0.65)
    p.shape(rrect(46, 76, 28, 22, 4), WHITE, 2.0, rim=(1.4, 1.8), rim_fill='#e6dcc0')
    p.fill(heart(60, 87, 0.85), 'accent')
    p.shape(rrect(50, 36, 20, 12, 3), GOLD, 2.2, rim=(1.8, 2.2), rim_fill=GOLD_D)
    p.gleam('M54 39 V45', 1.6, 0.8)
    with p.body(circ(60, 23, 12.5), 'accent', 2.4, rim=(3, 3.6)):
        p.fill(ell(55, 18, 6, 5), 'accent-mid', opacity=0.9)
    p.gleam('M51 22 C 51 17, 54 14, 58 13', 2.2, 0.9)
    twinkle(p, fr, [(98, 28, 7, GOLD, False), (20, 44, 5, GOLD, True), (102, 78, 4, GOLD, True)])


def music_box(p, fr):
    lift = (0, -2, -4, -2)[fr]
    for x, y, dy in ((11, 34, lift), (101, 28, -4 - lift)):
        yy = y + dy
        p.line(f'M{x + 3} {yy} V{yy - 14} q 5 1 7 6', 2.0)
        p.fill(ell(x, yy, 3.6, 2.8), 'ink')
    with p.body(rrect(28, 18, 64, 46, 6), 'accent-dark', 2.4, rim=None):
        p.fill(rrect(34, 24, 52, 44, 3), '#d9eef6')
        p.line('M40 50 L 58 26 M52 54 L 74 26', 3.4, SNOW, opacity=0.65, fine=True)
    p.line('M34 58 V27 Q 34 24 37 24 H83 Q 86 24 86 27 V58', 1.6, fine=True)
    with p.g(f'translate(60 0) scale({(1, -1, 1, -1)[fr]} 1) translate(-60 0)'):
        p.line('M60 50 V60', 2.0, DARK)
        p.line('M52 37 Q 60 44 69 34', 1.8, DARK)
        p.line('M60 46 V38', 2.6, DARK)
        p.shape('M47 50 C 51 42, 69 42, 73 50 C 69 54, 51 54, 47 50 Z', 'accent-light', 1.8, rim=(1.2, 1.4))
        p.shape(circ(60, 33, 4.4), '#fde2cb', 1.8, rim=None)
        p.fill(circ(62.6, 29, 2.3), DARK)
    p.tube('M98 80 H108 V68', GOLD_D, 2.2, 1.8)
    p.shape(circ(108, 64, 4.6), GOLD, 2.0, rim=(1.2, 1.6), rim_fill=GOLD_D)
    with p.body(rrect(21, 58, 78, 47, 7), 'accent', rim=(3, 3.6)):
        p.fill('M21 58 H99 V63 H21 Z', SNOW, opacity=0.3)
        p.line('M17 68 H103', 2.0, GOLD)
        p.line('M17 96 H103', 2.0, GOLD)
    p.shape(circ(60, 82, 9.5), GOLD, 2.0, rim=(1.8, 2.2), rim_fill=GOLD_D)
    p.fill(heart(60, 82.5, 0.8), CREAM)
    p.shape(rrect(27, 103, 10, 7, 3), GOLD, 1.8, rim=None)
    p.shape(rrect(83, 103, 10, 7, 3), GOLD, 1.8, rim=None)
    twinkle(p, fr, [(104, 44, 5, GOLD, True), (14, 52, 4, GOLD, True)])


def ring(p, fr):
    with p.body('M27 62 V36 C 27 27, 34 22, 43 22 H77 C 86 22, 93 27, 93 36 V62 Z', 'accent-dark', 2.4, rim=None):
        p.fill('M33 66 V38 C 33 32, 38 28, 44 28 H76 C 82 28, 87 32, 87 38 V66 Z', '#fff4dc')
        p.fill('M33 28 H87 V33 H33 Z', '#efe0bd')
    p.glow(60, 40, (20, 23, 20, 17)[fr], SNOW, 0.9)
    p.tube(circ(60, 60, 12.5), GOLD, 3.6, 1.9)
    p.line('M51 54 A 11 11 0 0 1 57 49.5', 1.6, GOLD_L, fine=True)
    gem = 'M50 39 L 55 31 H65 L 70 39 L 60 50 Z'
    with p.body(gem, '#dff4fb', 2.2, rim=(1.8, 2.2), rim_fill='#a9d6ea'):
        p.fill('M55 31 H60 L 57 39 H50 Z', SNOW)
        p.fill('M57 39 H63 L 60 50 Z', '#f4fcff')
    p.line('M50 39 H70 M55 31 L 57 39 L 60 50 M65 31 L 63 39 L 60 50 M60 31 V39', 1.2, fine=True)
    with p.body(rrect(23, 62, 74, 44, 8), 'accent', rim=(3, 3.6)):
        p.fill('M32 60 C 32 72, 88 72, 88 60 Z', '#fff4dc')
        p.fill('M23 62 H97 V66 H23 Z', SNOW, opacity=0.25)
        p.line('M19 78 H101', 2.0, GOLD)
    p.line('M32 62 C 34 71, 86 71, 88 62', 2.0)
    p.shape(rrect(54, 72, 12, 10, 3), GOLD, 2.0, rim=(1.4, 1.8), rim_fill=GOLD_D)
    twinkle(p, fr, [(78, 30, 7, SNOW, False), (42, 36, 4.5, SNOW, False), (104, 50, 4.5, GOLD, True), (16, 52, 4, GOLD, True)])


# ---- 겨울

def mitten(p, fr):
    glove = 'M40 96 V54 C 40 34, 50 26, 60 26 C 70 26, 80 34, 80 54 V58 C 86 50, 96 50, 98 58 C 100 66, 92 74, 82 80 V96 Z'

    def one(fill, front):
        with p.body(glove, fill, rim=(3, 3.6)):
            if front:
                p.line('M36 62 l 8 -6 l 8 6 l 8 -6 l 8 6 l 8 -6 l 8 6', 2.4, CREAM, opacity=0.9)
                p.line('M36 72 l 8 -6 l 8 6 l 8 -6 l 8 6 l 8 -6 l 8 6', 2.4, CREAM, opacity=0.9)
                p.fill(ell(52, 38, 7, 5), 'accent-mid', opacity=0.8)
        if front:
            p.fill(heart(60, 44, 1.0), CREAM)
            p.line(heart(60, 44, 1.0), 1.6)
        with p.body(rrect(35, 90, 52, 18, 7), WHITE, 2.4, rim=(2, 2.6), rim_fill='#e6dcc0'):
            for x in range(43, 86, 8):
                p.line(f'M{x} 90 V108', 1.5, '#d6cab0', fine=True)

    p.line('M44 94 C 48 106, 72 106, 76 94', 1.8, fine=True)
    with p.g(f'translate(37 62) rotate({-14 + (0, -1.5, 0, 1.5)[fr]}) scale(-0.76 0.76) translate(-67 -67)'):
        one('accent-dark', False)
    with p.g(f'translate(80 60) rotate({10 + (0, 1.5, 0, -1.5)[fr]}) scale(0.84) translate(-67 -67)'):
        one('accent', True)
    twinkle(p, fr, [(102, 22, 6, SNOW, True), (16, 26, 4.5, SNOW, True)])


def snowman(p, fr):
    p.shape('M8 110 C 28 98, 92 98, 112 110 Z', SNOW, 2.2, rim=(2, 2.4), rim_fill=ICE)
    p.line('M38 78 L 20 64 M27 69 L 22 60 M27 69 L 18 70', 2.2)
    p.line('M82 78 L 100 64 M93 69 L 98 60 M93 69 L 102 70', 2.2)
    with p.body(circ(60, 84, 23), SNOW, rim=(3.6, 4.2), rim_fill=ICE):
        pass
    for y in (78, 90):
        p.fill(circ(60, y, 2.6), DARK)
        p.fill(circ(59.2, y - 0.8, 0.8), SNOW, fine=True)
    with p.g(f'rotate({(0, 1.5, 0, -1.5)[fr]} 60 62)'):
        with p.body(circ(60, 46, 17.5), SNOW, rim=(3, 3.6), rim_fill=ICE):
            pass
        p.fill(circ(53, 43, 2.3), DARK)
        p.fill(circ(67, 43, 2.3), DARK)
        for x, y in [(52, 52), (56, 54.5), (61, 55), (66, 53.5)]:
            p.fill(circ(x, y, 1.1), DARK)
        p.fill(ell(47, 49, 3.2, 2), 'accent', opacity=0.7)
        p.fill(ell(73, 48, 3.2, 2), 'accent', opacity=0.7)
        p.shape('M60 45 L 77 48.5 L 60 51 Z', '#f59a3c', 1.8, rim=None)
        with p.body('M40 55 C 50 64, 70 64, 80 55 L 83 63 C 72 73, 48 73, 37 63 Z', 'accent', 2.2, rim=(2, 2.4)):
            for x in (46, 56, 66, 76):
                p.line(f'M{x} 54 l -3 18', 2.6, 'accent-light', opacity=0.8)
        with p.body('M68 66 L 80 88 L 68 87 L 62 69 Z', 'accent', 2.0, rim=(1.6, 2)):
            p.line('M62 80 L 82 82', 2.6, 'accent-light', opacity=0.8)
        hat = '#3f3b47'
        p.shape(rrect(39, 26, 42, 7, 3.5), hat, 2.2, rim=(1.6, 2), rim_fill='#2b2832')
        with p.body(rrect(46, 5, 28, 23, 3), hat, 2.2, rim=(2.4, 2.8), rim_fill='#2b2832'):
            p.fill('M40 19 H80 V26 H40 Z', 'accent')
            p.fill('M50 8 H54 V19 H50 Z', SNOW, opacity=0.2)
    twinkle(p, fr, [(100, 24, 6, SNOW, False), (16, 32, 5, SNOW, True), (106, 86, 3.5, SNOW, True), (12, 88, 3.5, SNOW, True)])


def christmas_tree(p, fr):
    p.glow(60, 14, (18, 21, 18, 15)[fr], '#ffd766', 0.85)
    p.shape(rrect(53, 92, 14, 12, 2), BROWN, 2.2, rim=(1.4, 1.8))
    with p.body('M43 100 H77 L 74 115 H46 Z', 'accent', 2.2, rim=(2, 2.4)):
        p.fill('M43 100 H77 V104 H43 Z', 'accent-light')
    tiers = [
        'M60 50 L 97 94 C 89 99, 85 92, 79 97 C 73 102, 67 93, 60 98 C 53 103, 47 93, 41 97 C 35 101, 31 95, 23 94 Z',
        'M60 32 L 89 70 C 83 75, 79 68, 73 73 C 67 78, 63 71, 60 73 C 56 77, 53 69, 47 73 C 41 76, 37 71, 31 70 Z',
        'M60 14 L 81 46 C 75 51, 71 44, 67 49 C 63 53, 57 53, 53 49 C 49 44, 45 51, 39 46 Z',
    ]
    garlands = ['M28 84 C 46 94, 74 94, 92 82', 'M36 62 C 50 70, 70 70, 84 60', 'M46 40 C 54 46, 66 46, 75 38']
    for tier, garland in zip(tiers, garlands):
        with p.body(tier, '#4fa863', 2.4, rim=(3, 3.6), rim_fill='#37864d'):
            p.line(garland, 2.2, GOLD)
    bulbs = [(36, 87, 'accent'), (52, 91, GOLD), (70, 90, RED), (86, 85, SNOW), (44, 65, RED), (60, 69, 'accent'), (76, 64, GOLD), (52, 43, SNOW), (68, 42, 'accent')]
    for i, (x, y, color) in enumerate(bulbs):
        lit = (i + fr) % 2 == 0
        p.fill(circ(x, y, 4.1), DARK)
        p.fill(circ(x, y, 3.0), color, opacity=1 if lit else 0.75)
        p.fill(circ(x - 1, y - 1, 0.9), SNOW, fine=True)
    with p.g(f'rotate({(0, 6, 0, -6)[fr]} 60 14)'):
        p.shape(star5(60, 14, 11, 5), GOLD, 2.2, rim=(1.6, 2), rim_fill=GOLD_D)
    twinkle(p, fr, [(98, 34, 5, GOLD, True), (20, 44, 4.5, SNOW, True), (104, 66, 3.5, SNOW, True)])


# ---- 하늘

def moon(p, fr):
    cx, cy, big = 58, 60, 40
    p.glow(cx, cy, (58, 60, 58, 56)[fr], '#ffe08a', 0.65)
    p.glow(cx - 4, cy + 2, (45, 47, 45, 43)[fr], '#fff1b8', 0.9)
    p.shape(cloud(32, 99, 0.9), 'accent-pale', 2.0, rim=(1.8, 2.2))
    with p.g(f'rotate({(-2, 0, 2, 0)[fr]} {cx} {cy})'):
        # 그믐 쪽 윤곽을 점선으로 이어 보름달 자리를 보여 준다.
        if not p.small:
            p.out.append('<path d="M58 20 A 40 40 0 0 1 93.96 77.53" fill="none" stroke="#e0a82e" stroke-width="2.2" stroke-dasharray="0.1 6.2" opacity="0.9"/>')
        crescent = f'M58 20 A {big} {big} 0 1 0 93.96 77.53 A 34 34 0 1 1 58 20 Z'
        gold = p.gradient(26, 22, 84, 100, '#fff5c2', '#efa92b')
        with p.body(crescent, gold, 2.8, rim=(3.2, 3.8), rim_fill='#cf8a1c'):
            p.line(circ(74, 50, 37), 3.4, '#fffbe0', opacity=0.6)
            p.fill(ell(33, 48, 5, 4), '#eeb236', opacity=0.5)
            p.fill(ell(52, 91, 6.5, 4.5), '#eeb236', opacity=0.5)
            p.fill(ell(73, 87, 3.6, 2.6), '#eeb236', opacity=0.5)
            p.fill(ell(26, 62, 2.4, 2), '#eeb236', opacity=0.5)
        p.line('M23.5 66 A 35 35 0 0 1 46 27', 2.6, SNOW, fine=True, opacity=0.85)
        p.line('M30 66 Q 34.5 70.5 39 66', 2.0, DARK)
        p.line('M30 66 l -2.4 -1.6 M39 66 l 2.4 -1.6', 1.4, DARK, fine=True)
        p.line('M36 78 Q 39.5 81.5 43 78', 1.8, DARK)
        p.fill(ell(29, 76, 3.6, 2.3), 'accent', opacity=0.7)
        swing = (2, 0, -2, 0)[fr]
        with p.g(f'rotate({-swing * 2} 52 25)'):
            p.line('M52 25 V58', 1.3)
            p.shape(star5(52, 64, 6, 2.8), GOLD_L, 1.6, rim=(1, 1.2), rim_fill=GOLD)
        with p.g(f'rotate({swing * 2.5} 60 22)'):
            p.line('M60 22 L 66 38', 1.4)
            p.shape(star5(66, 46, 9.5, 4.4), GOLD, 2.0, rim=(1.4, 1.8), rim_fill=GOLD_D)
            p.fill(circ(64, 44, 1.2), SNOW, opacity=0.9, fine=True)
        flare = (1, 0.7, 0.95, 0.75)[fr]
        with p.g('rotate(45 58 20)'):
            p.spark(58, 20, 5.5 * flare, GOLD_L, fine=True)
        p.spark(58, 20, 11 * flare, SNOW)
    twinkle(p, fr, [(102, 20, 7, GOLD_L, False), (17, 24, 5.5, SNOW, False), (106, 102, 6, GOLD_L, False), (110, 58, 4, SNOW, True), (84, 110, 3.5, SNOW, True)])
    for i, (x, y) in enumerate([(86, 12), (10, 50), (98, 92), (30, 10)]):
        p.fill(circ(x, y, 1.5 if (i + fr) % 2 else 1), GOLD, fine=True)


def rainbow(p, fr):
    cx, cy = 60, 86
    bands = [(46, '#f28b82'), (39, '#fbb86c'), (32, '#fde58a'), (25, '#a9dba0'), (18, '#9cc9ee'), (11, None)]
    arch = f'M{cx - 46} {cy} A 46 46 0 0 1 {cx + 46} {cy} H{cx + 11} A 11 11 0 0 0 {cx - 11} {cy} Z'
    with p.body(arch, bands[0][1], 2.4, rim=None):
        for r, color in bands[1:-1]:
            p.fill(f'M{cx - r} {cy + 2} A {r} {r} 0 0 1 {cx + r} {cy + 2} Z', color)
        p.line(f'M{cx - 42.5} {cy} A 42.5 42.5 0 0 1 {cx + 42.5} {cy}', 2.0, SNOW, fine=True, opacity=0.45)
    bob = (0, -1, 0, 1)[fr]
    for x, y, s, smile in ((24, 90 + bob, 0.95, True), (96, 92 - bob, 0.95, False)):
        p.shape(cloud(x, y, s), SNOW, 2.4, rim=(2.4, 2.8), rim_fill=ICE)
        if smile:
            p.fill(circ(x - 5, y, 1.7), DARK)
            p.fill(circ(x + 4, y, 1.7), DARK)
            p.line(f'M{x - 2.5} {y + 3} Q {x - 0.5} {y + 5.5} {x + 1.5} {y + 3}', 1.5, DARK)
    p.shape(heart(60, 96 + bob, 0.9), 'accent', 1.8, rim=(1.2, 1.5))
    twinkle(p, fr, [(22, 30, 7, GOLD, False), (100, 34, 5.5, GOLD, False), (60, 22, 4, SNOW, True), (10, 60, 3.5, SNOW, True)])


# (종류, 화면에 읽히는 이름, 그리는 함수, 명암을 넣는지)
ITEMS = [
    ('pepero', '빼빼로', pepero, False),
    ('star', '작은 별', star, False),
    ('strawberry', '딸기', strawberry, True),
    ('cherry', '체리', cherry, True),
    ('watermelon', '수박', watermelon, True),
    ('onigiri', '주먹밥', onigiri, True),
    ('taiyaki', '붕어빵', taiyaki, True),
    ('pizza', '피자', pizza, True),
    ('burger', '햄버거', burger, True),
    ('coffee', '커피', coffee, True),
    ('bubble-tea', '버블티', bubble_tea, True),
    ('cotton-candy', '솜사탕', cotton_candy, True),
    ('pudding', '푸딩', pudding, True),
    ('ice-cream', '아이스크림', ice_cream, True),
    ('cupcake', '컵케이크', cupcake, True),
    ('cake-slice', '조각 케이크', cake_slice, True),
    ('sunflower', '해바라기', sunflower, True),
    ('cherry-blossom', '벚꽃', cherry_blossom, True),
    ('clover', '네잎클로버', clover, True),
    ('love-letter', '러브레터', love_letter, True),
    ('heart-balloon', '하트 풍선', heart_balloon, True),
    ('gift-box', '선물 상자', gift_box, True),
    ('candle', '향초', candle, True),
    ('perfume', '향수', perfume, True),
    ('music-box', '오르골', music_box, True),
    ('ring', '반지', ring, True),
    ('mitten', '벙어리장갑', mitten, True),
    ('snowman', '눈사람', snowman, True),
    ('christmas-tree', '트리', christmas_tree, True),
    ('rainbow', '무지개', rainbow, True),
    ('moon', '초승달', moon, True),
]
# 먼저 넣은 두 가지는 흔들림 필터 이름에 번호가 붙어 있다.
LEGACY_FILTER = {'pepero': 'tod-dd-wob-snack-9-pepero', 'star': 'tod-dd-wob-snack-10-star'}


def frame(draw, uid, small, fr, cls=None, filt=None):
    pen = Pen(uid, small)
    draw(pen, fr)
    attrs = 'stroke-linecap="round" stroke-linejoin="round"'
    if filt:
        attrs += f' filter="url(#{filt})"'
    if cls:
        attrs += f' class="{cls}"'
    body = '\n'.join('    ' + line for line in pen.out)
    return f'  <g {attrs}>\n{body}\n  </g>\n', pen.defs


def defs_block(filters, extra):
    if not filters and not extra:
        return ''
    out = ['  <defs>']
    for fid, seed in filters:
        out.append(f'''    <filter id="{fid}" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="{seed}"/>
      <feDisplacementMap in="SourceGraphic" scale="1.6"/>
    </filter>''')
    out += ['    ' + line for line in extra]
    out.append('  </defs>')
    return '\n'.join(out) + '\n'


def render(kind, label, draw, toned, variant):
    """variant는 full(흔들리는 4프레임), sm(작은 4프레임), still(작은 정지 그림)이다."""
    head = HEAD.format(label=label, extra=TONE_STYLE if toned else '')
    small = variant != 'full'
    fid = LEGACY_FILTER.get(kind, f'tod-dd-wob-{kind}')
    groups, extra = [], []
    for fr in range(1 if variant == 'still' else 4):
        cls = None if variant == 'still' else f'tod-dd-fr tod-dd-fr{fr}'
        group, defs = frame(draw, f'tod-dd-{kind}-{variant}{fr}', small, fr, cls, f'{fid}-{fr}' if variant == 'full' else None)
        groups.append(group)
        extra += defs
    filters = [(f'{fid}-{i}', seed) for i, seed in enumerate(SEEDS)] if variant == 'full' else []
    return head + ('' if variant == 'still' else ANIM) + defs_block(filters, extra) + ''.join(groups) + '</svg>\n'


def single(kind, draw, small, fr, uid):
    """한 장에 모아 볼 때 쓰는 프레임 하나짜리 그림"""
    group, defs = frame(draw, uid, small, fr, None, None if small else f'{uid}-wob')
    filters = [] if small else [(f'{uid}-wob', SEEDS[fr])]
    return f'<svg viewBox="0 0 120 120">\n{defs_block(filters, defs)}{group}</svg>'


def write_all():
    for kind, label, draw, toned in ITEMS:
        for variant, path in (('full', f'{kind}.svg'), ('sm', f'{kind}-sm.svg'), ('still', os.path.join('still', f'{kind}.svg'))):
            with open(os.path.join(OUT, path), 'w') as fp:
                fp.write(render(kind, label, draw, toned, variant))
    print(f'{len(ITEMS)}종을 {OUT}에 썼습니다')


def write_sheet(path, dark, cols, only):
    ink, bg, card, line, text = ('#ecebe7', '#1c1b1a', '#262524', '#3a3836', '#ecebe7') if dark else ('#2d2b28', '#fbf9f5', '#ffffff', '#ebe6dc', '#2d2b28')
    cells = []
    for kind, label, draw, toned in ITEMS:
        if only and kind not in only:
            continue
        big = single(kind, draw, False, 0, f'q-{kind}-b')
        frames = ''.join(f'<div class="fr">{single(kind, draw, False, fr, f"q-{kind}-f{fr}")}</div>' for fr in (1, 2, 3))
        tiny = ''.join(f'<div class="{cls}">{single(kind, draw, True, 0, f"q-{kind}-{cls}")}</div>' for cls in ('s56', 's32'))
        cells.append(f'<div class="c"><div class="big">{big}</div><div class="row">{frames}{tiny}</div><b>{label}</b></div>')
    style = f'''body{{margin:0;background:{bg};color:{text};font-family:-apple-system,"Apple SD Gothic Neo",sans-serif;--color-ink:{ink}}}
.tod-dd-k{{stroke:var(--color-ink)}}.tod-dd-kf{{fill:var(--color-ink)}}.tod-dd-a{{fill:var(--doodle-accent)}}
.tod-dd-ad{{fill:color-mix(in srgb,var(--doodle-accent) 72%,#000)}}
{TONE_STYLE.replace(", #e27e73", "")}
.g{{display:grid;grid-template-columns:repeat({cols},1fr);gap:10px;padding:14px;--doodle-accent:#e27e73}}
.g .c:nth-child(3n){{--doodle-accent:#6f9fd8}}
.c{{background:{card};border:1px solid {line};border-radius:20px;padding:8px}}
.big svg{{width:100%;height:auto;display:block}}.row{{display:flex;align-items:center;gap:3px}}
.fr svg{{width:38px;height:38px}}.s56 svg{{width:48px;height:48px}}.s32 svg{{width:30px;height:30px}}b{{font-size:13px}}'''
    with open(path, 'w') as fp:
        fp.write(f'<!doctype html><meta charset="utf-8"><style>{style}</style><div class="g">{"".join(cells)}</div>')
    print(f'{path}에 썼습니다')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == '--sheet':
        option = lambda name: args[args.index(name) + 1] if name in args else None
        write_sheet(args[1], '--dark' in args, int(option('--cols') or 6), (option('--only') or '').split(',') if option('--only') else None)
    else:
        write_all()
