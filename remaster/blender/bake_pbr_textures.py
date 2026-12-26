"""Headless Blender 5.1 Cycles OPTIX baker for JumpGooberJumpWeb 3D Paper Diorama.

Generates seamless high-craft PBR albedo + tangent-space normal maps and
transparent cut-paper top-edge foliage/snow strips into assets/diorama/tex/.

Run:
  "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --python remaster/blender/bake_pbr_textures.py
"""

import math
import os
import random
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "assets" / "diorama" / "tex"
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
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        pass
    scene.view_settings.exposure = 0.15
    return scene


def setup_ortho_camera(scene, ortho_scale=2.0, res_x=512, res_y=512, cam_z=4.0, center=(0.0, 0.0)):
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (center[0], center[1], cam_z)
    cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    scene.camera = cam_obj
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    return cam_obj


def add_studio_lights(scene, warm_strength=26.0, fill_strength=10.0, world_color=(0.35, 0.31, 0.42)):
    world = bpy.data.worlds.new("DioramaWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*world_color, 1.0)
        bg.inputs["Strength"].default_value = 0.65
    scene.world = world

    # Overhead-left miniature softbox key light (creates genuine paper-layer drop shadows!)
    key_data = bpy.data.lights.new("KeySoftbox", type="AREA")
    key_data.shape = "RECTANGLE"
    key_data.size = 2.8
    key_data.size_y = 2.8
    key_data.energy = warm_strength
    key_data.color = (1.0, 0.96, 0.90)
    key_obj = bpy.data.objects.new("KeySoftbox", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-1.6, 1.8, 3.2)
    direction = Vector((0.0, 0.0, 0.0)) - key_obj.location
    key_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Soft cool lavender rim/fill light from lower-right
    fill_data = bpy.data.lights.new("CoolFill", type="AREA")
    fill_data.shape = "RECTANGLE"
    fill_data.size = 3.5
    fill_data.size_y = 3.5
    fill_data.energy = fill_strength
    fill_data.color = (0.80, 0.88, 1.0)
    fill_obj = bpy.data.objects.new("CoolFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (2.1, -1.7, 2.6)
    direction2 = Vector((0.0, 0.0, 0.0)) - fill_obj.location
    fill_obj.rotation_euler = direction2.to_track_quat("-Z", "Y").to_euler()


def make_paper_material(name, base_color, roughness=0.86, metallic=0.0, bump_strength=0.18, noise_scale=32.0, coat=0.0, subsurface=0.0, emissive=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Subsurface Weight" in bsdf.inputs and subsurface > 0:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.03
    if emissive and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emissive[0], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive[1]

    # Procedural fine paper fiber + watercolor mottling
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise_macro = nt.nodes.new("ShaderNodeTexNoise")
    noise_macro.inputs["Scale"].default_value = 6.5
    noise_macro.inputs["Detail"].default_value = 5.0
    noise_macro.inputs["Roughness"].default_value = 0.6

    noise_fiber = nt.nodes.new("ShaderNodeTexNoise")
    noise_fiber.inputs["Scale"].default_value = noise_scale
    noise_fiber.inputs["Detail"].default_value = 10.0
    noise_fiber.inputs["Roughness"].default_value = 0.75

    # Subtle watercolor value variation
    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["Factor"].default_value = 0.22
    dark_col = tuple(max(0.0, c * 0.72) for c in base_color)
    light_col = tuple(min(1.0, c * 1.18) for c in base_color)
    mix_col.inputs[6].default_value = (*dark_col, 1.0)
    mix_col.inputs[7].default_value = (*light_col, 1.0)

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.30
    ramp.color_ramp.elements[1].position = 0.72

    mix_base = nt.nodes.new("ShaderNodeMix")
    mix_base.data_type = "RGBA"
    mix_base.inputs["Factor"].default_value = 0.38
    mix_base.inputs[6].default_value = (*base_color, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.015

    nt.links.new(tex_coord.outputs["Object"], noise_macro.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], noise_fiber.inputs["Vector"])
    nt.links.new(noise_macro.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix_col.inputs["Factor"])
    nt.links.new(mix_col.outputs[2], mix_base.inputs[7])
    nt.links.new(mix_base.outputs[2], bsdf.inputs["Base Color"])
    nt.links.new(noise_fiber.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_normal_override_material():
    """Tangent-space normal map material for orthogonal +Z camera."""
    mat = bpy.data.materials.new("NormalBakeMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    vec_math1 = nt.nodes.new("ShaderNodeVectorMath")
    vec_math1.operation = "SCALE"
    vec_math1.inputs["Scale"].default_value = 0.5
    vec_math2 = nt.nodes.new("ShaderNodeVectorMath")
    vec_math2.operation = "ADD"
    vec_math2.inputs[1].default_value = (0.5, 0.5, 0.5)

    nt.links.new(geom.outputs["Normal"], vec_math1.inputs[0])
    nt.links.new(vec_math1.outputs["Vector"], vec_math2.inputs[0])
    nt.links.new(vec_math2.outputs["Vector"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def render_albedo_and_normal(scene, albedo_name, normal_name):
    scene.render.film_transparent = False
    scene.render.filepath = str(OUT_DIR / albedo_name)
    bpy.ops.render.render(write_still=True)

    # Render clean linear tangent-space normal map
    norm_mat = make_normal_override_material()
    prev_vt = scene.view_settings.view_transform
    prev_exp = scene.view_settings.exposure
    scene.view_settings.view_transform = "Raw"
    scene.view_settings.exposure = 0.0
    scene.cycles.samples = 16
    scene.view_layers[0].material_override = norm_mat
    scene.render.filepath = str(OUT_DIR / normal_name)
    bpy.ops.render.render(write_still=True)

    scene.view_layers[0].material_override = None
    scene.view_settings.view_transform = prev_vt
    scene.view_settings.exposure = prev_exp
    scene.cycles.samples = 48


def bake_stone_paper_world(world_idx: int):
    """Build a periodic 3x3 sculpted layered cut-paper slate slab relief and bake seamless PBR maps."""
    scene = reset_scene()
    setup_ortho_camera(scene, ortho_scale=2.0, res_x=512, res_y=512, cam_z=4.0)

    palettes = {
        1: {
            "back": (0.11, 0.19, 0.27),
            "slabs": [
                (0.24, 0.37, 0.49),
                (0.19, 0.31, 0.43),
                (0.29, 0.44, 0.56),
                (0.16, 0.27, 0.38),
            ],
            "world": (0.36, 0.34, 0.46),
        },
        2: {
            "back": (0.15, 0.21, 0.32),
            "slabs": [
                (0.30, 0.39, 0.54),
                (0.24, 0.33, 0.47),
                (0.36, 0.46, 0.62),
                (0.21, 0.29, 0.42),
            ],
            "world": (0.40, 0.38, 0.52),
        },
        3: {
            "back": (0.13, 0.16, 0.23),
            "slabs": [
                (0.25, 0.30, 0.40),
                (0.20, 0.25, 0.34),
                (0.31, 0.36, 0.47),
                (0.17, 0.21, 0.30),
            ],
            "world": (0.32, 0.29, 0.40),
        },
    }
    pal = palettes[world_idx]
    add_studio_lights(scene, warm_strength=32.0, fill_strength=12.0, world_color=pal["world"])

    # Deep recessed slate-paper backing plane
    bpy.ops.mesh.primitive_plane_add(size=8.0, location=(0, 0, -0.04))
    back_obj = bpy.context.active_object
    back_obj.data.materials.append(make_paper_material(f"StoneBack{world_idx}", pal["back"], roughness=0.92, bump_strength=0.22))

    slab_mats = [
        make_paper_material(f"StoneSlab_{world_idx}_{i}", col, roughness=0.86, bump_strength=0.24, noise_scale=38.0)
        for i, col in enumerate(pal["slabs"])
    ]

    rng = random.Random(1000 + world_idx * 137)

    # Create 22 hand-cut overlapping organic polygonal rock-paper plates, tiled 3x3 for 100% seamless wrap!
    tile = 2.0
    plates = []
    for i in range(22):
        cx = rng.uniform(-1.0, 1.0)
        cy = rng.uniform(-1.0, 1.0)
        rx = rng.uniform(0.28, 0.56)
        ry = rng.uniform(0.18, 0.38)
        rot = rng.uniform(-0.32, 0.32)
        z_layer = 0.015 + (i / 22.0) * 0.14
        thick = rng.uniform(0.025, 0.045)
        n_verts = rng.randint(6, 9)
        pts = []
        for k in range(n_verts):
            ang = (k / n_verts) * math.tau + rng.uniform(-0.18, 0.18)
            rr = rng.uniform(0.76, 1.12)
            px = math.cos(ang) * rx * rr
            py = math.sin(ang) * ry * rr
            # Rotate
            qx = px * math.cos(rot) - py * math.sin(rot)
            qy = px * math.sin(rot) + py * math.cos(rot)
            pts.append((qx, qy))
        plates.append((cx, cy, z_layer, thick, pts, i % len(slab_mats)))

    for p_idx, (cx, cy, z_layer, thick, pts, mat_idx) in enumerate(plates):
        # Build single sculpted plate mesh once, then instance at 9 periodic offsets
        bm = bmesh.new()
        v_bot = [bm.verts.new((x, y, 0.0)) for (x, y) in pts]
        v_top = [bm.verts.new((x * 0.94, y * 0.94, thick)) for (x, y) in pts]
        bm.faces.new(list(reversed(v_bot)))
        top_face = bm.faces.new(v_top)
        for k in range(len(pts)):
            kn = (k + 1) % len(pts)
            bm.faces.new((v_bot[k], v_bot[kn], v_top[kn], v_top[k]))
        # Subtle faceted ridge crease across top face
        bmesh.ops.poke(bm, faces=[top_face])
        for v in bm.verts:
            if v.co.z > thick * 0.5 and abs(v.co.x) < 0.001 and abs(v.co.y) < 0.001:
                v.co.z += rng.uniform(0.012, 0.032)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"PlateMesh_{world_idx}_{p_idx}")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(slab_mats[mat_idx])

        for ox in (-tile, 0.0, tile):
            for oy in (-tile, 0.0, tile):
                obj = bpy.data.objects.new(f"Plate_{p_idx}_{ox}_{oy}", mesh)
                obj.location = (cx + ox, cy + oy, z_layer)
                scene.collection.objects.link(obj)
                # Subtle bevel for tactile die-cut cardstock rim light
                bev = obj.modifiers.new("Bevel", "BEVEL")
                bev.width = 0.008
                bev.segments = 2

    # World 3: add subtle machined corner bolts embedded in the paperboard rock
    if world_idx == 3:
        bolt_mat = make_paper_material("BoltW3", (0.55, 0.60, 0.68), roughness=0.35, metallic=0.72, bump_strength=0.05)
        for bi in range(8):
            bx = rng.uniform(-0.9, 0.9)
            by = rng.uniform(-0.9, 0.9)
            for ox in (-tile, 0.0, tile):
                for oy in (-tile, 0.0, tile):
                    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.026, depth=0.04, location=(bx + ox, by + oy, 0.175))
                    b_obj = bpy.context.active_object
                    b_obj.data.materials.append(bolt_mat)

    render_albedo_and_normal(scene, f"stone_w{world_idx}_albedo.png", f"stone_w{world_idx}_normal.png")
    print(f"Baked stone_w{world_idx} albedo + normal")


def bake_coral_resin():
    """Build a periodic 3x3 sculpted glossy coral-red resin hazard relief."""
    scene = reset_scene()
    setup_ortho_camera(scene, ortho_scale=2.0, res_x=512, res_y=512, cam_z=4.0)
    add_studio_lights(scene, warm_strength=38.0, fill_strength=14.0, world_color=(0.28, 0.08, 0.08))

    # Deep crimson crevice backing
    bpy.ops.mesh.primitive_plane_add(size=8.0, location=(0, 0, -0.02))
    back = bpy.context.active_object
    back.data.materials.append(make_paper_material("CoralBack", (0.22, 0.02, 0.02), roughness=0.38, coat=0.6))

    coral_mat1 = make_paper_material("CoralResin1", (0.78, 0.11, 0.08), roughness=0.18, bump_strength=0.10, coat=0.92, subsurface=0.22)
    coral_mat2 = make_paper_material("CoralResin2", (0.90, 0.18, 0.12), roughness=0.16, bump_strength=0.08, coat=0.95, subsurface=0.28)

    rng = random.Random(4040)
    tile = 2.0

    # 52 densely interwoven sinuous tapered coral-vine tendrils tiled periodically
    for idx in range(52):
        curve_data = bpy.data.curves.new(f"CoralCurve_{idx}", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.bevel_depth = rng.uniform(0.042, 0.068)
        curve_data.bevel_resolution = 5
        curve_data.resolution_u = 10

        spline = curve_data.splines.new("BEZIER")
        n_pts = 6
        spline.bezier_points.add(n_pts - 1)
        x0 = rng.uniform(-1.0, 1.0)
        y0 = rng.uniform(-1.0, 1.0)
        ang = rng.uniform(0, math.tau)
        z0 = 0.02 + (idx / 52.0) * 0.16
        cur_x, cur_y = x0, y0
        for k in range(n_pts):
            pt = spline.bezier_points[k]
            pt.co = (cur_x, cur_y, z0 + math.sin(k * 1.3) * 0.025)
            pt.radius = 0.22 if (k == 0 or k == n_pts - 1) else 1.0
            pt.handle_left_type = "AUTO"
            pt.handle_right_type = "AUTO"
            ang += rng.uniform(-1.15, 1.15)
            step = rng.uniform(0.15, 0.25)
            cur_x += math.cos(ang) * step
            cur_y += math.sin(ang) * step

        curve_data.materials.append(coral_mat1 if idx % 2 == 0 else coral_mat2)
        for ox in (-tile, 0.0, tile):
            for oy in (-tile, 0.0, tile):
                obj = bpy.data.objects.new(f"Coral_{idx}_{ox}_{oy}", curve_data)
                obj.location = (ox, oy, 0.0)
                scene.collection.objects.link(obj)

    render_albedo_and_normal(scene, "coral_albedo.png", "coral_normal.png")
    print("Baked coral_albedo + coral_normal")


def bake_foliage_strip(world_idx: int):
    """Render horizontally seamless transparent 3D cut-paper grass/dandelion or snow-drape strip (1024x256)."""
    scene = reset_scene()
    # Ortho width=4.0, height=1.0 -> 1024x256
    setup_ortho_camera(scene, ortho_scale=4.0, res_x=1024, res_y=256, cam_z=4.0, center=(0.0, 0.12))
    add_studio_lights(scene, warm_strength=34.0, fill_strength=14.0, world_color=(0.45, 0.42, 0.56))
    scene.render.film_transparent = True

    rng = random.Random(7000 + world_idx * 53)
    tile_w = 4.0

    if world_idx == 3:
        scene.view_settings.exposure = 0.92
        # Plush sculpted white flocked paper-snow cornice draped along y=0!
        snow_mat = make_paper_material("SnowFlock", (0.98, 0.99, 1.0), roughness=0.90, bump_strength=0.22, noise_scale=55.0, subsurface=0.22)
        for i in range(28):
            cx = -2.0 + (i / 28.0) * tile_w + rng.uniform(-0.04, 0.04)
            rx = rng.uniform(0.11, 0.21)
            ry = rng.uniform(0.07, 0.15)
            cy = rng.uniform(-0.07, 0.04)
            for ox in (-tile_w, 0.0, tile_w):
                bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=1.0, location=(cx + ox, cy, 0.04 + (i % 3) * 0.02))
                s = bpy.context.active_object
                s.scale = (rx, ry, 0.07)
                s.data.materials.append(snow_mat)
        # Smooth top snow ridge ribbon connecting lobes cleanly
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.03, 0.02))
        bar = bpy.context.active_object
        bar.scale = (tile_w * 2.0, 0.11, 0.05)
        bar.data.materials.append(snow_mat)
        fname = "snow_w3_strip.png"
    else:
        # Layered cut-paper pale-cyan/ice-blue grass fringe + delicate wire-and-bead glowing dandelions!
        grass_col = (0.64, 0.80, 0.88) if world_idx == 1 else (0.76, 0.86, 0.96)
        grass_col2 = (0.50, 0.68, 0.78) if world_idx == 1 else (0.62, 0.75, 0.90)
        mat_g1 = make_paper_material(f"Grass1_{world_idx}", grass_col, roughness=0.84, bump_strength=0.18)
        mat_g2 = make_paper_material(f"Grass2_{world_idx}", grass_col2, roughness=0.86, bump_strength=0.20)
        stem_mat = make_paper_material(f"Stem_{world_idx}", (0.48, 0.64, 0.72), roughness=0.55, metallic=0.25)
        bead_mat = make_paper_material(
            f"Bead_{world_idx}",
            (0.75, 0.98, 1.0),
            roughness=0.12,
            emissive=((0.45, 0.94, 1.0), 4.5),
        )

        # Bottom overhanging jagged paper fringe (drapes cleanly over top rim of stone blocks!)
        for i in range(44):
            bx = -2.0 + (i / 44.0) * tile_w + rng.uniform(-0.02, 0.02)
            bw = rng.uniform(0.05, 0.09)
            bh = rng.uniform(0.11, 0.24)
            rot = rng.uniform(-0.28, 0.28)
            mat = mat_g1 if i % 2 == 0 else mat_g2
            for ox in (-tile_w, 0.0, tile_w):
                bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=bw, radius2=0.004, depth=bh, location=(bx + ox, -bh * 0.35 + 0.03, 0.06 - (i % 2) * 0.015))
                cone = bpy.context.active_object
                cone.rotation_euler = (math.pi * 0.5, rot, 0.0)
                cone.scale = (1.0, 0.22, 1.0)
                cone.data.materials.append(mat)

        # Upward swaying layered cut-paper grass blades
        for i in range(56):
            bx = -2.0 + (i / 56.0) * tile_w + rng.uniform(-0.025, 0.025)
            bw = rng.uniform(0.024, 0.048)
            bh = rng.uniform(0.14, 0.34)
            lean = rng.uniform(-0.36, 0.36)
            mat = mat_g1 if i % 3 != 0 else mat_g2
            for ox in (-tile_w, 0.0, tile_w):
                bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=bw, radius2=0.003, depth=bh, location=(bx + ox, bh * 0.45, 0.02 + (i % 3) * 0.02))
                cone = bpy.context.active_object
                cone.rotation_euler = (-math.pi * 0.5, lean, 0.0)
                cone.scale = (1.0, 0.25, 1.0)
                cone.data.materials.append(mat)

        # Glowing cyan wire-and-bead dandelions (iconic World 1 & 2 detail!)
        for i in range(9):
            bx = -1.8 + (i / 9.0) * tile_w + rng.uniform(-0.12, 0.12)
            sh = rng.uniform(0.28, 0.46)
            lean = rng.uniform(-0.18, 0.18)
            for ox in (-tile_w, 0.0, tile_w):
                curve_data = bpy.data.curves.new(f"DStem_{i}_{ox}", type="CURVE")
                curve_data.dimensions = "3D"
                curve_data.bevel_depth = 0.008
                sp = curve_data.splines.new("BEZIER")
                sp.bezier_points.add(1)
                sp.bezier_points[0].co = (bx + ox, 0.0, 0.05)
                sp.bezier_points[1].co = (bx + ox + lean * sh, sh, 0.08)
                sp.bezier_points[0].handle_right = (bx + ox + lean * sh * 0.2, sh * 0.45, 0.07)
                sp.bezier_points[1].handle_left = (bx + ox + lean * sh * 0.8, sh * 0.72, 0.08)
                curve_data.materials.append(stem_mat)
                st_obj = bpy.data.objects.new(f"DStemObj_{i}_{ox}", curve_data)
                scene.collection.objects.link(st_obj)

                bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.042, location=(bx + ox + lean * sh, sh, 0.09))
                bead = bpy.context.active_object
                bead.data.materials.append(bead_mat)

        fname = f"grass_w{world_idx}_strip.png"

    scene.render.filepath = str(OUT_DIR / fname)
    bpy.ops.render.render(write_still=True)
    print(f"Baked {fname}")


def main():
    for w in (1, 2, 3):
        bake_stone_paper_world(w)
    bake_coral_resin()
    for w in (1, 2, 3):
        bake_foliage_strip(w)
    print("ALL BLENDER PBR TEXTURES BAKED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
