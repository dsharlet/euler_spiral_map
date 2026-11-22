#!/usr/bin/env python3
"""Local development server for the Euler Spiral Map Poster Studio."""

import argparse
import http.server
import os
import socketserver
import webbrowser


class MapStudioHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def guess_type(self, path):
        if path.endswith(".geojson"):
            return "application/geo+json"
        return super().guess_type(path)


def main():
    parser = argparse.ArgumentParser(description="Run the Euler Spiral Map Poster web studio locally.")
    parser.add_argument("--port", type=int, default=8000, help="Port to serve on (default: 8000)")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface to bind (default: 127.0.0.1)")
    parser.add_argument("--open", action="store_true", help="Open the app in the default browser")
    args = parser.parse_args()

    root_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(root_dir)

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer((args.host, args.port), MapStudioHandler) as httpd:
        url = f"http://{args.host}:{args.port}"
        print(f"Euler Spiral Map Studio running at {url}")
        print("Press Ctrl+C to stop.")
        if args.open:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")


if __name__ == "__main__":
    main()
