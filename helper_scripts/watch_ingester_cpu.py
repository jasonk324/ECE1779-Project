import subprocess


def main():
    command = [
        "kubectl", "--context", "ece-cluster", "--namespace", "default",
        "get", "hpa", "ingester", "--watch",
    ]
    try:
        return subprocess.run(command).returncode
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
