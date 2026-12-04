"""Example device client.

The client signs in as an application user, registers a device in one of that
user's sessions, then publishes readings to the MQTT broker returned by the
registration (the ingesters store them). Use --transport http to post readings
straight to the API instead, or --transport gateway to send readings through the device gateway.
"""

import argparse
import getpass
import http.cookiejar
import json
import re
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import HTTPCookieProcessor, Request, build_opener

DEFAULT_CONFIG_PATH = Path(__file__).with_name("exampleconfig.json")
MQTT_PUBLISH_TIMEOUT_SECONDS = 10
DATA_TYPES = {"na", "r", "2d", "i", "s", "b"}

def load_config(path: str | Path) -> dict:
    config_path = Path(path).resolve()
    with config_path.open(encoding="utf-8") as config_file:
        config = json.load(config_file)

    if not isinstance(config, dict):
        raise ValueError("Device config must be a JSON object")
    if not isinstance(config.get("deviceid"), str) or not config["deviceid"].strip():
        raise ValueError("deviceid is required")
    if not isinstance(config.get("devicename"), str) or not config["devicename"].strip():
        raise ValueError("devicename is required")
    interval = config.get("updateintervalseconds")
    if isinstance(interval, bool) or not isinstance(interval, (int, float)) or interval < 0.1:
        raise ValueError("updateintervalseconds must be at least 0.1 seconds")

    sensors = config.get("sensors")
    if not isinstance(sensors, list) or not sensors:
        raise ValueError("At least one sensor is required")
    names = set()
    for sensor in sensors:
        if not isinstance(sensor, dict) or not isinstance(sensor.get("sensorname"), str):
            raise ValueError("Every sensor requires a sensorname")
        name = sensor["sensorname"].strip()
        if not name or name in names:
            raise ValueError("Sensor names must be non-empty and unique")
        if sensor.get("unit") not in DATA_TYPES:
            raise ValueError(f"Unsupported data type for {name}")
        if not isinstance(sensor.get("readbuffer"), str) or not sensor["readbuffer"].strip():
            raise ValueError(f"readbuffer is required for {name}")
        if not isinstance(sensor.get("regex"), str):
            raise ValueError(f"regex is required for {name}")
        try:
            pattern = re.compile(sensor["regex"])
        except re.error as error:
            raise ValueError(f"Invalid regex for {name}: {error}") from error
        if pattern.groups < 1:
            raise ValueError(f"regex for {name} must capture the reading")
        names.add(name)
        sensor["sensorname"] = name

    config["devicename"] = config["devicename"].strip()
    config["deviceid"] = config["deviceid"].strip()
    config["sensors"] = sensors
    return config


class LocalSessionCookiePolicy(http.cookiejar.DefaultCookiePolicy):
    def return_ok_secure(self, cookie, request):
        # The local kubectl port-forward serves HTTP on the loopback interface.
        endpoint = urlparse(request.full_url)
        if (
            cookie.name == "sid"
            and endpoint.scheme == "http"
            and endpoint.hostname in {"localhost", "127.0.0.1", "::1"}
        ):
            return True
        return super().return_ok_secure(cookie, request)


class ApiRequestError(RuntimeError):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


class ApiClient:
    def __init__(self, base_url: str):
        self.base_url = base_url.rstrip("/")
        cookie_jar = http.cookiejar.CookieJar(policy=LocalSessionCookiePolicy())
        self.opener = build_opener(HTTPCookieProcessor(cookie_jar))

    def request(self, method: str, path: str, payload: dict | None = None, token: str | None = None):
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        headers = {"Content-Type": "application/json"}
        if token is not None:
            headers["Authorization"] = f"Bearer {token}"
        request = Request(
            f"{self.base_url}{path}",
            data=body,
            headers=headers,
            method=method,
        )
        try:
            with self.opener.open(request, timeout=15) as response:
                if response.status == 204:
                    return None
                text = response.read().decode("utf-8")
                return json.loads(text) if text else {}
        except HTTPError as error:
            try:
                detail = json.loads(error.read().decode("utf-8")).get("error")
            except (ValueError, AttributeError):
                detail = None
            raise ApiRequestError(error.code, detail or f"HTTP request failed ({error.code})") from error
        except (URLError, TimeoutError) as error:
            raise RuntimeError(f"Could not reach the API: {error}") from error


def authenticate(api: ApiClient, username: str, password: str) -> None:
    api.request("POST", "/api/auth/login", {"username": username, "password": password})


def choose_session(api: ApiClient, requested_id: int | None) -> int:
    sessions = api.request("GET", "/api/sessions")
    if not isinstance(sessions, list) or not sessions:
        raise RuntimeError("No simulation sessions are available for this user")
    if requested_id is not None:
        if not any(int(session["id"]) == requested_id for session in sessions):
            raise RuntimeError("The requested session does not belong to this user")
        return requested_id
    default = next((session for session in sessions if session.get("name") == "Default Session"), sessions[0])
    return int(default["id"])


def make_readings(config: dict) -> tuple[list[dict], set[Path]]:
    readings = []
    consumed_paths = set()
    for sensor in config["sensors"]:
        # Match the metrics writer, which uses the current working directory.
        path = Path(sensor["readbuffer"]).resolve()
        try:
            content = path.read_text(encoding="utf-8")
        except FileNotFoundError:
            continue
        # The writer ends each sample with a newline. Wait for a complete write.
        if not content.endswith("\n"):
            continue
        match = re.search(sensor["regex"], content)
        if match is None:
            raise ValueError(f"Could not parse {sensor['sensorname']} from {path}")
        readings.append({
            "sensorname": sensor["sensorname"],
            "event_id": str(uuid.uuid4()),
            "recorded_at": datetime.now(timezone.utc).isoformat(),
            "value": float(match.group(1)),
        })
        consumed_paths.add(path)
    return readings, consumed_paths


class MqttPublisher:
    def __init__(self, details: dict, override_url: str | None):
        import paho.mqtt.client as paho  # Only needed for the MQTT transport.

        endpoint = urlparse(override_url or details["endpoint"])
        self.topic = details["topic"]
        self.qos = int(details.get("qos", 1))
        self.client = paho.Client(paho.CallbackAPIVersion.VERSION2, protocol=paho.MQTTv5)
        self.client.connect(endpoint.hostname or "localhost", endpoint.port or 1883)
        self.client.loop_start()

    def send(self, readings: list[dict]) -> None:
        info = self.client.publish(self.topic, json.dumps({"readings": readings}), qos=self.qos)
        info.wait_for_publish(MQTT_PUBLISH_TIMEOUT_SECONDS)
        if not info.is_published():
            raise RuntimeError("MQTT broker did not acknowledge the readings")
        if info.rc != 0:
            raise RuntimeError(f"MQTT publish failed ({info.rc})")

    def close(self) -> None:
        self.client.loop_stop()
        self.client.disconnect()


def main() -> int:
    parser = argparse.ArgumentParser(description="Register a device and send sensor readings.")
    parser.add_argument("--api-url", default="http://localhost:8080", help="Frontend/Nginx base URL")
    parser.add_argument("--config", default=DEFAULT_CONFIG_PATH)
    parser.add_argument("--username")
    parser.add_argument("--password")
    parser.add_argument("--session-id", type=int)
    parser.add_argument("--count", type=int, help="Number of reading batches (default: run until stopped)")
    parser.add_argument("--transport", choices=("mqtt", "http", "gateway"), default="mqtt",
                        help="Use internal MQTT (default), the manager's HTTP API, or the HTTP device gateway")
    parser.add_argument("--mqtt-url", help="Override the MQTT endpoint returned by registration")
    args = parser.parse_args()

    if args.count is not None and args.count < 1:
        parser.error("--count must be at least 1")
    if args.transport == "gateway" and args.mqtt_url:
        parser.error("Gateway mode sends readings over HTTP and does not use --mqtt-url")

    try:
        config = load_config(args.config)
        username = args.username or input("Username: ").strip()
        password = args.password or getpass.getpass("Password: ")
        api = ApiClient(args.api_url)
        session_id = args.session_id
        if args.transport != "gateway":
            authenticate(api, username, password)
            session_id = choose_session(api, session_id)

        registration = {
            "sessionid": session_id,
            "deviceid": config["deviceid"],
            "devicename": config["devicename"],
            "updateintervalseconds": float(config["updateintervalseconds"]),
            "ismobile": bool(config.get("ismobile", False)),
            "positionx": int(config.get("positionx", 0)),
            "positiony": int(config.get("positiony", 0)),
            "sensors": [
                {
                    "sensorname": sensor["sensorname"],
                    "unit": sensor["unit"],
                    "unitname": sensor.get("unitname"),
                }
                for sensor in config["sensors"]
            ],
        }
        def register_with_gateway():
            return api.request("POST", "/device-gateway/register", {
                "username": username, "password": password, "device": registration,
            })

        if args.transport == "gateway":
            registered = register_with_gateway()
            session_id = registered["sessionid"]
            registration["sessionid"] = session_id
        else:
            registered = api.request("POST", "/api/devices/register", registration)
        print(f"Registered {config['deviceid']} in session {session_id}.")

        publisher = None
        if args.transport == "mqtt":
            publisher = MqttPublisher(registered["mqtt"], args.mqtt_url)
            print(f"Publishing to {registered['mqtt']['topic']}")
        endpoint = f"/api/devices/{config['deviceid']}/readings?{urlencode({'sessionid': session_id})}"

        rounds = 0
        try:
            while args.count is None or rounds < args.count:
                readings, consumed_paths = make_readings(config)
                if readings:
                    if publisher:
                        publisher.send(readings)
                    elif args.transport == "gateway":
                        if time.time() * 1000 >= registered["expires"] - 30_000:
                            registered = register_with_gateway()
                        try:
                            api.request("POST", "/device-gateway/readings", {"readings": readings},
                                        token=registered["token"])
                        except ApiRequestError as error:
                            if error.status != 401:
                                raise
                            registered = register_with_gateway()
                            api.request("POST", "/device-gateway/readings", {"readings": readings},
                                        token=registered["token"])
                    else:
                        api.request("POST", endpoint, {"readings": readings})
                    for path in consumed_paths:
                        path.write_text("", encoding="utf-8") #perform flush.
                    rounds += 1
                    print(f"Batch {rounds}: sent {len(readings)} reading(s) over {args.transport.upper()}.")
                if args.count is None or rounds < args.count:
                    time.sleep(float(config["updateintervalseconds"]))
        finally:
            if publisher:
                publisher.close()

    except (OSError, ValueError, RuntimeError, KeyError) as error:
        print(f"Device client error: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("Stopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
