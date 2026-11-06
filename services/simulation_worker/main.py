
from fastapi import FastAPI
import random
import time

app = FastAPI()

# Initial simulated robot state
robot = {
    "robot_id": "robot-001",
    "status": "running",
    "position": {
        "x": 0.0,
        "y": 0.0,
        "z": 0.0
    },
    "velocity": 1.0,
    "battery": 100.0,
    "temperature": 35.0,
    "simulation_time": 0.0
}

last_update = time.time()


# GET /
@app.get("/")
def home():
    return {
        "message": "Cloud Robot Simulation Worker"
    }


# GET /telemetry
@app.get("/telemetry")
def get_telemetry():
    global last_update

    current_time = time.time()
    elapsed = current_time - last_update
    last_update = current_time

    # Update simulated robot position
    robot["position"]["x"] += random.uniform(0.1, 0.5)
    robot["position"]["y"] += random.uniform(0.1, 0.3)

    # Generate changing sensor readings
    robot["velocity"] = round(random.uniform(1.0, 3.0), 2)

    robot["temperature"] = round(
        random.uniform(35.0, 45.0), 2
    )

    robot["battery"] = round(
        max(0, robot["battery"] - 0.01), 2
    )

    robot["simulation_time"] = round(
        robot["simulation_time"] + elapsed, 2
    )

    return robot
