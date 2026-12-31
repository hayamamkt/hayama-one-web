"""
做新髮型和新衣服，寫成三個 .glb（只有新東西，骨架跟騎士一樣）。
用法：python tools/ride-kit/extra/build.py <交接原檔的資料夾> <輸出資料夾>；接著用 gltfpack 壓（見 tools/ride-kit/README.md）
"""

import sys
from pathlib import Path

import numpy as np

import glb
from clothes import BOTTOMS, HATS, TOPS, WEAR, Body
from hair import HAIR, under_hat

MODELS = ("kid", "woman", "man")


def skinned(rider, points, weights, default="Head"):
    """{骨頭: 權重}（或整張表）→ 每個頂點最多四根"""
    if isinstance(weights, np.ndarray):
        table = weights
    else:
        table = np.zeros((len(points), len(rider.bones)))
        for bone, w in (weights or {default: 1.0}).items():
            table[:, rider.bones.index(bone)] = w
    order = np.argsort(-table, axis=1)[:, :4]
    w = np.take_along_axis(table, order, 1)
    return np.where(w > 0, order, 0), w / w.sum(1, keepdims=True)


def merge(rider, shapes, size, origin, morph=None):
    """同材質的形狀併成一塊，換到這個人的尺寸"""
    out = []
    for zone in dict.fromkeys(s.zone for s in shapes):
        group = [s for s in shapes if s.zone == zone]
        base = np.cumsum([0, *(len(s.points) for s in group)])
        faces = np.concatenate([s.faces + b for s, b in zip(group, base)])
        p = np.concatenate([s.points for s in group])
        color = np.concatenate([s.color for s in group])
        skin = [skinned(rider, s.points, s.weights) for s in group]
        bone, weight = (np.concatenate(x) for x in zip(*skin))
        a, b, c = (p[faces[:, i]] for i in range(3))
        faces = faces[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
        morphs = {"under_hat": np.concatenate([morph(s) for s in group]) * size} if morph else {}
        if any(s.caped is not None for s in shapes):
            morphs["under_cape"] = np.concatenate([np.zeros_like(s.points) if s.caped is None else s.caped for s in group]) * size
        out.append((zone, p * size + origin, faces, color, bone, weight, morphs))
    return out


def main(source, target):
    kid = glb.Rider(Path(source) / "rider_kid.glb")
    wide = np.ptp(kid.mesh("Hair_Bob")["hair"][0][:, 0])
    for model in MODELS:
        rider = glb.Rider(Path(source) / f"rider_{model}.glb")
        size = np.ptp(rider.mesh("Hair_Bob")["hair"][0][:, 0]) / wide  # 大人的頭是小孩的幾倍
        body, head = Body(rider), rider.at["Head"]
        pieces = {n: merge(rider, make(), size, head, under_hat) for n, make in HAIR.items()}
        pieces |= {n: merge(rider, make(), size, head) for n, make in HATS.items()}
        pieces |= {n: merge(rider, make(body), 1, head) for n, make in (TOPS | BOTTOMS | WEAR).items()}
        path = Path(target) / f"extra_{model}.glb"
        glb.write(path, rider, pieces)
        print(path.name, f"{path.stat().st_size / 1e6:.1f} MB")
        if model == "kid":
            for n, parts in pieces.items():
                print(f"  {n:16}", sum(len(p[1]) for p in parts), "點", sum(len(p[2]) for p in parts), "面")


if __name__ == "__main__":
    main(*sys.argv[1:3])
