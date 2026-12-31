"""讀交接的騎士原檔、寫出只有新衣服的 .glb（同一副骨架、同樣名字的材質）。只用 numpy。"""

import json
import struct
from pathlib import Path

import numpy as np

KIND = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
SIZE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class Rider:
    """交接的 rider_<model>.glb：骨架、身體和衣服的網格"""

    def __init__(self, path):
        raw = Path(path).read_bytes()
        n = struct.unpack("<I", raw[12:16])[0]
        self.doc = json.loads(raw[20 : 20 + n])
        self.bin = raw[28 + n :]
        self.nodes = {x.get("name"): x for x in self.doc["nodes"]}
        skin = self.doc["skins"][0]
        self.inverse = self.read(skin["inverseBindMatrices"])
        self.bones = [self.doc["nodes"][i]["name"] for i in skin["joints"]]
        bind = np.linalg.inv(self.inverse.reshape(-1, 4, 4).transpose(0, 2, 1))
        self.at = {name: bind[i][:3, 3] for i, name in enumerate(self.bones)}

    def read(self, index):
        a = self.doc["accessors"][index]
        kind, c = np.dtype(KIND[a["componentType"]]), SIZE[a["type"]]
        view = self.doc["bufferViews"][a["bufferView"]]
        at = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        out = np.frombuffer(self.bin, kind, a["count"] * c, at).reshape(-1, c)
        return out / np.iinfo(kind).max if a.get("normalized") else out

    def mesh(self, name):
        """(頂點, 三角形, 骨頭編號, 權重, 顏色)，每個材質一組"""
        out = {}
        for p in self.doc["meshes"][self.nodes[name]["mesh"]]["primitives"]:
            a = p["attributes"]
            zone = self.doc["materials"][p["material"]]["name"].removeprefix("outfit_")
            out[zone] = (
                self.read(a["POSITION"]).astype(float),
                self.read(p["indices"]).reshape(-1, 3).astype(int),
                self.read(a["JOINTS_0"]).astype(int),
                self.read(a["WEIGHTS_0"]).astype(float),
                self.read(a["COLOR_0"])[:, :3].astype(float),
            )
        return out


def normals(points, faces):
    """平滑的法線：位置一樣的點一起算"""
    _, same = np.unique(points.round(6), axis=0, return_inverse=True)
    same = same.ravel()
    a, b, c = (points[faces[:, i]] for i in range(3))
    face = np.cross(b - a, c - a)
    total = np.zeros((same.max() + 1, 3))
    for i in range(3):
        np.add.at(total, same[faces[:, i]], face)
    n = total[same]
    d = np.linalg.norm(n, axis=1, keepdims=True)
    return np.where(d > 1e-12, n / np.maximum(d, 1e-12), [0, 1, 0])


def write(path, rider, pieces):
    """pieces：{名稱: [(材質, 頂點, 三角形, 顏色, 骨頭編號, 權重, {變形名: 位移})…]}"""
    blob, views, accessors = bytearray(), [], []

    def put(data, kind, target=None, **more):
        data = np.asarray(data)
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": data.nbytes, **({"target": target} if target else {})})
        blob.extend(data.tobytes())
        code = {"f": 5126, "I": 5125, "B": 5121, "H": 5123}[data.dtype.char]
        accessors.append({"bufferView": len(views) - 1, "componentType": code, "count": len(data), "type": kind, **more})
        return len(accessors) - 1

    # 骨架整副照抄（只留骨頭那幾個節點）
    old = rider.doc["nodes"]
    joints = rider.doc["skins"][0]["joints"]
    index = {n: i for i, n in enumerate(joints)}
    nodes = []
    for n in joints:
        node = {k: v for k, v in old[n].items() if k in ("name", "translation", "rotation", "scale")}
        kids = [index[c] for c in old[n].get("children", []) if c in index]
        if kids:
            node["children"] = kids
        nodes.append(node)
    inner = {c for n in nodes for c in n.get("children", [])}
    roots = [i for i in range(len(nodes)) if i not in inner]
    skin = {"joints": list(range(len(joints))), "inverseBindMatrices": put(rider.inverse.astype("<f4"), "MAT4")}

    zones = [m for m in rider.doc["materials"] if m["name"] != "face"]
    zone_at = {m["name"].removeprefix("outfit_"): i for i, m in enumerate(zones)}
    meshes = []
    for name, parts in pieces.items():
        prims, names = [], []
        for zone, p, f, color, bone, weight, morphs in parts:
            p = p.astype("<f4")
            names = list(morphs)
            box = {"min": p.min(0).tolist(), "max": p.max(0).tolist()}
            rgba = np.concatenate([np.clip(color, 0, 1), np.ones((len(p), 1))], 1)
            prim = {
                "attributes": {
                    "POSITION": put(p, "VEC3", 34962, **box),
                    "NORMAL": put(normals(p, f).astype("<f4"), "VEC3", 34962),
                    "COLOR_0": put(rgba.astype("<f4"), "VEC4", 34962),
                    "JOINTS_0": put(bone.astype("u1"), "VEC4", 34962),
                    "WEIGHTS_0": put(weight.astype("<f4"), "VEC4", 34962),
                },
                "indices": put(f.ravel().astype("<u4"), "SCALAR", 34963),
                "material": zone_at[zone],
            }
            if morphs:
                prim["targets"] = [
                    {"POSITION": put(d.astype("<f4"), "VEC3", 34962, min=d.min(0).tolist(), max=d.max(0).tolist())}
                    for d in morphs.values()
                ]
            prims.append(prim)
        mesh = {"name": name, "primitives": prims}
        if names:
            mesh |= {"extras": {"targetNames": names}, "weights": [0] * len(names)}
        meshes.append(mesh)
        nodes.append({"name": name, "mesh": len(meshes) - 1, "skin": 0})
    doc = {
        "asset": {"version": "2.0", "generator": "tools/ride-kit/extra"},
        "extensionsUsed": ["KHR_materials_unlit"],
        "scene": 0,
        "scenes": [{"nodes": [*roots, *range(len(joints), len(nodes))]}],
        "nodes": nodes,
        "skins": [skin],
        "materials": zones,
        "meshes": meshes,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    while len(blob) % 4:
        blob.append(0)
    total = 28 + len(text) + len(blob)
    Path(path).write_bytes(
        struct.pack("<4sII", b"glTF", 2, total) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + bytes(blob)
    )
