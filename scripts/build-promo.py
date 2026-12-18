"""
Makes the store listing pictures in store/promo/ from app screenshots in store/raw/ (1080 wide, taken
with the phone's status bar hidden and a little empty room at the top of the header). Each is a screenshot with a band of colored paper laid across the
top or bottom, its edge on a slight slant, carrying a line of copy.
Run with: python scripts/build-promo.py   (needs Pillow)
"""
import colorsys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920  # 9:16, what Google Play asks of phone screenshots
SS = 2
FONTS = 'node_modules/@expo-google-fonts/'
HEAD = FONTS + 'archivo/800ExtraBold/Archivo_800ExtraBold.ttf'
BODY = FONTS + 'ibm-plex-sans/500Medium/IBMPlexSans_500Medium.ttf'
SLANT = 46   # how far the band's edge drops from one side to the other
PAD = 64


def hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb(h / 360, l / 100, s / 100)
    return (round(r * 255), round(g * 255), round(b * 255))


# shot, where the band sits, the band's depth at its shallow side, band color, text color, headline, line under it.
# The depths are set by eye so that the edge falls on a quiet part of each screen.
SHOTS = [
    ('checks', 'top', 400, hsl(176, 36, 40), hsl(24, 26, 12), 'Don’t drop grandma or your old school friends.', 'Set a loop, like every two months.'),
    ('people', 'top', 400, hsl(0, 0, 20), hsl(35, 28, 90), 'Family, friends. Even acquaintances.', ''),
    ('birthdays', 'top', 400, hsl(42, 50, 52), hsl(222, 28, 14), 'One place to remember all their birthdays.', ''),
    ('profile', 'bottom', 404, hsl(318, 26, 38), hsl(36, 28, 92), 'Stop forgetting what Steve majored in.', ''),
    ('tasks', 'top', 400, hsl(176, 36, 40), hsl(24, 26, 12), 'Obligatory to-do list...', ''),
    ('taskloops', 'top', 400, hsl(155, 37, 51), hsl(36, 28, 11), '...and tasks can loop too.', ''),
    ('theme', 'top', 400, hsl(72, 32, 46), hsl(60, 4, 11), 'Custom colors!', ''),
    ('checks2', 'bottom', 458, hsl(150, 30, 30), hsl(46, 30, 92), 'No account and no internet.', 'Big Tappa can never get your data.'),
]


LOW = {'birthdays'}


def wrap(draw, text, font, width):
    lines, line = [], ''
    for word in text.split():
        trial = f'{line} {word}'.strip()
        if draw.textlength(trial, font=font) <= width or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    return '\n'.join(lines + [line])


def make(shot, side, depth, band, ink, head, sub, flip):
    S = SS
    screen = Image.open(f'store/raw/{shot}.png').convert('RGB')
    screen = screen.resize((W * S, round(screen.height * W / screen.width) * S), Image.LANCZOS)
    canvas = Image.new('RGB', (W * S, H * S), band)
    shallow, deep = depth * S, (depth + SLANT) * S
    left, right = (shallow, deep) if flip else (deep, shallow)
    if side == 'top':
        # The screen starts at the band's shallow side; the deep side lies over the empty top of the app's header.
        # Usually the screen starts under the band. A shot in LOW sits with its foot on the picture's foot
        # instead, so the band lies over the top of the screen and what shows is further down the same screen.
        canvas.paste(screen, (0, H * S - screen.height if shot in LOW else shallow))
        shape = [(0, 0), (W * S, 0), (W * S, right), (0, left)]
        text_top, fall = 0, 1
    else:
        canvas.paste(screen, (0, 0))
        shape = [(0, H * S - left), (W * S, H * S - right), (W * S, H * S), (0, H * S)]
        text_top, fall = H * S - shallow, -1
    mask = Image.new('L', (W * S, H * S), 0)
    ImageDraw.Draw(mask).polygon(shape, fill=255)
    # The band is a sheet lying on the screen: it throws a soft shadow, wide and faint, then close and darker.
    for blur, shift, strength in ((34, 26, 0.30), (9, 7, 0.34)):
        shadow = ImageChops.offset(mask, 0, fall * shift * S).filter(ImageFilter.GaussianBlur(blur * S))
        canvas.paste(Image.new('RGB', canvas.size, (0, 0, 0)), mask=shadow.point(lambda v: round(v * strength)))
    sheet = Image.new('RGB', canvas.size, band)
    # Lit from above, like the app's raised surfaces.
    light = Image.new('L', (1, H * S), 0)
    for y in range(H * S):
        t = (y - (0 if side == 'top' else H * S - deep)) / deep
        light.putpixel((0, y), round(255 * 0.10 * max(0.0, 1 - max(0.0, t) / 0.6)))
    sheet.paste(Image.new('RGB', canvas.size, (255, 255, 255)), mask=light.resize(canvas.size))
    canvas.paste(sheet, mask=mask)
    draw = ImageDraw.Draw(canvas)
    # A hairline where the sheet's edge catches the light (top band: none, its edge faces down).
    if side == 'bottom':
        draw.line([shape[0], shape[1]], fill=tuple(min(255, c + 34) for c in band), width=2 * S)

    big = ImageFont.truetype(HEAD, 72 * S)
    small = ImageFont.truetype(BODY, 36 * S)
    head = wrap(draw, head, big, (W - 2 * PAD) * S)
    hb = draw.multiline_textbbox((0, 0), head, font=big, spacing=12 * S)
    gap = 26 * S if sub else 0
    sb = draw.multiline_textbbox((0, 0), sub, font=small, spacing=10 * S) if sub else (0, 0, 0, 0)
    block = (hb[3] - hb[1]) + gap + (sb[3] - sb[1])
    room = shallow if side == 'top' else shallow - 20 * S
    y = text_top + (shallow - room) + (room - block) // 2 - hb[1]
    draw.multiline_text((PAD * S, y), head, font=big, fill=ink, spacing=12 * S)
    if sub:
        faded = tuple(round(i * 0.8 + b * 0.2) for i, b in zip(ink, band))
        draw.multiline_text((PAD * S, y + hb[3] + gap - sb[1]), sub, font=small, fill=faded, spacing=10 * S)
    return canvas.resize((W, H), Image.LANCZOS)


for n, (shot, side, depth, band, ink, head, sub) in enumerate(SHOTS, 1):
    make(shot, side, depth, band, ink, head, sub, flip=n % 2 == 0).save(f'store/promo/{n:02d}-{shot}.png')

sheet = Image.new('RGB', (len(SHOTS) * 380 + 20, 696), (24, 24, 24))
for n, (shot, *_rest) in enumerate(SHOTS, 1):
    sheet.paste(Image.open(f'store/promo/{n:02d}-{shot}.png').resize((360, 640), Image.LANCZOS), (20 + (n - 1) * 380, 28))
sheet.save('store/promo/sheet.png')
