import subprocess


KUBECTL = ["kubectl", "--context", "ece-cluster", "--namespace", "default"]


def main():
    print("State management")
    input("Press any Key to continue for PostgreSQL pod shutdown.")


    subprocess.run(
        [*KUBECTL, "scale", "statefulset/postgres", "--current-replicas=1", "--replicas=0"],
        check=True,
    )
    try:
        subprocess.run(
            [*KUBECTL, "wait", "--for=delete", "pod/postgres-0", "--timeout=60s"],
            check=True,
        )
        print("PostgreSQL pod postgres-0 stopped.")
        input("Press any key to restart a PostgreSQL new pod.")
    finally:
        subprocess.run(
            [*KUBECTL, "scale", "statefulset/postgres", "--replicas=1"],
            check=True,
        )
        subprocess.run(
            [*KUBECTL, "rollout", "status", "statefulset/postgres", "--timeout=180s"],
            check=True,
        )

    print("State management finished.")


if __name__ == "__main__":
    main()
