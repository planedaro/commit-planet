"""Exports the commit planet for the browser: a light GLB (no hair) plus two small cube-map strips.

    python export.py --out out

The fur and the grass are drawn live in the browser from the maps: colour, and how long what grows where.
The collar, the tree and the rings are built there too, because they follow the data.
"""

import argparse
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "render"))
import parts  # noqa: E402
import shape as S  # noqa: E402
import themes  # noqa: E402
from build import grid_faces, mesh, reset, tube  # noqa: E402


def attribute(ob, name, values):
    values = np.asarray(values, np.float32)
    kind = {1: "FLOAT", 2: "FLOAT2", 3: "FLOAT_VECTOR"}[1 if values.ndim == 1 else values.shape[1]]
    key = {"FLOAT": "value", "FLOAT2": "vector", "FLOAT_VECTOR": "vector"}[kind]
    ob.data.attributes.new(name, kind, "POINT").data.foreach_set(key, values.ravel())


def drop(keep):
    """Removes everything that is only for the renderer (hair) or built live (rings, collar)."""
    for ob in list(bpy.data.objects):
        if ob.name.split(".")[0] not in keep:
            bpy.data.objects.remove(ob)


def cube_faces(n):
    """Directions of every texel of a GL cube map, top row first: (6, n, n, 3)."""
    s = (np.arange(n) + 0.5) / n * 2 - 1
    s, t = np.meshgrid(s, s)
    o = np.ones_like(s)
    f = [(o, -t, -s), (-o, -t, s), (s, o, t), (s, -o, -t), (s, -t, o), (-s, -t, -o)]
    return S.unit(np.stack([np.stack(k, -1) for k in f]))


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def maps(out, n):
    d = cube_faces(n)
    col, grow = [], []
    for face in d:
        s = S.surface(face.reshape(-1, 3))
        lat = s["lat"]
        nose = np.arccos(np.clip(face.reshape(-1, 3) @ S.ll(-0.05, 0.0), -1, 1))
        fur = s["fur"] * (0.55 + 0.45 * S.sm(0.12, 0.5, nose))
        v = face.reshape(-1, 3)
        mouth = (v[:, 2] > 0) * S.sm(0.14, 0.08, np.abs(v[:, 0])) * S.sm(0.07, 0.035, np.abs(lat + 0.04))
        fur = fur * (1 - 0.72 * mouth)  # short around the mouth, so it stays readable
        grass = S.sm(0.35, 0.75, s["isl"]) * (1 - s["water"]) * np.where(s["pole"] > 0.5, 1.0, 0.6)
        col.append((srgb(s["col"]).reshape(n, n, 3) * 255 + 0.5).astype(np.uint8))
        grow.append((np.stack([fur, grass, s["water"]], -1).reshape(n, n, 3) * 255 + 0.5).astype(np.uint8))
    Image.fromarray(np.concatenate(col)).save(out / "color.webp", quality=88, method=6)
    g = Image.fromarray(np.concatenate(grow))
    g.resize((n // 2, n * 3), Image.BOX).save(out / "grow.webp", quality=90, method=6)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", default="out")
    ap.add_argument("--faces", type=int, default=72, help="quads along one side of the head")
    ap.add_argument("--cat", default="midnight")
    ap.add_argument("--map", type=int, default=768)
    a = ap.parse_args()
    themes.use(cat=a.cat)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    maps(out, a.map)
    reset()
    rng = np.random.default_rng(5)
    parts.make_body(a.faces / 420)
    parts.make_fur(rng, 200)
    # ears: the grid is (rows, around); strands run up the ear
    parts.make_ears(rng, 400)
    for ob in [o for o in bpy.data.objects if o.name.startswith("ear") and "fur" not in o.name]:
        nu, nv = 160, 90
        p = np.empty(nu * nv * 3, np.float32)
        ob.data.vertices.foreach_get("co", p)
        p = p.reshape(nv, nu, 3)
        up = S.unit(np.gradient(p, axis=0) + 1e-9)
        around = np.concatenate([np.zeros((nv, 1)), np.cumsum(np.linalg.norm(np.diff(p, axis=1), axis=-1), 1)], 1)
        height = np.concatenate([np.zeros((1, nu)), np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=-1), 0)], 0)
        th = np.linspace(0, S.TAU, nu, endpoint=False)
        inner = (np.sin(th) > 0) & (np.abs(np.cos(th)) < 0.74)
        c = np.empty(nu * nv * 4, np.float32)
        ob.data.attributes["col"].data.foreach_get("color", c)
        rows = np.r_[0 : nv - 1 : 2, nv - 1]  # every second line is enough for the browser
        cut = lambda q: np.asarray(q).reshape(nv, nu, -1)[rows][:, ::2].reshape(len(rows) * nu // 2, -1)
        q = cut(p)
        faces = grid_faces(nu // 2, len(rows), True)
        new = mesh("ear", np.c_[q[:, 0], q[:, 2], -q[:, 1]], faces[:, ::-1], "body",
                   ob.data.materials[0], cut(c)[:, :3])  # fmt: skip
        attribute(new, "_CELL", cut(np.stack([around, height], -1)))
        attribute(new, "_FLOW", cut(up)[:, [0, 2, 1]] * [1, 1, -1])
        attribute(new, "_LEN", cut(np.broadcast_to(np.where(inner, 0.45, 1.0), (nv, nu))).ravel())
        bpy.data.objects.remove(ob)
    parts.make_face(rng, False)
    parts.make_tail(rng, 400)
    tail = bpy.data.objects["tail"]
    k = len(tail.data.vertices) // 40
    p = np.empty(k * 40 * 3, np.float32)
    tail.data.vertices.foreach_get("co", p)
    p = p.reshape(k, 40, 3)
    # from behind you can see where it starts, so its root is tucked into the body
    p = p + (np.clip(1 - np.arange(k) / 30, 0, 1) ** 2)[:, None, None] * [-0.08, -0.34, 0.12]
    tail.data.vertices.foreach_set("co", p.astype(np.float32).ravel())
    tail.data.update()
    mid = p.mean(1)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=-1))])
    attribute(
        tail, "_CELL", np.stack(np.broadcast_arrays(np.arange(40) / 40 * 0.75, along[:, None]), -1).reshape(-1, 2)
    )
    attribute(tail, "_FLOW", np.repeat(S.unit(np.gradient(mid, axis=0) + 1e-9), 40, 0)[:, [0, 2, 1]] * [1, 1, -1])
    attribute(tail, "_LEN", np.full(k * 40, 1.35))
    attribute(tail, "_ALONG", np.repeat(along / along[-1], 40))
    parts.make_sprites()
    # whiskers as thin tubes instead of hair
    t = np.linspace(0, 1, 12)[:, None]
    for s in (-1, 1):
        for i, (la, up) in enumerate([(-0.0, 0.2), (-0.045, 0.03), (-0.09, -0.13)]):
            root = S.headify(S.ll([la], [s * 0.2]), np.array([1.03]))[0]
            path = root + np.array([s * 0.62, up, 0.16]) * t + np.array([s * 0.02, -0.1 - 0.02 * i, -0.2]) * t**2
            tube("whisker", path, np.linspace(0.0052, 0.001, 12), "body", bpy.data.materials["whisker"], 5)
    drop({"body", "ear", "tail", "nose", "mouth", "liner", "whisker", "can", "belt", "arm", "box", "dish", "mast"})
    # one object per name: fewer draws
    for name in ("ear", "mouth", "liner", "whisker"):
        obs = [o for o in bpy.data.objects if o.name.split(".")[0] == name]
        with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs):
            bpy.ops.object.join()
    sat = [o for o in bpy.data.objects if o.name.split(".")[0] in ("can", "belt", "arm", "box", "dish", "mast")]
    for o in sat:
        o.data = o.data.copy()
    with bpy.context.temp_override(active_object=sat[0], selected_editable_objects=sat):
        bpy.ops.object.join()
    sat[0].name = "satellite"
    for ob in bpy.data.objects:
        for at in list(ob.data.attributes):
            if at.name == "glow" or (at.name == "col" and ob.name == "body"):
                ob.data.attributes.remove(at)
        if "col" in ob.data.attributes:
            ob.data.color_attributes.render_color_index = 0
    # places the browser needs: eyes, bushes
    v = parts.random_dirs(rng, 60000)
    s = S.surface(v)
    ok = np.flatnonzero((s["isl"] > 0.9) & (s["water"] < 0.01) & (s["pole"] < 0.1) & (S.noise(v * 4.5 + 60) > 0.12))[
        :240
    ]
    nr = S.normals_of(v[ok])
    size = rng.uniform(0.016, 0.04, len(ok))
    at = S.headify(v[ok], s["e"][ok]) + nr * (size * 0.8)[:, None]
    info = {
        "bushes": np.round(np.c_[at, nr, size], 4).tolist(),
        "eyes": [np.round(S.headify(E[None], np.array([0.93]))[0], 5).tolist() for E in S.EYES],
        "eyeNormals": [np.round(S.unit(S.normals_of(E[None])[0] * 0.8 + [0, 0, 0.45]), 5).tolist() for E in S.EYES],
        "tailRoot": np.round(mid[0][[0, 2, 1]] * [1, 1, -1], 4).tolist(),
    }
    (out / "places.json").write_text(json.dumps(info))
    bpy.ops.export_scene.gltf(
        filepath=str((out / "raw.glb").resolve()), export_format="GLB", export_attributes=True, export_normals=True,
        export_texcoords=False, export_yup=True, export_animations=False, export_materials="EXPORT",
        export_vertex_color="NAME", export_vertex_color_name="col",
    )  # fmt: skip
    print({o.name: len(o.data.vertices) for o in bpy.data.objects})


main()
