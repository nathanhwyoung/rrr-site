"""Draws the site's favicon: a balloon-letter R with a small 3, "R cubed", for
Rivers Rule Radio. Writes ../img/favicon.png and ../img/phone-icon.png.

    python3 make_favicon.py          (needs Pillow)

Each letter is a line drawn with a fat round brush, three times: the shaded
side, the front, and a highlight. Positions are on a 512 x 512 square."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

INK = (10, 10, 10)
LAVENDER = ((74, 184, 255), (216, 208, 255))   # shaded side, front
PINK = ((236, 84, 190), (255, 190, 238))
MINT = ((20, 170, 80), (120, 250, 150))
SCALE = 2   # draw bigger, then shrink, for smooth edges


def curve(*p, steps=60):
    """Points along a cubic Bezier curve."""
    out = []
    for i in range(steps + 1):
        t = i / steps
        k = ((1-t)**3, 3*t*(1-t)**2, 3*t*t*(1-t), t**3)
        out.append(tuple(sum(k[j] * p[j][a] for j in range(4)) for a in (0, 1)))
    return out


R = [
    curve((84, 172), (80, 260), (84, 350), (92, 446)),                      # stem
    curve((84, 172), (330, 110), (330, 330), (96, 324)),                    # bowl
    curve((170, 322), (210, 360), (240, 400), (286, 440)),                  # leg
]
THREE = [
    curve((352, 66), (480, 26), (480, 140), (392, 134)),
    curve((392, 134), (510, 130), (480, 266), (346, 218)),
]


def brush(size, strokes, width, color, dx=0, dy=0, blur=0):
    layer = Image.new('L', (size, size))
    d = ImageDraw.Draw(layer)
    r = width / 2 * SCALE
    for stroke in strokes:
        for (x0, y0), (x1, y1) in zip(stroke, stroke[1:]):
            for i in range(8):
                x = (x0 + (x1-x0)*i/8 + dx) * SCALE
                y = (y0 + (y1-y0)*i/8 + dy) * SCALE
                d.ellipse((x-r, y-r, x+r, y+r), fill=255)
    if blur:
        layer = layer.filter(ImageFilter.GaussianBlur(blur * SCALE))
    out = Image.new('RGBA', (size, size), color + (0,))
    out.putalpha(layer)
    return out


def balloon(image, strokes, width, colors):
    side, front = colors
    body = brush(image.width, strokes, width, side)
    image.alpha_composite(body)
    for part in (brush(image.width, strokes, width * .72, front, width*.10, -width*.08, width*.07),
                 brush(image.width, strokes, width * .14, (255, 255, 255), width*.12, -width*.2, width*.05)):
        # keep the soft edges inside the letter
        alpha = Image.composite(part.getchannel('A'), Image.new('L', part.size), body.getchannel('A'))
        part.putalpha(alpha)
        image.alpha_composite(part)


def draw(three=MINT, rounded=True):
    n = 512 * SCALE
    image = Image.new('RGBA', (n, n))
    ImageDraw.Draw(image).rounded_rectangle((0, 0, n-1, n-1), n//6 if rounded else 0, fill=INK)
    balloon(image, R, 84, LAVENDER)
    balloon(image, THREE, 52, three)
    return image


if __name__ == '__main__':
    img = Path(__file__).resolve().parent.parent / 'img'
    draw().resize((96, 96), Image.LANCZOS).save(img / 'favicon.png', optimize=True)
    # An iPhone rounds the corners itself, so this one is a full square.
    draw(rounded=False).convert('RGB').resize((180, 180), Image.LANCZOS).save(img / 'phone-icon.png', optimize=True)
