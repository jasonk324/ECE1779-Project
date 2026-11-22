import argparse
import json
import random
import re
import sys
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from getpass import getpass
from math import isfinite
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

import paho.mqtt.client as paho

DataTypes = ("na", "r", "2d", "i", "s", "b")
DEFAULT_CONFIG_PATH = Path(__file__).with_name("config.json")


def generate_unavailable() -> None:
    return None


def generate_real() -> float:
    return round(random.uniform(0, 100), 2)


def generate_position() -> dict:
    return {"x": random.randint(0, 100), "y": random.randint(0, 100)}


def generate_integer() -> int:
    return random.randint(0, 100)


def generate_string() -> str:
    return random.choice(("idle", "moving", "error"))


def generate_boolean() -> bool:
    return random.choice((True, False))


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


def publishReadings(device: Device, mqtt: dict, count: int | None) -> None:
    endpoint = urlparse(mqtt["endpoint"])
    client = paho.Client(paho.CallbackAPIVersion.VERSION2, protocol=paho.MQTTv5)
    client.connect(endpoint.hostname or "localhost", endpoint.port or 1883)
    client.loop_start()
    sent = 0
    try:
        while count is None or sent < count:
            for sensor in device.sensors:
                reading = {
                    "sensorname": sensor.sensor_name,
                    "event_id": str(uuid.uuid4()),
                    "recorded_at": datetime.now(timezone.utc).isoformat(),
                    "value": GENERATORS[sensor.sensor_data_type](),
                }
                client.publish(mqtt["topic"], json.dumps(reading), qos=mqtt["qos"]).wait_for_publish(5)
                print(f"{sensor.sensor_name}: {reading['value']}")
            sent += 1
            time.sleep(device.update_interval_seconds)
    except KeyboardInterrupt:
        pass
    finally:
        client.loop_stop()
        client.disconnect()


def main() -> int:
    parser = argparse.ArgumentParser(description="Register a device and publish sample readings.")
    parser.add_argument(
        "--registration-url", default="http://localhost:8080/api/registerclient"
    )
    parser.add_argument("--config", default=DEFAULT_CONFIG_PATH)
    parser.add_argument("--username")
    parser.add_argument("--password")
    parser.add_argument("--count", type=int, help="Rounds of readings to send (default: forever)")
    args = parser.parse_args()

    device = parseConfig(args.config)
    username = args.username or input("Username: ").strip()
    password = args.password or getpass("Password: ")
    mqtt = attemptAuthentication(device, args.registration_url, username, password)
    if not mqtt:
        return 1
    print(f"MQTT endpoint: {mqtt['endpoint']} ({mqtt['topic']})")

    publishReadings(device, mqtt, args.count)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
