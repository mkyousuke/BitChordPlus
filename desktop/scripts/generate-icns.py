import io
import math
import os
import struct
import sys
from PIL import Image, ImageDraw, ImageFilter


def make_squircle_mask(size: int, pad: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle(
        [pad, pad, size - pad - 1, size - pad - 1],
        radius=radius,
        fill=255,
    )
    return mask


def render_master_icon() -> Image.Image:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    official_png = os.path.join(root, "public", "icons", "default.png")

    S = 2048
    pad = int(S * 0.088)
    radius = int(S * 0.215)
    inner_size = S - 2 * pad

    base = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # Subtle macOS Dock drop shadow beneath the rounded-rect
    shadow_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow_layer)
    sdraw.rounded_rectangle(
        [pad, pad + 24, S - pad - 1, S - pad + 23],
        radius=radius,
        fill=(0, 0, 0, 105),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=32))
    base = Image.alpha_composite(base, shadow_layer)

    if os.path.isfile(official_png):
        art = Image.open(official_png).convert("RGBA").resize(
            (inner_size, inner_size), Image.Resampling.LANCZOS
        )
        fg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        fg.paste(art, (pad, pad))
        mask = make_squircle_mask(S, pad, radius)
        tile = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        tile.paste(fg, (0, 0), mask)
        rim = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        ImageDraw.Draw(rim).rounded_rectangle(
            [pad + 3, pad + 3, S - pad - 4, S - pad - 4],
            radius=radius - 3,
            outline=(255, 255, 255, 38),
            width=6,
        )
        tile = Image.alpha_composite(tile, rim)
        base = Image.alpha_composite(base, tile)
        return base.resize((1024, 1024), Image.Resampling.LANCZOS)

    # Rich dark plum/obsidian radial backdrop matching BitChord theme
    bg = Image.new("RGBA", (S, S), (12, 10, 14, 255))
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    gdraw.ellipse([int(S * 0.08), int(S * 0.04), int(S * 0.92), int(S * 0.88)], fill=(175, 12, 48, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=220))
    bg = Image.alpha_composite(bg, glow)

    # Clip backdrop to squircle with subtle top highlight rim
    mask = make_squircle_mask(S, pad, radius)
    tile = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    tile.paste(bg, (0, 0), mask)

    rim = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(rim)
    rdraw.rounded_rectangle(
        [pad + 3, pad + 3, S - pad - 4, S - pad - 4],
        radius=radius - 3,
        outline=(255, 255, 255, 38),
        width=6,
    )
    tile = Image.alpha_composite(tile, rim)
    base = Image.alpha_composite(base, tile)

    # Vibrant center BitChord circle (#ff0033 with warm highlight gradient)
    circle_r = int(S * 0.285)
    cx, cy = S // 2, S // 2
    cdraw = ImageDraw.Draw(base)

    # Soft outer glow around center circle
    c_glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    cgdraw = ImageDraw.Draw(c_glow)
    cgdraw.ellipse(
        [cx - circle_r - 24, cy - circle_r - 24, cx + circle_r + 24, cy + circle_r + 24],
        fill=(255, 0, 51, 95),
    )
    c_glow = c_glow.filter(ImageFilter.GaussianBlur(radius=48))
    base = Image.alpha_composite(base, c_glow)
    cdraw = ImageDraw.Draw(base)

    cdraw.ellipse(
        [cx - circle_r, cy - circle_r, cx + circle_r, cy + circle_r],
        fill=(255, 0, 51, 255),
    )

    # Subtle glossy top sheen on red disc
    sheen = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    shdraw = ImageDraw.Draw(sheen)
    shdraw.ellipse(
        [cx - int(circle_r * 0.85), cy - int(circle_r * 0.92), cx + int(circle_r * 0.85), cy + int(circle_r * 0.25)],
        fill=(255, 255, 255, 34),
    )
    c_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(c_mask).ellipse([cx - circle_r, cy - circle_r, cx + circle_r, cy + circle_r], fill=255)
    sheen_clipped = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sheen_clipped.paste(sheen, (0, 0), c_mask)
    base = Image.alpha_composite(base, sheen_clipped)
    cdraw = ImageDraw.Draw(base)

    # Crisp inner white ring matching public/favicon.svg
    ring_r = int(circle_r * 0.68)
    cdraw.ellipse(
        [cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r],
        outline=(255, 255, 255, 236),
        width=28,
    )

    # White play triangle (optically centered slightly right)
    tri_left = cx - int(circle_r * 0.20)
    tri_right = cx + int(circle_r * 0.34)
    tri_half_h = int(circle_r * 0.32)
    cdraw.polygon(
        [
            (tri_left, cy - tri_half_h),
            (tri_left, cy + tri_half_h),
            (tri_right, cy),
        ],
        fill=(255, 255, 255, 255),
    )

    return base.resize((1024, 1024), Image.Resampling.LANCZOS)


def png_bytes(img: Image.Image, size: int) -> bytes:
    resized = img if img.size == (size, size) else img.resize((size, size), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    resized.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def build_icns(out_path: str) -> None:
    master = render_master_icon()
    chunks = [
        (b"ic07", png_bytes(master, 128)),
        (b"ic08", png_bytes(master, 256)),
        (b"ic09", png_bytes(master, 512)),
        (b"ic10", png_bytes(master, 1024)),
    ]

    body = bytearray()
    for tag, data in chunks:
        body += struct.pack(">4sI", tag, 8 + len(data))
        body += data

    header = struct.pack(">4sI", b"icns", 8 + len(body))
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(header)
        f.write(body)


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "native", "macos", "AppIcon.icns")
    build_icns(out)
    print(f"ICNS généré : {out} ({os.path.getsize(out)} octets)")
