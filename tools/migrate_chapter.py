"""
将旧关卡数据结构迁移到 chapter 结构

执行：python tools/migrate_chapter.py
"""
import os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ── 1. 迁移关卡数据文件 ──
OLD_DIR = os.path.join(ROOT, 'src', 'data', 'levels')
CHAPTER1_DIR = os.path.join(OLD_DIR, 'chapter-1')
os.makedirs(CHAPTER1_DIR, exist_ok=True)

LEVEL_NAMES = [
    '春日花园', '夏日海滩', '秋叶小径', '冬日雪景',
    '星空夜晚', '森林小屋', '城市公园', '热闹集市',
    '古镇老街', '海底世界', '动物乐园', '节日烟花',
]

for i in range(1, 13):
    old_file = os.path.join(OLD_DIR, f'level-{i:03d}.js')
    new_file = os.path.join(CHAPTER1_DIR, f'level-{i}.js')

    if not os.path.isfile(old_file):
        print(f'  跳过 {old_file}，不存在')
        continue

    with open(old_file, 'r', encoding='utf-8') as f:
        content = f.read()

    # id: 'level-001' → 'chapter-1/level-1'
    content = re.sub(r"id:\s*'level-\d+'", f"id: 'chapter-1/level-{i}'", content)

    # images: 'level-001/...' → 'chapter-1/level-1/...'
    content = re.sub(r"'(level-\d+)/", "'chapter-1/level-", content)

    # name 可以保留不变
    with open(new_file, 'w', encoding='utf-8') as f:
        f.write(content)

    print(f'  {new_file}')

print('关卡文件迁移完成')

# ── 2. 迁移图片资源 ──
OLD_IMG = os.path.join(ROOT, 'assets', 'images', 'levels')
NEW_IMG = os.path.join(OLD_IMG, 'chapter-1')
os.makedirs(NEW_IMG, exist_ok=True)

for i in range(1, 13):
    src = os.path.join(OLD_IMG, f'level-{i:03d}')
    dst = os.path.join(NEW_IMG, f'level-{i}')
    if os.path.isdir(src) and not os.path.isdir(dst):
        shutil.copytree(src, dst)
        print(f'  图片: {src} → {dst}')

print('图片迁移完成')

# ── 3. 更新 main.js 注册语句 ──
MAIN = os.path.join(ROOT, 'src', 'main.js')
with open(MAIN, 'r', encoding='utf-8') as f:
    main = f.read()

# 替换 import 和 registerLevel 语句
# 先删旧的
lines = main.split('\n')
new_lines = []
in_import_block = False
in_register_block = False
for line in lines:
    if 'src/data/levels/level-' in line and not 'src/data/levels/chapter-' in line:
        if line.strip().startswith('import'):
            continue  # 跳过旧 import
        if 'registerLevel' in line:
            continue  # 跳过旧 register
    new_lines.append(line)

# 在 import 区域插入新的 import
imports = []
for i in range(1, 13):
    imports.append(f"import level{i} from './data/levels/chapter-1/level-{i}';")

insert_at = None
for idx, line in enumerate(new_lines):
    if 'import { registerLevel }' in line:
        insert_at = idx + 1
        break

if insert_at:
    for j, imp in enumerate(imports):
        new_lines.insert(insert_at + j, imp)

# 在 registerLevel 区域插入新的注册
regs = []
for i in range(1, 13):
    regs.append(f"registerLevel('chapter-1/level-{i}', level{i});")

reg_insert_at = None
for idx, line in enumerate(new_lines):
    if line.strip().startswith('registerLevel'):
        reg_insert_at = idx
        break

if reg_insert_at:
    # 找注册块结束位置
    reg_end = reg_insert_at
    while reg_end < len(new_lines) and new_lines[reg_end].strip().startswith('registerLevel'):
        new_lines[reg_end] = ''  # 清空旧注册
        reg_end += 1
    for j, reg in enumerate(regs):
        new_lines.insert(reg_end, reg)

with open(MAIN, 'w', encoding='utf-8') as f:
    f.write('\n'.join(new_lines))

print('\nmain.js 已更新')
print('迁移完成')
