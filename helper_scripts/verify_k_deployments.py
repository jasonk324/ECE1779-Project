from shutil import which
import subprocess


def main():
    print("Kubernetes orchestration")
    if which("minikube"):
        print("\nLocal Minikube profiles", flush=True)
        result = subprocess.run(["minikube", "profile", "list"], check=False)
        if result.returncode != 0:
            print("Could not list local Minikube profiles. Continuing to DigitalOcean.")
    else:
        print("Minikube is unavailable in this terminal. Continuing to DigitalOcean.")

    kubectl = ["kubectl", "--context", "ece-cluster"]
    print("\nDigitalOcean Kubernetes worker nodes", flush=True)
    subprocess.run([*kubectl, "get", "nodes"], check=True)

    print("\nDigitalOcean workloads, Services, and persistent storage", flush=True)
    subprocess.run(
        [*kubectl, "-n", "default", "get", "deployments,statefulsets,services,pvc"],
        check=True,
    )


if __name__ == "__main__":
    main()
