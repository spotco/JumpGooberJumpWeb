"""Headless Blender 5.1 Cycles OPTIX renderer for 3-World Multi-Plane Paper Pop-Up Shadowbox Backdrops.

Renders 3 genuine Z-depth layers (far, mid, near) per world (1024x1024 RGBA) with
real Cycles global illumination, tactile paper/felt shaders, soft drop shadows,
and glowing miniature lamps/dandelions into assets/diorama/bg/.

Run:
  "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --python remaster/blender/render_backdrops.py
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
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 3
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        pass
    scene.view_settings.exposure = 0.72
    return scene


def setup_camera_and_lights(scene, world_col=(0.45, 0.39, 0.56), warm_energy=180.0, fill_energy=70.0):
    cam_data = bpy.data.cameras.new("BgOrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 10.0
    cam_obj = bpy.data.objects.new("BgOrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, 0.0, 14.0)
    cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = cam_obj
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    scene.render.resolution_percentage = 100

    world = bpy.data.worlds.new("ShadowboxWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*world_col, 1.0)
        bg.inputs["Strength"].default_value = 0.72
    scene.world = world

    # Overhead-left warm miniature shadowbox softbox
    key_data = bpy.data.lights.new("KeyLight", type="AREA")
    key_data.shape = "RECTANGLE"
    key_data.size = 9.0
    key_data.size_y = 7.0
    key_data.energy = warm_energy
    key_data.color = (1.0, 0.95, 0.89)
    key_obj = bpy.data.objects.new("KeyLight", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-3.5, 4.8, 9.5)
    key_obj.rotation_euler = (Vector((0, 0, 0)) - key_obj.location).to_track_quat("-Z", "Y").to_euler()

    # Soft cool lavender shadow-side fill
    fill_data = bpy.data.lights.new("FillLight", type="AREA")
    fill_data.shape = "RECTANGLE"
    fill_data.size = 11.0
    fill_data.size_y = 11.0
    fill_data.energy = fill_energy
    fill_data.color = (0.84, 0.84, 1.0)
    fill_obj = bpy.data.objects.new("FillLight", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (4.5, -3.5, 8.0)
    fill_obj.rotation_euler = (Vector((0, 0, 0)) - fill_obj.location).to_track_quat("-Z", "Y").to_euler()


def make_craft_mat(name, color, roughness=0.88, metallic=0.0, bump=0.22, noise_scale=22.0, subsurface=0.05, emissive=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Subsurface Weight" in bsdf.inputs and subsurface > 0:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.05
    if emissive and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emissive[0], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive[1]

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 2.2
    n1.inputs["Detail"].default_value = 4.0
    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = noise_scale
    n2.inputs["Detail"].default_value = 10.0
    n2.inputs["Roughness"].default_value = 0.78

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs[6].default_value = (*tuple(max(0.0, c * 0.80) for c in color), 1.0)
    mix_col.inputs[7].default_value = (*tuple(min(1.0, c * 1.14) for c in color), 1.0)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[1].position = 0.72

    mix_base = nt.nodes.new("ShaderNodeMix")
    mix_base.data_type = "RGBA"
    mix_base.inputs["Factor"].default_value = 0.35
    mix_base.inputs[6].default_value = (*color, 1.0)

    bnode = nt.nodes.new("ShaderNodeBump")
    bnode.inputs["Strength"].default_value = bump
    bnode.inputs["Distance"].default_value = 0.04

    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix_col.inputs["Factor"])
    nt.links.new(mix_col.outputs[2], mix_base.inputs[7])
    nt.links.new(mix_base.outputs[2], bsdf.inputs["Base Color"])
    nt.links.new(n2.outputs["Fac"], bnode.inputs["Height"])
    nt.links.new(bnode.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_extruded_poly(col_collection, name, pts_2d, z, thickness, mat, bevel=0.03):
    bm = bmesh.new()
    v_bot = [bm.verts.new((x, y, 0.0)) for (x, y) in pts_2d]
    bm.faces.new(v_bot)
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    extruded_verts = [e for e in ret["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=extruded_verts, vec=(0, 0, thickness))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (0, 0, z)
    col_collection.objects.link(obj)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return obj


def add_flat_curve(col_collection, name, pts_3d, radius, mat, scale_z=0.22, taper=False):
    cdata = bpy.data.curves.new(name, type="CURVE")
    cdata.dimensions = "3D"
    cdata.bevel_depth = radius
    cdata.bevel_resolution = 5
    cdata.resolution_u = 14
    sp = cdata.splines.new("BEZIER")
    sp.bezier_points.add(len(pts_3d) - 1)
    n = max(1, len(pts_3d) - 1)
    for i, p in enumerate(pts_3d):
        bp = sp.bezier_points[i]
        bp.co = p
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
        if taper:
            bp.radius = 1.0 - (i / n) * 0.74
    cdata.materials.append(mat)
    obj = bpy.data.objects.new(name, cdata)
    obj.scale = (1.0, 1.0, scale_z)
    col_collection.objects.link(obj)
    return obj


def add_puffy_paper_cluster(col_collection, name, cx, cy, z, w, h, mat, flip_y=False, seed=0):
    """Build a lush, round scalloped cut-paper cloud or leafy tree canopy cluster from smooth overlapping discs."""
    rng = random.Random(seed)
    n_lobes = 6
    sign = -1.0 if flip_y else 1.0
    for i in range(n_lobes):
        t = (i / (n_lobes - 1)) - 0.5
        arch = math.cos(t * math.pi * 0.92)
        lx = cx + t * w * 0.85 + rng.uniform(-0.06, 0.06) * w
        ly = cy + sign * (arch * h * 0.42 + rng.uniform(-0.05, 0.08) * h)
        rad = h * (0.38 + arch * 0.28 + rng.uniform(-0.05, 0.06))
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=28,
            radius=rad,
            depth=0.12,
            location=(lx, ly, z + i * 0.045),
        )
        disc = bpy.context.active_object
        disc.data.materials.append(mat)
        bev = disc.modifiers.new("Bevel", "BEVEL")
        bev.width = 0.02
        bev.segments = 2
        for c in list(disc.users_collection):
            c.objects.unlink(disc)
        col_collection.objects.link(disc)
    # Clean flat bottom/top seam backing cleanly behind all lobes (zero coplanar overlap!)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy + sign * h * 0.14, z - 0.12))
    bar = bpy.context.active_object
    bar.scale = (w * 0.82, h * 0.34, 0.12)
    bar.data.materials.append(mat)
    for c in list(bar.users_collection):
        c.objects.unlink(bar)
    col_collection.objects.link(bar)


def add_gear_mesh(col_collection, name, cx, cy, z, r_out, r_in, teeth, hole_r, thick, mat):
    pts = []
    step = math.tau / teeth
    for i in range(teeth):
        a0 = i * step
        for frac, rad in ((0.0, r_in), (0.20, r_in), (0.30, r_out), (0.70, r_out), (0.80, r_in)):
            a = a0 + step * frac
            pts.append((cx + math.cos(a) * rad, cy + math.sin(a) * rad))
    obj = make_extruded_poly(col_collection, name, pts, z, thick, mat, bevel=0.025)
    # Center decorative axle hub
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=hole_r, depth=thick * 1.4, location=(cx, cy, z + thick * 0.5))
    hub = bpy.context.active_object
    hub.data.materials.append(mat)
    for c in list(hub.users_collection):
        c.objects.unlink(hub)
    col_collection.objects.link(hub)
    return obj


def add_scalloped_cloud_pts(cx, cy, w, h, bumps=5, seed=0):
    rng = random.Random(seed)
    pts = [(cx - w * 0.5, cy)]
    for i in range(bumps):
        t0 = i / bumps
        t1 = (i + 1) / bumps
        xm = cx - w * 0.5 + (t0 + t1) * 0.5 * w
        arch_h = h * (0.55 + 0.50 * math.sin((t0 + t1) * 0.5 * math.pi)) + rng.uniform(-0.08, 0.08) * h
        for s in range(1, 5):
            st = s / 4.0
            ang = math.pi * (1.0 - st)
            rad_x = (w / bumps) * 0.55
            px = xm + math.cos(ang) * rad_x
            py = cy + math.sin(ang) * arch_h * 0.65 + arch_h * 0.35
            pts.append((px, py))
    pts.append((cx + w * 0.5, cy))
    return pts


def render_layers(scene, prefix, col_far, col_mid, col_near):
    def set_vis(f, m, n):
        col_far.hide_render = not f
        col_mid.hide_render = not m
        col_near.hide_render = not n

    # 1. Far opaque shadowbox wall + deep silhouette layer
    set_vis(True, False, False)
    scene.render.film_transparent = False
    scene.render.filepath = str(OUT_DIR / f"{prefix}_far.png")
    bpy.ops.render.render(write_still=True)

    # 2. Mid transparent parallax layer (keeps own internal shadowbox depth shadows!)
    set_vis(False, True, False)
    scene.render.film_transparent = True
    scene.render.filepath = str(OUT_DIR / f"{prefix}_mid.png")
    bpy.ops.render.render(write_still=True)

    # 3. Near transparent accent layer (felt hills / glowing flowers / foreground lamps)
    set_vis(False, False, True)
    scene.render.film_transparent = True
    scene.render.filepath = str(OUT_DIR / f"{prefix}_near.png")
    bpy.ops.render.render(write_still=True)

    print(f"Rendered {prefix}_far / mid / near!")


def build_world1_forest():
    scene = reset_scene()
    setup_camera_and_lights(scene, world_col=(0.56, 0.48, 0.68), warm_energy=210.0, fill_energy=80.0)

    col_far = bpy.data.collections.new("W1_Far")
    col_mid = bpy.data.collections.new("W1_Mid")
    col_near = bpy.data.collections.new("W1_Near")
    for c in (col_far, col_mid, col_near):
        scene.collection.children.link(c)

    rng = random.Random(1010)
    # Materials matching North Star left panel!
    mat_sky = make_craft_mat("W1_Sky", (0.76, 0.68, 0.86), roughness=0.95, bump=0.16, noise_scale=30.0)
    mat_far_tree = make_craft_mat("W1_FarTree", (0.56, 0.44, 0.68), roughness=0.90, bump=0.22)
    mat_mid_plum = make_craft_mat("W1_MidPlum", (0.43, 0.27, 0.51), roughness=0.88, bump=0.26)
    mat_mid_orchid = make_craft_mat("W1_MidOrchid", (0.58, 0.36, 0.56), roughness=0.88, bump=0.24)
    mat_canopy_rose = make_craft_mat("W1_CanopyRose", (0.68, 0.46, 0.63), roughness=0.90, bump=0.28)
    mat_felt_back = make_craft_mat("W1_FeltBack", (0.86, 0.48, 0.60), roughness=0.98, bump=0.45, noise_scale=65.0)
    mat_felt_front = make_craft_mat("W1_FeltFront", (0.96, 0.62, 0.72), roughness=0.98, bump=0.48, noise_scale=72.0)
    mat_wire = make_craft_mat("W1_Wire", (0.28, 0.44, 0.30), roughness=0.50, metallic=0.25)
    mat_bead = make_craft_mat("W1_CyanBead", (0.76, 0.98, 1.0), roughness=0.10, emissive=((0.42, 0.94, 1.0), 8.5))

    # --- FAR: Watercolor lavender shadowbox back wall + soft distant curling trees ---
    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 0, -2.2))
    bg = bpy.context.active_object
    bg.data.materials.append(mat_sky)
    for c in list(bg.users_collection):
        c.objects.unlink(bg)
    col_far.objects.link(bg)

    for idx, tx in enumerate((-3.8, -1.6, 0.9, 3.2)):
        pts = [
            (tx - 0.15, -5.8, -1.6),
            (tx + (0.25 if idx % 2 == 0 else -0.25), -2.2, -1.6),
            (tx + (-0.20 if idx % 2 == 0 else 0.22), 1.6, -1.6),
            (tx + 0.1, 5.8, -1.6),
        ]
        add_flat_curve(col_far, f"FarTrunk_{idx}", pts, 0.28 + (idx % 2) * 0.08, mat_far_tree, scale_z=0.3)
        for bi, by in enumerate((-2.8, 0.2, 2.8)):
            d = 1 if (idx + bi) % 2 == 0 else -1
            bpts = [
                (tx, by, -1.55),
                (tx + d * 1.15, by + 0.85, -1.55),
                (tx + d * 2.25, by + 0.45, -1.55),
                (tx + d * 1.75, by - 0.30, -1.55),
            ]
            add_flat_curve(col_far, f"FarBough_{idx}_{bi}", bpts, 0.16, mat_far_tree, scale_z=0.3, taper=True)

    # Far top lush rounded scalloped canopy
    for i in range(6):
        cx = -4.5 + i * 1.85
        add_puffy_paper_cluster(col_far, f"FarCanopy_{i}", cx, 4.75, -1.35 + (i % 2) * 0.08, 2.7, 1.55, mat_far_tree, flip_y=True, seed=100 + i)

    # --- MID: Rich layered plum & rose-orchid framing paper trees + organic tapered spiral vines + leafy canopy ---
    tree_specs = [
        (-4.5, 1, -0.4, mat_mid_plum, 0.46),
        (4.5, -1, -0.3, mat_mid_plum, 0.46),
        (-2.2, 1, -0.78, mat_mid_orchid, 0.28),
        (2.5, -1, -0.72, mat_mid_orchid, 0.26),
    ]
    for idx, (tx, d, tz, mat, rad) in enumerate(tree_specs):
        tpts = [
            (tx, -5.8, tz),
            (tx + d * 0.50, -2.3, tz),
            (tx - d * 0.22, 0.9, tz),
            (tx + d * 0.40, 5.8, tz),
        ]
        add_flat_curve(col_mid, f"MidTrunk_{idx}", tpts, rad, mat, scale_z=0.32)
        branch_ys = (-2.6, 0.4, 3.2) if idx % 2 == 0 else (-1.4, 1.8, 4.1)
        for bi, by in enumerate(branch_ys):
            reach = 1.65 + rng.uniform(0.25, 0.85)
            cpts = [
                (tx, by, tz + 0.04),
                (tx + d * reach * 0.55, by + 0.82, tz + 0.04),
                (tx + d * reach * 1.05, by + 0.48, tz + 0.04),
                (tx + d * reach * 0.88, by - 0.28, tz + 0.04),
                (tx + d * reach * 0.65, by + 0.05, tz + 0.04),
            ]
            add_flat_curve(col_mid, f"MidVine_{idx}_{bi}", cpts, 0.16, mat, scale_z=0.32, taper=True)

    # Layered upper lush round scalloped rose & plum paper foliage canopy
    for i in range(7):
        cx = -4.6 + i * 1.55
        add_puffy_paper_cluster(
            col_mid,
            f"MidCanopy_{i}",
            cx,
            4.85 - (i % 2) * 0.25,
            -0.15 + (i % 3) * 0.09,
            2.4,
            1.45,
            mat_canopy_rose if i % 2 == 0 else mat_mid_orchid,
            flip_y=True,
            seed=200 + i,
        )

    # --- NEAR: Plush Pink Felt Moss Rolling Mounds + Glowing Wire-and-Bead Cyan Dandelions ---
    def hill_pts(base_y, amp, freq, phase):
        pts = [(-6.0, -6.0)]
        for k in range(33):
            t = k / 32.0
            x = -6.0 + t * 12.0
            y = base_y + math.sin(t * math.pi * freq + phase) * amp + math.cos(t * math.pi * freq * 1.9 + phase) * amp * 0.32
            pts.append((x, y))
        pts.append((6.0, -6.0))
        return pts

    make_extruded_poly(col_near, "FeltHillBack", hill_pts(-2.85, 0.58, 2.3, 0.5), 0.15, 0.18, mat_felt_back, bevel=0.04)
    make_extruded_poly(col_near, "FeltHillFront", hill_pts(-3.55, 0.48, 2.8, 2.2), 0.45, 0.22, mat_felt_front, bevel=0.05)

    # Glowing wire-and-bead cyan dandelions sprouting out of the pink felt hills!
    for i in range(11):
        dx = -4.2 + i * 0.84 + rng.uniform(-0.18, 0.18)
        dy = -3.65 + math.sin(i * 1.15) * 0.35
        dh = rng.uniform(0.95, 1.75)
        lean = rng.uniform(-0.28, 0.28)
        z = 0.65 + (i % 2) * 0.15
        add_flat_curve(
            col_near,
            f"DandStem_{i}",
            [(dx, dy, z), (dx + lean * 0.4, dy + dh * 0.52, z + 0.05), (dx + lean, dy + dh, z + 0.08)],
            0.032,
            mat_wire,
            scale_z=1.0,
        )
        # Bead glow head + tiny light petals
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.14 + (i % 3) * 0.03, location=(dx + lean, dy + dh, z + 0.12))
        bead = bpy.context.active_object
        bead.data.materials.append(mat_bead)
        for c in list(bead.users_collection):
            c.objects.unlink(bead)
        col_near.objects.link(bead)

    render_layers(scene, "w1", col_far, col_mid, col_near)


def build_world2_mountains():
    scene = reset_scene()
    setup_camera_and_lights(scene, world_col=(0.56, 0.52, 0.72), warm_energy=220.0, fill_energy=90.0)

    col_far = bpy.data.collections.new("W2_Far")
    col_mid = bpy.data.collections.new("W2_Mid")
    col_near = bpy.data.collections.new("W2_Near")
    for c in (col_far, col_mid, col_near):
        scene.collection.children.link(c)

    mat_sky = make_craft_mat("W2_Sky", (0.72, 0.67, 0.85), roughness=0.95, bump=0.14)
    mat_peak_lit = make_craft_mat("W2_PeakLit", (0.83, 0.79, 0.93), roughness=0.86, bump=0.18)
    mat_peak_shd = make_craft_mat("W2_PeakShd", (0.58, 0.51, 0.73), roughness=0.88, bump=0.20)
    mat_mid_lit = make_craft_mat("W2_MidLit", (0.76, 0.70, 0.89), roughness=0.86, bump=0.20)
    mat_mid_shd = make_craft_mat("W2_MidShd", (0.50, 0.43, 0.66), roughness=0.88, bump=0.22)
    mat_snow = make_craft_mat("W2_Snow", (0.96, 0.95, 0.99), roughness=0.88, bump=0.18, subsurface=0.15)
    mat_cloud = make_craft_mat("W2_Cloud", (0.94, 0.92, 0.98), roughness=0.94, bump=0.26, noise_scale=42.0, subsurface=0.18)

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 0, -2.4))
    bg = bpy.context.active_object
    bg.data.materials.append(mat_sky)
    for c in list(bg.users_collection):
        c.objects.unlink(bg)
    col_far.objects.link(bg)

    def add_origami_mountain(collection, name, cx, base_y, w, h, z, lit_m, shd_m):
        # True 3D folded-paper origami mountain ridge!
        ridge_x = cx + (w * 0.04)
        bm = bmesh.new()
        v_l = bm.verts.new((cx - w * 0.5, base_y, z))
        v_r = bm.verts.new((cx + w * 0.5, base_y, z))
        v_mid_bot = bm.verts.new((ridge_x - w * 0.06, base_y, z + 0.55))
        v_top = bm.verts.new((ridge_x, base_y + h, z + 0.35))
        v_mid_kink = bm.verts.new((ridge_x + w * 0.03, base_y + h * 0.52, z + 0.68))

        f1 = bm.faces.new((v_l, v_mid_bot, v_mid_kink, v_top))
        f2 = bm.faces.new((v_mid_bot, v_r, v_top, v_mid_kink))
        f1.material_index = 0
        f2.material_index = 1
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(lit_m)
        mesh.materials.append(shd_m)
        obj = bpy.data.objects.new(name, mesh)
        collection.objects.link(obj)

        # Crisp white cut-paper snow cap draped over peak tip
        ch = h * 0.22
        cw = w * 0.22
        cap = [
            (ridge_x, base_y + h + 0.02),
            (ridge_x - cw * 0.52, base_y + h - ch),
            (ridge_x - cw * 0.14, base_y + h - ch * 0.78),
            (ridge_x + cw * 0.16, base_y + h - ch * 1.06),
            (ridge_x + cw * 0.50, base_y + h - ch * 0.82),
        ]
        make_extruded_poly(collection, f"{name}_Cap", cap, z + 0.42, 0.10, mat_snow, bevel=0.02)

    # FAR: Towering origami lavender mountain spires
    for idx, (cx, by, w, h, z) in enumerate((
        (-3.2, -5.6, 5.4, 9.2, -1.9),
        (0.4, -5.8, 6.2, 10.4, -1.7),
        (3.8, -5.6, 5.2, 8.8, -1.85),
    )):
        add_origami_mountain(col_far, f"FarPeak_{idx}", cx, by, w, h, z, mat_peak_lit, mat_peak_shd)

    # MID: Closer origami folded ridges + upper fluffy cut-paper clouds
    for idx, (cx, by, w, h, z) in enumerate((
        (-2.2, -5.6, 4.6, 7.2, -0.75),
        (2.4, -5.6, 5.2, 7.9, -0.65),
    )):
        add_origami_mountain(col_mid, f"MidPeak_{idx}", cx, by, w, h, z, mat_mid_lit, mat_mid_shd)

    for idx, (cx, cy, cw, ch, cz) in enumerate((
        (-3.0, 3.0, 3.0, 1.25, -0.1),
        (2.6, 3.3, 3.3, 1.35, -0.05),
        (-0.3, 1.2, 2.3, 1.0, -0.25),
    )):
        add_puffy_paper_cluster(col_mid, f"MidCloud_{idx}", cx, cy, cz, cw, ch, mat_cloud, flip_y=False, seed=300 + idx)

    # NEAR: Soft low sea-of-clouds paper wave band + delicate lower foreground puffs
    wave = [(-6.0, -6.0)]
    for k in range(37):
        t = k / 36.0
        x = -6.0 + t * 12.0
        y = -3.95 + abs(math.sin(t * math.pi * 6.0)) * 0.55
        wave.append((x, y))
    wave.append((6.0, -6.0))
    make_extruded_poly(col_near, "NearCloudSea", wave, 0.35, 0.20, mat_cloud, bevel=0.04)

    for idx, (cx, cy, cw, ch) in enumerate(((-3.4, -4.5, 2.9, 1.05), (3.1, -4.4, 3.1, 1.10))):
        add_puffy_paper_cluster(col_near, f"NearCloudPuff_{idx}", cx, cy, 0.62, cw, ch, mat_snow, flip_y=False, seed=400 + idx)

    render_layers(scene, "w2", col_far, col_mid, col_near)


def build_world3_clockwork():
    scene = reset_scene()
    setup_camera_and_lights(scene, world_col=(0.40, 0.35, 0.50), warm_energy=185.0, fill_energy=68.0)

    col_far = bpy.data.collections.new("W3_Far")
    col_mid = bpy.data.collections.new("W3_Mid")
    col_near = bpy.data.collections.new("W3_Near")
    for c in (col_far, col_mid, col_near):
        scene.collection.children.link(c)

    mat_sky = make_craft_mat("W3_Sky", (0.64, 0.57, 0.72), roughness=0.94, bump=0.18)
    mat_stack = make_craft_mat("W3_Stack", (0.58, 0.48, 0.62), roughness=0.88, bump=0.28)
    mat_bldg_l = make_craft_mat("W3_BldgL", (0.56, 0.46, 0.60), roughness=0.88, bump=0.28)
    mat_bldg_d = make_craft_mat("W3_BldgD", (0.37, 0.34, 0.49), roughness=0.88, bump=0.26)
    mat_win = make_craft_mat("W3_Win", (0.09, 0.07, 0.13), roughness=0.95, bump=0.05)
    mat_snow = make_craft_mat("W3_Snow", (0.95, 0.96, 0.99), roughness=0.92, bump=0.28, subsurface=0.16)
    mat_brass = make_craft_mat("W3_Brass", (0.82, 0.60, 0.22), roughness=0.28, metallic=0.86, bump=0.10)
    mat_iron = make_craft_mat("W3_Iron", (0.25, 0.24, 0.30), roughness=0.45, metallic=0.72, bump=0.12)
    mat_bulb = make_craft_mat("W3_Bulb", (1.0, 0.96, 0.80), roughness=0.10, emissive=((1.0, 0.82, 0.45), 14.0))

    # --- FAR: Paperboard sky + smokestacks + huge background brass gears ---
    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 0, -2.4))
    bg = bpy.context.active_object
    bg.data.materials.append(mat_sky)
    for c in list(bg.users_collection):
        c.objects.unlink(bg)
    col_far.objects.link(bg)

    for idx, (sx, sy, h) in enumerate(((-3.3, 1.5, 5.2), (-2.3, 0.8, 4.4), (2.7, 1.4, 5.4), (3.8, 0.6, 4.2))):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.38, depth=h, location=(sx, sy, -1.8))
        st = bpy.context.active_object
        st.data.materials.append(mat_stack)
        for c in list(st.users_collection):
            c.objects.unlink(st)
        col_far.objects.link(st)

    for idx, (gx, gy, gr, teeth) in enumerate(((-3.4, 3.6, 1.55, 14), (3.6, 3.8, 1.75, 16), (0.2, -1.2, 2.0, 16))):
        add_gear_mesh(col_far, f"FarGear_{idx}", gx, gy, -1.45, gr, gr * 0.82, teeth, gr * 0.25, 0.18, mat_brass)

    # --- MID: Layered cardboard clockwork factory buildings with arched windows, snow roofs & meshing brass gears ---
    bldgs = [
        (-3.2, -5.4, 2.9, 6.2, -0.75, mat_bldg_l),
        (3.1, -5.4, 3.2, 7.2, -0.65, mat_bldg_d),
        (0.1, -5.4, 3.4, 4.3, -0.95, mat_bldg_d),
    ]
    for idx, (cx, by, bw, bh, bz, mat) in enumerate(bldgs):
        pts = [(cx - bw * 0.5, by), (cx + bw * 0.5, by), (cx + bw * 0.5, by + bh), (cx - bw * 0.5, by + bh)]
        make_extruded_poly(col_mid, f"Bldg_{idx}", pts, bz, 0.35, mat, bevel=0.04)
        # Flocked snow roof ledge
        spts = [(cx - bw * 0.53, by + bh - 0.05), (cx + bw * 0.53, by + bh - 0.05), (cx + bw * 0.53, by + bh + 0.24), (cx - bw * 0.53, by + bh + 0.24)]
        make_extruded_poly(col_mid, f"BldgSnow_{idx}", spts, bz + 0.02, 0.38, mat_snow, bevel=0.05)

        # Dark recessed arched window cutouts
        for wy in range(2):
            for wx in (-0.65, 0.65):
                wcx = cx + wx
                wcy = by + bh - 1.0 - wy * 1.45
                wpts = [
                    (wcx - 0.24, wcy - 0.35),
                    (wcx + 0.24, wcy - 0.35),
                    (wcx + 0.24, wcy + 0.15),
                    (wcx + 0.14, wcy + 0.34),
                    (wcx - 0.14, wcy + 0.34),
                    (wcx - 0.24, wcy + 0.15),
                ]
                make_extruded_poly(col_mid, f"Win_{idx}_{wx}_{wy}", wpts, bz + 0.34, 0.04, mat_win, bevel=0.0)

    # Mid meshing brass gears
    add_gear_mesh(col_mid, "MidGear1", -1.6, 0.4, -0.35, 1.45, 1.18, 14, 0.32, 0.20, mat_brass)
    add_gear_mesh(col_mid, "MidGear2", 1.7, -0.5, -0.32, 1.25, 1.00, 12, 0.28, 0.20, mat_brass)
    add_gear_mesh(col_mid, "MidGear3", -3.4, -3.5, -0.25, 1.10, 0.88, 12, 0.24, 0.18, mat_brass)

    # --- NEAR: Warm glowing miniature wrought-iron streetlamps casting REAL golden Cycles light! ---
    lamps = [(-3.8, 0.8, 0.45), (3.7, 1.8, 0.45), (-2.2, -1.6, 0.55)]
    for idx, (lx, ly, lz) in enumerate(lamps):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.055, depth=1.55, location=(lx, ly + 0.78, lz))
        pole = bpy.context.active_object
        pole.data.materials.append(mat_iron)
        for c in list(pole.users_collection):
            c.objects.unlink(pole)
        col_near.objects.link(pole)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.17, location=(lx + 0.18, ly + 1.52, lz + 0.06))
        bulb = bpy.context.active_object
        bulb.data.materials.append(mat_bulb)
        for c in list(bulb.users_collection):
            c.objects.unlink(bulb)
        col_near.objects.link(bulb)

        # Miniature warm point light right inside the bulb!
        pt_data = bpy.data.lights.new(f"LampPt_{idx}", type="POINT")
        pt_data.energy = 16.0
        pt_data.color = (1.0, 0.82, 0.46)
        pt_data.shadow_soft_size = 0.25
        pt_obj = bpy.data.objects.new(f"LampPt_{idx}", pt_data)
        pt_obj.location = (lx + 0.18, ly + 1.52, lz + 0.35)
        col_near.objects.link(pt_obj)

    render_layers(scene, "w3", col_far, col_mid, col_near)


def main():
    build_world1_forest()
    build_world2_mountains()
    build_world3_clockwork()
    print("ALL 3-WORLD CYCLES SHADOWBOX BACKDROPS RENDERED!")


if __name__ == "__main__":
    main()
