"""Build & process all Craft Assets for Concepts A, B, and C using fast C-level PIL operations.

Outputs into E:/dev/JumpGooberJumpWeb/remaster/concepts_reset/processed/:
  - Shared platform & foliage textures:
      stone_w1_horiz_albedo.png, stone_w1_horiz_normal.png
      stone_w1_vert_albedo.png,  stone_w1_vert_normal.png
      stone_w1_mass_albedo.png,  stone_w1_mass_normal.png
      grass_w1_strip.png
  - Concept A (Faithful Cut-Paper Lattice Diorama):
      conceptA_far.png, conceptA_mid.png, conceptA_near.png
  - Concept B kit cutouts (for Blender 5.1 Cycles 3D Physical Shadowbox):
      c2_wall.png, c2_tree_0..3.png, c2_canopy_0..2.png, c2_felt_0..2.png
  - Concept C (Theatrical Proscenium Shadowbox):
      conceptC_far.png, conceptC_mid.png, conceptC_near.png
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageMath, ImageDraw

ARTIFACT_DIR = Path(r"C:\Users\mooto\.gemini\antigravity-cli\brain\2fb00811-1e82-4502-8a00-c1cc40881cf8")
REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "remaster" / "concepts_reset" / "processed"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def find_artifact(prefix: str) -> Path:
    matches = sorted(ARTIFACT_DIR.glob(f"{prefix}*.jpg"))
    if not matches:
        raise FileNotFoundError(f"No artifact matching {prefix}*.jpg in {ARTIFACT_DIR}")
    return matches[-1]


def cover_resize(im: Image.Image, target_w: int, target_h: int, anchor_y: float = 0.5) -> Image.Image:
    """Aspect-preserving crop + Lanczos resize to exact target dimensions."""
    sw, sh = im.size
    target_ar = target_w / target_h
    src_ar = sw / sh
    if src_ar > target_ar:
        new_w = int(round(sh * target_ar))
        x0 = (sw - new_w) // 2
        im = im.crop((x0, 0, x0 + new_w, sh))
    elif src_ar < target_ar:
        new_h = int(round(sw / target_ar))
        y0 = int(round((sh - new_h) * anchor_y))
        y0 = max(0, min(sh - new_h, y0))
        im = im.crop((0, y0, sw, y0 + new_h))
    return im.resize((target_w, target_h), Image.Resampling.LANCZOS)


def key_green_fast(im_rgb: Image.Image, soft_felt: bool = False) -> Image.Image:
    """Fast C-level PIL chroma key for flat #00FF00 green with green-spill suppression."""
    r, g, b = [ch.convert("F") for ch in im_rgb.split()]
    rb_max = ImageMath.lambda_eval(lambda d: d["max"](d["r"], d["b"]), r=r, b=b)
    rb_min = ImageMath.lambda_eval(lambda d: d["min"](d["r"], d["b"]), r=r, b=b)
    # Green excess: <= 0 for purple/plum/pink/rose; ~255 for pure #00FF00
    ge = ImageMath.lambda_eval(lambda d: d["g"] - d["m"], g=g, m=rb_max)

    lo = 12.0 if soft_felt else 16.0
    hi = 92.0 if soft_felt else 62.0
    inv_span = 1.0 / (hi - lo)

    # Smooth alpha in [0, 1]
    a_f = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"](1.0 - (d["ge"] - lo) * inv_span, 1.0), 0.0),
        ge=ge,
    )
    if not soft_felt:
        # Crisp knife-cut cardstock edge tightening (kills JPEG chroma halo)
        a_f = ImageMath.lambda_eval(
            lambda d: d["max"](d["min"]((d["a"] - 0.12) / 0.82, 1.0), 0.0),
            a=a_f,
        )

    # Suppress green spill cleanly on all edge/semi-transparent pixels
    cap_g = ImageMath.lambda_eval(
        lambda d: 0.56 * d["mx"] + 0.36 * d["mn"],
        mx=rb_max,
        mn=rb_min,
    )
    out_r = ImageMath.lambda_eval(
        lambda d: d["min"](d["r"] * (1.0 + (1.0 - d["a"]) * 0.55), 255.0),
        r=r,
        a=a_f,
    )
    out_b = ImageMath.lambda_eval(
        lambda d: d["min"](d["b"] * (1.0 + (1.0 - d["a"]) * 0.55), 255.0),
        b=b,
        a=a_f,
    )
    out_g = ImageMath.lambda_eval(
        lambda d: d["min"](d["g"], d["cap"]),
        g=g,
        cap=cap_g,
    )
    blend_t = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"]((d["ge"] + 6.0) / 14.0, 1.0), 0.0),
        ge=ge,
    )
    final_g = ImageMath.lambda_eval(
        lambda d: d["g"] * (1.0 - d["t"]) + d["og"] * d["t"],
        g=g,
        og=out_g,
        t=blend_t,
    )
    a_u8 = ImageMath.lambda_eval(lambda d: d["a"] * 255.0, a=a_f).convert("L")
    if not soft_felt:
        # Tiny 1px edge cleanup to remove stray isolated compression specks
        a_u8 = a_u8.filter(ImageFilter.MedianFilter(3))

    return Image.merge("RGBA", (
        out_r.convert("L"),
        final_g.convert("L"),
        out_b.convert("L"),
        a_u8,
    ))


def key_magenta_fast(im_rgb: Image.Image) -> Image.Image:
    """Fast C-level PIL chroma key for flat #FF00FF magenta with magenta-spill suppression
    for ice-blue cardstock grass, sage wire stems, and glowing aqua-mint glass beads!
    """
    r, g, b = [ch.convert("F") for ch in im_rgb.split()]
    rb_min = ImageMath.lambda_eval(lambda d: d["min"](d["r"], d["b"]), r=r, b=b)
    # Magenta excess: ~255 for #FF00FF, <= 0 for ice-blue/teal/mint/sage!
    me = ImageMath.lambda_eval(lambda d: d["mn"] - d["g"], mn=rb_min, g=g)

    lo = 16.0
    hi = 104.0
    inv_span = 1.0 / (hi - lo)
    a_f = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"](1.0 - (d["me"] - lo) * inv_span, 1.0), 0.0),
        me=me,
    )
    a_f = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"]((d["a"] - 0.08) / 0.86, 1.0), 0.0),
        a=a_f,
    )

    # Unmix pure magenta (255, 0, 255) on semi-transparent edges!
    safe_a = ImageMath.lambda_eval(lambda d: d["max"](d["a"], 0.28), a=a_f)
    un_r = ImageMath.lambda_eval(lambda d: d["max"](d["min"]((d["r"] - 255.0 * (1.0 - d["a"])) / d["sa"], 255.0), 0.0), r=r, a=a_f, sa=safe_a)
    un_g = ImageMath.lambda_eval(lambda d: d["max"](d["min"](d["g"] / d["sa"], 255.0), 0.0), g=g, sa=safe_a)
    un_b = ImageMath.lambda_eval(lambda d: d["max"](d["min"]((d["b"] - 255.0 * (1.0 - d["a"])) / d["sa"], 255.0), 0.0), b=b, a=a_f, sa=safe_a)

    # Extra magenta spill removal on edge pixels: ice-blue/mint/sage NEVER has R > G + 4
    clean_r = ImageMath.lambda_eval(lambda d: d["min"](d["r"], d["g"] + 4.0), r=un_r, g=un_g)
    clean_b = ImageMath.lambda_eval(lambda d: d["min"](d["b"], d["g"] + 34.0), b=un_b, g=un_g)

    # Apply spill cleanup smoothly wherever me > -10 or alpha < 0.98
    spill_t = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"]((d["me"] + 12.0) / 18.0, 1.0), 0.0),
        me=me,
    )
    fr = ImageMath.lambda_eval(lambda d: d["r"] * (1.0 - d["t"]) + d["cr"] * d["t"], r=r, cr=clean_r, t=spill_t)
    fg = ImageMath.lambda_eval(lambda d: d["g"] * (1.0 - d["t"]) + d["ug"] * d["t"], g=g, ug=un_g, t=spill_t)
    fb = ImageMath.lambda_eval(lambda d: d["b"] * (1.0 - d["t"]) + d["cb"] * d["t"], b=b, cb=clean_b, t=spill_t)
    a_u8 = ImageMath.lambda_eval(lambda d: d["a"] * 255.0, a=a_f).convert("L")

    return Image.merge("RGBA", (
        fr.convert("L"),
        fg.convert("L"),
        fb.convert("L"),
        a_u8,
    ))


def add_cast_shadow_to_bg(bg_rgb: Image.Image, fg_rgba: Image.Image, dx: int = 8, dy: int = 12, blur: float = 9.0, opacity: float = 0.36, shadow_rgb=(57, 39, 64)) -> Image.Image:
    """Composite a crisp-yet-soft physical paper cast shadow from fg_rgba onto bg_rgb."""
    alpha = fg_rgba.split()[3]
    shifted = ImageChops.offset(alpha, dx, dy)
    # Clear wrapped strips from ImageChops.offset
    draw = ImageDraw.Draw(shifted)
    w, h = shifted.size
    if dx > 0:
        draw.rectangle([0, 0, dx, h], fill=0)
    if dy > 0:
        draw.rectangle([0, 0, w, dy], fill=0)
    blurred = shifted.filter(ImageFilter.GaussianBlur(radius=blur))
    scaled_a = blurred.point(lambda p: int(p * opacity))
    shadow_layer = Image.new("RGBA", (w, h), (*shadow_rgb, 0))
    shadow_layer.putalpha(scaled_a)
    out = bg_rgb.convert("RGBA")
    out = Image.alpha_composite(out, shadow_layer)
    return out.convert("RGB")


def add_hanging_mint_beads_on_layer(layer_rgba: Image.Image, target_xs: list[tuple[int, int, int]]) -> Image.Image:
    """Attach delicate tiny luminous mint glass beads on gossamer threads strictly to REAL
    detected branch undersides (scanning alpha downward from y_start) so zero threads float!
    target_xs = [(x, y_scan_start, count), ...] in 1024x1280 pixel coords.
    """
    overlay = Image.new("RGBA", layer_rgba.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    alpha = layer_rgba.split()[3]
    apix = alpha.load()
    w, h = layer_rgba.size
    import random
    rng = random.Random(2026)

    def find_branch_underside(x: int, y_start: int) -> int | None:
        x = max(2, min(w - 3, x))
        in_solid = False
        for y in range(max(0, y_start), min(h - 100, y_start + 340)):
            a = apix[x, y]
            if a > 200:
                in_solid = True
            elif in_solid and a < 30:
                # Verify there's actually open space below for at least 55px
                clear = True
                for cy in range(y + 4, min(h, y + 60), 6):
                    if apix[x, cy] > 80:
                        clear = False
                        break
                if clear:
                    return y - 2
                in_solid = False
        return None

    for (ax, ay_start, cnt) in target_xs:
        for i in range(cnt):
            bx = ax + int((i - (cnt - 1) * 0.5) * 24) + rng.randint(-4, 4)
            attach_y = find_branch_underside(bx, ay_start)
            if attach_y is None:
                continue
            blen = rng.randint(24, 58)
            r = rng.randint(4, 5)
            # Fine delicate sage-plum gossamer thread physically anchored into the branch paper
            draw.line([(bx, attach_y), (bx, attach_y + blen)], fill=(120, 134, 134, 175), width=1)
            # Subtle pastel mint glass halo
            draw.ellipse([bx - r * 2, attach_y + blen - r * 2, bx + r * 2, attach_y + blen + r * 2], fill=(182, 242, 232, 48))
            # Delicate pastel mint glass droplet bead
            draw.ellipse([bx - r, attach_y + blen - r, bx + r, attach_y + blen + r], fill=(192, 244, 228, 245))
            # Tiny crisp white catchlight
            sr = max(1, r // 2)
            draw.ellipse([bx - r // 2, attach_y + blen - r // 2, bx - r // 2 + sr, attach_y + blen - r // 2 + sr], fill=(255, 255, 255, 248))
    return Image.alpha_composite(overlay, layer_rgba)


def make_seamless_tile_and_normal(src_path: Path, albedo_dst: Path, normal_dst: Path, size: int = 1024, brighten: float = 1.0):
    """Create a seamless 1024x1024 tile (edge-blended only in outer 10% band) + subtle normal map."""
    im = Image.open(src_path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    if abs(brighten - 1.0) > 0.01:
        im = ImageEnhance.Brightness(im).enhance(brighten)

    # Create smooth periodic wrap mask (1.0 across center 80%, smooth cosine fade to 0 at edges)
    mask = Image.new("L", (size, size), 255)
    mpix = mask.load()
    margin = int(size * 0.11)
    lut = []
    for i in range(size):
        d = min(i, size - 1 - i)
        if d >= margin:
            lut.append(1.0)
        else:
            lut.append(0.5 - 0.5 * math.cos((d / margin) * math.pi))
    for y in range(size):
        ly = lut[y]
        for x in range(size):
            w = ly * lut[x]
            mpix[x, y] = int(w * 255)

    shifted = ImageChops.offset(im, size // 2, size // 2)
    seamless = Image.composite(im, shifted, mask)
    seamless.save(albedo_dst, "PNG")

    # Derive subtle tangent-space normal map from luminance using PIL filters (C-level!)
    gray = seamless.convert("L").filter(ImageFilter.GaussianBlur(radius=0.8))
    dx = gray.filter(ImageFilter.Kernel((3, 3), [-1, 0, 1, -2, 0, 2, -1, 0, 1], scale=4, offset=128))
    dy = gray.filter(ImageFilter.Kernel((3, 3), [-1, -2, -1, 0, 0, 0, 1, 2, 1], scale=4, offset=128))
    # Invert dx slightly to match Three.js tangent orientation, keep subtle strength (mix toward 128)
    nx = ImageMath.lambda_eval(lambda d: 128.0 + (128.0 - d["x"]) * 0.65, x=dx.convert("F")).convert("L")
    ny = ImageMath.lambda_eval(lambda d: 128.0 + (d["y"] - 128.0) * 0.65, y=dy.convert("F")).convert("L")
    nz = Image.new("L", (size, size), 242)
    Image.merge("RGB", (nx, ny, nz)).save(normal_dst, "PNG")
    print(f"Seamless tile + normal -> {albedo_dst.name}, {normal_dst.name}")


def make_seamless_grass_strip(rgba_im: Image.Image, dst_path: Path, out_w: int = 1024, out_h: int = 410):
    """Align the hand-snipped pale ice-blue fringe cleanly so the platform top edge sits right
    on the horizontal fringe top ridge (y=52% of strip), with clean edge wrap and ZERO ghosting!"""
    w, h = rgba_im.size
    bbox = rgba_im.getbbox()
    if bbox:
        # Trim 2% off left/right edges to avoid any clipped half-bud on the outer margin
        trim_x = int(w * 0.03)
        y0 = max(0, bbox[1] - 8)
        y1 = min(h, bbox[3] + 8)
        cropped = rgba_im.crop((trim_x, y0, w - trim_x, y1))
    else:
        cropped = rgba_im

    resized = cropped.resize((out_w, out_h), Image.Resampling.LANCZOS)
    # Cross-fade ONLY on the lower solid cardstock fringe band (y >= 50%), never ghosting upper buds!
    shifted = ImageChops.offset(resized, out_w // 2, 0)
    mask = Image.new("L", (out_w, out_h), 255)
    mpix = mask.load()
    margin = int(out_w * 0.035)
    band_y = int(out_h * 0.50)
    for y in range(band_y, out_h):
        for x in range(out_w):
            d = min(x, out_w - 1 - x)
            if d < margin:
                mpix[x, y] = int((0.5 - 0.5 * math.cos((d / margin) * math.pi)) * 255)
    tiled = Image.composite(resized, shifted, mask)
    tiled.save(dst_path, "PNG")
    print(f"Grass/dandelion strip -> {dst_path.name} ({tiled.size})")


def slice_sheet(rgba_im: Image.Image, prefix: str, rows: int, cols: int):
    w, h = rgba_im.size
    cw = w // cols
    ch = h // rows
    idx = 0
    for r in range(rows):
        for c in range(cols):
            cell = rgba_im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            bbox = cell.getbbox()
            if bbox:
                pad = 8
                trimmed = cell.crop((
                    max(0, bbox[0] - pad),
                    max(0, bbox[1] - pad),
                    min(cell.width, bbox[2] + pad),
                    min(cell.height, bbox[3] + pad),
                ))
                p = OUT_DIR / f"{prefix}_{idx}.png"
                trimmed.save(p, "PNG")
                print(f"Sliced cutout -> {p.name} ({trimmed.size})")
            idx += 1


def main():
    print("Processing all Nano Banana craft assets...")

    # 1. Shared photographic slate-blue layered cardstock rock textures + subtle normal maps
    # Slightly brighten +1.08 so under Three.js studio lighting they hit the exact crisp slate target!
    make_seamless_tile_and_normal(
        find_artifact("tex_slate_horiz_cardstock"),
        OUT_DIR / "stone_w1_horiz_albedo.png",
        OUT_DIR / "stone_w1_horiz_normal.png",
        size=1024,
        brighten=1.08,
    )
    make_seamless_tile_and_normal(
        find_artifact("tex_slate_vert_cardstock"),
        OUT_DIR / "stone_w1_vert_albedo.png",
        OUT_DIR / "stone_w1_vert_normal.png",
        size=1024,
        brighten=1.06,
    )
    # Mass variant: slightly scaled/rotated horizontal strata so square/large blocks feel rich & distinct
    horiz_im = Image.open(find_artifact("tex_slate_horiz_cardstock")).convert("RGB")
    mass_tmp = OUT_DIR / "_tmp_mass.png"
    horiz_im.transpose(Image.Transpose.FLIP_LEFT_RIGHT).save(mass_tmp)
    make_seamless_tile_and_normal(
        mass_tmp,
        OUT_DIR / "stone_w1_mass_albedo.png",
        OUT_DIR / "stone_w1_mass_normal.png",
        size=1024,
        brighten=1.06,
    )
    mass_tmp.unlink(missing_ok=True)

    # 2. Shared hand-snipped pale ice-blue grass fringe + delicate wire-and-glass dandelions strip
    grass_raw = Image.open(find_artifact("c1_grass_dandelions_magenta")).convert("RGB")
    grass_rgba = key_magenta_fast(grass_raw)
    make_seamless_grass_strip(grass_rgba, OUT_DIR / "grass_w1_strip.png", out_w=1024, out_h=410)

    # 3. Shared plush pink wool felt hills (near layer)
    felt_raw = cover_resize(Image.open(find_artifact("c1_near_pink_felt_chroma")).convert("RGB"), 1024, 1280, anchor_y=1.0)
    felt_rgba = key_green_fast(felt_raw, soft_felt=True)
    # Shift pink felt slightly up ~70px so the lush pink wool hills clearly rise behind the W1-1 ground floor!
    felt_lifted = Image.new("RGBA", (1024, 1280), (0, 0, 0, 0))
    felt_lifted.paste(felt_rgba, (0, -75))
    # Fill the bottom 75px cleanly by mirroring/extending the bottom pink felt edge so parallax never shows a gap!
    bot_strip = felt_rgba.crop((0, 1205, 1024, 1280)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    felt_lifted.paste(bot_strip, (0, 1205))
    felt_lifted.save(OUT_DIR / "shared_near_felt.png", "PNG")
    print("Saved shared_near_felt.png")

    # 4. CONCEPT A: Faithful Cut-Paper Lattice Diorama (closest to dirB_v2_mockup_w1_l1.png!)
    # Far: Luminous lavender cotton paper + pale lilac distant paper tree silhouettes (live GPU shadows cast onto it!)
    c1_far = cover_resize(Image.open(find_artifact("c1_far_lavender_forest")).convert("RGB"), 1024, 1280, anchor_y=0.5)
    c1_far = ImageEnhance.Brightness(c1_far).enhance(1.04)
    # Mid: Intricate crisscrossing branch lattice + hanging mint beads anchored strictly to real branch undersides!
    c1_lat_raw = cover_resize(Image.open(find_artifact("c1_mid_lattice_chroma")).convert("RGB"), 1024, 1280, anchor_y=0.5)
    c1_lat_rgba = key_green_fast(c1_lat_raw, soft_felt=False)
    c1_lat_rgba = add_hanging_mint_beads_on_layer(c1_lat_rgba, [
        (465, 200, 3),
        (560, 440, 3),
        (215, 360, 3),
        (815, 580, 3),
        (165, 720, 3),
        (745, 760, 3),
    ])
    c1_far.save(OUT_DIR / "conceptA_far.png", "PNG")
    c1_lat_rgba.save(OUT_DIR / "conceptA_mid.png", "PNG")
    felt_lifted.save(OUT_DIR / "conceptA_near.png", "PNG")
    print("Built Concept A layers (conceptA_far/mid/near.png)")

    # 5. CONCEPT C: Theatrical Paper-Theatre Proscenium Shadowbox (North Star dirB_env_worlds.png Panel 1!)
    # Far: Warm sunlit pearl-lavender backing with subtle distant lilac silhouettes (live GPU shadows cast onto it!)
    c2_wall = cover_resize(Image.open(find_artifact("c2_lavender_paper_wall")).convert("RGB"), 1024, 1280, anchor_y=0.5)
    c2_wall.save(OUT_DIR / "c2_wall.png", "PNG")
    c3_far_base = Image.blend(c1_far, c2_wall, 0.36)
    c3_far_base = ImageEnhance.Brightness(c3_far_base).enhance(1.04)

    c3_arch_raw = cover_resize(Image.open(find_artifact("c3_proscenium_arch_chroma")).convert("RGB"), 1024, 1280, anchor_y=0.15)
    c3_arch_rgba = key_green_fast(c3_arch_raw, soft_felt=False)
    c3_arch_rgba = add_hanging_mint_beads_on_layer(c3_arch_rgba, [
        (335, 280, 3),
        (685, 260, 3),
        (155, 520, 2),
        (855, 480, 2),
    ])
    c3_far_base.save(OUT_DIR / "conceptC_far.png", "PNG")
    c3_arch_rgba.save(OUT_DIR / "conceptC_mid.png", "PNG")
    felt_lifted.save(OUT_DIR / "conceptC_near.png", "PNG")
    print("Built Concept C layers (conceptC_far/mid/near.png)")

    # 6. CONCEPT B Kit Cutouts (for Blender 5.1 Cycles 3D Physical Shadowbox!)
    tree_kit_rgba = key_green_fast(Image.open(find_artifact("c2_tree_kit_chroma")).convert("RGB"), soft_felt=False)
    slice_sheet(tree_kit_rgba, "c2_tree", rows=1, cols=4)

    canopy_felt_raw = Image.open(find_artifact("c2_canopy_felt_kit_chroma")).convert("RGB")
    w_cf, h_cf = canopy_felt_raw.size
    canopy_top_rgba = key_green_fast(canopy_felt_raw.crop((0, 0, w_cf, h_cf // 2)), soft_felt=False)
    slice_sheet(canopy_top_rgba, "c2_canopy", rows=1, cols=3)
    felt_bot_rgba = key_green_fast(canopy_felt_raw.crop((0, h_cf // 2, w_cf, h_cf)), soft_felt=True)
    slice_sheet(felt_bot_rgba, "c2_felt", rows=1, cols=3)

    print("ALL CRAFT ASSETS PROCESSED CLEANLY!")


if __name__ == "__main__":
    main()
