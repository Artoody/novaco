#!/usr/bin/env python3
"""Serve the built Novaco HTML and a health endpoint."""

import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


class PortalHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.serve_route(send_body=True)

    def do_HEAD(self):
        self.serve_route(send_body=False)

    def serve_route(self, send_body):
        route = urlsplit(self.path).path
        response = self.server.routes.get(route)
        if response is None:
            self.send_error(404)
            return

        content_type, body = response
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if send_body:
            self.wfile.write(body)


if __name__ == "__main__":
    dist = Path(__file__).resolve().parents[1] / "dist"
    # Release build at / ; demo build (sample data and test shortcuts) at /demo for walkthroughs.
    portal = ("text/html; charset=utf-8", (dist / "novaco-portal.html").read_bytes())
    demo = ("text/html; charset=utf-8", (dist / "novaco-portal-demo.html").read_bytes())
    with ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "3000"))), PortalHandler) as server:
        server.routes = {
            "/": portal,
            "/index.html": portal,
            "/demo": demo,
            "/demo/": demo,
            "/health": ("text/plain; charset=utf-8", b"ok\n"),
        }
        server.serve_forever()
