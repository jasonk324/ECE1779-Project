import { usePolling } from "../lib/api";
import { AllDevices_Template } from "./alldevices_template";

function AllDevices({ openDevice }) {
    const { data: devices, error } = usePolling("/api/devices", 5000);
    return <AllDevices_Template devices={devices} error={error} openDevice={openDevice} />;
}

export { AllDevices };
