from pathlib import Path
import subprocess


def main():
    print("Containerization and local development")
    repo_root = Path(__file__).resolve().parents[1]
    compose = ["docker", "compose", "-f", "infrastructure/compose/compose.yaml"]

    print("\nDocker images used by the running Compose stack", flush=True)
    subprocess.run([*compose, "images"], cwd=repo_root, check=True)

    print("\nRunning Compose services", flush=True)
    subprocess.run([*compose, "ps"], cwd=repo_root, check=True)


if __name__ == "__main__":
    main()
