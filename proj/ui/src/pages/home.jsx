import { usePolling } from "../lib/api";
import { Home_Template } from "./home_template";

function Home({ openDevice }) {
    const { data: devices, error } = usePolling("/api/devices", 2000);
    return <Home_Template devices={devices} error={error} openDevice={openDevice} />;
}

export { Home };
