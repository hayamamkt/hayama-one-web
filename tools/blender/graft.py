"""只換島上的一個物件，其他的一個位元都不動。

整座島重建要有 Quaternius 的素材（不在 git 裡）；只改一個小東西時，把它單獨匯出成 .glb，
再用這支塞進 island.glb：

    python tools/blender/graft.py public/models/island.glb plaza_walk /tmp/plaza_walk.glb

新的網格直接接在檔案最後面，沒有壓縮，只適合小東西（幾十 KB 以內）。材質沿用島上同名的。
"""
import json
import pathlib
import struct
import sys


def read(path):
    data = pathlib.Path(path).read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + size])
    start = 20 + size
    length = struct.unpack_from("<I", data, start)[0]
    return doc, bytearray(data[start + 8:start + 8 + length])


def write(path, doc, blob):
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    blob += b"\0" * (-len(blob) % 4)
    head = struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(blob))
    pathlib.Path(path).write_bytes(
        head + struct.pack("<II", len(text), 0x4E4F534A) + text + struct.pack("<II", len(blob), 0x004E4942) + blob)


def graft(island, name, part):
    doc, blob = read(island)
    new, data = read(part)

    def bring(index):
        """把一份頂點或索引搬過來，回傳新的編號"""
        accessor = dict(new["accessors"][index])
        view = dict(new["bufferViews"][accessor["bufferView"]])
        start = view.get("byteOffset", 0)
        blob.extend(b"\0" * (-len(blob) % 4))
        view.update(buffer=0, byteOffset=len(blob))
        blob.extend(data[start:start + view["byteLength"]])
        doc["bufferViews"].append(view)
        accessor["bufferView"] = len(doc["bufferViews"]) - 1
        doc["accessors"].append(accessor)
        return len(doc["accessors"]) - 1

    materials = {m.get("name"): i for i, m in enumerate(doc["materials"])}
    source = next(n for n in new["nodes"] if n.get("name") == name)
    primitives = []
    for p in new["meshes"][source["mesh"]]["primitives"]:
        attributes = {k: bring(v) for k, v in p["attributes"].items() if k in ("POSITION", "NORMAL")}
        label = new["materials"][p["material"]]["name"]
        primitives.append({"attributes": attributes, "indices": bring(p["indices"]), "material": materials[label]})
    doc["meshes"].append({"primitives": primitives})
    child = {"mesh": len(doc["meshes"]) - 1}
    child |= {k: source[k] for k in ("translation", "rotation", "scale") if k in source}
    # gltfpack 把網格放在有名字的節點底下，換掉底下那個就好
    parent = next(n for n in doc["nodes"] if n.get("name") == name)
    doc["nodes"][parent["children"][0]] = child
    doc["buffers"][0]["byteLength"] = len(blob)
    write(island, doc, blob)


if __name__ == "__main__":
    graft(*sys.argv[1:4])
