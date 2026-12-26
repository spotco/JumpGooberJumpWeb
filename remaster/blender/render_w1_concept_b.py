"""Concept B — Hybrid Blender 5.1 Cycles 3D Physical Shadowbox Studio.

Combines Nano Banana photographic hand-cut craft cutouts (cotton-rag lavender backing,
4 distinct layered cardstock storybook trees, 3 scalloped paper canopies, 3 plush fuzzy
wool felt hills) with REAL Blender Cycles 3D physical millimeter-gap shadow casting,
tight macro-photography directional studio lighting (crisp-edged shadows, ZERO muddy fog!),
and genuine 3D modeled hanging mint glass beads & radial wire-and-glass dandelions!

Outputs into remaster/concepts_reset/processed/:
  - conceptB_far.png  (cotton-rag lavender wall + distant lilac paper trees + crisp cross-layer shadows)
  - conceptB_mid.png  (transparent RGBA: layered plum/orchid trees + scalloped canopies + 3D hanging mint beads)
  - conceptB_near.png (transparent RGBA: layered plush pink wool felt hills + 3D wire-and-glass dandelions)
"""

import math
import random
from pathlib import Path
import bpy
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
PROC_DIR = REPO_ROOT / "remaster" / "concepts_reset" / "processed"


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_lin(hex_str: str):
    h = hex_str.lstrip("#")
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    try:
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type in ("OPTIX", "CUDA")
    except Exception:
        pass
    scene.cycles.device = "GPU"
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.cycles.transparent_max_bounces = 16
    scene.cycles.max_bounces = 8
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.0
    return scene


def setup_camera_and_lights(scene):
    # 1024x1280 portrait overscan (X: -5..+5, Y: -6.25..+6.25)
    cam_data = bpy.data.cameras.new("BCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 12.5
    cam_obj = bpy.data.objects.new("BCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, 14.0)
    scene.camera = cam_obj
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100

    # Clean bright soft studio bounce so luminous lavender stays airy & bright (never muddy!)
    world = bpy.data.worlds.new("BWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*hex_lin("#F6EFFA"), 1.0)
        bg.inputs["Strength"].default_value = 0.72
    scene.world = world

    # TIGHT upper-left macro studio key light -> CRISP, delicate millimeter-gap paper shadows!
    key_data = bpy.data.lights.new("MacroKey", type="AREA")
    key_data.shape = "DISK"
    key_data.size = 1.05
    key_data.energy = 265.0
    key_data.color = hex_lin("#FFF7EC")
    key_obj = bpy.data.objects.new("MacroKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-3.6, 4.8, 9.5)
    key_obj.rotation_euler = (Vector((0, 0, -0.5)) - key_obj.location).to_track_quat("-Z", "Y").to_euler()

    # Gentle warm-lavender lower-right fill to keep shadows soft plum rather than black
    fill_data = bpy.data.lights.new("MacroFill", type="AREA")
    fill_data.shape = "RECTANGLE"
    fill_data.size = 8.0
    fill_data.size_y = 8.0
    fill_data.energy = 115.0
    fill_data.color = hex_lin("#F3E5FA")
    fill_obj = bpy.data.objects.new("MacroFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (3.5, -3.0, 9.0)
    fill_obj.rotation_euler = (Vector((0, 0, -0.5)) - fill_obj.location).to_track_quat("-Z", "Y").to_euler()


def make_photo_card_mat(name, img_path: Path, alpha_cutout: bool = True, tint_hex=None, tint_mix=0.0, roughness=0.92, brightness=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = 0.08

    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(img_path), check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex.image = img
    tex.extension = "CLIP"

    col_out = tex.outputs["Color"]
    if tint_hex and tint_mix > 0.001:
        mix_t = nt.nodes.new("ShaderNodeMix")
        mix_t.data_type = "RGBA"
        mix_t.inputs["Factor"].default_value = tint_mix
        mix_t.inputs[7].default_value = (*hex_lin(tint_hex), 1.0)
        nt.links.new(col_out, mix_t.inputs[6])
        col_out = mix_t.outputs[2]

    if abs(brightness - 1.0) > 0.01:
        bc = nt.nodes.new("ShaderNodeHueSaturation")
        bc.inputs["Value"].default_value = brightness
        nt.links.new(col_out, bc.inputs["Color"])
        col_out = bc.outputs["Color"]

    nt.links.new(col_out, bsdf.inputs["Base Color"])
    if alpha_cutout:
        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, img.size[0], img.size[1]


def add_photo_card(collection, name, img_path: Path, x, y, z, height, flip_x=False, rot_z=0.0, alpha_cutout=True, tint_hex=None, tint_mix=0.0, brightness=1.0):
    mat, iw, ih = make_photo_card_mat(f"Mat_{name}", img_path, alpha_cutout=alpha_cutout, tint_hex=tint_hex, tint_mix=tint_mix, brightness=brightness)
    aspect = iw / max(1, ih)
    w = height * aspect
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(x, y, z))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (-w if flip_x else w, height, 1.0)
    obj.rotation_euler = (0.0, 0.0, rot_z)
    obj.data.materials.append(mat)
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def make_solid_mat(name, hex_c, rough=0.45, metal=0.0, emissive=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*hex_lin(hex_c), 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emissive and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*hex_lin(emissive[0]), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive[1]
    return mat


def add_hanging_beads(collection, name, ax, ay, z, count, wire_mat, bead_mat, rng):
    for i in range(count):
        bx = ax + (i - (count - 1) * 0.5) * 0.24 + rng.uniform(-0.04, 0.04)
        length = rng.uniform(0.32, 0.78)
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.008, depth=length, location=(bx, ay - length * 0.5, z))
        th = bpy.context.active_object
        th.data.materials.append(wire_mat)
        for c in list(th.users_collection):
            c.objects.unlink(th)
        collection.objects.link(th)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=rng.uniform(0.052, 0.072), location=(bx, ay - length, z + 0.01))
        bd = bpy.context.active_object
        bd.data.materials.append(bead_mat)
        for c in list(bd.users_collection):
            c.objects.unlink(bd)
        collection.objects.link(bd)


def add_dandelion_lamp(collection, name, x, y, z, height, lean, is_starburst, wire_mat, bead_mat, glow_mat):
    stem_pts = [
        (x, y, z),
        (x + lean * 0.45, y + height * 0.4, z + 0.02),
        (x - lean * 0.12, y + height * 0.72, z + 0.03),
        (x + lean * 0.65, y + height, z + 0.04),
    ]
    cd = bpy.data.curves.new(f"{name}_St", type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = 0.015
    sp = cd.splines.new("BEZIER")
    sp.bezier_points.add(len(stem_pts) - 1)
    for i, p in enumerate(stem_pts):
        sp.bezier_points[i].co = p
        sp.bezier_points[i].handle_left_type = "AUTO"
        sp.bezier_points[i].handle_right_type = "AUTO"
    cd.materials.append(wire_mat)
    collection.objects.link(bpy.data.objects.new(f"{name}_St", cd))

    tip = stem_pts[-1]
    mid = stem_pts[1]
    for side in (-1, 1):
        lc = bpy.data.curves.new(f"{name}_Lf_{side}", type="CURVE")
        lc.dimensions = "3D"
        lc.bevel_depth = 0.012
        lsp = lc.splines.new("BEZIER")
        lpts = [
            (mid[0], mid[1], mid[2]),
            (mid[0] + side * 0.22, mid[1] + 0.14, mid[2] + 0.01),
            (mid[0] + side * 0.30, mid[1] + 0.01, mid[2] + 0.01),
            (mid[0], mid[1] - 0.02, mid[2]),
        ]
        lsp.bezier_points.add(len(lpts) - 1)
        for i, p in enumerate(lpts):
            lsp.bezier_points[i].co = p
            lsp.bezier_points[i].handle_left_type = "AUTO"
            lsp.bezier_points[i].handle_right_type = "AUTO"
        lc.materials.append(wire_mat)
        collection.objects.link(bpy.data.objects.new(f"{name}_Lf_{side}", lc))

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.095 if is_starburst else 0.075, location=tip)
    core = bpy.context.active_object
    core.data.materials.append(glow_mat if is_starburst else bead_mat)
    for c in list(core.users_collection):
        c.objects.unlink(core)
    collection.objects.link(core)

    if is_starburst:
        for k in range(18):
            ang = (k / 18.0) * math.tau
            rl = 0.25 + (k % 2) * 0.05
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.006, depth=rl, location=(tip[0] + math.cos(ang) * rl * 0.5, tip[1] + math.sin(ang) * rl * 0.5, tip[2] - 0.004))
            sp_o = bpy.context.active_object
            sp_o.rotation_euler = (0, 0, ang - math.pi * 0.5)
            sp_o.data.materials.append(wire_mat)
            for c in list(sp_o.users_collection):
                c.objects.unlink(sp_o)
            collection.objects.link(sp_o)

            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.024, location=(tip[0] + math.cos(ang) * rl, tip[1] + math.sin(ang) * rl, tip[2]))
            tb = bpy.context.active_object
            tb.data.materials.append(bead_mat)
            for c in list(tb.users_collection):
                c.objects.unlink(tb)
            collection.objects.link(tb)


def build_concept_b():
    scene = reset_scene()
    setup_camera_and_lights(scene)
    rng = random.Random(777)

    col_far = bpy.data.collections.new("B_Far")
    col_mid = bpy.data.collections.new("B_Mid")
    col_near = bpy.data.collections.new("B_Near")
    for c in (col_far, col_mid, col_near):
        scene.collection.children.link(c)

    mat_wire = make_solid_mat("BWire", "#759E9B", rough=0.38, metal=0.45)
    mat_mint = make_solid_mat("BMint", "#AEF5EF", rough=0.14, emissive=("#A6F2EE", 2.2))
    mat_glow = make_solid_mat("BGlow", "#E4FFFF", rough=0.08, emissive=("#9EF6FF", 4.5))

    # --- FAR: Luminous photographic cotton-rag lavender paper backing + distant lilac-tinted cut-paper trees! ---
    add_photo_card(col_far, "LavenderWall", PROC_DIR / "c2_wall.png", 0.0, 0.0, -1.10, 12.8, alpha_cutout=False, brightness=1.02)

    # Distant pale-lilac cut-paper silhouettes (physically spaced ~0.18 in front of cotton wall -> CRISP tight shadow!)
    add_photo_card(col_far, "DistTreeL", PROC_DIR / "c2_tree_2.png", -2.95, 0.35, -0.92, 11.4, tint_hex="#C6B4D6", tint_mix=0.62, brightness=1.08)
    add_photo_card(col_far, "DistTreeR", PROC_DIR / "c2_tree_0.png", 3.10, 0.55, -0.88, 11.6, flip_x=True, tint_hex="#C2AFD3", tint_mix=0.62, brightness=1.08)
    add_photo_card(col_far, "DistTreeTop", PROC_DIR / "c2_tree_3.png", 0.65, 2.2, -0.95, 9.2, tint_hex="#CEBEDC", tint_mix=0.70, brightness=1.12)

    # --- MID: Hand-cut layered plum/orchid storybook trees + lush overlapping scalloped canopies + 3D mint beads! ---
    # Millimeter-spaced Z depth (-0.64 to -0.18) so every layer casts a tight crisp shadow onto the sheet behind it!
    add_photo_card(col_mid, "MidTreeL", PROC_DIR / "c2_tree_1.png", -3.75, -0.25, -0.58, 11.2, brightness=0.96)
    add_photo_card(col_mid, "MidTreeR", PROC_DIR / "c2_tree_2.png", 3.75, -0.10, -0.54, 11.4, flip_x=True, brightness=0.94)
    add_photo_card(col_mid, "MidTreeArchL", PROC_DIR / "c2_tree_3.png", -1.95, 1.85, -0.46, 8.8, rot_z=-0.12, brightness=1.02)
    add_photo_card(col_mid, "MidTreeArchR", PROC_DIR / "c2_tree_0.png", 2.05, 1.55, -0.42, 8.6, flip_x=True, rot_z=0.10, brightness=1.00)

    # Lush overlapping scalloped paper leaf canopies across upper shadowbox!
    add_photo_card(col_mid, "CanopyFarL", PROC_DIR / "c2_canopy_0.png", -2.6, 5.45, -0.34, 2.95, brightness=1.02)
    add_photo_card(col_mid, "CanopyFarR", PROC_DIR / "c2_canopy_2.png", 2.7, 5.35, -0.32, 3.05, brightness=1.02)
    add_photo_card(col_mid, "CanopyCenter", PROC_DIR / "c2_canopy_1.png", 0.1, 5.75, -0.24, 3.15, brightness=1.05)
    add_photo_card(col_mid, "CanopyCornerL", PROC_DIR / "c2_canopy_1.png", -4.2, 5.85, -0.18, 2.65, flip_x=True, brightness=1.06)
    add_photo_card(col_mid, "CanopyCornerR", PROC_DIR / "c2_canopy_0.png", 4.3, 5.80, -0.16, 2.75, flip_x=True, brightness=1.04)

    # 3D hanging mint glass beads on gossamer wires from branches
    add_hanging_beads(col_mid, "BHang1", -2.5, 1.4, -0.38, 3, mat_wire, mat_mint, rng)
    add_hanging_beads(col_mid, "BHang2", 2.4, 1.1, -0.36, 3, mat_wire, mat_mint, rng)
    add_hanging_beads(col_mid, "BHang3", -3.1, -1.2, -0.50, 3, mat_wire, mat_mint, rng)
    add_hanging_beads(col_mid, "BHang4", 2.9, -1.6, -0.48, 3, mat_wire, mat_mint, rng)

    # --- NEAR: Layered plush fuzzy wool felt hills + delicate 3D wire-and-glass dandelions! ---
    add_photo_card(col_near, "FeltBackL", PROC_DIR / "c2_felt_2.png", -2.4, -4.15, 0.04, 3.2, brightness=1.02)
    add_photo_card(col_near, "FeltBackR", PROC_DIR / "c2_felt_2.png", 2.5, -4.05, 0.06, 3.3, flip_x=True, brightness=1.02)
    add_photo_card(col_near, "FeltMidC", PROC_DIR / "c2_felt_1.png", -0.2, -4.55, 0.16, 3.3, brightness=1.05)
    add_photo_card(col_near, "FeltMidR", PROC_DIR / "c2_felt_1.png", 3.4, -4.65, 0.18, 3.1, flip_x=True, brightness=1.05)
    add_photo_card(col_near, "FeltFrontL", PROC_DIR / "c2_felt_0.png", -2.9, -5.05, 0.28, 3.0, brightness=1.06)
    add_photo_card(col_near, "FeltFrontC", PROC_DIR / "c2_felt_0.png", 1.1, -5.15, 0.32, 2.9, flip_x=True, brightness=1.06)

    # Delicate 3D wire-and-glass dandelion lamps sprouting from the pink felt hills!
    for idx, (dx, dy, dh, lean, star) in enumerate([
        (-4.1, -3.55, 1.35, 0.22, True),
        (-3.2, -3.75, 0.85, -0.14, False),
        (-2.1, -3.85, 0.78, 0.16, False),
        (-0.9, -3.65, 1.15, -0.18, True),
        (0.7, -3.80, 0.82, 0.15, False),
        (2.1, -3.65, 1.20, -0.18, True),
        (3.6, -3.55, 0.90, 0.16, False),
    ]):
        add_dandelion_lamp(col_near, f"BDand_{idx}", dx, dy, 0.38, dh, lean, star, mat_wire, mat_mint, mat_glow)

    def set_vis(col, cam, shd):
        for obj in col.objects:
            obj.visible_camera = cam
            obj.visible_shadow = shd
            obj.visible_diffuse = shd
            obj.visible_glossy = shd

    # 1. Far pass: Far visible to camera; Mid casts REAL tight millimeter shadows onto Far!
    set_vis(col_far, True, True)
    set_vis(col_mid, False, True)
    set_vis(col_near, False, False)
    scene.render.film_transparent = False
    scene.render.filepath = str(PROC_DIR / "conceptB_far.png")
    bpy.ops.render.render(write_still=True)

    # 2. Mid pass: Transparent RGBA with Cycles-lit photographic tree cutouts + canopies + 3D beads
    set_vis(col_far, False, False)
    set_vis(col_mid, True, True)
    set_vis(col_near, False, False)
    scene.render.film_transparent = True
    scene.render.filepath = str(PROC_DIR / "conceptB_mid.png")
    bpy.ops.render.render(write_still=True)

    # 3. Near pass: Transparent RGBA with Cycles-lit plush wool felt hills + 3D wire dandelions
    set_vis(col_far, False, False)
    set_vis(col_mid, False, False)
    set_vis(col_near, True, True)
    scene.render.film_transparent = True
    scene.render.filepath = str(PROC_DIR / "conceptB_near.png")
    bpy.ops.render.render(write_still=True)

    print("CONCEPT B HYBRID BLENDER 3D SHADOWBOX RENDERED!")


if __name__ == "__main__":
    build_concept_b()
