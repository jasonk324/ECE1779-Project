import { useState } from "react";
import { Home } from "./pages/home";
import { Login } from "./pages/login";
import { NewAccount } from "./pages/newccount";
import { Device } from "./pages/device";
import { AllDevices } from "./pages/alldevices";
import { NavBar_Template } from "./shared/navbar";
import { Footer_Template } from "./shared/footer";
import "./style/style.css";

const pages = [
    { label: "Home", component: Home },
    { label: "Login", component: Login },
    { label: "New Account", component: NewAccount },
    { label: "Device", component: Device },
    { label: "All Devices", component: AllDevices },
];

export default function App() {
    const [pageIndex, setPageIndex] = useState(0);
    const Page = pages[pageIndex].component;

    return (
        <>
            <NavBar_Template pages={pages} pageIndex={pageIndex} setPageIndex={setPageIndex} />
            <Page />
            <Footer_Template />
        </>
    );
}
