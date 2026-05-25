"""
清理旧微信小游戏射击代码（找不同项目迁移残留）

删除内容：
  - js/         旧微信射击游戏全部 JS 代码
  - images/     旧射击游戏图片素材（bg/bullet/enemy/hero/explosion*）
  - audio/      旧射击游戏音效（bgm/boom/bullet）

执行方式：在项目根目录运行
  python tools/cleanup_old_code.py

安全措施：
  - 执行前列出将要删除的文件，需确认
  - 仅删除精确匹配的文件名，不会误删
"""
import os
import sys

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---- 要删除的目录 ----
DIRS_TO_REMOVE = [
    os.path.join(PROJECT_ROOT, 'js'),
    os.path.join(PROJECT_ROOT, 'audio'),
]

# ---- 要删除的单个文件 ----
FILES_TO_REMOVE = [
    # 旧射击游戏图片素材
    'bg.jpg',
    'bullet.png',
    'Common.png',
    'enemy.png',
    'hero.png',
] + ['explosion{}.png'.format(i) for i in range(1, 20)]


def collect_files():
    """收集所有待删除的文件路径"""
    targets = []

    # 目录
    for d in DIRS_TO_REMOVE:
        if os.path.isdir(d):
            for root, dirs, files in os.walk(d):
                for f in files:
                    targets.append(os.path.join(root, f))
            targets.append(d)  # 目录本身稍后删除

    # 单文件
    images_dir = os.path.join(PROJECT_ROOT, 'images')
    for f in FILES_TO_REMOVE:
        path = os.path.join(images_dir, f)
        if os.path.isfile(path):
            targets.append(path)

    return targets


def main():
    targets = collect_files()

    if not targets:
        print('没有找到需要清理的旧文件。')
        return

    print('即将删除以下 {} 个文件/目录：'.format(len(targets)))
    print('-' * 60)
    for t in sorted(targets):
        rel = os.path.relpath(t, PROJECT_ROOT)
        print('  ' + rel)
    print('-' * 60)

    resp = input('确认删除？(y/n): ').strip().lower()
    if resp != 'y':
        print('已取消。')
        return

    # 先删文件
    files = [t for t in targets if os.path.isfile(t)]
    for f in files:
        try:
            os.remove(f)
            print('  已删除: ' + os.path.relpath(f, PROJECT_ROOT))
        except OSError as e:
            print('  删除失败: {} - {}'.format(os.path.relpath(f, PROJECT_ROOT), e))

    # 再删空目录（逆序，深度优先）
    dirs = [t for t in targets if os.path.isdir(t)]
    dirs.sort(key=lambda x: x.count(os.sep), reverse=True)
    for d in dirs:
        try:
            os.rmdir(d)
            print('  已删除目录: ' + os.path.relpath(d, PROJECT_ROOT))
        except OSError as e:
            print('  目录非空或删除失败: {} - {}'.format(os.path.relpath(d, PROJECT_ROOT), e))

    print('\n清理完成。')


if __name__ == '__main__':
    main()
