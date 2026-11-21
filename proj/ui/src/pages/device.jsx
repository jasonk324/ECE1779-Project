import { useState } from "react";
import { usePolling } from "../lib/api";
import { Device_Template } from "./device_template";

function Device({ deviceId }) {
    const [sensor, setSensor] = useState("");
    const { data: devices } = usePolling("/api/devices", 5000);
    const device = devices?.find((candidate) => candidate.deviceid === deviceId);
    const params = new URLSearchParams({ limit: "50", ...(sensor && { sensor }) });
    const url = deviceId ? `/api/devices/${encodeURIComponent(deviceId)}/readings?${params}` : null;
    const { data: readings, error } = usePolling(url, 2000);

    return (
        <Device_Template
            deviceId={deviceId}
            device={device}
            readings={readings}
            error={error}
            sensor={sensor}
            setSensor={setSensor}
        />
    );
}

export { Device };
