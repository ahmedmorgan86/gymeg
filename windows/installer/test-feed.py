"""Serve the update feed directory for the Windows in-app update proof.

    python test-feed.py <root> [port] [cert.pem key.pem]

Plain HTTP on 127.0.0.1 by default: in CI a Cloudflare quick tunnel terminates TLS in front of it, so
the app sees an ordinary public HTTPS origin with a certificate Windows already trusts. Pass a
certificate and key to serve HTTPS directly instead (that needs the certificate trusted by the OS).
"""
import functools
import http.server
import ssl
import sys

root = sys.argv[1]
port = int(sys.argv[2]) if len(sys.argv) > 2 else 8080
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
if len(sys.argv) > 4:
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    # Pinned to TLS 1.2: the library default still allows TLS 1.0 and 1.1 on some builds,
    # and CodeQL flags the context as insecure when no floor is set. This server is only
    # used to serve a fake update feed to an installed copy during the update proof.
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(sys.argv[3], sys.argv[4])
    httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
httpd.serve_forever()
