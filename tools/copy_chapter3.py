"""
复制 趣味 图片到 chapter-3
执行：python tools/copy_chapter3.py
"""
import os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'images', '2', '趣味')
DST = os.path.join(ROOT, 'assets', 'images', 'levels', 'chapter-3')

for i in range(1, 13):
    dst_dir = os.path.join(DST, f'level-{i}')
    os.makedirs(dst_dir, exist_ok=True)
    for num, name in [('1','original'),('2','altered'),('3','altered_marked')]:
        for ext in ['jpg','png']:
            f = os.path.join(SRC, f'{i}-{num}.{ext}')
            if os.path.isfile(f):
                shutil.copy2(f, os.path.join(dst_dir, f'{name}.{ext}'))
                break
    print(f'  chapter-3/level-{i}')
print('\n完成')
