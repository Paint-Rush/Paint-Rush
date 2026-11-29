import argparse
import msvcrt
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import threading
import time
from urllib.request import urlopen
import webbrowser

import uvicorn
from starlette.staticfiles import StaticFiles


def run_postgres(*args):
    subprocess.run(args, check=True, creationflags=subprocess.CREATE_NO_WINDOW)


def free_port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def open_when_ready(url):
    for _ in range(100):
        try:
            with urlopen(url + "/healthz", timeout=1):
                break
        except OSError:
            time.sleep(0.2)
    else:
        return
    webbrowser.open(url)


def main():
    parser = argparse.ArgumentParser(description="Paint Rush local server")
    parser.add_argument("--open", action="store_true", help="Open the client in the browser")
    parser.add_argument("--port", type=int, default=18765)
    args = parser.parse_args()
    root = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else Path.cwd()
    state = Path(os.environ["LOCALAPPDATA"]) / "PaintRush" / "submission"
    state.mkdir(parents=True, exist_ok=True)
    with (state / "instance.lock").open("a+b") as lock:
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            if args.open:
                open_when_ready(f"http://127.0.0.1:{args.port}")
            return
        serve(root, state, args)


def serve(root, state, args):
    pg = root / "postgres" / "bin"
    data = state / "database"
    frontend = root / "web"
    for path in (pg / "pg_ctl.exe", frontend / "index.html"):
        if not path.is_file():
            raise FileNotFoundError(path)
    credentials = state / "keys.txt"
    if not credentials.exists():
        credentials.write_text(secrets.token_hex(24) + "\n" + secrets.token_hex(32), encoding="ascii")
    password, jwt = credentials.read_text(encoding="ascii").splitlines()
    if not (data / "PG_VERSION").exists():
        password_file = state / "init-password.txt"
        try:
            password_file.write_text(password + "\n", encoding="ascii")
            run_postgres(pg / "initdb.exe", "-D", data, "-U", "postgres", "-E", "UTF8",
                         "--locale=C", "-A", "scram-sha-256", "--pwfile", password_file)
        finally:
            password_file.unlink(missing_ok=True)

    port = free_port()
    run_postgres(pg / "pg_ctl.exe", "-D", data, "-l", state / "postgres.log",
                 "-o", f"-h 127.0.0.1 -p {port}", "-w", "start")
    try:
        os.environ["DATABASE_URL"] = f"postgresql+psycopg://postgres:{password}@127.0.0.1:{port}/postgres"
        os.environ["JWT_SECRET_KEY"] = jwt
        os.environ.pop("PAINT_RUSH_DEV_TOOLS", None)
        from app import event_log
        from app.main import app

        event_log.LOG_DIR = state / "logs"
        app.mount("/", StaticFiles(directory=frontend, html=True), name="client")
        if args.open:
            threading.Thread(target=open_when_ready, args=(f"http://127.0.0.1:{args.port}",), daemon=True).start()
        uvicorn.run(app, host="127.0.0.1", port=args.port, loop="asyncio", http="h11",
                    ws="websockets", lifespan="on")
    finally:
        run_postgres(pg / "pg_ctl.exe", "-D", data, "-m", "fast", "-w", "stop")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback

        traceback.print_exc()
        if "--open" in sys.argv and sys.stdin.isatty():
            input("Press Enter to close.")
        raise SystemExit(1)
