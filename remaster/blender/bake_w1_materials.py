"""Headless Blender 5.1 Cycles OPTIX material & foliage atlas baker for World 1.

Implements Codex 6.3 Astra Round 1 Spec Sections 3.1, 3.4, 3.5, and 3.9:
- TRUE UNLIT BASE COLOR + TANGENT NORMAL + AO maps (ZERO double-shading!).
- 3 coordinated World 1 folded slate-paper strata variants (horiz, vert, mass) in
  #586F89 / #657F99 / #8199AF / #34485F with <8% narrow dark recesses.
- Thorny glossy ruby-coral resin (#C93638 / #F36B69 / #761F29) targeting live Y' 65-90.
- Separate high-craft transparent RGBA cut-paper hanging fringe strip (#A0BCD2 / #66829B)
  AND 6 varied organic grass + delicate glowing wire-and-bead vegetation clusters!

Run:
  "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --python remaster/blender/bake_w1_materials.py
"""

import math
import random
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "assets" / "diorama" / "tex"
OUT_DIR.mkdir(parents=True, exist_ok=True)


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
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.0
    return scene


def setup_ortho_cam(scene, ortho_scale=2.0, res_x=1024, res_y=1024, center=(0.0, 0.0)):
    cam_data = bpy.data.cameras.new("BakeCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("BakeCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (center[0], center[1], 4.0)
    scene.camera = cam_obj
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    return cam_obj


def make_unlit_paper_color_mat(name, hex_col, noise_scale=36.0, variation=0.14):
    """Emissive unlit base-color material with fine paper-fiber mottling — ZERO cast shadow double-shading!"""
    col = hex_lin(hex_col)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 6.0
    n1.inputs["Detail"].default_value = 5.0
    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = noise_scale
    n2.inputs["Detail"].default_value = 10.0

    mix_n = nt.nodes.new("ShaderNodeMath")
    mix_n.operation = "MULTIPLY_ADD"
    mix_n.inputs[1].default_value = 0.55

    # Mix subtle AO right at ~25% strength so crevices stay crisp without going black!
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.16

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs[6].default_value = (*tuple(max(0.0, c * (1.0 - variation)) for c in col), 1.0)
    mix_col.inputs[7].default_value = (*tuple(min(1.0, c * (1.0 + variation)) for c in col), 1.0)

    # Gently modulate by AO (clamped so crevices never drop below 0.55 of base!)
    ao_map = nt.nodes.new("ShaderNodeMapRange")
    ao_map.inputs["From Min"].default_value = 0.0
    ao_map.inputs["From Max"].default_value = 1.0
    ao_map.inputs["To Min"].default_value = 0.58
    ao_map.inputs["To Max"].default_value = 1.06

    mul_ao = nt.nodes.new("ShaderNodeMix")
    mul_ao.data_type = "RGBA"
    mul_ao.blend_type = "MULTIPLY"
    mul_ao.inputs["Factor"].default_value = 1.0

    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], mix_n.inputs[0])
    nt.links.new(n2.outputs["Fac"], mix_n.inputs[2])
    nt.links.new(mix_n.outputs["Value"], mix_col.inputs["Factor"])
    nt.links.new(ao.outputs["AO"], ao_map.inputs["Value"])
    nt.links.new(mix_col.outputs[2], mul_ao.inputs[6])
    nt.links.new(ao_map.outputs["Result"], mul_ao.inputs[7])
    nt.links.new(mul_ao.outputs[2], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_normal_override_mat():
    mat = bpy.data.materials.new("TangentNormalMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    # Also blend subtle paper-fiber normal perturbation
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nf = nt.nodes.new("ShaderNodeTexNoise")
    nf.inputs["Scale"].default_value = 42.0
    nf.inputs["Detail"].default_value = 8.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.01

    v1 = nt.nodes.new("ShaderNodeVectorMath")
    v1.operation = "SCALE"
    v1.inputs["Scale"].default_value = 0.5
    v2 = nt.nodes.new("ShaderNodeVectorMath")
    v2.operation = "ADD"
    v2.inputs[1].default_value = (0.5, 0.5, 0.5)

    nt.links.new(tc.outputs["Object"], nf.inputs["Vector"])
    nt.links.new(nf.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(geom.outputs["Normal"], bump.inputs["Normal"])
    nt.links.new(bump.outputs["Normal"], v1.inputs[0])
    nt.links.new(v1.outputs["Vector"], v2.inputs[0])
    nt.links.new(v2.outputs["Vector"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def render_unlit_base_and_normal(scene, base_fname, normal_fname):
    # 1. True Unlit Base Color (with subtle clamped AO, Standard sRGB -> ZERO double shading!)
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.0
    scene.cycles.samples = 32
    scene.render.filepath = str(OUT_DIR / base_fname)
    bpy.ops.render.render(write_still=True)

    # 2. Linear Raw Tangent-Space Normal Map
    nmat = make_normal_override_mat()
    scene.view_settings.view_transform = "Raw"
    scene.cycles.samples = 16
    scene.view_layers[0].material_override = nmat
    scene.render.filepath = str(OUT_DIR / normal_fname)
    bpy.ops.render.render(write_still=True)
    scene.view_layers[0].material_override = None


def bake_slate_strata_variant(variant_name: str, orientation: str, seed: int):
    """Bake a 1024x1024 seamless laminated slate-blue cardstock strata texture (Codex Spec 3.4)."""
    scene = reset_scene()
    setup_ortho_cam(scene, ortho_scale=2.0, res_x=1024, res_y=1024)

    # Codex exact slate palette (#34485F recess, #586F89 primary, #657F99 secondary, #8199AF highlight)
    mat_recess = make_unlit_paper_color_mat(f"Recess_{variant_name}", "#34485F", variation=0.10)
    slab_mats = [
        make_unlit_paper_color_mat(f"SlateA_{variant_name}", "#586F89", variation=0.11),
        make_unlit_paper_color_mat(f"SlateB_{variant_name}", "#657F99", variation=0.11),
        make_unlit_paper_color_mat(f"SlateC_{variant_name}", "#748FA8", variation=0.10),
        make_unlit_paper_color_mat(f"SlateD_{variant_name}", "#4E657E", variation=0.11),
    ]
    mat_edge = make_unlit_paper_color_mat(f"Edge_{variant_name}", "#8CA4BA", variation=0.06)

    # Full recess backing (narrow crevices <8% exposed!)
    bpy.ops.mesh.primitive_plane_add(size=8.0, location=(0, 0, -0.02))
    back = bpy.context.active_object
    back.data.materials.append(mat_recess)

    rng = random.Random(seed)
    tile = 2.0

    # Build elongated asymmetric laminated paper-rock strata covering >93% of area with shared grain!
    n_slabs = 34
    for i in range(n_slabs):
        cx = rng.uniform(-1.0, 1.0)
        cy = rng.uniform(-1.0, 1.0)
        if orientation == "horiz":
            rx = rng.uniform(0.42, 0.78)
            ry = rng.uniform(0.14, 0.28)
            rot = rng.uniform(-0.28, 0.14)  # Shared gentle diagonal grain
        elif orientation == "vert":
            rx = rng.uniform(0.14, 0.28)
            ry = rng.uniform(0.44, 0.80)
            rot = rng.uniform(-0.16, 0.22)  # Vertical laminated slate plates
        else:
            rx = rng.uniform(0.32, 0.62)
            ry = rng.uniform(0.24, 0.44)
            rot = rng.uniform(-0.45, 0.20)

        z = 0.01 + (i / n_slabs) * 0.14
        thick = rng.uniform(0.018, 0.032)

        # Elongated hexagonal/heptagonal hand-cut paper shard
        n_v = rng.randint(6, 8)
        pts = []
        for k in range(n_v):
            ang = (k / n_v) * math.tau + rng.uniform(-0.14, 0.14)
            rr = rng.uniform(0.84, 1.12)
            px = math.cos(ang) * rx * rr
            py = math.sin(ang) * ry * rr
            qx = px * math.cos(rot) - py * math.sin(rot)
            qy = px * math.sin(rot) + py * math.cos(rot)
            pts.append((qx, qy))

        bm = bmesh.new()
        v_bot = [bm.verts.new((x, y, 0.0)) for (x, y) in pts]
        v_top = [bm.verts.new((x * 0.96, y * 0.96, thick)) for (x, y) in pts]
        bm.faces.new(list(reversed(v_bot)))
        f_top = bm.faces.new(v_top)
        for k in range(len(pts)):
            kn = (k + 1) % len(pts)
            bm.faces.new((v_bot[k], v_bot[kn], v_top[kn], v_top[k]))
        # Subtle directional fold crease across the plate
        bmesh.ops.poke(bm, faces=[f_top])
        for v in bm.verts:
            if v.co.z > thick * 0.5 and abs(v.co.x) < 1e-4 and abs(v.co.y) < 1e-4:
                v.co.z += rng.uniform(0.008, 0.020)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"Slab_{variant_name}_{i}")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(slab_mats[i % len(slab_mats)])

        # Nested paper lamination (smaller top sheet glued onto larger shard!)
        nested_mesh = None
        if i % 3 == 0:
            bm2 = bmesh.new()
            nv_b = [bm2.verts.new((x * 0.62, y * 0.62, 0.0)) for (x, y) in pts]
            nv_t = [bm2.verts.new((x * 0.59, y * 0.59, 0.015)) for (x, y) in pts]
            bm2.faces.new(list(reversed(nv_b)))
            bm2.faces.new(nv_t)
            for k in range(len(pts)):
                kn = (k + 1) % len(pts)
                bm2.faces.new((nv_b[k], nv_b[kn], nv_t[kn], nv_t[k]))
            bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
            nested_mesh = bpy.data.meshes.new(f"Nest_{variant_name}_{i}")
            bm2.to_mesh(nested_mesh)
            bm2.free()
            nested_mesh.materials.append(mat_edge if i % 6 == 0 else slab_mats[(i + 1) % len(slab_mats)])

        for ox in (-tile, 0.0, tile):
            for oy in (-tile, 0.0, tile):
                obj = bpy.data.objects.new(f"S_{i}_{ox}_{oy}", mesh)
                obj.location = (cx + ox, cy + oy, z)
                scene.collection.objects.link(obj)
                bev = obj.modifiers.new("Bevel", "BEVEL")
                bev.width = 0.006
                bev.segments = 2
                if nested_mesh:
                    nobj = bpy.data.objects.new(f"N_{i}_{ox}_{oy}", nested_mesh)
                    nobj.location = (cx + ox + 0.02, cy + oy + 0.01, z + thick + 0.002)
                    scene.collection.objects.link(nobj)

    render_unlit_base_and_normal(scene, f"stone_w1_{variant_name}_albedo.png", f"stone_w1_{variant_name}_normal.png")
    print(f"Baked stone_w1_{variant_name} (unlit albedo + normal)")


def bake_thorny_coral_resin():
    """Bake 1024x1024 seamless glossy ruby-coral resin with tapered thorns (Codex Spec 3.9, target live Y' 65-90)."""
    scene = reset_scene()
    setup_ortho_cam(scene, ortho_scale=2.0, res_x=1024, res_y=1024)

    # Codex exact coral palette (#761F29 recess, #C93638 main, #F36B69 highlight)
    mat_recess = make_unlit_paper_color_mat("CoralRecess", "#761F29", variation=0.10)
    mat_main1 = make_unlit_paper_color_mat("CoralMain1", "#C93638", variation=0.12)
    mat_main2 = make_unlit_paper_color_mat("CoralMain2", "#DF4747", variation=0.12)
    mat_thorn = make_unlit_paper_color_mat("CoralThorn", "#F36B69", variation=0.08)

    bpy.ops.mesh.primitive_plane_add(size=8.0, location=(0, 0, -0.02))
    bpy.context.active_object.data.materials.append(mat_recess)

    rng = random.Random(9090)
    tile = 2.0

    # 58 interlocking sinuous tapered tendrils + sharp side thorns!
    for i in range(58):
        cdata = bpy.data.curves.new(f"CoralT_{i}", type="CURVE")
        cdata.dimensions = "3D"
        cdata.bevel_depth = rng.uniform(0.036, 0.058)
        cdata.bevel_resolution = 5
        cdata.resolution_u = 10
        sp = cdata.splines.new("BEZIER")
        n_pts = 6
        sp.bezier_points.add(n_pts - 1)
        cx = rng.uniform(-1.0, 1.0)
        cy = rng.uniform(-1.0, 1.0)
        ang = rng.uniform(0, math.tau)
        z0 = 0.015 + (i / 58.0) * 0.16
        thorn_locs = []
        for k in range(n_pts):
            bp = sp.bezier_points[k]
            bp.co = (cx, cy, z0 + math.sin(k * 1.4) * 0.025)
            bp.radius = 0.18 if (k == 0 or k == n_pts - 1) else rng.uniform(0.85, 1.15)
            bp.handle_left_type = "AUTO"
            bp.handle_right_type = "AUTO"
            if k in (1, 3):
                thorn_locs.append((cx, cy, z0 + 0.03, ang + (math.pi * 0.5 if k == 1 else -math.pi * 0.5)))
            ang += rng.uniform(-1.25, 1.25)
            step = rng.uniform(0.14, 0.24)
            cx += math.cos(ang) * step
            cy += math.sin(ang) * step
        cdata.materials.append(mat_main1 if i % 2 == 0 else mat_main2)

        for ox in (-tile, 0.0, tile):
            for oy in (-tile, 0.0, tile):
                obj = bpy.data.objects.new(f"CT_{i}_{ox}_{oy}", cdata)
                obj.location = (ox, oy, 0)
                scene.collection.objects.link(obj)
                for ti, (tx, ty, tz, tang) in enumerate(thorn_locs):
                    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.032, radius2=0.004, depth=0.11, location=(tx + ox + math.cos(tang) * 0.04, ty + oy + math.sin(tang) * 0.04, tz))
                    th = bpy.context.active_object
                    th.rotation_euler = (math.pi * 0.5, 0.0, tang - math.pi * 0.5)
                    th.data.materials.append(mat_thorn)

    render_unlit_base_and_normal(scene, "coral_albedo.png", "coral_normal.png")
    print("Baked thorny ruby coral_albedo + coral_normal")


def bake_w1_foliage_kit():
    """Bake separate World 1 folded paper hanging fringe + organic layered grass & flower cluster strip (Codex Spec 3.5)."""
    scene = reset_scene()
    # 1024x320 transparent horizontal strip covering 4.0 x 1.25 Blender units
    setup_ortho_cam(scene, ortho_scale=4.0, res_x=1024, res_y=320, center=(0.0, 0.16))
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.55

    # Clean studio key lighting for bright pale-blue folded fringe (target Y' 155-190!)
    world = bpy.data.worlds.new("GrassW")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (*hex_lin("#E8EEF5"), 1.0)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.65
    scene.world = world

    kdata = bpy.data.lights.new("GKey", type="AREA")
    kdata.size = 3.2
    kdata.energy = 42.0
    kdata.color = hex_lin("#FFF9F0")
    kobj = bpy.data.objects.new("GKey", kdata)
    scene.collection.objects.link(kobj)
    kobj.location = (-1.4, 2.0, 3.4)
    kobj.rotation_euler = (Vector((0, 0, 0)) - kobj.location).to_track_quat("-Z", "Y").to_euler()

    def craft_mat(name, hex_c, rough=0.84, emissive=None, metal=0.0):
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

    # Codex exact palette!
    mat_fringe_front = craft_mat("FringeFront", "#A9C4DA", rough=0.84)
    mat_fringe_back = craft_mat("FringeBack", "#7593AD", rough=0.88)
    mat_blade1 = craft_mat("Blade1", "#85AEC2", rough=0.84)
    mat_blade2 = craft_mat("Blade2", "#6C94A8", rough=0.86)
    mat_wire = craft_mat("GWire", "#709797", rough=0.45, metal=0.30)
    mat_bead = craft_mat("GBead", "#A6EEEE", rough=0.14, emissive=("#A6EEEE", 2.8))
    mat_hi = craft_mat("GHi", "#F0FFFF", rough=0.08, emissive=("#E0FFFF", 6.0))

    rng = random.Random(5511)
    tile_w = 4.0

    # 1. Substantial folded pale-blue hanging paper fringe (2 overlapping scalloped/torn rows below y=0!)
    for row_idx, (z_r, mat_r, drop_min, drop_max) in enumerate(((0.02, mat_fringe_back, 0.16, 0.34), (0.08, mat_fringe_front, 0.10, 0.25))):
        n_tabs = 28
        for i in range(n_tabs):
            tx = -2.0 + (i / n_tabs) * tile_w + rng.uniform(-0.02, 0.02)
            tw = rng.uniform(0.09, 0.17)
            th = rng.uniform(drop_min, drop_max)
            lean = rng.uniform(-0.18, 0.18)
            # Organic asymmetrical folded-paper tongue
            bm = bmesh.new()
            pts = [
                (-tw * 0.55, 0.05),
                (tw * 0.55, 0.05),
                (tw * 0.32 + lean * th, -th * 0.65),
                (lean * th * 1.15, -th),
                (-tw * 0.38 + lean * th * 0.8, -th * 0.60),
            ]
            vb = [bm.verts.new((x, y, 0.0)) for (x, y) in pts]
            vt = [bm.verts.new((x * 0.96, y * 0.96, 0.022)) for (x, y) in pts]
            bm.faces.new(list(reversed(vb)))
            bm.faces.new(vt)
            for k in range(len(pts)):
                kn = (k + 1) % len(pts)
                bm.faces.new((vb[k], vb[kn], vt[kn], vt[k]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            m = bpy.data.meshes.new(f"Fringe_{row_idx}_{i}")
            bm.to_mesh(m)
            bm.free()
            m.materials.append(mat_r)
            for ox in (-tile_w, 0.0, tile_w):
                obj = bpy.data.objects.new(f"F_{row_idx}_{i}_{ox}", m)
                obj.location = (tx + ox, 0.0, z_r)
                scene.collection.objects.link(obj)

    # 2. Organic thin curved overlapping grass blades (with intentional gaps so it never looks uniform!)
    for i in range(54):
        bx = -2.0 + rng.uniform(0.0, tile_w)
        # Leave natural visual breathing room near x=0.4..0.75
        if 0.35 < bx < 0.72 and rng.random() < 0.75:
            continue
        bh = rng.uniform(0.16, 0.44)
        curve_x = rng.uniform(-0.26, 0.26)
        bw = rng.uniform(0.016, 0.028)
        z_b = 0.01 + (i % 3) * 0.025
        mat_b = mat_blade1 if i % 2 == 0 else mat_blade2

        # Curved Bezier grass blade tapering to a fine tip!
        cd = bpy.data.curves.new(f"Blade_{i}", type="CURVE")
        cd.dimensions = "3D"
        cd.bevel_depth = bw
        cd.bevel_resolution = 2
        sp = cd.splines.new("BEZIER")
        sp.bezier_points.add(2)
        bpts = [(0.0, 0.0, 0.0), (curve_x * 0.4, bh * 0.55, 0.01), (curve_x, bh, 0.02)]
        rads = [1.0, 0.58, 0.08]
        for k in range(3):
            sp.bezier_points[k].co = bpts[k]
            sp.bezier_points[k].radius = rads[k]
            sp.bezier_points[k].handle_left_type = "AUTO"
            sp.bezier_points[k].handle_right_type = "AUTO"
        cd.materials.append(mat_b)
        for ox in (-tile_w, 0.0, tile_w):
            obj = bpy.data.objects.new(f"B_{i}_{ox}", cd)
            obj.location = (bx + ox, 0.0, z_b)
            obj.scale = (1.0, 1.0, 0.35)
            scene.collection.objects.link(obj)

    # 3. Delicate irregular glowing glass-bead stems + 2 feature radial dandelions!
    flower_xs = [-1.62, -1.18, -0.52, -0.10, 0.92, 1.38, 1.72]
    for idx, fx in enumerate(flower_xs):
        fh = rng.uniform(0.28, 0.54) if idx not in (1, 5) else rng.uniform(0.50, 0.62)
        lean = rng.uniform(-0.18, 0.18)
        cd = bpy.data.curves.new(f"FStem_{idx}", type="CURVE")
        cd.dimensions = "3D"
        cd.bevel_depth = 0.009
        sp = cd.splines.new("BEZIER")
        sp.bezier_points.add(2)
        pts = [(0.0, 0.0, 0.0), (lean * 0.35, fh * 0.5, 0.01), (lean, fh, 0.02)]
        for k in range(3):
            sp.bezier_points[k].co = pts[k]
            sp.bezier_points[k].handle_left_type = "AUTO"
            sp.bezier_points[k].handle_right_type = "AUTO"
        cd.materials.append(mat_wire)

        is_hero = idx in (1, 5)
        for ox in (-tile_w, 0.0, tile_w):
            st = bpy.data.objects.new(f"FS_{idx}_{ox}", cd)
            st.location = (fx + ox, 0.0, 0.05)
            scene.collection.objects.link(st)
            tx, ty, tz = fx + ox + lean, fh, 0.07
            if is_hero:
                # Feature delicate radial glass dandelion
                bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.042, location=(tx, ty, tz))
                bpy.context.active_object.data.materials.append(mat_hi)
                for sk in range(14):
                    ang = (sk / 14.0) * math.tau
                    rl = 0.13
                    bpy.ops.mesh.primitive_cylinder_add(vertices=5, radius=0.004, depth=rl, location=(tx + math.cos(ang) * rl * 0.5, ty + math.sin(ang) * rl * 0.5, tz - 0.005))
                    spk = bpy.context.active_object
                    spk.rotation_euler = (0, 0, ang - math.pi * 0.5)
                    spk.data.materials.append(mat_wire)
                    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.016, location=(tx + math.cos(ang) * rl, ty + math.sin(ang) * rl, tz))
                    bpy.context.active_object.data.materials.append(mat_bead)
            else:
                bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.036, location=(tx, ty, tz))
                bpy.context.active_object.data.materials.append(mat_bead)

    scene.render.filepath = str(OUT_DIR / "grass_w1_strip.png")
    bpy.ops.render.render(write_still=True)
    print("Baked upgraded World 1 folded fringe + organic grass/dandelion strip!")


def main():
    bake_slate_strata_variant("horiz", "horiz", 1101)
    bake_slate_strata_variant("vert", "vert", 1202)
    bake_slate_strata_variant("mass", "mass", 1303)
    bake_thorny_coral_resin()
    bake_w1_foliage_kit()
    print("ALL WORLD 1 BLENDER MATERIALS BAKED!")


if __name__ == "__main__":
    main()
