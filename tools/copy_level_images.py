"""
将 assets/12/12 中的关卡图片复制到 assets/images/levels/level-NNN/

映射规则：
  N-1.jpg  → level-NNN/original.jpg
  N-2.jpg  → level-NNN/altered.jpg
  N-3.*    → level-NNN/altered_marked.jpg

执行方式：在项目根目录运行
  python tools/copy_level_images.py
"""
import os
import shutil
import glob

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(PROJECT_ROOT, 'assets', '12', '12')
DST_BASE = os.path.join(PROJECT_ROOT, 'assets', 'images', 'levels')

for n in range(1, 13):
    lid = f'level-{n:03d}'
    dst_dir = os.path.join(DST_BASE, lid)
    os.makedirs(dst_dir, exist_ok=True)

    # N-1 → original
    src1 = os.path.join(SRC, f'{n}-1.jpg')
    dst1 = os.path.join(dst_dir, 'original.jpg')
    if os.path.isfile(src1):
        shutil.copy2(src1, dst1)
        print(f'  {lid}/original.jpg')

    # N-2 → altered
    src2 = os.path.join(SRC, f'{n}-2.jpg')
    dst2 = os.path.join(dst_dir, 'altered.jpg')
    if os.path.isfile(src2):
        shutil.copy2(src2, dst2)
        print(f'  {lid}/altered.jpg')

    # N-3 (jpg or png) → altered_marked.jpg
    for ext in ('jpg', 'png'):
        src3 = os.path.join(SRC, f'{n}-3.{ext}')
        if os.path.isfile(src3):
            dst3 = os.path.join(dst_dir, 'altered_marked.jpg')
            shutil.copy2(src3, dst3)
            print(f'  {lid}/altered_marked.jpg  (from .{ext})')
            break

print('\n完成。')
