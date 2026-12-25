"""Local launcher. All writable data goes under instance/ unless configured."""

import argparse
import getpass
import os
import sys
import threading
import webbrowser
from http.client import HTTPConnection
from pathlib import Path

# The Windows convenience runner keeps its packages isolated in a local directory.
libs = Path(__file__).resolve().parent / "instance" / ("deps-" + sys.implementation.cache_tag)
if libs.exists():
    sys.path.insert(0, str(libs))
from waitress import serve

from portal import create_app, database, generate_password_hash, uid

if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--open", action="store_true")
    cli.add_argument("--admin", action="store_true")
    cli.add_argument("--port", type=int, default=int(os.getenv("CAMPUSHIRE_PORT", "5068")))
    opts = cli.parse_args()
    if opts.open:
        check = HTTPConnection("127.0.0.1", opts.port, timeout=2)
        try:
            check.request("GET", "/")
            if b"<title>CampusHire" in check.getresponse().read(4096):
                if not os.getenv("CAMPUSHIRE_NO_BROWSER"):
                    webbrowser.open(f"http://127.0.0.1:{opts.port}")
                raise SystemExit(0)
        except OSError:
            pass
        finally:
            check.close()
    app = create_app()
    if opts.admin:
        addr = input("Administrator email: ").strip().lower()
        password = getpass.getpass("Password (10+ characters): ")
        if "@" not in addr or addr.endswith(".test") or len(password.strip()) < 10:
            raise SystemExit("Check email or password.")
        with app.app_context(), database(True) as db:
            db.execute(
                "INSERT INTO accounts(id,role,email,password_hash,name,company,demo) VALUES (?,?,?,?,?,?,0)",
                uid(),
                "admin",
                addr,
                generate_password_hash(password.strip()),
                "Placement admin",
                "Placement office",
            )
        print("Administrator created.")
    else:
        url = f"http://127.0.0.1:{opts.port}"
        print(f"CampusHire runs at {url}  |  Press Ctrl+C to stop.", flush=True)
        if opts.open and not os.getenv("CAMPUSHIRE_NO_BROWSER"):
            threading.Timer(1, webbrowser.open, args=[url]).start()
        serve(
            app,
            host="127.0.0.1",
            port=opts.port,
            threads=6,
            channel_timeout=300,
            max_request_body_size=6500000,
        )
