
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { Device } from "./pages/device";
import { AllDevices } from "./pages/alldevices";
import { Simulate } from "./pages/simulate";

import Navigation from "./components/Navigation";
import { useAuth } from './context/AuthContext';


function MainLayout({ children }) {
    return (
        <>
            <Navigation />
            <main className="flex-1">
                {children}
            </main>
        </>
    );
}

const PrivateRoute = ({ children }) => {
  const { loggedIn } = useAuth();

  return loggedIn ? (
    <MainLayout>{children}</MainLayout>
  ) : (
    <Navigate to="/Home" replace />
  );
};

export default function App() {
    return (
        <BrowserRouter>
            <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
                <Routes>
                    <Route path="/" element={<MainLayout><Home /></MainLayout>} />
                    <Route path="/Login" element={<MainLayout><Login /></MainLayout>} />
                    <Route path="/Register" element={<MainLayout><Register /></MainLayout>} />
                    <Route path="/Device/:deviceId" element={<MainLayout><Device /></MainLayout>} />
                    <Route path="/AllDevices" element={<MainLayout><AllDevices /></MainLayout>} />
                    <Route path="/Simulate" element={<MainLayout><Simulate /></MainLayout>} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </div>
        </BrowserRouter>
    );
}

// const App = () => {
//   return (
//     <BrowserRouter>
//       <Routes>
//         <Route path="/" element={<MainLayout><Home /></MainLayout>} />
//       </Routes>
//     </BrowserRouter>
//   )
// }

// export default App;

// import { useState } from "react";
// import { Home } from "./pages/home";
// import { Login } from "./pages/login";
// import { NewAccount } from "./pages/newccount";
// import { Device } from "./pages/device";
// import { AllDevices } from "./pages/alldevices";
// import { Simulate } from "./pages/simulate";
// import { NavBar_Template } from "./shared/navbar";
// import { Footer_Template } from "./shared/footer";
// import "./style/style.css";

// const pages = [
//     { label: "Home", component: Home },
//     { label: "Login", component: Login },
//     { label: "New Account", component: NewAccount },
//     { label: "Device", component: Device },
//     { label: "All Devices", component: AllDevices },
//     { label: "Simulate", component: Simulate },
// ];
// const devicePage = pages.findIndex((page) => page.component === Device);

// export default function App() {
//     const [pageIndex, setPageIndex] = useState(0);
//     const [deviceId, setDeviceId] = useState(null);
//     const Page = pages[pageIndex].component;

//     function openDevice(id) {
//         setDeviceId(id);
//         setPageIndex(devicePage);
//     }

//     return (
//         <>
//             <NavBar_Template pages={pages} pageIndex={pageIndex} setPageIndex={setPageIndex} />
//             <dev>Hello</dev>

//             <Page openDevice={openDevice} deviceId={deviceId} />
//             <Footer_Template />
//         </>
//     );
// }
