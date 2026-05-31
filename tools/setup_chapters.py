"""
完整的章节结构迁移 + 第二章图片安装

执行：python tools/setup_chapters.py
"""
import os, re, sys, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ────────── 1. 创建章节1的关卡数据文件 ──────────
SRC = os.path.join(ROOT, 'src', 'data', 'levels')
DST1 = os.path.join(SRC, 'chapter-1')
os.makedirs(DST1, exist_ok=True)

LEVEL_NAMES = [
    '春日花园', '夏日海滩', '秋叶小径', '冬日雪景',
    '星空夜晚', '森林小屋', '城市公园', '热闹集市',
    '古镇老街', '海底世界', '动物乐园', '节日烟花',
]

for i in range(1, 13):
    src_file = os.path.join(SRC, f'level-{i:03d}.js')
    dst_file = os.path.join(DST1, f'level-{i}.js')
    if not os.path.isfile(src_file):
        print(f'  [跳过] {src_file}')
        continue
    with open(src_file, 'r', encoding='utf-8') as f:
        content = f.read()
    # 替换 id
    content = re.sub(r"id:\s*'level-\d+'", f"id: 'chapter-1/level-{i}'", content)
    # 替换图片路径
    content = re.sub(r"'(level-\d+)/", "'chapter-1/level-", content)
    with open(dst_file, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f'  [创建] chapter-1/level-{i}.js')

# ────────── 2. 创建章节2的关卡数据文件（占位） ──────────
DST2 = os.path.join(SRC, 'chapter-2')
os.makedirs(DST2, exist_ok=True)

VEG_NAMES = [
    '番茄小农夫', '黄瓜运动会', '萝卜大冒险', '玉米迷宫的', '蘑菇躲猫猫', '南瓜灯之夜',
    '豌豆射手赛', '洋葱辣眼睛', '茄子小侦探', '土豆藏宝图', '西兰花城堡', '辣椒大挑战',
]

template = '''export default {{
  id: 'chapter-2/level-{n}',
  name: '{name}',
  difficulty: {diff},
  timeLimit: {time},
  hintCount: {hint},

  images: {{
    original: 'chapter-2/level-{n}/original.jpg',
    altered: 'chapter-2/level-{n}/altered.jpg',
  }},

  differencesEncrypted: 'PLACEHOLDER',
  totalDifferences: {total},
}};
'''

for i in range(1, 13):
    diff_val = (i - 1) % 6 + 4  # 4-9 差异
    hint_val = min(4, 6 - (i - 1) % 5)
    time_val = 100 - (i - 1) * 3
    diff_val_lv = 2 if i <= 6 else 3
    name = VEG_NAMES[i-1] if i <= len(VEG_NAMES) else f'蔬菜关{i}'
    content = template.format(
        n=i, name=name, diff=diff_val_lv, time=max(60,time_val),
        hint=hint_val, total=diff_val,
    )
    with open(os.path.join(DST2, f'level-{i}.js'), 'w', encoding='utf-8') as f:
        f.write(content)
    print(f'  [创建] chapter-2/level-{i}.js (占位)')

# ────────── 3. 迁移第一章图片 ──────────
OLD_IMG = os.path.join(ROOT, 'assets', 'images', 'levels')
NEW_IMG1 = os.path.join(OLD_IMG, 'chapter-1')
os.makedirs(NEW_IMG1, exist_ok=True)
for i in range(1, 13):
    src = os.path.join(OLD_IMG, f'level-{i:03d}')
    dst = os.path.join(NEW_IMG1, f'level-{i}')
    if os.path.isdir(src):
        if not os.path.isdir(dst):
            shutil.copytree(src, dst)
            print(f'  [图片] chapter-1/level-{i}')

# ────────── 4. 复制第二章蔬菜图片 ──────────
VEG_SRC = os.path.join(ROOT, 'assets', 'images', '2', '蔬菜')
NEW_IMG2 = os.path.join(OLD_IMG, 'chapter-2')
os.makedirs(NEW_IMG2, exist_ok=True)

for i in range(1, 13):
    dst = os.path.join(NEW_IMG2, f'level-{i}')
    os.makedirs(dst, exist_ok=True)
    files = [('1','original'),('2','altered'),('3','altered_marked')]
    for num, name in files:
        for ext in ['jpg','png']:
            src_f = os.path.join(VEG_SRC, f'{i}-{num}.{ext}')
            if os.path.isfile(src_f):
                shutil.copy2(src_f, os.path.join(dst, f'{name}.{ext}'))
                break
    print(f'  [图片] chapter-2/level-{i}')

# ────────── 5. 更新 main.js 注册 ──────────
MAIN = os.path.join(ROOT, 'src', 'main.js')
with open(MAIN, 'r', encoding='utf-8') as f:
    main = f.read()

# 删掉旧的 import
main = re.sub(r"import level\d+ from './data/levels/level-\d+';\s*", '', main)
# 删掉旧的 registerLevel
main = re.sub(r"registerLevel\('level-\d+', level\d+\);\s*", '', main)

# 插入新的 import（在 registerLevel 之前）
ch1_imports = ''
ch2_imports = ''
for i in range(1, 13):
    ch1_imports += f"import l1_{i} from './data/levels/chapter-1/level-{i}';\n"
    ch2_imports += f"import l2_{i} from './data/levels/chapter-2/level-{i}';\n"

# 在 import { registerLevel } 之后插入
main = main.replace(
    "import { registerLevel } from './core/levelManager';",
    "import { registerLevel } from './core/levelManager';\n" + ch1_imports + ch2_imports,
)

# 替换旧的 registerLevel 调用
# 在最新的 import 后找到第一处非 import 行
lines = main.split('\n')
reg_insert = 0
for idx, line in enumerate(lines):
    stripped = line.strip()
    if stripped.startswith('const '):
        reg_insert = idx
        break
    if stripped and not stripped.startswith('import ') and not stripped.startswith('//') and not stripped.startswith('/*'):
        reg_insert = idx
        break

# 找旧 register 区域并替换
new_lines = []
in_old_reg = False
for line in lines:
    if 'registerLevel(' in line and not 'level-' in line.split("'")[1] if "'" in line else True:
        # already updated format
        pass
    if 'registerLevel(' in line and 'level-' in line:
        continue  # 跳过旧格式
    new_lines.append(line)

main = '\n'.join(new_lines)

# 插入新注册
ch1_regs = '\n' + '\n'.join([f"registerLevel('chapter-1/level-{i}', l1_{i});" for i in range(1, 13)])
ch2_regs = '\n'.join([f"registerLevel('chapter-2/level-{i}', l2_{i});" for i in range(1, 13)])

# 找插入点（const/let/class 关键字行之前）
import_last = 0
for idx, line in enumerate(lines):
    if line.strip().startswith('const ') or line.strip().startswith('let ') or line.strip().startswith('export default'):
        import_last = idx
        break
if import_last == 0:
    import_last = len(lines)

# 在 import 之后、注册之前插入
main_parts = main.split('\n')
new_main = []
inserted = False
for line in main_parts:
    if not inserted and not line.strip().startswith('import ') and not line.strip() == '' and any(x in line for x in ['var', 'const', 'let', 'export', 'class' 'function']):
        new_main.append(ch1_regs)
        new_main.append(ch2_regs)
        inserted = True
    new_main.append(line)

main = '\n'.join(new_main)

with open(MAIN, 'w', encoding='utf-8') as f:
    f.write(main)

print(f'\n[完成] main.js 已更新。')
print(f'\n请执行：python tools/setup_chapters.py')
