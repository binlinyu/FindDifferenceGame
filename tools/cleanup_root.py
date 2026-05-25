"""
清理根目录草稿文件、过期文档和明文答案数据。

执行方式：在项目根目录运行
  python tools/cleanup_root.py
"""
import os

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TO_DELETE = [
    '输入',
    'level-002',
    'levels_answers_plain.json',
    os.path.join('docs', '本地安全校验方案设计.md'),
]

def main():
    for f in TO_DELETE:
        path = os.path.join(PROJECT_ROOT, f)
        if os.path.isfile(path):
            os.remove(path)
            print(f'  已删除: {f}')
        elif os.path.exists(path):
            print(f'  跳过(非文件): {f}')
        else:
            print(f'  不存在: {f}')
    print('完成。')

if __name__ == '__main__':
    main()
