import argparse
import json
import random
import re
import sys
from dataclasses import dataclass
from getpass import getpass
from math import isfinite
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

DataTypes = ("na", "r", "2d", "i", "s", "b")
DEFAULT_CONFIG_PATH = Path(__file__).with_name("config.json")


def generate_unavailable() -> str:
    return "N/A"


def generate_real() -> str:
    return f"{random.uniform(0, 100):.2f}"


def generate_position() -> str:
    x = random.randint(0, 100)
    y = random.randint(0, 100)
    return f"({x},{y})"


def generate_integer() -> str:
    return str(random.randint(0, 100))


def generate_string() -> str:
    return random.choice(("idle", "moving", "error"))


def generate_boolean() -> str:
    return random.choice(("true", "false"))


GENERATORS = {
    "na": generate_unavailable,
    "r": generate_real,
    "2d": generate_position,
    "i": generate_integer,
    "s": generate_string,
    "b": generate_boolean,
}

@dataclass
class Sensor:
    sensor_name: str
    sensor_read_buffer: Path
    sensor_data_type: str
    regex: re.Pattern[str]
    unit_name: str | None = None

    @property
    def axis_label(self) -> str:
        return self.unit_name or self.sensor_data_type

    @classmethod
    def from_config(cls, config: dict, config_directory: Path) -> "Sensor":
        name = config["sensorname"]
        data_type = config["unit"]
        if data_type not in DataTypes:
            raise ValueError(f"Unsupported data type for {name}: {data_type!r}")

        try:
            regex = re.compile(config["regex"])
        except re.error as error:
            raise ValueError(f"Invalid regex for {name}: {error}") from error

        return cls(
            sensor_name=name,
            sensor_read_buffer=config_directory / config["readbuffer"],
            sensor_data_type=data_type,
            regex=regex,
            unit_name=config.get("unitname"),
        )


@dataclass
class Device:
    device_name: str
    device_id: str
    update_interval_seconds: float
    sensors: list[Sensor]

    @classmethod
    def from_config(cls, config: dict, config_directory: Path) -> "Device":
        interval = config["updateintervalseconds"]
        if type(interval) not in (int, float) or not isfinite(interval) or interval <= 0:
            raise ValueError("updateintervalseconds must be a positive number")

        return cls(
            device_name=config["devicename"],
            device_id=config["deviceid"],
            update_interval_seconds=interval,
            sensors=[
                Sensor.from_config(sensor, config_directory)
                for sensor in config["sensors"]
            ],
        )


def parseConfig(path: str | Path = DEFAULT_CONFIG_PATH) -> Device:
    config_path = Path(path).resolve()
    with config_path.open(encoding="utf-8") as config_file:
        config = json.load(config_file)
    return Device.from_config(config, config_path.parent)

def attemptAuthentication(
    device: Device, registration_url: str, username: str, password: str
) -> dict | None:
    payload = {
        "deviceid": device.device_id,
        "devicename": device.device_name,
        "username": username,
        "password": password,
        "updateintervalseconds": device.update_interval_seconds,
        "sensors": [
            {"sensorname": sensor.sensor_name, "unit": sensor.sensor_data_type,
             "unitname": sensor.unit_name}
            for sensor in device.sensors
        ],
    }
    request = Request(
        registration_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=5) as response:
            return json.load(response)["mqtt"]
    except HTTPError as error:
        print(f"Registration failed (HTTP {error.code}).", file=sys.stderr)
    except (URLError, TimeoutError) as error:
        print(f"Could not reach the registration endpoint: {error}", file=sys.stderr)
    except (ValueError, KeyError, TypeError):
        print("Registration response did not include MQTT details.", file=sys.stderr)
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Register a device and generate sample readings.")
    parser.add_argument(
        "--registration-url", default="http://localhost:8080/api/registerclient"
    )
    args = parser.parse_args()

    device = parseConfig()
    username = input("Username: ").strip()
    password = getpass("Password: ")
    mqtt = attemptAuthentication(device, args.registration_url, username, password)
    if not mqtt:
        return 1
    print(f"MQTT endpoint: {mqtt['endpoint']} ({mqtt['topic']})")

    for sensor in device.sensors:
        reading = GENERATORS[sensor.sensor_data_type]()
        print(f"{sensor.sensor_name}: {reading}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
