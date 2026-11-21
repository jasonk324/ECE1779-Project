import { useState } from "react";
import { Home } from "./pages/home";
import { Login } from "./pages/login";
import { NewAccount } from "./pages/newccount";
import { Device } from "./pages/device";
import { AllDevices } from "./pages/alldevices";
import { Simulate } from "./pages/simulate";
import { NavBar_Template } from "./shared/navbar";
import { Footer_Template } from "./shared/footer";
import "./style/style.css";

const pages = [
    { label: "Home", component: Home },
    { label: "Login", component: Login },
    { label: "New Account", component: NewAccount },
    { label: "Device", component: Device },
    { label: "All Devices", component: AllDevices },
    { label: "Simulate", component: Simulate },
];
const devicePage = pages.findIndex((page) => page.component === Device);

export default function App() {
    const [pageIndex, setPageIndex] = useState(0);
    const [deviceId, setDeviceId] = useState(null);
    const Page = pages[pageIndex].component;

    function openDevice(id) {
        setDeviceId(id);
        setPageIndex(devicePage);
    }

    return (
        <>
            <NavBar_Template pages={pages} pageIndex={pageIndex} setPageIndex={setPageIndex} />
            <Page openDevice={openDevice} deviceId={deviceId} />
            <Footer_Template />
        </>
    );
}
