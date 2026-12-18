"""
Draws the app's icons into assets/: the check ring, teal on coffee, with a tenth of it used up.
Run with: python scripts/build-icons.py   (needs Pillow)

The colors are the "Teal on coffee" theme as src/domain/theme.ts derives it.
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

COFFEE = (0x40, 0x30, 0x26)
SUNK = (0x33, 0x27, 0x1E)
TEAL = (0x41, 0x8B, 0x86)
WHITE = (255, 255, 255)
SS = 4  # drawn this many times too large, then shrunk, for smooth edges


def ring_mask(size, diameter, stroke, used, whole=False):
    """The ring as a mask. `used` is the share gone, clockwise from twelve; `whole` gives the full groove."""
    s = size * SS
    mask = Image.new('L', (s, s), 0)
    d = diameter * SS
    box = [(s - d) / 2, (s - d) / 2, (s + d) / 2, (s + d) / 2]
    start = -90 if whole else -90 + 360 * used
    ImageDraw.Draw(mask).arc(box, start, 270, fill=255, width=round(stroke * SS))
    return mask


def shrink(image, size):
    return image.resize((size, size), Image.LANCZOS)


def paper(size):
    """A square of coffee paper, lit from above the way raised surfaces are in the app."""
    s = size * SS
    sheet = Image.new('RGB', (s, s), COFFEE)
    light = Image.new('L', (1, s), 0)
    shade = Image.new('L', (1, s), 0)
    for y in range(s):
        t = y / s
        light.putpixel((0, y), round(255 * 0.11 * max(0.0, 1 - t / 0.5) ** 1.6))
        shade.putpixel((0, y), round(255 * 0.22 * max(0.0, (t - 0.45) / 0.55) ** 1.8))
    sheet.paste(Image.new('RGB', (s, s), WHITE), mask=light.resize((s, s)))
    sheet.paste(Image.new('RGB', (s, s), (0, 0, 0)), mask=shade.resize((s, s)))
    return sheet


def ring_on(sheet, size, diameter, stroke, used):
    """Cut the groove into the sheet and lay the teal strip in it."""
    s = size * SS
    groove = ring_mask(size, diameter, stroke, 0, whole=True)
    sheet.paste(Image.new('RGB', (s, s), SUNK), mask=groove)
    # Shadow falling into the groove from its upper edges.
    drop = round(size * 0.012 * SS)
    inner = ImageChops.subtract(groove, ImageChops.offset(groove, 0, drop))
    inner = ImageChops.multiply(inner.filter(ImageFilter.GaussianBlur(drop * 0.6)), groove)
    sheet.paste(Image.new('RGB', (s, s), (0, 0, 0)), mask=inner.point(lambda v: round(v * 0.55)))
    # The strip itself is flat, as in the app.
    sheet.paste(Image.new('RGB', (s, s), TEAL), mask=ring_mask(size, diameter, stroke, used))
    return sheet


def cutout(size, diameter, stroke, used, color):
    """The strip alone on nothing."""
    s = size * SS
    layer = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    layer.paste(Image.new('RGBA', (s, s), color + (255,)), mask=ring_mask(size, diameter, stroke, used))
    return shrink(layer, size)


USED = 0.10
out = 'assets/'

# The plain square icon (older Android, the store, the web).
shrink(ring_on(paper(1024), 1024, 790, 137, USED), 1024).save(out + 'icon.png')

# Android's layered icon: the system crops the layers to its own shape, so the ring keeps to the middle.
shrink(paper(1024), 1024).save(out + 'android-icon-background.png')
def groove(size, diameter, stroke):
    """The shaded groove with its strip, on nothing: to lie on a ground of the same coffee."""
    layer = ring_on(Image.new('RGB', (size * SS, size * SS), COFFEE), size, diameter, stroke, USED)
    layer.putalpha(ring_mask(size, diameter, stroke, 0, whole=True))
    return shrink(layer, size)


groove(1024, 470, 82).save(out + 'android-icon-foreground.png')
cutout(1024, 470, 82, USED, WHITE).save(out + 'android-icon-monochrome.png')

# While the app starts: the same groove and strip on the coffee ground.
groove(1024, 560, 98).save(out + 'splash-icon.png')

# The status bar draws this in one color, so it is the ring alone, part used, in white.
cutout(96, 78, 15, 0.22, WHITE).save(out + 'notification-icon.png')

shrink(ring_on(paper(48), 48, 38, 7, USED), 48).save(out + 'favicon.png')
