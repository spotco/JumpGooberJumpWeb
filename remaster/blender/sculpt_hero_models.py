"""Headless Blender 5.1 script sculpting and exporting compact Three.js JSON meshes
for hero diorama characters & bosses (FlowerBoss jaws, RocketBoss riveted warhead
& twisted brass propeller, CloudBoss plush cloud, and Sawblade).

Zero external GLTFLoader dependency required — loads directly into THREE.BufferGeometry.

Run:
  "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --python remaster/blender/sculpt_hero_models.py
"""

import json
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "assets" / "diorama" / "models"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def reset_empty():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def export_objects_to_json(objects_with_roles, out_path: Path):
    """Evaluate modifiers, triangulate, and serialize compact BufferGeometry parts."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    parts = []
    for obj, role in objects_with_roles:
        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.transform(bm, matrix=obj.matrix_world, verts=bm.verts)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()

        positions = []
        normals = []
        for f in bm.faces:
            for v in f.verts:
                positions.extend((round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4)))
                normals.extend((round(v.normal.x, 4), round(v.normal.y, 4), round(v.normal.z, 4)))
        bm.free()
        eval_obj.to_mesh_clear()
        parts.append({"role": role, "positions": positions, "normals": normals})

    out_path.write_text(json.dumps({"parts": parts}, separators=(",", ":")), encoding="utf-8")
    print(f"Exported {out_path.name} ({len(parts)} parts, {out_path.stat().st_size:,} bytes)")


def build_flowerboss_head():
    """Sculpted layered folded-cardstock carnivorous FlowerBoss head (facing +Y)."""
    scene = reset_empty()
    items = []

    # 1. Inner dark crimson maw core
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=18.5, location=(0, -2, -2))
    maw = bpy.context.active_object
    maw.scale = (0.95, 1.10, 0.65)
    items.append((maw, "maw"))

    # 2. Outer sculpted curved paper petals cupping the jaws (left & right layered lobes)
    for side, tag in ((-1, "petal_l"), (1, "petal_r")):
        for layer, (sc_x, sc_y, z_off, role) in enumerate(((1.0, 1.0, 0.0, tag), (1.14, 0.88, -6.5, "calyx"))):
            bm = bmesh.new()
            # Build organic curved tulip-petal ribbon using 10 rings
            rings = []
            for r in range(9):
                t = r / 8.0
                # Cup curve from stem base (-26) up to tip (+28)
                y = -24 + t * 54
                bulge = math.sin(t * math.pi)
                x_outer = side * (6 + bulge * 26 * sc_x)
                x_inner = side * (2 + bulge * 10 * sc_x)
                z_front = z_off + 4 + bulge * 10
                z_back = z_off - 8 - bulge * 4
                ring = [
                    bm.verts.new((x_inner, y * sc_y, z_front)),
                    bm.verts.new((x_outer, y * sc_y, z_front * 0.5)),
                    bm.verts.new((x_outer * 0.92, y * sc_y, z_back)),
                    bm.verts.new((x_inner * 0.9, y * sc_y, z_back)),
                ]
                rings.append(ring)
            for r in range(len(rings) - 1):
                for k in range(4):
                    kn = (k + 1) % 4
                    bm.faces.new((rings[r][k], rings[r][kn], rings[r + 1][kn], rings[r + 1][k]))
            bm.faces.new(list(reversed(rings[0])))
            bm.faces.new(rings[-1])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(f"Petal_{side}_{layer}")
            bm.to_mesh(mesh)
            bm.free()
            obj = bpy.data.objects.new(f"Petal_{side}_{layer}", mesh)
            scene.collection.objects.link(obj)
            sub = obj.modifiers.new("Subsurf", "SUBSURF")
            sub.levels = 1
            sub.render_levels = 1
            items.append((obj, role))

        # 4 sculpted jagged cream paper teeth lining each jaw
        for ti in range(4):
            ty = -6 + ti * 9.5
            tx = side * (7.5 + math.sin((ti + 0.5) / 4.0 * math.pi) * 6.0)
            bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=3.2, radius2=0.3, depth=9.5, location=(tx, ty, 7.5))
            tooth = bpy.context.active_object
            tooth.rotation_euler = (0.0, 0.0, side * math.pi * 0.48)
            items.append((tooth, "teeth"))

    export_objects_to_json(items, OUT_DIR / "flowerboss_head.json")


def build_rocketboss_body():
    """Sculpted beveled boxy crimson painted-tin RocketBoss warhead + twisted brass propeller."""
    scene = reset_empty()
    items = []

    # 1. Main beveled painted-tin hull (matching dirB_v2_mockup_w3_l11.png!)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 2, 0))
    hull = bpy.context.active_object
    hull.scale = (72.0, 74.0, 36.0)
    bpy.ops.object.transform_apply(scale=True)
    bev = hull.modifiers.new("Bevel", "BEVEL")
    bev.width = 6.0
    bev.segments = 3
    items.append((hull, "hull"))

    # 2. Recessed glowing angry eye bezels (top face = +Z)
    for side in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=9.5, minor_radius=2.2, location=(side * 16.5, 13, 18))
        bezel = bpy.context.active_object
        items.append((bezel, "brass"))

        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=7.5, location=(side * 16.5, 13, 17.5))
        eye = bpy.context.active_object
        eye.scale = (1.0, 1.0, 0.55)
        items.append((eye, "eye"))

    # 3. Angry sculpted iron jaw grille + teeth bars
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -14, 18.2))
    jaw = bpy.context.active_object
    jaw.scale = (36.0, 14.0, 4.0)
    items.append((jaw, "grille"))
    for i in range(-2, 3):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(i * 6.5, -14, 19.6))
        bar = bpy.context.active_object
        bar.scale = (2.2, 13.0, 2.5)
        items.append((bar, "brass"))

    # 4. Corner rivets
    for sx in (-28, 28):
        for sy in (-27, 29):
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=3.0, depth=4.0, location=(sx, sy, 18.5))
            rv = bpy.context.active_object
            rv.rotation_euler = (math.pi * 0.5, 0, 0)
            items.append((rv, "brass"))

    # 5. Rear brass propeller collar
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=11.0, depth=14.0, location=(0, -40, 0))
    collar = bpy.context.active_object
    items.append((collar, "brass"))

    export_objects_to_json(items, OUT_DIR / "rocketboss_body.json")

    # Separate spinning twisted brass propeller blades
    scene2 = reset_empty()
    p_items = []
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=6.5, location=(0, 0, 0))
    p_items.append((bpy.context.active_object, "brass"))
    for i in range(3):
        ang = (i / 3.0) * math.tau
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(math.cos(ang) * 16.0, 0, math.sin(ang) * 16.0))
        bl = bpy.context.active_object
        bl.scale = (26.0, 3.2, 8.5)
        bl.rotation_euler = (0.38, -ang, 0.0)
        bpy.ops.object.transform_apply(scale=True)
        bev2 = bl.modifiers.new("Bevel", "BEVEL")
        bev2.width = 1.2
        bev2.segments = 2
        p_items.append((bl, "brass"))
    export_objects_to_json(p_items, OUT_DIR / "rocketboss_prop.json")


def build_sawblade():
    """Sculpted beveled crimson sawblade with curved razor teeth and brass center hub."""
    scene = reset_empty()
    items = []
    teeth = 12
    r_out = 23.0
    r_in = 16.0
    bm = bmesh.new()
    step = math.tau / teeth
    outer_verts = []
    inner_verts = []
    for i in range(teeth):
        a0 = i * step
        for frac, rad in ((0.0, r_in), (0.22, r_out), (0.68, r_in)):
            a = a0 + step * frac
            outer_verts.append(bm.verts.new((math.cos(a) * rad, math.sin(a) * rad, 0.0)))
    # Center ring
    n = len(outer_verts)
    for i in range(n):
        a = (i / n) * math.tau
        inner_verts.append(bm.verts.new((math.cos(a) * 6.5, math.sin(a) * 6.5, 0.0)))
    for i in range(n):
        inext = (i + 1) % n
        bm.faces.new((inner_verts[i], outer_verts[i], outer_verts[inext], inner_verts[inext]))
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    ext = [e for e in ret["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=ext, vec=(0, 0, 4.8))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -2.4))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("SawBladeMesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("SawBlade", mesh)
    scene.collection.objects.link(obj)
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.7
    bev.segments = 2
    items.append((obj, "blade"))

    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=7.2, depth=7.5, location=(0, 0, 0))
    hub = bpy.context.active_object
    hub.rotation_euler = (math.pi * 0.5, 0, 0)
    items.append((hub, "brass"))
    export_objects_to_json(items, OUT_DIR / "sawblade.json")


def main():
    build_flowerboss_head()
    build_rocketboss_body()
    build_sawblade()
    print("ALL HERO 3D MODELS EXPORTED!")


if __name__ == "__main__":
    main()
