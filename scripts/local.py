"""Local development lifecycle for macOS and Linux."""
import fcntl
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import time
from urllib.request import build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / ".matrixbase"
HTTP = build_opener(ProxyHandler({}))
if (ROOT / ".env").exists():
    for line in (ROOT / ".env").read_text().splitlines():
        key, _, value = line.partition("=")
        if key in ("WEB_PORT", "API_PORT") and value.strip().isdigit():
            os.environ.setdefault(key, value.strip())
SERVICES = {"api": int(os.getenv("API_PORT", "3080")), "web": int(os.getenv("WEB_PORT", "3000"))}
os.environ.setdefault("API_BASE_URL", f"http://127.0.0.1:{SERVICES['api']}")


def run(*cmd):
    subprocess.run(cmd, cwd=ROOT, check=True)


def owner(name):
    path = STATE / name
    if not path.exists():
        return None
    pid = int(path.read_text())
    if pid <= 1:
        raise RuntimeError(f"Invalid PID in {path}")
    # Verify both the process group and the checkout-specific marker before signaling.
    result = subprocess.run(["ps", "-ww", "-p", str(pid), "-o", "pgid=,command="],
                            capture_output=True, text=True)
    if not result.stdout.strip():
        return None
    group, command = result.stdout.strip().split(None, 1)
    if group != str(pid) or not command.endswith(f" {path}"):
        raise RuntimeError(f"Unrecognized PID {pid}. Inspect {path} before retrying.")
    return pid


def stop_app(name, child=None):
    pid = owner(name)
    if pid:
        try:
            os.killpg(pid, signal.SIGTERM)
            for _ in range(100):
                time.sleep(0.1)
                if child is not None:
                    child.poll()
                os.killpg(pid, 0)
            raise RuntimeError(f"{name} did not exit. Check {STATE}/{name}.log")
        except ProcessLookupError:
            pass
    (STATE / name).unlink(missing_ok=True)


def launch(name):
    path = STATE / name
    command = "bun run dev"
    if name == "web":
        command += f" --hostname 127.0.0.1 --port {SERVICES[name]}"
    with path.with_suffix(".log").open("w") as log:
        # Keep a stable group leader while Bun and Next restart their workers.
        child = subprocess.Popen(
            ["sh", "-c", command + '; exit $?', str(path)],
            cwd=ROOT / "apps" / name, start_new_session=True,
            stdin=subprocess.DEVNULL, stdout=log, stderr=log)
    path.write_text(str(child.pid))
    return child


def start():
    if not (ROOT / ".env").exists():
        raise RuntimeError("Create .env from .env.example first.")
    missing = [name for name in SERVICES if not owner(name)]
    for name in missing:
        with socket.socket() as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("127.0.0.1", SERVICES[name]))
    if subprocess.call(["docker", "info"], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL):
        run("orb", "start")
    run("bun", "run", "db:up")
    run("bun", "run", "db:check")
    children = {}
    try:
        for name in missing:
            children[name] = launch(name)
        for name, port in SERVICES.items():
            url = f"http://127.0.0.1:{port}/" + ("ready" if name == "api" else "")
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                if name in children and children[name].poll() is not None:
                    break
                try:
                    with HTTP.open(url, timeout=10) as response:
                        if response.status == 200 and owner(name):
                            print(f"{name} ready: {url}")
                            break
                except OSError:
                    pass
                time.sleep(0.5)
            else:
                raise RuntimeError(f"Timeout waiting for {url}. See {STATE}/{name}.log")
            if name in children and children[name].poll() is not None:
                raise RuntimeError(f"{name} exited. See {STATE}/{name}.log")
    except BaseException:
        for name, child in children.items():
            if child.poll() is None:
                stop_app(name, child)
        raise


if __name__ == "__main__":
    STATE.mkdir(mode=0o700, exist_ok=True)
    with (STATE / "lock").open("w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            if sys.argv[1:] == ["start"]:
                start()
            elif sys.argv[1:] == ["stop"]:
                for service in reversed(SERVICES):
                    stop_app(service)
                run("bun", "run", "db:down")
                print("MatrixBase stopped. Data volumes preserved.")
            else:
                sys.exit("Expected start or stop")
        except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
            sys.exit(f"MatrixBase: {error}")
