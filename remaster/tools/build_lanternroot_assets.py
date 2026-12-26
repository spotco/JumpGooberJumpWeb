"""Process all World 1 Lanternroot Cathedral x Moonpetal Hybrid B Nano Banana craft assets
into runtime Three.js textures under assets/diorama/lanternroot/.

Outputs:
  Seamless PBR terrain textures (albedo + tangent normal):
    - origami_slate_albedo.png, origami_slate_normal.png
    - velvet_moss_albedo.png,   velvet_moss_normal.png
    - walnut_bark_albedo.png,   walnut_bark_normal.png
    - fungus_gills_albedo.png,  fungus_gills_normal.png
  Vertical ascent atmospheric backdrop:
    - sky_ascent_backdrop.png
  Crisp RGBA chroma-keyed cut-paper 3D architectural & botanical cutouts:
    - arch_left.png, arch_right.png, tree_mid_teal.png, branch_arch.png
    - fern_single.png, fern_cluster.png, canopy_cluster_a.png, canopy_cluster_b.png
    - root_cluster_a.png, root_cluster_b.png
  Crisp RGBA chroma-keyed magical craft props:
    - prop_bell_lantern.png, prop_sap_drop.png, prop_post_lantern.png
    - prop_toadstools.png, prop_shelf_fungi.png, prop_lotus_bud.png
  Plush felt overhang & Goal blossom layers:
    - moss_cap_strip.png
    - goal_blossom_back.png, goal_blossom_front.png
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageMath

ARTIFACT_DIR = Path(r"C:\Users\mooto\.gemini\antigravity-cli\brain\5a44aa3e-5fe0-4bdb-b00c-48978fdcbaad")
REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "assets" / "diorama" / "lanternroot"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def find_latest(glob_pattern: str) -> Path:
    matches = sorted(ARTIFACT_DIR.glob(glob_pattern))
    if not matches:
        raise FileNotFoundError(f"No artifact matching {glob_pattern} in {ARTIFACT_DIR}")
    return matches[-1]


def make_seamless_tile_and_normal(
    src_path: Path,
    albedo_dst: Path,
    normal_dst: Path,
    size: int = 1024,
    brighten: float = 1.0,
    normal_strength: float = 0.72,
    wrap_y: bool = True,
):
    im = Image.open(src_path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    if abs(brighten - 1.0) > 0.01:
        im = ImageEnhance.Brightness(im).enhance(brighten)

    mask = Image.new("L", (size, size), 255)
    mpix = mask.load()
    margin = int(size * 0.10)
    lut = [
        1.0 if min(i, size - 1 - i) >= margin else (0.5 - 0.5 * math.cos((min(i, size - 1 - i) / margin) * math.pi))
        for i in range(size)
    ]
    for y in range(size):
        ly = lut[y] if wrap_y else 1.0
        for x in range(size):
            mpix[x, y] = int(ly * lut[x] * 255)

    shifted = ImageChops.offset(im, size // 2, size // 2 if wrap_y else 0)
    seamless = Image.composite(im, shifted, mask)
    seamless.save(albedo_dst, "PNG")

    gray = seamless.convert("L").filter(ImageFilter.GaussianBlur(radius=0.85))
    dx = gray.filter(ImageFilter.Kernel((3, 3), [-1, 0, 1, -2, 0, 2, -1, 0, 1], scale=4, offset=128))
    dy = gray.filter(ImageFilter.Kernel((3, 3), [-1, -2, -1, 0, 0, 0, 1, 2, 1], scale=4, offset=128))
    nx = ImageMath.lambda_eval(lambda d: 128.0 + (128.0 - d["x"]) * normal_strength, x=dx.convert("F")).convert("L")
    ny = ImageMath.lambda_eval(lambda d: 128.0 + (d["y"] - 128.0) * normal_strength, y=dy.convert("F")).convert("L")
    nz = Image.new("L", (size, size), 238)
    Image.merge("RGB", (nx, ny, nz)).save(normal_dst, "PNG")
    print(f"Tile+Normal -> {albedo_dst.name}, {normal_dst.name}")


def key_magenta(im_rgb: Image.Image, soft_edge: bool = False, warm_subject: bool = False) -> Image.Image:
    """Clean C-level chroma key for flat #FF00FF magenta with full spill suppression."""
    r, g, b = [ch.convert("F") for ch in im_rgb.split()]
    rb_min = ImageMath.lambda_eval(lambda d: d["min"](d["r"], d["b"]), r=r, b=b)
    me = ImageMath.lambda_eval(lambda d: d["mn"] - d["g"], mn=rb_min, g=g)

    lo = 18.0 if soft_edge else 24.0
    hi = 112.0 if soft_edge else 88.0
    inv_span = 1.0 / (hi - lo)

    a_f = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"](1.0 - (d["me"] - lo) * inv_span, 1.0), 0.0),
        me=me,
    )
    if not soft_edge:
        a_f = ImageMath.lambda_eval(
            lambda d: d["max"](d["min"]((d["a"] - 0.10) / 0.85, 1.0), 0.0),
            a=a_f,
        )

    safe_a = ImageMath.lambda_eval(lambda d: d["max"](d["a"], 0.30), a=a_f)
    un_r = ImageMath.lambda_eval(lambda d: d["max"](d["min"]((d["r"] - 255.0 * (1.0 - d["a"])) / d["sa"], 255.0), 0.0), r=r, a=a_f, sa=safe_a)
    un_g = ImageMath.lambda_eval(lambda d: d["max"](d["min"](d["g"] / d["sa"], 255.0), 0.0), g=g, sa=safe_a)
    un_b = ImageMath.lambda_eval(lambda d: d["max"](d["min"]((d["b"] - 255.0 * (1.0 - d["a"])) / d["sa"], 255.0), 0.0), b=b, a=a_f, sa=safe_a)

    # Despill purple/magenta fringe cleanly while preserving warm walnut/gold or cool teal!
    if warm_subject:
        # Warm walnut/amber/gold never has blue > green + 6
        clean_b = ImageMath.lambda_eval(lambda d: d["min"](d["b"], d["g"] + 6.0), b=un_b, g=un_g)
        clean_r = un_r
    else:
        # Cool teal/emerald/walnut: cap excessive magenta spill where both R & B spike above G
        clean_r = ImageMath.lambda_eval(lambda d: d["min"](d["r"], d["g"] + 38.0), r=un_r, g=un_g)
        clean_b = ImageMath.lambda_eval(lambda d: d["min"](d["b"], d["g"] + 28.0), b=un_b, g=un_g)

    spill_t = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"]((d["me"] + 12.0) / 22.0, 1.0), 0.0),
        me=me,
    )
    fr = ImageMath.lambda_eval(lambda d: d["r"] * (1.0 - d["t"]) + d["cr"] * d["t"], r=r, cr=clean_r, t=spill_t)
    fg = ImageMath.lambda_eval(lambda d: d["g"] * (1.0 - d["t"]) + d["ug"] * d["t"], g=g, ug=un_g, t=spill_t)
    fb = ImageMath.lambda_eval(lambda d: d["b"] * (1.0 - d["t"]) + d["cb"] * d["t"], b=b, cb=clean_b, t=spill_t)
    a_u8 = ImageMath.lambda_eval(lambda d: d["a"] * 255.0, a=a_f).convert("L")
    if not soft_edge:
        a_u8 = a_u8.filter(ImageFilter.MedianFilter(3))

    return Image.merge("RGBA", (fr.convert("L"), fg.convert("L"), fb.convert("L"), a_u8))


def key_green_warm(im_rgb: Image.Image) -> Image.Image:
    """Clean C-level chroma key for flat #00FF00 green on warm amber/ivory/brass/brown props."""
    r, g, b = [ch.convert("F") for ch in im_rgb.split()]
    rb_max = ImageMath.lambda_eval(lambda d: d["max"](d["r"], d["b"]), r=r, b=b)
    ge = ImageMath.lambda_eval(lambda d: d["g"] - d["mx"], g=g, mx=rb_max)

    lo = 14.0
    hi = 72.0
    inv_span = 1.0 / (hi - lo)
    a_f = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"](1.0 - (d["ge"] - lo) * inv_span, 1.0), 0.0),
        ge=ge,
    )
    a_f = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"]((d["a"] - 0.10) / 0.85, 1.0), 0.0),
        a=a_f,
    )

    safe_a = ImageMath.lambda_eval(lambda d: d["max"](d["a"], 0.30), a=a_f)
    un_r = ImageMath.lambda_eval(lambda d: d["max"](d["min"](d["r"] / d["sa"], 255.0), 0.0), r=r, sa=safe_a)
    un_b = ImageMath.lambda_eval(lambda d: d["max"](d["min"](d["b"] / d["sa"], 255.0), 0.0), b=b, sa=safe_a)
    un_g = ImageMath.lambda_eval(lambda d: d["max"](d["min"]((d["g"] - 255.0 * (1.0 - d["a"])) / d["sa"], 255.0), 0.0), g=g, a=a_f, sa=safe_a)

    # Warm ivory/amber/copper/brass props never have G > R + 2
    clean_g = ImageMath.lambda_eval(lambda d: d["min"](d["g"], d["r"] * 0.96 + 2.0), g=un_g, r=un_r)
    spill_t = ImageMath.lambda_eval(
        lambda d: d["max"](d["min"]((d["ge"] + 16.0) / 24.0, 1.0), 0.0),
        ge=ge,
    )
    fr = ImageMath.lambda_eval(lambda d: d["r"] * (1.0 - d["t"]) + d["ur"] * d["t"], r=r, ur=un_r, t=spill_t)
    fg = ImageMath.lambda_eval(lambda d: d["g"] * (1.0 - d["t"]) + d["cg"] * d["t"], g=g, cg=clean_g, t=spill_t)
    fb = ImageMath.lambda_eval(lambda d: d["b"] * (1.0 - d["t"]) + d["ub"] * d["t"], b=b, ub=un_b, t=spill_t)
    a_u8 = ImageMath.lambda_eval(lambda d: d["a"] * 255.0, a=a_f).convert("L").filter(ImageFilter.MedianFilter(3))

    return Image.merge("RGBA", (fr.convert("L"), fg.convert("L"), fb.convert("L"), a_u8))


def slice_grid(rgba: Image.Image, names: list[str], rows: int, cols: int, max_dim: int = 768):
    w, h = rgba.size
    cw = w // cols
    ch = h // rows
    idx = 0
    for r in range(rows):
        for c in range(cols):
            if idx >= len(names):
                break
            cell = rgba.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            # Use tight alpha threshold > 18 to find clean bounding box
            a_bin = cell.split()[3].point(lambda p: 255 if p > 18 else 0)
            bbox = a_bin.getbbox()
            if bbox:
                pad = 8
                cropped = cell.crop((
                    max(0, bbox[0] - pad),
                    max(0, bbox[1] - pad),
                    min(cell.width, bbox[2] + pad),
                    min(cell.height, bbox[3] + pad),
                ))
            else:
                cropped = cell
            if max(cropped.size) > max_dim:
                scale = max_dim / max(cropped.size)
                cropped = cropped.resize(
                    (max(1, int(cropped.width * scale)), max(1, int(cropped.height * scale))),
                    Image.Resampling.LANCZOS,
                )
            dst = OUT_DIR / f"{names[idx]}.png"
            cropped.save(dst, "PNG")
            print(f"Cutout -> {dst.name} ({cropped.size})")
            idx += 1


def make_moss_cap_strip(src_path: Path, dst_path: Path, out_w: int = 1024, out_h: int = 256):
    raw = Image.open(src_path).convert("RGB")
    rgba = key_magenta(raw, soft_edge=True, warm_subject=False)
    a_bin = rgba.split()[3].point(lambda p: 255 if p > 22 else 0)
    bbox = a_bin.getbbox()
    if bbox:
        # Trim 2% left/right for clean edges, tight top/bottom with small padding
        trim_x = int(rgba.width * 0.02)
        y0 = max(0, bbox[1] - 4)
        y1 = min(rgba.height, bbox[3] + 6)
        cropped = rgba.crop((trim_x, y0, rgba.width - trim_x, y1))
    else:
        cropped = rgba
    resized = cropped.resize((out_w, out_h), Image.Resampling.LANCZOS)
    # Smooth horizontal wrap for seamless tiling across arbitrary platform widths
    shifted = ImageChops.offset(resized, out_w // 2, 0)
    mask = Image.new("L", (out_w, out_h), 255)
    mpix = mask.load()
    margin = int(out_w * 0.06)
    for x in range(out_w):
        d = min(x, out_w - 1 - x)
        if d < margin:
            v = int((0.5 - 0.5 * math.cos((d / margin) * math.pi)) * 255)
            for y in range(out_h):
                mpix[x, y] = v
    tiled = Image.composite(resized, shifted, mask)
    tiled.save(dst_path, "PNG")
    print(f"Moss cap strip -> {dst_path.name} ({tiled.size})")


def main():
    print("Building Lanternroot Cathedral x Moonpetal Hybrid B runtime assets...")

    # 1. Seamless macro craft textures + normal maps
    # Prefer v3 broad quiet origami slate if present!
    slate_src = sorted(ARTIFACT_DIR.glob("midnight_slate_origami_rock_texture_v3_*.jpg"))
    slate_path = slate_src[-1] if slate_src else find_latest("midnight_slate_origami_rock_texture_*.jpg")
    make_seamless_tile_and_normal(
        slate_path,
        OUT_DIR / "origami_slate_albedo.png",
        OUT_DIR / "origami_slate_normal.png",
        size=1024,
        brighten=1.08,
        normal_strength=0.62,
    )
    make_seamless_tile_and_normal(
        find_latest("wool_felt_moss_texture_*.jpg"),
        OUT_DIR / "velvet_moss_albedo.png",
        OUT_DIR / "velvet_moss_normal.png",
        size=1024,
        brighten=1.08,
        normal_strength=0.65,
    )
    make_seamless_tile_and_normal(
        find_latest("walnut_cardstock_bark_texture_*.jpg"),
        OUT_DIR / "walnut_bark_albedo.png",
        OUT_DIR / "walnut_bark_normal.png",
        size=1024,
        brighten=1.10,
        normal_strength=0.78,
    )
    make_seamless_tile_and_normal(
        find_latest("paper_mushroom_gills_texture_seamless_*.jpg"),
        OUT_DIR / "fungus_gills_albedo.png",
        OUT_DIR / "fungus_gills_normal.png",
        size=1024,
        brighten=1.04,
        normal_strength=0.80,
        wrap_y=False,
    )

    # 2. Tall vertical ascent atmospheric sky backdrop
    sky = Image.open(find_latest("lanternroot_cathedral_sky_backdrop_1798259967719.jpg")).convert("RGB")
    sky = sky.resize((1024, 1820), Image.Resampling.LANCZOS)
    sky.save(OUT_DIR / "sky_ascent_backdrop.png", "PNG")
    print(f"Sky backdrop -> sky_ascent_backdrop.png ({sky.size})")

    # 3. Cathedral tree arches & trunks (2x2 magenta sheet)
    arches_rgba = key_magenta(Image.open(find_latest("tree_arches_sheet_v2_*.jpg")).convert("RGB"), soft_edge=False)
    slice_grid(arches_rgba, ["arch_left", "arch_right", "tree_mid_teal", "branch_arch"], 2, 2, max_dim=820)

    # 4. Botanicals: ferns, canopy clusters, dangling roots (2x3 magenta sheet)
    bot_rgba = key_magenta(Image.open(find_latest("w1_botanicals_sheet_2x3_v2_*.jpg")).convert("RGB"), soft_edge=False)
    slice_grid(
        bot_rgba,
        ["fern_single", "fern_cluster", "canopy_cluster_a", "canopy_cluster_b", "root_cluster_a", "root_cluster_b"],
        2, 3, max_dim=640,
    )

    # 5. Magical craft props: bell lantern, sap drop, post lantern, toadstools, shelf fungi, lotus bud (2x3 green sheet)
    props_rgba = key_green_warm(Image.open(find_latest("w1_craft_props_sheet_2x3_v3_*.jpg")).convert("RGB"))
    slice_grid(
        props_rgba,
        ["prop_bell_lantern", "prop_sap_drop", "prop_post_lantern", "prop_toadstools", "prop_shelf_fungi", "prop_lotus_bud"],
        2, 3, max_dim=512,
    )

    # 6. Plush moss cap strip (magenta)
    moss_matches = sorted(ARTIFACT_DIR.glob("*moss*cap*.jpg")) + sorted(ARTIFACT_DIR.glob("*moss*strip*.jpg"))
    if moss_matches:
        make_moss_cap_strip(moss_matches[-1], OUT_DIR / "moss_cap_strip.png")
    else:
        print("WARN: moss cap strip not found yet")

    # 7. Goal lantern blossom cups (1x2 magenta sheet)
    goal_matches = sorted(ARTIFACT_DIR.glob("*goal*blossom*.jpg")) + sorted(ARTIFACT_DIR.glob("*lantern*blossom*.jpg"))
    if goal_matches:
        goal_rgba = key_magenta(Image.open(goal_matches[-1]).convert("RGB"), soft_edge=False)
        slice_grid(goal_rgba, ["goal_blossom_back", "goal_blossom_front"], 1, 2, max_dim=768)
    else:
        print("WARN: goal blossom sheet not found yet")

    # 8. Grounded dark mossy hollow floor bed (16:9 magenta cutout)
    floor_matches = sorted(ARTIFACT_DIR.glob("*midground_moss_floor*.jpg"))
    if floor_matches:
        fl_rgba = key_magenta(Image.open(floor_matches[-1]).convert("RGB"), soft_edge=True)
        a_bin = fl_rgba.split()[3].point(lambda p: 255 if p > 18 else 0)
        bbox = a_bin.getbbox()
        if bbox:
            fl_rgba = fl_rgba.crop((0, max(0, bbox[1] - 6), fl_rgba.width, fl_rgba.height))
        fl_rgba = fl_rgba.resize((1024, max(1, int(1024 * fl_rgba.height / fl_rgba.width))), Image.Resampling.LANCZOS)
        fl_rgba.save(OUT_DIR / "floor_hollow_bed.png", "PNG")
        print(f"Floor hollow bed -> floor_hollow_bed.png ({fl_rgba.size})")

    # 9. Sculpted multi-lobe organic bracket-fungus platform body (4:3 magenta cutout)
    fungus_matches = sorted(ARTIFACT_DIR.glob("bracket_fungus_platform*.jpg"))
    if fungus_matches:
        fg_rgba = key_magenta(Image.open(fungus_matches[-1]).convert("RGB"), soft_edge=False)
        a_bin = fg_rgba.split()[3].point(lambda p: 255 if p > 18 else 0)
        bbox = a_bin.getbbox()
        if bbox:
            pad = 6
            fg_rgba = fg_rgba.crop((
                max(0, bbox[0] - pad),
                max(0, bbox[1] - pad),
                min(fg_rgba.width, bbox[2] + pad),
                min(fg_rgba.height, bbox[3] + pad),
            ))
        fg_rgba.thumbnail((768, 768), Image.Resampling.LANCZOS)
        fg_rgba.save(OUT_DIR / "fungus_platform_body.png", "PNG")
        print(f"Fungus platform body -> fungus_platform_body.png ({fg_rgba.size})")

    print("ALL LANTERNROOT ASSETS BUILT!")


if __name__ == "__main__":
    main()
