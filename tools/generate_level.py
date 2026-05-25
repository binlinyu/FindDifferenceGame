#!/usr/bin/env python3
"""
找不同小游戏 —— 关卡差异检测工具

输入: altered_marked.jpg（你画好红圈的标注图）
输出: levels_answers_plain.json + 更新 level-NNN.js + 生成 altered_checked.jpg

用法:
    python tools/generate_level.py <level_id>

依赖: pip install pillow numpy opencv-python
"""

import sys, json, os, re
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont


PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEVELS_DIR   = os.path.join(PROJECT_ROOT, "src", "data", "levels")
IMAGES_DIR   = os.path.join(PROJECT_ROOT, "assets", "images", "levels")
ANSWERS_JSON = os.path.join(PROJECT_ROOT, "levels_answers_plain.json")

# 红圈检测参数
RED_HUE_LOW1, RED_HUE_HIGH1 = 0, 10
RED_HUE_LOW2, RED_HUE_HIGH2 = 170, 180
RED_SAT_MIN, RED_VAL_MIN    = 80, 80
MIN_CONTOUR_AREA = 60         # 最小红色区域面积，滤噪点


def load_json(path):
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}

def save_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def update_level_js(level_id, updates):
    path = os.path.join(LEVELS_DIR, f"{level_id}.js")
    if not os.path.exists(path):
        print(f"  ⚠ 关卡文件不存在: {path}")
        return False
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()
    for key, value in updates.items():
        ek = re.escape(key)
        if isinstance(value, str):
            content = re.sub(rf"({ek}:\s*)'[^']*'(,)", rf"\g<1>'{value}'\g<2>", content)
        elif isinstance(value, (int, float)):
            content = re.sub(rf"({ek}:\s*)\d+(?:\.\d+)?(,)", rf"\g<1>{value}\g<2>", content)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return True


def detect_red_circles(image_path, fill_max=0.2):
    """
    从 altered_marked.jpg 中检测用户画的红圈。
    返回差异列表: [{id, type:"circle", center:{x,y}, radius, hint}, ...]
    """
    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"无法读取: {image_path}")
    h, w = img.shape[:2]

    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)

    # 红色在 HSV 中跨 0 度边界，需要两段阈值
    mask1 = cv2.inRange(hsv, (RED_HUE_LOW1, RED_SAT_MIN, RED_VAL_MIN),
                              (RED_HUE_HIGH1, 255, 255))
    mask2 = cv2.inRange(hsv, (RED_HUE_LOW2, RED_SAT_MIN, RED_VAL_MIN),
                              (RED_HUE_HIGH2, 255, 255))
    red_mask = cv2.bitwise_or(mask1, mask2)

    # 形态学闭运算：连接红圈断点、填充白色编号造成的空洞
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    closed = cv2.morphologyEx(red_mask, cv2.MORPH_CLOSE, kernel, iterations=2)

    # 找轮廓
    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    circles = []
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area < MIN_CONTOUR_AREA:
            continue
        (cx, cy), radius = cv2.minEnclosingCircle(cnt)

        # 细线框过滤：轮廓面积 / 包围圆面积
        # 画的红框是细线 → 比值 < 0.3；实心红色物体 → 比值 > 0.7
        circle_area = np.pi * radius * radius
        fill_ratio = area / circle_area if circle_area > 0 else 1.0
        if fill_ratio > fill_max:
            continue

        circles.append({
            "cx": int(round(cx)),
            "cy": int(round(cy)),
            "radius": int(round(radius)),
        })

    # 去重：两个圈中心距 < 10px 且半径相近 → 视为同一圈，取大的
    deduped = []
    for c in sorted(circles, key=lambda x: -x["radius"]):
        dup = False
        for d in deduped:
            dist = ((c["cx"] - d["cx"]) ** 2 + (c["cy"] - d["cy"]) ** 2) ** 0.5
            if dist < 15:
                dup = True
                break
        if not dup:
            deduped.append(c)

    # 按从上到下排序
    deduped.sort(key=lambda c: (c["cy"], c["cx"]))

    _POS_X = ["左侧", "左中", "中间", "右中", "右侧"]
    _POS_Y = ["上方", "中上", "中部", "中下", "下方"]

    differences = []
    for i, c in enumerate(deduped):
        xi = min(4, int(c["cx"] / w * 5))
        yi = min(4, int(c["cy"] / h * 5))
        differences.append({
            "id": i + 1,
            "type": "circle",
            "center": {"x": c["cx"], "y": c["cy"]},
            "radius": c["radius"],
            "hint": f"{_POS_X[xi]}{_POS_Y[yi]}的差异区域",
        })

    return differences, (w, h)


def mark_differences(img_path, differences):
    """在 altered.jpg 上重画红圈（基于检测到的坐标），供二次验证。"""
    img = Image.open(img_path).convert("RGBA")
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    try:
        font = ImageFont.truetype("arial.ttf", 28)
    except Exception:
        font = ImageFont.load_default()

    for d in differences:
        cx, cy = d["center"]["x"], d["center"]["y"]
        r = d["radius"]
        rid = d["id"]

        draw.ellipse([cx - r, cy - r, cx + r, cy + r],
                     outline=(255, 50, 50, 220), width=4)
        draw.ellipse([cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6],
                     outline=(255, 255, 255, 140), width=2)

        label = str(rid)
        bbox = draw.textbbox((0, 0), label, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        pad = 6
        lx, ly = cx - tw // 2 - pad, cy - th // 2 - pad
        draw.rectangle([lx, ly, lx + tw + pad * 2, ly + th + pad * 2],
                       fill=(255, 255, 255, 210), outline=(255, 50, 50, 200), width=2)
        draw.text((lx + pad, ly + pad), label, fill=(220, 30, 30, 255), font=font)

    marked = Image.alpha_composite(img, overlay)
    return marked.convert("RGB")


def generate(level_id, fill_max=0.2):
    if not level_id.startswith("level-"):
        level_id = f"level-{level_id.zfill(3)}"

    marked_path = os.path.join(IMAGES_DIR, level_id, "altered_marked.jpg")
    if not os.path.exists(marked_path):
        print(f"❌ 标注图不存在: {marked_path}")
        return 1

    # 从红圈标注图检测差异
    differences, (iw, ih) = detect_red_circles(marked_path, fill_max)
    n_diffs = len(differences)

    print(f"╔{'═'*55}╗")
    print(f"║  差异检测 — {level_id}")
    print(f"╠{'═'*55}╣")
    print(f"║  标注图尺寸 : {iw}×{ih}")
    print(f"║  检出红圈   : {n_diffs} 处")
    print(f"╚{'═'*55}╝")
    print()

    if n_diffs == 0:
        print("⚠ 未检测到红框。请确认 altered_marked.jpg 中有红色标注框")
        return 1

    # 更新 levels_answers_plain.json
    answers = load_json(ANSWERS_JSON)
    answers.setdefault("meta", {
        "description": "找不同小游戏 - 关卡差异坐标明文数据（加密前）",
        "version": "1.0.0-marked",
    })
    answers["meta"]["actualSize"] = {"width": iw, "height": ih}
    answers.setdefault("levels", {})
    answers["levels"][level_id] = {
        "name": "待填写",
        "totalDifferences": n_diffs,
        "differences": differences,
    }
    save_json(ANSWERS_JSON, answers)
    print(f"✓ 坐标数据: {ANSWERS_JSON}")

    # 更新关卡 JS
    js_updates = {"totalDifferences": n_diffs}
    existing_js = os.path.join(LEVELS_DIR, f"{level_id}.js")
    if os.path.exists(existing_js):
        with open(existing_js, "r", encoding="utf-8") as f:
            js = f.read()
        m = re.search(r"differencesEncrypted:\s*'([^']*)'", js)
        if m and m.group(1) and m.group(1) != "PLACEHOLDER":
            js_updates["differencesEncrypted"] = m.group(1)
            print(f"  ℹ differencesEncrypted 已有密文，保持不变")
        else:
            js_updates["differencesEncrypted"] = "PLACEHOLDER"
    else:
        js_updates["differencesEncrypted"] = "PLACEHOLDER"

    update_level_js(level_id, js_updates)
    print(f"✓ 关卡文件: src/data/levels/{level_id}.js")
    if js_updates.get("differencesEncrypted") == "PLACEHOLDER":
        print(f"  (differencesEncrypted 为 PLACEHOLDER，运行加密脚本后替换)")

    # 用 altered.jpg 重新生成标注图（基于检测坐标画圈，去掉你原来画的圈）
    altered_path = os.path.join(IMAGES_DIR, level_id, "altered.jpg")
    if os.path.exists(altered_path):
        checked_path = os.path.join(IMAGES_DIR, level_id, "altered_checked.jpg")
        mark_differences(altered_path, differences).save(checked_path, "JPEG", quality=92)
        print(f"✓ 验证图: {checked_path}")

    # 摘要
    print(f"\n{'─'*54}")
    print(f"📋 {level_id} 差异清单 ({n_diffs} 处):")
    for d in differences:
        c = d["center"]
        print(f"  [{d['id']:2d}] circle ({c['x']:5d},{c['y']:5d}) r={d['radius']:3d} — {d['hint']}")
    print(f"{'─'*54}")
    return 0


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        print("错误: 缺少关卡编号")
        print("用法: python tools/generate_level.py <level_id> [fill_max]")
        print("  fill_max: 实心过滤阈值，默认 0.2，越小越严格（只保留更细的框）")
        return 1
    fill_max = float(sys.argv[2]) if len(sys.argv) > 2 else 0.2
    return generate(sys.argv[1], fill_max)


if __name__ == "__main__":
    exit(main())
