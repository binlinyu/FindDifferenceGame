#!/usr/bin/env python3
"""
找不同小游戏 - 图片差异生成工具（关卡 001）
在 original.jpg 上原地做 5 处修改，生成 altered.jpg。

用法：在项目根目录执行
    python tools/generate_altered.py

依赖：pip install pillow

重要约束：
  - 不创建新画布、不缩放、不裁切、不加黑边
  - 输出图片尺寸与原图完全一致
  - 坐标基于 750×1334 参考画布，会根据原图实际尺寸等比缩放
"""

from PIL import Image, ImageFilter
import json
import os
import sys
import math

# ── 配置 ────────────────────────────────────────────
LEVEL_ID    = "level-001"
SRC_ORIG    = f"assets/images/levels/{LEVEL_ID}/original.jpg"
DST_ALTERED = f"assets/images/levels/{LEVEL_ID}/altered.jpg"
ANSWERS_JSON = "levels_answers_plain.json"

# 坐标设计参考尺寸（差异坐标按此尺寸定义）
REF_W, REF_H = 750, 1334

# ── 差异定义（基于 750×1334 参考坐标系） ──────────
DIFFS = [
    {
        "id": 1,
        "desc": "花丛中移除一朵红花",
        "type": "circle",
        "center": {"x": 180, "y": 380}, "radius": 35,
        "patch_src":  (120, 340),
        "patch_size": (70, 70),
        "patch_dst":  (145, 345),
    },
    {
        "id": 2,
        "desc": "蝴蝶颜色改变",
        "type": "circle",
        "center": {"x": 520, "y": 280}, "radius": 28,
        "hue_shift_region": (492, 252, 548, 308),
        "hue_factor": 0.6,
    },
    {
        "id": 3,
        "desc": "花园小径旁的工具消失",
        "type": "polygon",
        "vertices": [
            {"x": 370, "y": 640}, {"x": 420, "y": 630},
            {"x": 410, "y": 690}, {"x": 380, "y": 700}
        ],
        "patch_src":  (440, 620),
        "patch_size": (70, 90),
        "patch_dst":  (365, 625),
    },
    {
        "id": 4,
        "desc": "树叶颜色变化",
        "type": "circle",
        "center": {"x": 300, "y": 250}, "radius": 28,
        "hue_shift_region": (272, 222, 328, 278),
        "hue_factor": -0.5,
    },
    {
        "id": 5,
        "desc": "小路旁石子消失",
        "type": "circle",
        "center": {"x": 420, "y": 850}, "radius": 25,
        "patch_src":  (460, 840),
        "patch_size": (60, 60),
        "patch_dst":  (395, 825),
    },
]


def scale_coords(diffs, ref_w, ref_h, img_w, img_h):
    """将参考坐标缩放到原图实际尺寸。返回新的 diffs 列表（深拷贝）。"""
    sx = img_w / ref_w
    sy = img_h / ref_h
    print(f"  缩放系数: sx={sx:.4f}, sy={sy:.4f}")

    scaled = []
    for d in diffs:
        sd = {"id": d["id"], "desc": d["desc"], "type": d["type"]}

        if d["type"] == "circle":
            sd["center"] = {
                "x": round(d["center"]["x"] * sx),
                "y": round(d["center"]["y"] * sy),
            }
            sd["radius"] = round(d["radius"] * min(sx, sy))
        elif d["type"] == "polygon":
            sd["vertices"] = [
                {"x": round(v["x"] * sx), "y": round(v["y"] * sy)}
                for v in d["vertices"]
            ]

        if "patch_src" in d:
            sd["patch_src"] = (
                round(d["patch_src"][0] * sx),
                round(d["patch_src"][1] * sy),
            )
            sd["patch_size"] = (
                round(d["patch_size"][0] * sx),
                round(d["patch_size"][1] * sy),
            )
            sd["patch_dst"] = (
                round(d["patch_dst"][0] * sx),
                round(d["patch_dst"][1] * sy),
            )

        if "hue_shift_region" in d:
            r = d["hue_shift_region"]
            sd["hue_shift_region"] = (
                round(r[0] * sx), round(r[1] * sy),
                round(r[2] * sx), round(r[3] * sy),
            )
            sd["hue_factor"] = d["hue_factor"]

        scaled.append(sd)
    return scaled


def apply_cover_patch(img, src_xy, size, dst_xy):
    """用源区域覆盖目标区域，模拟物体消失"""
    src_box = (src_xy[0], src_xy[1], src_xy[0] + size[0], src_xy[1] + size[1])
    # 边界保护
    iw, ih = img.size
    src_box = (
        max(0, src_box[0]), max(0, src_box[1]),
        min(iw, src_box[2]), min(ih, src_box[3]),
    )
    patch = img.crop(src_box)
    patch = patch.filter(ImageFilter.GaussianBlur(radius=1.5))
    dst_xy_safe = (max(0, dst_xy[0]), max(0, dst_xy[1]))
    img.paste(patch, dst_xy_safe)
    return img


def apply_hue_shift(img, region, factor):
    """对指定区域做色相偏移，模拟颜色变化"""
    left, top, right, bottom = region
    iw, ih = img.size
    left, top = max(0, left), max(0, top)
    right, bottom = min(iw, right), min(ih, bottom)
    if right <= left or bottom <= top:
        return img
    crop = img.crop((left, top, right, bottom))
    crop_hsv = crop.convert("HSV")
    h, s, v = crop_hsv.split()
    shift = int(factor * 60)
    h = h.point(lambda p: (p + shift) % 256)
    crop_shifted = Image.merge("HSV", (h, s, v)).convert("RGB")
    img.paste(crop_shifted, (left, top))
    return img


def main():
    print(f"🖼  找不同图片差异生成 — {LEVEL_ID}")
    print(f"   原图: {SRC_ORIG}")
    print(f"   输出: {DST_ALTERED}")
    print()

    # ── 1. 加载原图 ──
    if not os.path.exists(SRC_ORIG):
        print(f"❌ 找不到原图: {SRC_ORIG}")
        return 1
    img = Image.open(SRC_ORIG).convert("RGB")
    orig_w, orig_h = img.size
    print(f"✓ 原图尺寸: {orig_w}×{orig_h}")

    # ── 2. 坐标缩放 ──
    if orig_w == REF_W and orig_h == REF_H:
        diffs = DIFFS
        print("  尺寸与参考画布一致，坐标无需缩放")
    else:
        print(f"  参考画布 {REF_W}×{REF_H} → 实际 {orig_w}×{orig_h}")
        diffs = scale_coords(DIFFS, REF_W, REF_H, orig_w, orig_h)

    # ── 3. 逐项修改 ──
    for diff in diffs:
        diff_id = diff["id"]
        desc = diff["desc"]
        print(f"  差异 {diff_id}/5: {desc} ...", end=" ")

        if "patch_src" in diff:
            apply_cover_patch(
                img,
                diff["patch_src"],
                diff["patch_size"],
                diff["patch_dst"],
            )
        elif "hue_shift_region" in diff:
            apply_hue_shift(
                img,
                diff["hue_shift_region"],
                diff["hue_factor"],
            )
        print("✓")

    # ── 4. 保存修改图（质量 92%，与原图尺寸完全一致） ──
    os.makedirs(os.path.dirname(DST_ALTERED), exist_ok=True)
    img.save(DST_ALTERED, "JPEG", quality=92)
    final_w, final_h = img.size
    print(f"\n✓ 修改图已保存: {DST_ALTERED}")
    print(f"  输出尺寸: {final_w}×{final_h}")
    print(f"  与原图一致: {'✓ 是' if (final_w, final_h) == (orig_w, orig_h) else '✗ 不一致！'}")

    # ── 5. 输出坐标数据到 JSON ──
    answers = []
    for diff in diffs:
        entry = {"id": diff["id"], "type": diff["type"]}
        if diff["type"] == "circle":
            entry["center"] = diff["center"]
            entry["radius"] = diff["radius"]
        elif diff["type"] == "polygon":
            entry["vertices"] = diff["vertices"]
        entry["hint"] = diff["desc"]
        answers.append(entry)

    if os.path.exists(ANSWERS_JSON):
        with open(ANSWERS_JSON, "r", encoding="utf-8") as f:
            data = json.load(f)
    else:
        data = {"levels": {}}

    data["levels"][LEVEL_ID] = {
        "name": "春日花园",
        "difficulty": 1,
        "totalDifferences": 5,
        "differences": answers,
    }

    with open(ANSWERS_JSON, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"✓ 坐标数据已更新: {ANSWERS_JSON}")

    # ── 6. 打印摘要 ──
    print(f"\n{'─'*50}")
    print(f"📋 差异坐标摘要（共 {len(diffs)} 处，基于实际尺寸 {orig_w}×{orig_h}）：")
    for d in diffs:
        if d["type"] == "circle":
            c = d["center"]
            print(f"  [{d['id']}] circle  ({c['x']:4d},{c['y']:4d}) r={d['radius']:2d} — {d['desc']}")
        else:
            v = d["vertices"]
            pts = ", ".join([f"({p['x']},{p['y']})" for p in v])
            print(f"  [{d['id']}] polygon {pts} — {d['desc']}")
    print(f"{'─'*50}")
    return 0


if __name__ == "__main__":
    exit(main())
