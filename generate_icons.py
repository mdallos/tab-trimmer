"""
Generates icon16.png, icon48.png, icon128.png.
Shape: browser tab — ear at top-left with rounded top corners,
       body below with square bottom corners, white 1px outline.
Effect: solid left half, Bayer block-dither dissolve on the right.
No external dependencies.
"""
import struct, zlib, os

BAYER = [
    [ 0,  8,  2, 10],
    [12,  4, 14,  6],
    [ 3, 11,  1,  9],
    [15,  7, 13,  5],
]

def in_rect(x, y, rx, ry, rw, rh):
    return rx <= x < rx + rw and ry <= y < ry + rh

def in_top_rounded_rect(x, y, rx, ry, rw, rh, r):
    """Rectangle with rounded TOP corners only; bottom corners stay square."""
    if rw <= 0 or rh <= 0:
        return False
    if not in_rect(x, y, rx, ry, rw, rh):
        return False
    r = min(r, rw // 2, rh // 2)
    if r <= 0:
        return True
    # top-left corner
    if x < rx + r and y < ry + r:
        return (x - (rx + r)) ** 2 + (y - (ry + r)) ** 2 <= r * r
    # top-right corner
    if x >= rx + rw - r and y < ry + r:
        return (x - (rx + rw - r)) ** 2 + (y - (ry + r)) ** 2 <= r * r
    return True

def make_tab_mask(size):
    s = size
    ear_h = max(3, s // 5)         # height of the tab ear
    ear_w = s // 2                  # width of the ear (left half)
    ear_r = max(1, ear_h // 2)     # top corner radius of the ear

    body_top = ear_h - 1            # 1-px overlap prevents gap at junction
    body_w   = s - max(1, s // 16) # body leaves a tiny right margin
    body_h   = s - body_top        # body goes to the bottom edge

    mask = []
    for y in range(s):
        row = []
        for x in range(s):
            # ear: rounded top corners, square bottom (connects to body)
            in_ear  = in_top_rounded_rect(x, y, 0, 0, ear_w, ear_h, ear_r)
            # body: all corners square (bottom-left / bottom-right stay sharp)
            in_body = in_rect(x, y, 0, body_top, body_w, body_h)
            row.append(in_ear or in_body)
        mask.append(row)
    return mask

def make_border_mask(mask, size):
    """A pixel is on the border if it is inside the shape but any of its
    8-connected neighbours is outside (or off-canvas)."""
    border = []
    for y in range(size):
        row = []
        for x in range(size):
            is_b = False
            if mask[y][x]:
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx, ny = x + dx, y + dy
                        if (nx < 0 or ny < 0 or
                                nx >= size or ny >= size or
                                not mask[ny][nx]):
                            is_b = True
            row.append(is_b)
        border.append(row)
    return border

def make_icon(size, R, G, B):
    SOLID_END = 0.45                 # solid left 45 %, dissolves right 55 %
    block = max(1, size // 16)       # dither block size (visible pixel squares)

    mask   = make_tab_mask(size)
    border = make_border_mask(mask, size)

    raw = bytearray()
    for y in range(size):
        raw.append(0)               # PNG scanline filter: None
        for x in range(size):
            if not mask[y][x]:
                raw += b'\x00\x00\x00\x00'
                continue

            frac      = x / size
            on_border = border[y][x]
            fill      = b'\xff\xff\xff\xff' if on_border else bytes([R, G, B, 255])

            if frac < SOLID_END:
                raw += fill
            else:
                t         = (frac - SOLID_END) / (1.0 - SOLID_END)
                bx        = (x // block) % 4
                by_idx    = (y // block) % 4
                threshold = (BAYER[by_idx][bx] + 0.5) / 16.0
                raw += fill if t < threshold else b'\x00\x00\x00\x00'

    def chunk(tag, data):
        body = tag + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xffffffff)

    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes(raw)))
            + chunk(b'IEND', b''))

os.makedirs('icons', exist_ok=True)
R, G, B = 26, 115, 232   # #1a73e8

for size in (16, 48, 128):
    path = f'icons/icon{size}.png'
    with open(path, 'wb') as f:
        f.write(make_icon(size, R, G, B))
    print(f'  wrote {path}')
print('Done.')
