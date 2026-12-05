import subprocess


KUBECTL = ["kubectl", "--context", "ece-cluster", "--namespace", "default"]

CLEAR_DEVICES = """
WITH removed AS (
    DELETE FROM devices AS d
    USING sessions AS s, users AS u
    WHERE d.session_id = s.id
      AND s.user_id = u.id
      AND (:'reset_all' = 'true' OR u.username = :'target_user')
    RETURNING d.id
)
SELECT count(*) AS devices_removed FROM removed;
"""


def main():
    print("Autoscaling and high availability")
    username = input("Website username to clear (* for all users, Enter to skip): ").strip()
    if username and not clear_devices(username):
        return

    baseline = input("With demo load stopped, type yes to wait for the HPA to return to 2 replicas: ").strip()
    if baseline == "yes":
        print("Waiting for the HPA downscale window to pass (usually up to 5 minutes)...")
        subprocess.run(
            [
                *KUBECTL, "wait", "--for=jsonpath={.status.desiredReplicas}=2",
                "hpa/ingester", "--timeout=420s",
            ],
            check=True,
        )
        subprocess.run(
            [*KUBECTL, "rollout", "status", "deployment/ingester", "--timeout=180s"],
            check=True,
        )
        subprocess.run([*KUBECTL, "get", "pods", "-l", "app=ingester"], check=True)
        print("Baseline ready. Start the demo load and watch the HPA scale up.")

    subprocess.run([*KUBECTL, "get", "hpa", "ingester", "-w"])


def clear_devices(username):
    reset_all = username == "*"
    if reset_all:
        expected = "yes"
        confirmation = input(
            "Stop all simulations and delete all devices and readings for every account on ece-cluster? "
            "Type yes to continue: "
        )
    else:
        expected = "yes"
        confirmation = input(
            f"Delete all devices and readings for {username!r} on ece-cluster? "
            "Type yes to continue: "
        )
    if confirmation.strip() != expected:
        print("Cleanup cancelled.")
        return False

    if reset_all:
        print("Restarting the simulator to stop all running simulations...")
        subprocess.run(
            [*KUBECTL, "rollout", "restart", "deployment/simulator"],
            check=True,
        )
        subprocess.run(
            [*KUBECTL, "rollout", "status", "deployment/simulator", "--timeout=180s"],
            check=True,
        )

    subprocess.run(
        [
            *KUBECTL,
            "exec", "-i", "postgres-0", "--", "sh", "-c",
            'exec psql --no-psqlrc -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"',
            "psql", "--set=ON_ERROR_STOP=1", f"--set=target_user={username}",
            f"--set=reset_all={'true' if reset_all else 'false'}",
        ],
        input=CLEAR_DEVICES,
        text=True,
        check=True,
    )
    print("Refresh the website's Devices page to reload the device list.")
    return True


if __name__ == "__main__":
    main()
