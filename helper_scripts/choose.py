"""Choose a project demo to run."""

import os
from pathlib import Path
import subprocess
import sys


SCRIPT_OPTIONS = (
    ("Auto Scale Combined", "auto_scale_combined.py"),
    ("Start Stop Postgres Script", "start_stop_postgres_script.py"),
    ("Flush User Data", "flush_user_data.py"),
    ("Verify K Deployments", "verify_k_deployments.py"),
    ("Verify Local Compose", "verify_local_compose.py"),
    ("Watch Ingester CPU", "watch_ingester_cpu.py"),
)


def read_key():
    if os.name == "nt":
        import msvcrt

        key = msvcrt.getwch()
        if key in ("\x00", "\xe0"):
            return {"H": "up", "P": "down"}.get(msvcrt.getwch())
        return {"\r": "enter", "\x1b": "escape"}.get(key)

    import select
    import termios
    import tty

    fd = sys.stdin.fileno()
    settings = termios.tcgetattr(fd)
    try:
        tty.setcbreak(fd)
        key = os.read(fd, 1)
        if key != b"\x1b":
            return "enter" if key in (b"\n", b"\r") else None
        if not select.select([fd], [], [], 0.1)[0]:
            return "escape"
        prefix = os.read(fd, 1)
        if prefix in (b"[", b"O") and select.select([fd], [], [], 0.1)[0]:
            return {b"A": "up", b"B": "down"}.get(os.read(fd, 1))
        return None
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, settings)


def main():
    if not sys.stdin.isatty():
        print("Open this menu in an interactive terminal.", file=sys.stderr)
        return 1

    print("Choose a demo with Up or Down. Press Enter to run it or Esc to exit.")
    width = max(len(title) for title, _ in SCRIPT_OPTIONS) + 8
    index = 0
    while True:
        title, filename = SCRIPT_OPTIONS[index]
        print(f"\r{index + 1}/{len(SCRIPT_OPTIONS)}  {title}".ljust(width), end="", flush=True)
        key = read_key()
        if key == "up":
            index = max(0, index - 1)
        elif key == "down":
            index = min(len(SCRIPT_OPTIONS) - 1, index + 1)
        elif key in ("enter", "escape"):
            print()
            break

    if key == "escape":
        return 0
    script = Path(__file__).resolve().with_name(filename)
    return subprocess.run([sys.executable, str(script)], cwd=script.parent.parent).returncode


if __name__ == "__main__":
    os.system('cls' if os.name == 'nt' else 'clear')
    raise SystemExit(main())
