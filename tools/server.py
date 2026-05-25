#!/usr/bin/env python3
"""
本地 HTTP 服务器，支持 PUT 写入。

启动: python tools/server.py
访问: http://localhost:8080/tools/mark_coords.html
"""

import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8080

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_PUT(self):
        path = self.translate_path(self.path)
        if not path.startswith(os.path.abspath(ROOT)):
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

    def log_message(self, fmt, *args):
        # 简洁日志：PUT写入 / GET 加载
        if self.command == 'PUT':
            print(f'  PUT  -> {self.path}  ({self.headers.get("Content-Length","?")} bytes)')
        else:
            pass  # 静默 GET


if __name__ == '__main__':
    print(f'Server: http://localhost:{PORT}/tools/mark_coords.html')
    print(f'Root:   {ROOT}')
    os.chdir(ROOT)
    http.server.HTTPServer(('0.0.0.0', PORT), Handler).serve_forever()
