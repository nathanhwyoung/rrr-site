"""Make the lo-fi logos the site uses, in img/logos/, from the logo
experiments in logo_exp/, which is next to the site's folder.

Each is saved at its own pixel size, and site.css enlarges it. The two whose
movement redraws the pixels (glitch and shine) become animated WebPs, with the
same movement as on the page where the logos were picked. Their "_still" copies are for visitors
who avoid motion.

    python3 _tools/make_site_logos.py
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image

SITE = Path(__file__).resolve().parent.parent
OUT = SITE / 'img' / 'logos'


def logo(name, size):
    picture = Image.open(SITE.parent / 'logo_exp' / f'{name}.png').convert('RGBA')
    return np.array(picture.resize((size, size), Image.NEAREST))


def save(name, pixels):
    Image.fromarray(pixels).save(OUT / f'{name}.webp', lossless=True, method=6, exact=False)


def save_moving(name, frames):
    """frames: [(pixels, milliseconds), ...]"""
    pictures = [Image.fromarray(pixels) for pixels, _ in frames]
    pictures[0].save(OUT / f'{name}.webp', save_all=True, append_images=pictures[1:],
                     duration=[ms for _, ms in frames], loop=0, lossless=True, method=6)


def random(seed):
    """The same "random" number, 0 to 1, every time for the same seed."""
    n = math.sin(seed * 127.1 + 3.7) * 43758.5453
    return n - math.floor(n)


def glitch(pixels, bursts=6):
    """Still for 5 seconds, then half a second of bands slipping sideways."""
    size = len(pixels)
    frames = []
    for burst in range(bursts):
        frames.append((pixels, 5000))
        for beat in range(burst * 44, burst * 44 + 4):
            slipped = np.zeros_like(pixels)
            for y in range(size):
                chance = random(math.floor(y / size * 14) + beat * 31)
                across = math.floor((random(chance * 999) - .5) * size * .16 + .5) if chance > .62 else 0
                x = np.arange(size) + across
                inside = (x >= 0) & (x < size)
                slipped[y, inside] = pixels[y, x[inside]]
            frames.append((slipped, 125))
    return frames


def shine(pixels, seconds=6, per_second=12):
    """A band of light passes over from left to right, then a pause."""
    size = len(pixels)
    y, x = np.mgrid[0:size, 0:size] / size
    frames = []
    for i in range(seconds * per_second):
        distance = np.abs((x + y * .5) - i / (seconds * per_second) * 3.2 + .3)
        light = np.where(distance < .05, 70, np.where(distance < .09, 32, 0))
        lit = pixels.copy()
        lit[..., :3] = np.clip(pixels[..., :3].astype(int) + light[..., None], 0, 255)
        lit[pixels[..., 3] == 0] = 0
        if frames and np.array_equal(frames[-1][0], lit):
            frames[-1] = (lit, frames[-1][1] + 1000 / per_second)
        else:
            frames.append((lit, 1000 / per_second))
    return [(lit, round(ms)) for lit, ms in frames]


OUT.mkdir(parents=True, exist_ok=True)
save('cga', logo('cga', 112))
save('split_channels', logo('split_channels', 144))
save('one_bit_still', logo('one_bit', 176))
save_moving('one_bit', glitch(logo('one_bit', 176)))
save('topo_still', logo('topo', 224))
save_moving('topo', shine(logo('topo', 224)))
