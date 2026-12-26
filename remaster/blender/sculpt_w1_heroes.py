"""Headless Blender 5.1 sculptor for World 1 Hero Models (Codex 6.3 Astra Specs 3.6, 3.7, 3.9, 3.10).

Exports compact JSON BufferGeometry assets into assets/diorama/models/:
1. goober_poses.json      — Candidate 1 Matte Polymer Clay Goober with 6 shared-topology
                            morph poses (rest, coil, pushoff, launch, soar, landing) so
                            Three.js blends organic clay shapes smoothly while keeping
                            facial features round and undistorted!
2. flowerboss_head.json   — Sculpted rounded crimson petals, calyx, interior lip, maw, and
                            INWARD-POINTING pinkish resin teeth parented to teeth_l/teeth_r!
3. flowerboss_stem.json   — Curved, tapered organic stem with 3 rounded thorns & neck swell.
4. boostfruit.json        — Asymmetric golden-amber resin berry + 2 creased folded paper leaves.

Run:
  "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --python remaster/blender/sculpt_w1_heroes.py
"""

import json
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "assets" / "diorama" / "models"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def reset_empty():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def export_parts(objects_with_roles, out_path: Path):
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


def build_goober_morph_poses():
    """Build Candidate 1 Matte Polymer Clay Goober + 5 Super-Jump shared-topology morph poses!
    Origin is at bottom-center (0, 0, 0), resting height ~23.0, width ~25.5, depth ~21.0.
    """
    scene = reset_empty()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=1.0, location=(0, 0, 0))
    base_obj = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(base_obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)

    # Canonical unit-sphere vertex directions + face index list (shared topology across all 6 poses!)
    unit_dirs = [v.co.normalized() for v in bm.verts]
    tri_indices = []
    for f in bm.faces:
        tri_indices.extend((f.verts[0].index, f.verts[1].index, f.verts[2].index))
    bm.free()

    def sculpt_pose(pose_name: str):
        bm_p = bmesh.new()
        verts = []
        for d in unit_dirs:
            ux, uy, uz = d.x, d.y, d.z
            # Subtle handmade clay lumpiness (consistent across all poses!)
            clay_wobble = 1.0 + 0.022 * math.sin(ux * 3.1 + uy * 2.4) + 0.015 * math.cos(uz * 4.2 - ux * 1.8)

            if pose_name == "rest":
                # Candidate 1 Matte Clay: fuller lower third, gently flattened 12u base, slight top asymmetry!
                rx = 12.75 * (1.0 + max(0.0, -uy) * 0.08)
                ry = 11.55
                rz = 10.6
                x = ux * rx * clay_wobble + 0.25 * math.sin(uy * 2.0)
                y = (uy + 1.0) * ry * clay_wobble
                z = uz * rz * clay_wobble
                # Soft flat gravity contact base (bottom ~12u gently pressed flat on y=0)
                if y < 2.2:
                    y = y * 0.35
                # Subtle recessed eye socket & smile dimple on front face (+Z)
                if uz > 0.5:
                    ed = math.hypot(x, y - 14.2)
                    if ed < 4.5:
                        z -= (1.0 - ed / 4.5) * 1.15
                    md = math.hypot(x * 0.8, y - 7.4)
                    if md < 4.2:
                        z -= (1.0 - md / 4.2) * 1.35

            elif pose_name == "coil":
                # Wall-slide coil (against +X wall): width 75%, height 116%, flattened wall-facing surface!
                x = ux * 9.5 * clay_wobble
                y = (uy + 1.0) * 13.4 * clay_wobble
                z = uz * 10.8 * clay_wobble
                if x > 6.8:
                    x = 6.8 + (x - 6.8) * 0.18  # Flattened tight against the vertical stone-paper wall!
                if y < 1.8:
                    y = y * 0.45

            elif pose_name == "pushoff":
                # Peeling away toward +X (flipped in runtime for -X): rounded front leads, clay tail clings back!
                stretch_tail = max(0.0, -ux) ** 1.5
                x = ux * 13.8 * clay_wobble - stretch_tail * 8.5
                taper = 1.0 - stretch_tail * 0.48
                y = 11.5 + uy * 10.8 * taper * clay_wobble
                z = uz * 10.2 * taper * clay_wobble

            elif pose_name == "launch":
                # High-speed diagonal launch teardrop along +X: length 146%, thickness 84%, tapered rear!
                tail = max(0.0, -ux) ** 1.4
                x = ux * 17.5 * clay_wobble - tail * 6.0
                taper = 1.0 - tail * 0.56
                y = 11.5 + uy * 9.6 * taper * clay_wobble
                z = uz * 9.4 * taper * clay_wobble

            elif pose_name == "soar":
                # Aerodynamic teardrop soaring along +X with 2 soft trailing clay wisps!
                tail = max(0.0, -ux) ** 1.3
                wisp = 1.0 + tail * 0.35 * math.cos(math.atan2(uy, uz) * 2.0)
                x = ux * 18.2 * clay_wobble - tail * 7.5 * wisp
                taper = 1.0 - tail * 0.62
                y = 11.5 + uy * 9.1 * taper * clay_wobble
                z = uz * 9.0 * taper * clay_wobble

            else:  # landing
                # Broad clay pancake squash: width 134%, height 68%, wide flat base!
                bulge = 1.0 + max(0.0, -uy) * 0.16
                x = ux * 16.6 * bulge * clay_wobble
                y = (uy + 1.0) * 7.9 * clay_wobble
                z = uz * 12.2 * bulge * clay_wobble
                if y < 1.6:
                    y = y * 0.22

            verts.append(bm_p.verts.new((x, y, z)))

        bm_p.verts.ensure_lookup_table()
        for i in range(0, len(tri_indices), 3):
            try:
                bm_p.faces.new((verts[tri_indices[i]], verts[tri_indices[i + 1]], verts[tri_indices[i + 2]]))
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
        bm_p.normal_update()

        pos = []
        nrm = []
        for v in bm_p.verts:
            pos.extend((round(v.co.x, 3), round(v.co.y, 3), round(v.co.z, 3)))
            nrm.extend((round(v.normal.x, 3), round(v.normal.y, 3), round(v.normal.z, 3)))
        bm_p.free()
        return {"positions": pos, "normals": nrm}

    poses = {name: sculpt_pose(name) for name in ("rest", "coil", "pushoff", "launch", "soar", "landing")}
    data = {"indices": tri_indices, "poses": poses}
    out_path = OUT_DIR / "goober_poses.json"
    out_path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"Exported goober_poses.json (6 poses, {len(tri_indices)//3} tris, {out_path.stat().st_size:,} bytes)")


def build_flowerboss_hero():
    """Build art-directed FlowerBoss head (Codex Spec 3.10) with INWARD-POINTING pinkish resin teeth
    properly oriented in the XY jaw plane and parented to teeth_l / teeth_r!
    """
    scene = reset_empty()
    items = []

    # 1. Deep dark-red recessed mouth interior (readable, never pure black!)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=22, ring_count=14, radius=19.0, location=(0, -3, -4))
    maw = bpy.context.active_object
    maw.scale = (0.94, 1.12, 0.62)
    items.append((maw, "maw"))

    # 2. Sculpted rounded jaw lobes (18 smooth profile rings) + rear overlapping calyx petals
    for side, p_role, t_role in ((-1, "petal_l", "teeth_l"), (1, "petal_r", "teeth_r")):
        # Primary curved tulip/venus-flytrap jaw lobe
        bm = bmesh.new()
        rings = []
        n_rings = 16
        for r in range(n_rings):
            t = r / (n_rings - 1)
            y = -25.0 + t * 55.0
            bulge = math.sin(t * math.pi)
            cup = math.sin(t * math.pi * 0.92)
            x_in = side * (1.8 + cup * 12.0)
            x_out = side * (6.0 + bulge * 25.0)
            z_front = 6.0 + cup * 9.5
            z_mid = 1.0 + cup * 4.0
            z_back = -8.5 - bulge * 5.0
            ring = [
                bm.verts.new((x_in, y, z_front)),
                bm.verts.new((x_in + side * 4.5, y, z_front + 2.2)),
                bm.verts.new((x_out, y, z_mid)),
                bm.verts.new((x_out * 0.90, y, z_back)),
                bm.verts.new((x_in * 0.85, y, z_back)),
            ]
            rings.append(ring)
        for r in range(len(rings) - 1):
            for k in range(5):
                kn = (k + 1) % 5
                bm.faces.new((rings[r][k], rings[r][kn], rings[r + 1][kn], rings[r + 1][k]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"Jaw_{side}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"Jaw_{side}", mesh)
        scene.collection.objects.link(obj)
        sub = obj.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = 1
        sub.render_levels = 1
        items.append((obj, p_role))

        # Two smaller rear calyx petals framing the jaw silhouette
        for ci, (ang_z, sc, y_off, z_off) in enumerate(((side * -0.28, 0.88, -6, -9), (side * -0.52, 0.70, -12, -12))):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=16.0, location=(side * 16.0, y_off, z_off))
            cal = bpy.context.active_object
            cal.scale = (0.72 * sc, 1.35 * sc, 0.34)
            cal.rotation_euler = (0.0, 0.0, ang_z)
            items.append((cal, "calyx"))

        # 7 alternating INWARD-POINTING triangular pinkish-resin teeth in the XY jaw plane!
        # Cone default long axis is +Z -> rotate around Y by (-side * pi/2) so tip points straight INWARD along -side*X!
        for ti in range(7):
            frac = (ti + 0.5) / 7.0
            ty = -14.0 + frac * 37.0
            jaw_edge_x = side * (3.5 + math.sin(frac * math.pi) * 11.2)
            t_len = 8.2 if ti % 2 == 0 else 6.4
            bpy.ops.mesh.primitive_cone_add(
                vertices=6,
                radius1=2.7,
                radius2=0.35,
                depth=t_len,
                location=(jaw_edge_x - side * (t_len * 0.35), ty, 6.5 + math.sin(frac * math.pi) * 3.0),
            )
            tooth = bpy.context.active_object
            # Point strictly inward (-side * X) with slight upward/downward bite angle!
            tooth.rotation_euler = (0.0, -side * math.pi * 0.5, side * (frac - 0.5) * 0.25)
            items.append((tooth, t_role))

    # Sculpted neck calyx collar at base of head
    bpy.ops.mesh.primitive_torus_add(major_radius=13.5, minor_radius=4.8, location=(0, -25, -2))
    collar = bpy.context.active_object
    collar.rotation_euler = (math.pi * 0.5, 0, 0)
    items.append((collar, "calyx"))

    export_parts(items, OUT_DIR / "flowerboss_head.json")

    # Separate organic curved thorny stem (fits logical rect 32x40 cleanly!)
    scene2 = reset_empty()
    s_items = []
    cd = bpy.data.curves.new("BossStemCurve", type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = 1.0
    cd.bevel_resolution = 6
    sp = cd.splines.new("BEZIER")
    pts = [
        ((0, -2, -2), 14.5),
        ((-3.5, 14, -1), 11.0),
        ((2.5, 30, 0), 10.5),
        ((0, 44, 1), 12.8),
    ]
    sp.bezier_points.add(len(pts) - 1)
    for i, (co, rad) in enumerate(pts):
        bp = sp.bezier_points[i]
        bp.co = co
        bp.radius = rad
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    st_obj = bpy.data.objects.new("BossStem", cd)
    scene2.collection.objects.link(st_obj)
    s_items.append((st_obj, "stem"))

    # 3 rounded organic stem thorns
    for side, ty in ((-1, 12), (1, 22), (-1, 31)):
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=4.2, radius2=0.8, depth=10.5, location=(side * 12.5, ty, 1))
        th = bpy.context.active_object
        th.rotation_euler = (0.0, side * math.pi * 0.42, 0.0)
        s_items.append((th, "thorn"))

    export_parts(s_items, OUT_DIR / "flowerboss_stem.json")


def build_boostfruit():
    """Sculpted asymmetric golden-amber resin berry + 2 creased folded green paper leaves (24x28 footprint)."""
    scene = reset_empty()
    items = []

    # Asymmetric pear/berry resin body
    bpy.ops.mesh.primitive_uv_sphere_add(segments=22, ring_count=16, radius=10.5, location=(0, -1.5, 0))
    berry = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(berry.data)
    for v in bm.verts:
        t = (v.co.y + 10.5) / 21.0
        pinch = 0.86 + 0.24 * math.sin(t * math.pi)
        v.co.x *= pinch * (1.0 + 0.06 * math.sin(v.co.y * 0.3))
        v.co.y *= 1.15
        v.co.z *= 0.88 * pinch
    bm.to_mesh(berry.data)
    bm.free()
    items.append((berry, "berry"))

    # Two creased folded green cardstock leaves at top stem
    for side, ang_z, sc in ((-1, 0.58, 1.0), (1, -0.45, 0.84)):
        bm = bmesh.new()
        v0 = bm.verts.new((0, 0, 0))
        v1 = bm.verts.new((-4.5 * sc, 5.5 * sc, 1.4))
        v2 = bm.verts.new((0, 12.5 * sc, 0.2))
        v3 = bm.verts.new((4.5 * sc, 5.5 * sc, 1.4))
        v4 = bm.verts.new((0, 5.8 * sc, -0.6))  # Creased center fold!
        bm.faces.new((v0, v1, v4))
        bm.faces.new((v1, v2, v4))
        bm.faces.new((v0, v4, v3))
        bm.faces.new((v4, v2, v3))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        m = bpy.data.meshes.new(f"FruitLeaf_{side}")
        bm.to_mesh(m)
        bm.free()
        lobj = bpy.data.objects.new(f"FruitLeaf_{side}", m)
        lobj.location = (side * 1.5, 9.5, 1.0)
        lobj.rotation_euler = (0.18, 0.0, ang_z)
        scene.collection.objects.link(lobj)
        items.append((lobj, "leaf"))

    export_parts(items, OUT_DIR / "boostfruit.json")


def main():
    build_goober_morph_poses()
    build_flowerboss_hero()
    build_boostfruit()
    print("ALL WORLD 1 HERO SCULPTS EXPORTED!")


if __name__ == "__main__":
    main()
