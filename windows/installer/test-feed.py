"""Serve a directory over HTTPS on 127.0.0.1:443.

Used only by the Windows in-app update proof in CI: the runner points the
installed app at a local deployment origin that offers a newer installer, so
the app's own update path can be exercised without publishing a build.

    python test-feed.py <root> <cert.pem> <key.pem>
"""
import functools
import http.server
import ssl
import sys

root, cert, key = sys.argv[1], sys.argv[2], sys.argv[3]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(cert, key)
httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 443), handler)
httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
httpd.serve_forever()
