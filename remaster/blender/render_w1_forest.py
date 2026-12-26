"""Headless Blender 5.1 Cycles OPTIX builder for World 1 Paper Forest Shadowbox.

Implements Codex 6.3 Astra Round 1 Spec Section 3.3:
- Hand-authored asymmetric closed cut-paper tree silhouettes (3-5 forks, tapered spirals,
  inset lighter laminated bark strips, scalloped purple felt branch tufts, tiny hanging
  mint beads on fine threads).
- 3 overlapping organic scalloped leafy canopy silhouettes (zero black gaps).
- Irregular scalloped 3-layer pink felt moss hills (#A46985 / #CA8FA6 / #E8B4BF, Y' 165-200).
- 3 delicate handcrafted wire-and-glass dandelion variants (small bead bud, wire-loop flower,
  20-spoke radial glass dandelion on S-curve wire stems with looped leaves).
- Cross-layer shadow casting so every paper plane casts genuine #392740 physical shadows
  onto the luminous #DED3E2 fibrous lavender backing (target P90-P10 = 75-115!).
- Proper overscan aspect ratio (1024x1280 -> covers 620x724 / 585x736 / 550x748 with ZERO
  vertical scrolling seams!).

Run:
  "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --python remaster/blender/render_w1_forest.py
"""

import math
import random
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "assets" / "diorama" / "bg"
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
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 3
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.88
    return scene


def setup_camera_and_lights(scene):
    # Tall overscan aspect (1024x1280) so vertical parallax NEVER reveals a top/bottom seam!
    # With ortho_scale = 12.5 on Y (tall axis), X covers 10.0 units (-5..+5) and Y covers 12.5 (-6.25..+6.25)!
    cam_data = bpy.data.cameras.new("W1Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 12.5
    cam_obj = bpy.data.objects.new("W1Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, 14.0)
    cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = cam_obj
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100

    # Codex Spec: restrained world fill (0.30) so directional studio shadows have strong P90-P10 contrast!
    world = bpy.data.worlds.new("W1World")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*hex_lin("#E8DCF0"), 1.0)
        bg.inputs["Strength"].default_value = 0.44
    scene.world = world

    # Codex Spec: Tighter 4.5x4.5 warm miniature key softbox at (-4.0, 5.5, 8.0) -> crisp readable paper shadows!
    key_data = bpy.data.lights.new("KeySoftbox", type="AREA")
    key_data.shape = "RECTANGLE"
    key_data.size = 4.2
    key_data.size_y = 4.2
    key_data.energy = 390.0
    key_data.color = hex_lin("#FFF5E8")
    key_obj = bpy.data.objects.new("KeySoftbox", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-4.0, 5.5, 8.0)
    key_obj.rotation_euler = (Vector((0, 0, 0)) - key_obj.location).to_track_quat("-Z", "Y").to_euler()

    # Soft lavender lower-front fill (lifts rose felt into Gate B Y' 165-200 while keeping deep tree contrast!)
    fill_data = bpy.data.lights.new("FillSoftbox", type="AREA")
    fill_data.shape = "RECTANGLE"
    fill_data.size = 7.5
    fill_data.size_y = 6.5
    fill_data.energy = 260.0
    fill_data.color = hex_lin("#F2E4FA")
    fill_obj = bpy.data.objects.new("FillSoftbox", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (3.4, -3.8, 7.6)
    fill_obj.rotation_euler = (Vector((0, -1.5, 0)) - fill_obj.location).to_track_quat("-Z", "Y").to_euler()


def make_paper_mat(name, hex_col, roughness=0.90, bump=0.20, noise_scale=34.0, felt=False, emissive=None, metallic=0.0):
    col = hex_lin(hex_col)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Sheen Weight" in bsdf.inputs and felt:
        bsdf.inputs["Sheen Weight"].default_value = 0.65
        if "Sheen Roughness" in bsdf.inputs:
            bsdf.inputs["Sheen Roughness"].default_value = 0.55
    if emissive and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*hex_lin(emissive[0]), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive[1]

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 2.6 if not felt else 7.5
    n_macro.inputs["Detail"].default_value = 5.0
    n_micro = nt.nodes.new("ShaderNodeTexNoise")
    n_micro.inputs["Scale"].default_value = noise_scale
    n_micro.inputs["Detail"].default_value = 12.0
    n_micro.inputs["Roughness"].default_value = 0.80

    # Tactile watercolor paper / felt mottling
    mix_var = nt.nodes.new("ShaderNodeMix")
    mix_var.data_type = "RGBA"
    mix_var.inputs[6].default_value = (*tuple(max(0.0, c * 0.84) for c in col), 1.0)
    mix_var.inputs[7].default_value = (*tuple(min(1.0, c * 1.12) for c in col), 1.0)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[1].position = 0.75

    bnode = nt.nodes.new("ShaderNodeBump")
    bnode.inputs["Strength"].default_value = bump
    bnode.inputs["Distance"].default_value = 0.025

    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n_micro.inputs["Vector"])
    nt.links.new(n_macro.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix_var.inputs["Factor"])
    nt.links.new(mix_var.outputs[2], bsdf.inputs["Base Color"])
    nt.links.new(n_micro.outputs["Fac"], bnode.inputs["Height"])
    nt.links.new(bnode.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def extrude_2d_cardstock(collection, name, pts_2d, z, thickness, mat, bevel=0.008):
    """Create a true flat die-cut cardstock mesh from an arbitrary closed 2D silhouette."""
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, 0.0)) for (x, y) in pts_2d]
    bm.faces.new(verts)
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    top_v = [e for e in ret["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top_v, vec=(0.0, 0.0, thickness))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (0.0, 0.0, z)
    collection.objects.link(obj)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return obj


def ribbon_polygon(center_pts, widths, closed_tip=True):
    """Convert a spine polyline + per-point widths into a crisp asymmetric 2D cut-paper ribbon silhouette."""
    left = []
    right = []
    n = len(center_pts)
    for i in range(n):
        p = Vector(center_pts[i])
        p_prev = Vector(center_pts[max(0, i - 1)])
        p_next = Vector(center_pts[min(n - 1, i + 1)])
        t = (p_next - p_prev)
        if t.length < 1e-5:
            t = Vector((0.0, 1.0))
        else:
            t.normalize()
        norm = Vector((-t.y, t.x))
        hw = widths[i] * 0.5
        left.append((p.x + norm.x * hw, p.y + norm.y * hw))
        right.append((p.x - norm.x * hw, p.y - norm.y * hw))
    poly = left + list(reversed(right))
    return poly


def eval_catmull(pts, subdiv=6):
    """Smooth Catmull-Rom interpolation of 2D control points."""
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = Vector(pts[max(0, i - 1)])
        p1 = Vector(pts[i])
        p2 = Vector(pts[i + 1])
        p3 = Vector(pts[min(n - 1, i + 2)])
        steps = subdiv if i < n - 2 else subdiv + 1
        for s in range(steps):
            t = s / subdiv
            t2 = t * t
            t3 = t2 * t
            v = 0.5 * (
                (2 * p1)
                + (-p0 + p2) * t
                + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
            )
            out.append((v.x, v.y))
    return out


def add_cutpaper_branch(collection, name, ctrl_pts, w_start, w_end, z, thick, mat, inset_mat=None):
    """Build a crisp flat die-cut tapered paper branch (+ optional lighter laminated inner bark strip!)."""
    spine = eval_catmull(ctrl_pts, subdiv=16)
    n = len(spine)
    widths = [w_start * ((1.0 - i / max(1, n - 1)) ** 0.72) + w_end * (i / max(1, n - 1)) for i in range(n)]
    poly = ribbon_polygon(spine, widths)
    extrude_2d_cardstock(collection, name, poly, z, thick, mat, bevel=0.007)

    if inset_mat is not None and n > 6:
        # Laminated lighter inner paper bark strip sitting +0.045 in front (signature Image 2 detail!)
        inner_spine = spine[1:max(3, int(n * 0.78))]
        ni = len(inner_spine)
        inner_w = [widths[i + 1] * 0.44 for i in range(ni)]
        inner_poly = ribbon_polygon(inner_spine, inner_w)
        extrude_2d_cardstock(collection, f"{name}_Inlay", inner_poly, z + thick + 0.04, thick * 0.8, inset_mat, bevel=0.005)


def add_scalloped_felt_tuft(collection, name, ctrl_pts, z, mat):
    """Add dark-purple scalloped felt moss growing along the top of a cut-paper branch."""
    spine = eval_catmull(ctrl_pts, subdiv=4)
    n = len(spine)
    top_pts = []
    bot_pts = []
    for i, (x, y) in enumerate(spine):
        t = i / max(1, n - 1)
        scallop = 0.10 + 0.08 * abs(math.sin(t * math.pi * 6.5)) * math.sin(t * math.pi)
        top_pts.append((x, y + scallop))
        bot_pts.append((x, y - 0.04))
    poly = top_pts + list(reversed(bot_pts))
    extrude_2d_cardstock(collection, name, poly, z, 0.06, mat, bevel=0.012)


def add_hanging_mint_beads(collection, name, anchor_xy, z, count, thread_mat, bead_mat, rng):
    """Delicate tiny mint glass beads suspended by fine threads from branches (Image 2 signature detail!)."""
    ax, ay = anchor_xy
    for i in range(count):
        bx = ax + (i - (count - 1) * 0.5) * 0.22 + rng.uniform(-0.04, 0.04)
        length = rng.uniform(0.32, 0.85)
        # Fine vertical thread
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.009, depth=length, location=(bx, ay - length * 0.5, z))
        th = bpy.context.active_object
        th.data.materials.append(thread_mat)
        for c in list(th.users_collection):
            c.objects.unlink(th)
        collection.objects.link(th)

        # Tiny luminous mint glass bead
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=rng.uniform(0.048, 0.072), location=(bx, ay - length, z + 0.02))
        bd = bpy.context.active_object
        bd.data.materials.append(bead_mat)
        for c in list(bd.users_collection):
            c.objects.unlink(bd)
        collection.objects.link(bd)


def add_canopy_band(collection, name, y_top, y_drop, z, thick, mat, seed):
    """Single clean continuous plump scalloped cut-paper canopy sheet (rounded arches, ZERO jagged spikes!)."""
    pts = [(-6.0, y_top), (6.0, y_top)]
    n_steps = 110
    for i in range(n_steps, -1, -1):
        t = i / n_steps
        x = -6.0 + t * 12.0
        # Plump rounded cut-paper cloud scallops curving smoothly downward!
        s1 = abs(math.sin(t * math.pi * 5.0 + seed * 0.7))
        s2 = abs(math.sin(t * math.pi * 11.0 + seed * 1.9))
        lobe1 = (s1 ** 0.55) * 0.52
        lobe2 = (s2 ** 0.60) * 0.22
        arch = math.cos((t - 0.5) * math.pi * 1.15) * 0.32
        y = y_drop - lobe1 - lobe2 + arch
        pts.append((x, y))
    extrude_2d_cardstock(collection, name, pts, z, thick, mat, bevel=0.009)


def add_handcrafted_dandelion(collection, name, x, y, z, variant, height, lean, wire_mat, bead_mat, glow_mat):
    """Build 3 Codex-spec delicate wire-and-glass dandelion variants (never giant white map pins!)."""
    # Gentle S-curve wire stem
    stem_pts = [
        (x, y, z),
        (x + lean * 0.45, y + height * 0.38, z + 0.03),
        (x - lean * 0.15, y + height * 0.72, z + 0.05),
        (x + lean * 0.65, y + height, z + 0.06),
    ]
    cdata = bpy.data.curves.new(f"{name}_Stem", type="CURVE")
    cdata.dimensions = "3D"
    cdata.bevel_depth = 0.014
    cdata.bevel_resolution = 4
    sp = cdata.splines.new("BEZIER")
    sp.bezier_points.add(len(stem_pts) - 1)
    for i, p in enumerate(stem_pts):
        bp = sp.bezier_points[i]
        bp.co = p
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    cdata.materials.append(wire_mat)
    st_obj = bpy.data.objects.new(f"{name}_Stem", cdata)
    collection.objects.link(st_obj)

    tip = stem_pts[-1]
    # Two delicate looped wire leaves on mid-stem
    if variant in (1, 2):
        mid = stem_pts[1]
        for side in (-1, 1):
            lcur = bpy.data.curves.new(f"{name}_Leaf_{side}", type="CURVE")
            lcur.dimensions = "3D"
            lcur.bevel_depth = 0.011
            lsp = lcur.splines.new("BEZIER")
            lpts = [
                (mid[0], mid[1], mid[2]),
                (mid[0] + side * 0.22, mid[1] + 0.12, mid[2] + 0.02),
                (mid[0] + side * 0.30, mid[1] + 0.01, mid[2] + 0.01),
                (mid[0], mid[1] - 0.02, mid[2]),
            ]
            lsp.bezier_points.add(len(lpts) - 1)
            for i, p in enumerate(lpts):
                lsp.bezier_points[i].co = p
                lsp.bezier_points[i].handle_left_type = "AUTO"
                lsp.bezier_points[i].handle_right_type = "AUTO"
            lcur.materials.append(wire_mat)
            collection.objects.link(bpy.data.objects.new(f"{name}_Leaf_{side}", lcur))

    if variant == 0:
        # Variant 0: Small delicate cyan glass bead bud (3-5 logical units -> ~0.08 Blender radius)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.075, location=tip)
        bd = bpy.context.active_object
        bd.data.materials.append(bead_mat)
        for c in list(bd.users_collection):
            c.objects.unlink(bd)
        collection.objects.link(bd)
    elif variant == 1:
        # Variant 1: Wire-loop flower (6 fine wire petals + small glowing cyan center bead)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.085, location=tip)
        bd = bpy.context.active_object
        bd.data.materials.append(bead_mat)
        for c in list(bd.users_collection):
            c.objects.unlink(bd)
        collection.objects.link(bd)
        for k in range(6):
            ang = (k / 6.0) * math.tau
            px = tip[0] + math.cos(ang) * 0.13
            py = tip[1] + math.sin(ang) * 0.13
            bpy.ops.mesh.primitive_torus_add(major_radius=0.075, minor_radius=0.010, location=(px, py, tip[2] - 0.01))
            pet = bpy.context.active_object
            pet.scale = (1.1, 0.72, 0.6)
            pet.rotation_euler = (0.0, 0.0, ang)
            pet.data.materials.append(wire_mat)
            for c in list(pet.users_collection):
                c.objects.unlink(pet)
            collection.objects.link(pet)
    else:
        # Variant 2: Radial 20-spoke glass dandelion (Image 1 & 2 signature hero flower!)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.095, location=tip)
        core = bpy.context.active_object
        core.data.materials.append(glow_mat)
        for c in list(core.users_collection):
            c.objects.unlink(core)
        collection.objects.link(core)
        n_spokes = 20
        for k in range(n_spokes):
            ang = (k / n_spokes) * math.tau
            r_len = 0.26 + (k % 2) * 0.05
            sx = tip[0] + math.cos(ang) * (r_len * 0.5)
            sy = tip[1] + math.sin(ang) * (r_len * 0.5)
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.007, depth=r_len, location=(sx, sy, tip[2] - 0.005))
            sp_obj = bpy.context.active_object
            sp_obj.rotation_euler = (0.0, 0.0, ang - math.pi * 0.5)
            sp_obj.data.materials.append(wire_mat)
            for c in list(sp_obj.users_collection):
                c.objects.unlink(sp_obj)
            collection.objects.link(sp_obj)

            ex = tip[0] + math.cos(ang) * r_len
            ey = tip[1] + math.sin(ang) * r_len
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.026, location=(ex, ey, tip[2]))
            tip_b = bpy.context.active_object
            tip_b.data.materials.append(bead_mat)
            for c in list(tip_b.users_collection):
                c.objects.unlink(tip_b)
            collection.objects.link(tip_b)


def build_world1():
    scene = reset_scene()
    setup_camera_and_lights(scene)
    rng = random.Random(2026)

    col_far = bpy.data.collections.new("W1_Far")
    col_mid = bpy.data.collections.new("W1_Mid")
    col_near = bpy.data.collections.new("W1_Near")
    for c in (col_far, col_mid, col_near):
        scene.collection.children.link(c)

    # Codex Section 3.3 exact calibrated palette (Gate B: open lavender 170-200, pink felt 165-200)!
    mat_back = make_paper_mat("W1_Back", "#EFE6F5", roughness=0.95, bump=0.18, noise_scale=38.0)
    mat_dist = make_paper_mat("W1_DistTree", "#C5B4D4", roughness=0.92, bump=0.20, noise_scale=34.0)
    mat_inter = make_paper_mat("W1_InterTree", "#AE89AD", roughness=0.90, bump=0.22, noise_scale=32.0)
    mat_plum = make_paper_mat("W1_PlumTrunk", "#865B7C", roughness=0.88, bump=0.24, noise_scale=30.0)
    mat_plum2 = make_paper_mat("W1_PlumTrunk2", "#9A6D92", roughness=0.88, bump=0.24, noise_scale=30.0)
    mat_inlay = make_paper_mat("W1_BarkInlay", "#C895B4", roughness=0.88, bump=0.22, noise_scale=34.0)
    mat_canopy_d = make_paper_mat("W1_CanopyDark", "#7A506F", roughness=0.90, bump=0.26, noise_scale=32.0)
    mat_canopy_m = make_paper_mat("W1_CanopyMid", "#A07CA3", roughness=0.90, bump=0.24, noise_scale=32.0)
    mat_canopy_l = make_paper_mat("W1_CanopyLit", "#C597BA", roughness=0.90, bump=0.24, noise_scale=32.0)
    mat_branch_felt = make_paper_mat("W1_BranchFelt", "#76547F", roughness=0.96, bump=0.35, noise_scale=60.0, felt=True)
    mat_felt_rear = make_paper_mat("W1_FeltRear", "#D9A1B8", roughness=0.96, bump=0.45, noise_scale=64.0, felt=True)
    mat_felt_mid = make_paper_mat("W1_FeltMid", "#F1C4D3", roughness=0.96, bump=0.48, noise_scale=68.0, felt=True)
    mat_felt_front = make_paper_mat("W1_FeltFront", "#FFE0E8", roughness=0.96, bump=0.50, noise_scale=72.0, felt=True)
    mat_wire = make_paper_mat("W1_Wire", "#709797", roughness=0.45, bump=0.05, metallic=0.35)
    mat_mint = make_paper_mat("W1_MintBead", "#A6EEEE", roughness=0.14, bump=0.02, emissive=("#A6EEEE", 2.2))
    mat_glow = make_paper_mat("W1_CyanGlow", "#D8FFFF", roughness=0.10, bump=0.0, emissive=("#8DF2FF", 5.5))

    # ================= LAYER 1-2 (FAR): Luminous Lavender Backing + Distant Silhouettes =================
    bpy.ops.mesh.primitive_plane_add(size=18.0, location=(0, 0, -1.60))
    back = bpy.context.active_object
    back.data.materials.append(mat_back)
    for c in list(back.users_collection):
        c.objects.unlink(back)
    col_far.objects.link(back)

    # Distant broad asymmetric branching silhouettes (leave wide open luminous lavender center!)
    add_cutpaper_branch(col_far, "DistTreeL", [(-4.1, -6.5), (-3.6, -2.5), (-4.0, 1.5), (-3.2, 6.5)], 1.05, 0.72, -1.32, 0.04, mat_dist)
    add_cutpaper_branch(col_far, "DistForkL1", [(-3.7, -1.0), (-2.2, 0.4), (-1.1, 0.2), (-1.4, -0.5)], 0.34, 0.06, -1.30, 0.035, mat_dist)
    add_cutpaper_branch(col_far, "DistForkL2", [(-3.8, 2.2), (-2.0, 3.4), (-0.4, 2.9), (-0.9, 2.2)], 0.30, 0.06, -1.28, 0.035, mat_dist)

    add_cutpaper_branch(col_far, "DistTreeR", [(3.8, -6.5), (3.4, -2.0), (3.9, 1.8), (3.1, 6.5)], 1.10, 0.75, -1.34, 0.04, mat_dist)
    add_cutpaper_branch(col_far, "DistForkR1", [(3.5, -1.4), (1.9, -0.1), (0.6, -0.5), (1.0, -1.2)], 0.36, 0.06, -1.31, 0.035, mat_dist)
    add_cutpaper_branch(col_far, "DistForkR2", [(3.6, 2.4), (1.7, 3.6), (0.3, 3.1), (0.8, 2.4)], 0.30, 0.06, -1.29, 0.035, mat_dist)

    add_cutpaper_branch(col_far, "DistTreeMid", [(0.8, -6.5), (0.4, -2.4), (1.1, 1.4), (0.5, 6.5)], 0.72, 0.48, -1.38, 0.035, mat_dist)
    add_canopy_band(col_far, "FarCanopy", 6.6, 4.95, -1.18, 0.045, mat_dist, seed=11)

    # ================= LAYER 3-5 (MID): Hand-Authored Asymmetric Plum & Orchid Cut-Paper Forest =================
    # Intermediate forked background trees (Layer 3)
    add_cutpaper_branch(col_mid, "InterL", [(-2.6, -6.6), (-2.1, -3.1), (-2.5, 0.5), (-1.9, 4.2), (-2.3, 6.6)], 0.78, 0.52, -0.82, 0.045, mat_inter)
    add_cutpaper_branch(col_mid, "InterL_B1", [(-2.2, -1.6), (-0.7, -0.4), (0.5, -0.8), (0.1, -1.5), (-0.3, -1.2)], 0.28, 0.05, -0.80, 0.04, mat_inter)
    add_cutpaper_branch(col_mid, "InterL_B2", [(-2.3, 1.6), (-0.6, 2.8), (0.9, 2.2), (0.5, 1.4), (0.1, 1.7)], 0.26, 0.05, -0.78, 0.04, mat_inter)

    add_cutpaper_branch(col_mid, "InterR", [(2.3, -6.6), (1.8, -2.8), (2.4, 0.8), (1.7, 4.4), (2.2, 6.6)], 0.82, 0.54, -0.86, 0.045, mat_plum2)
    add_cutpaper_branch(col_mid, "InterR_B1", [(2.1, -0.3), (0.5, 0.9), (-0.9, 0.4), (-0.5, -0.3)], 0.28, 0.05, -0.84, 0.04, mat_plum2)

    # Primary rich plum framing trunks with inset lighter laminated bark strips! (Layer 4-5)
    add_cutpaper_branch(col_mid, "PrimaryLeft", [(-4.8, -6.6), (-4.2, -2.6), (-4.6, 1.2), (-3.9, 4.6), (-4.5, 6.6)], 1.12, 0.82, -0.42, 0.05, mat_plum, inset_mat=mat_inlay)
    # Asymmetric curling spiral branches off Primary Left
    add_cutpaper_branch(col_mid, "PL_Spiral1", [(-4.3, -2.4), (-2.8, -1.3), (-1.5, -1.7), (-1.7, -2.6), (-2.3, -2.5), (-2.2, -2.0)], 0.36, 0.055, -0.38, 0.045, mat_plum, inset_mat=mat_inlay)
    add_cutpaper_branch(col_mid, "PL_Spiral2", [(-4.4, 1.0), (-2.6, 2.2), (-1.1, 1.8), (-1.4, 0.9), (-2.0, 1.1), (-1.8, 1.5)], 0.34, 0.05, -0.36, 0.045, mat_plum, inset_mat=mat_inlay)
    add_cutpaper_branch(col_mid, "PL_High", [(-4.1, 3.6), (-2.1, 4.7), (-0.3, 4.1)], 0.32, 0.08, -0.34, 0.045, mat_plum)

    add_cutpaper_branch(col_mid, "PrimaryRight", [(4.8, -6.6), (4.3, -2.2), (4.7, 1.6), (4.0, 4.8), (4.6, 6.6)], 1.15, 0.85, -0.38, 0.05, mat_plum, inset_mat=mat_inlay)
    add_cutpaper_branch(col_mid, "PR_Spiral1", [(4.4, -1.8), (2.7, -0.6), (1.3, -1.1), (1.6, -2.0), (2.2, -1.8), (2.0, -1.3)], 0.36, 0.055, -0.34, 0.045, mat_plum, inset_mat=mat_inlay)
    add_cutpaper_branch(col_mid, "PR_Spiral2", [(4.5, 1.5), (2.8, 2.8), (1.1, 2.3), (1.4, 1.4), (2.0, 1.6)], 0.34, 0.05, -0.32, 0.045, mat_plum, inset_mat=mat_inlay)

    # Scalloped dark-purple felt growths along selected branch tops (Image 2 detail!)
    add_scalloped_felt_tuft(col_mid, "BranchFelt1", [(-3.6, -1.7), (-2.6, -1.35), (-1.8, -1.55)], -0.31, mat_branch_felt)
    add_scalloped_felt_tuft(col_mid, "BranchFelt2", [(3.5, -1.1), (2.5, -0.65), (1.6, -0.95)], -0.27, mat_branch_felt)
    add_scalloped_felt_tuft(col_mid, "BranchFelt3", [(-3.6, 1.6), (-2.5, 2.2), (-1.5, 1.95)], -0.29, mat_branch_felt)
    add_scalloped_felt_tuft(col_mid, "BranchFelt4", [(3.7, 2.1), (2.6, 2.75), (1.5, 2.45)], -0.25, mat_branch_felt)

    # Delicate tiny hanging mint beads suspended by fine threads from branch undersides!
    add_hanging_mint_beads(col_mid, "Hang1", (-2.6, -1.45), -0.30, 5, mat_wire, mat_mint, rng)
    add_hanging_mint_beads(col_mid, "Hang2", (2.5, -0.75), -0.26, 6, mat_wire, mat_mint, rng)
    add_hanging_mint_beads(col_mid, "Hang3", (-2.3, 2.05), -0.28, 4, mat_wire, mat_mint, rng)
    add_hanging_mint_beads(col_mid, "Hang4", (2.4, 2.55), -0.24, 5, mat_wire, mat_mint, rng)
    add_hanging_mint_beads(col_mid, "Hang5", (-0.6, 2.45), -0.75, 4, mat_wire, mat_mint, rng)

    # Three overlapping lush scalloped paper canopies (NO gaps, NO cylinders!)
    add_canopy_band(col_mid, "CanopyBack", 6.6, 4.55, -0.62, 0.05, mat_canopy_m, seed=22)
    add_canopy_band(col_mid, "CanopyMid", 6.6, 4.95, -0.26, 0.055, mat_canopy_l, seed=33)
    add_canopy_band(col_mid, "CanopyFront", 6.6, 5.40, -0.05, 0.055, mat_canopy_d, seed=44)

    # ================= LAYER 6 (NEAR): Irregular Scalloped Pink Felt Moss + Delicate Wire Dandelions =================
    def scalloped_felt_hill(base_y, amp, seed):
        hrng = random.Random(seed)
        pts = [(-6.2, -6.8)]
        steps = 64
        for i in range(steps + 1):
            t = i / steps
            x = -6.2 + t * 12.4
            mound = math.sin(t * math.pi * 2.4 + seed) * amp + math.cos(t * math.pi * 4.5 + seed * 1.7) * (amp * 0.35)
            scallop = abs(math.sin(t * math.pi * 11.0 + seed * 0.6)) * 0.24
            fuzz = hrng.uniform(-0.025, 0.025)
            pts.append((x, base_y + mound + scallop + fuzz))
        pts.append((6.2, -6.8))
        return pts

    extrude_2d_cardstock(col_near, "FeltRear", scalloped_felt_hill(-2.75, 0.48, 7), 0.12, 0.11, mat_felt_rear, bevel=0.025)
    extrude_2d_cardstock(col_near, "FeltMid", scalloped_felt_hill(-3.30, 0.40, 19), 0.30, 0.13, mat_felt_mid, bevel=0.028)
    extrude_2d_cardstock(col_near, "FeltFront", scalloped_felt_hill(-3.88, 0.34, 31), 0.48, 0.15, mat_felt_front, bevel=0.030)

    # Handcrafted delicate wire-and-glass dandelions (3 distinct variants, irregular organic placement!)
    dand_specs = [
        (-4.35, -3.25, 2, 1.35, 0.22),
        (-3.60, -3.45, 0, 0.72, -0.12),
        (-2.85, -3.55, 1, 0.95, 0.16),
        (-1.85, -3.68, 0, 0.68, -0.14),
        (-0.95, -3.50, 2, 1.15, -0.18),
        (0.55, -3.65, 1, 0.88, 0.14),
        (1.65, -3.52, 0, 0.66, 0.12),
        (2.75, -3.40, 2, 1.25, -0.20),
        (3.80, -3.35, 1, 0.92, 0.15),
    ]
    for idx, (dx, dy, var, dh, lean) in enumerate(dand_specs):
        add_handcrafted_dandelion(col_near, f"Dand_{idx}", dx, dy, 0.66 + (idx % 2) * 0.08, var, dh, lean, mat_wire, mat_mint, mat_glow)

    # ================= CROSS-LAYER SHADOW RENDER PASSES! =================
    # Key Codex Spec: Neighboring foreground layers MUST cast physical shadows onto the deeper
    # layers while remaining invisible to camera rays on that layer's pass!
    def set_col_camera_vis(col, cam_vis, shadow_vis=True):
        for obj in col.objects:
            obj.visible_camera = cam_vis
            obj.visible_shadow = shadow_vis
            obj.visible_diffuse = shadow_vis
            obj.visible_glossy = shadow_vis

    # 1. Far layer: Far visible to camera; Mid & Near INVISIBLE to camera but CASTING REAL SHADOWS onto Far!
    set_col_camera_vis(col_far, True, True)
    set_col_camera_vis(col_mid, False, True)
    set_col_camera_vis(col_near, False, True)
    scene.render.film_transparent = False
    scene.render.filepath = str(OUT_DIR / "w1_far.png")
    bpy.ops.render.render(write_still=True)

    # 2. Mid layer: Mid visible to camera (transparent RGBA); no dark near-felt shadow peeking during parallax!
    set_col_camera_vis(col_far, False, False)
    set_col_camera_vis(col_mid, True, True)
    set_col_camera_vis(col_near, False, False)
    scene.render.film_transparent = True
    scene.render.filepath = str(OUT_DIR / "w1_mid.png")
    bpy.ops.render.render(write_still=True)

    # 3. Near layer: Pink felt hills + delicate wire dandelions (transparent RGBA)
    set_col_camera_vis(col_far, False, False)
    set_col_camera_vis(col_mid, False, False)
    set_col_camera_vis(col_near, True, True)
    scene.render.film_transparent = True
    scene.render.filepath = str(OUT_DIR / "w1_near.png")
    bpy.ops.render.render(write_still=True)

    print("WORLD 1 CYCLES SHADOWBOX FOREST RENDERED WITH CROSS-LAYER SHADOWS!")


if __name__ == "__main__":
    build_world1()
