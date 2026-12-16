"""Serve just the specified HTML file on loopback, without exposing its directory."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path not in ('/', '/CWemu.html'):
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.send_header('Content-Length',str(len(html)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(html)

if __name__ == '__main__':
    path = Path(sys.argv[1] if len(sys.argv)>1 else 'CWemu.html')
    if path.suffix.lower() != '.html':
        sys.exit('Specify the built HTML file.')
    html = path.read_bytes()
    with ThreadingHTTPServer(('127.0.0.1', 8765),Handler) as server:
        print('Open http://127.0.0.1:8765/ in your browser. Use Ctrl+C to stop.',flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
