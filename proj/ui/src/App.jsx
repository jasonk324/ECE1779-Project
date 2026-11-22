import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";

import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { Device } from "./pages/device";
import { AllDevices } from "./pages/alldevices";
import { Simulate } from "./pages/simulate";

import Navigation from "./components/Navigation";
import { useAuth } from "./context/AuthContext";

function MainLayout({ children }) {
  return (
    <>
      <Navigation />
      <main className="flex-1">{children}</main>
    </>
  );
}

function AuthLoading() {
  return (
    <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
      Checking your session...
    </div>
  );
}

function PrivateRoute({ children }) {
  const { loggedIn, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) return <AuthLoading />;
  if (!loggedIn) {
    return <Navigate to="/Login" replace state={{ from: location }} />;
  }

  return <MainLayout>{children}</MainLayout>;
}

function GuestRoute({ children }) {
  const { loggedIn, authLoading } = useAuth();

  if (authLoading) return <AuthLoading />;
  if (loggedIn) return <Navigate to="/Home" replace />;

  return <div className="flex-1" item-center>{children}</div>;
}

function RootRedirect() {
  const { loggedIn, authLoading } = useAuth();

  if (authLoading) return <AuthLoading />;
  return <Navigate to={loggedIn ? "/Home" : "/Login"} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/Login" element={<GuestRoute><Login /></GuestRoute>} />
          <Route path="/Register" element={<GuestRoute><Register /></GuestRoute>} />
          <Route path="/Home" element={<PrivateRoute><Home /></PrivateRoute>} />
          <Route path="/Device/:deviceId" element={<PrivateRoute><Device /></PrivateRoute>} />
          <Route path="/AllDevices" element={<PrivateRoute><AllDevices /></PrivateRoute>} />
          <Route path="/Simulate" element={<PrivateRoute><Simulate /></PrivateRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
