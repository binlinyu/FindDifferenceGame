#!/usr/bin/env python3
"""
本地 HTTP 服务器，支持 PUT 写入。

启动: python tools/server.py
访问: http://localhost:8080/tools/mark_coords.html
"""

import http.server
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8080

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_PUT(self):
        path = self.translate_path(self.path)
        root = os.path.abspath(ROOT)
        target = os.path.abspath(path)
        if os.path.commonpath([root, target]) != root:
            self.send_error(403, "Forbidden")
            return
        length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(length)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(body)
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain')
        self.end_headers()
        self.wfile.write(b'OK')

    def do_POST(self):
        if self.path != '/api/commit-level-assets':
            self.send_error(404, "Not Found")
            return

        length = int(self.headers.get('Content-Length', 0))
        try:
            payload = json.loads(self.rfile.read(length).decode('utf-8'))
            chapter_id = payload['chapterId']
            level_num = int(payload['levelNum'])
            result = commit_level_assets(chapter_id, level_num)
        except Exception as exc:
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.end_headers()
            self.wfile.write(json.dumps({
                'ok': False,
                'error': str(exc),
            }, ensure_ascii=False).encode('utf-8'))
            return

        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.end_headers()
        self.wfile.write(json.dumps(result, ensure_ascii=False).encode('utf-8'))

    def log_message(self, fmt, *args):
        # 简洁日志：PUT写入 / GET 加载
        if self.command == 'PUT':
            print(f'  PUT  -> {self.path}  ({self.headers.get("Content-Length","?")} bytes)')
        elif self.command == 'POST':
            print(f'  POST -> {self.path}  ({self.headers.get("Content-Length","?")} bytes)')
        else:
            pass  # 静默 GET


def commit_level_assets(chapter_id, level_num):
    if not chapter_id.startswith('chapter-'):
        raise ValueError('invalid chapterId')
    if level_num < 1 or level_num > 99:
        raise ValueError('invalid levelNum')

    chapter_dir = os.path.join(ROOT, 'assets', 'images', 'levels', chapter_id)
    target_dir = os.path.join(chapter_dir, f'level-{level_num}')
    os.makedirs(target_dir, exist_ok=True)

    moves = [
        (os.path.join(chapter_dir, f'{level_num}-1.jpg'), os.path.join(target_dir, 'original.jpg')),
        (os.path.join(chapter_dir, f'{level_num}-2.jpg'), os.path.join(target_dir, 'altered.jpg')),
    ]

    moved = []
    skipped = []
    for src, dst in moves:
        if os.path.exists(src):
            os.replace(src, dst)
            moved.append(os.path.relpath(dst, ROOT).replace(os.sep, '/'))
        elif os.path.exists(dst):
            skipped.append(os.path.relpath(dst, ROOT).replace(os.sep, '/'))
        else:
            skipped.append(os.path.relpath(src, ROOT).replace(os.sep, '/'))

    return {
        'ok': True,
        'moved': moved,
        'skipped': skipped,
    }


if __name__ == '__main__':
    print(f'Server: http://localhost:{PORT}/tools/mark_coords.html')
    print(f'Root:   {ROOT}')
    os.chdir(ROOT)
    http.server.HTTPServer(('0.0.0.0', PORT), Handler).serve_forever()
