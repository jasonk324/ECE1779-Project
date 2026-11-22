
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useData } from "../context/DataContext";
import { usePolling } from "../lib/api";
import { Device_Template } from "./device_template";

function Device() {
  const { deviceId } = useParams();
  const navigate = useNavigate();
  const [sensor, setSensor] = useState("");

  const { devices, sessionId } = useData();

  const device = devices.find(
    (candidate) => candidate.deviceid === deviceId
  );

  const params = new URLSearchParams({
    sessionid: String(sessionId),
    limit: "50",
    ...(sensor && { sensor }),
  });

  const url = deviceId
    ? `/api/devices/${encodeURIComponent(deviceId)}/readings?${params}`
    : null;

  const { data: readings, error } = usePolling(url, 2000);

  return (
    <>
      <div className="mx-auto w-full max-w-7xl px-6 pt-5">
        <button
          type="button"
          onClick={() => navigate("/AllDevices")}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          <span aria-hidden="true">←</span>
          Back to Devices
        </button>
      </div>

      <Device_Template
        deviceId={deviceId}
        device={device}
        readings={readings}
        error={error}
        sensor={sensor}
        setSensor={setSensor}
      />
    </>
  );
}

export { Device };
