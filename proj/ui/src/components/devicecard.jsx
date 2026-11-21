import { DeviceCard_Template } from "./devicecard_template";

export function DeviceCard({ device, openDevice }) {
    return <DeviceCard_Template device={device} onOpen={() => openDevice(device.deviceid)} />;
}
