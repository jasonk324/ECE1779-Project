import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";

import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { Device } from "./pages/Device";
import { Devices } from "./pages/Devices";
import { CreateDevice } from "./pages/CreateDevice";
import { System } from "./pages/System";
import Notification from "./components/Notifications";
import Navbar from "./components/Navbar";

import { useAuth } from "./context/AuthContext";

function PrivateRoute({ children }) {
  const { loggedIn, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) return <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">Checking your session...</div>;
  if (!loggedIn) return <Navigate to="/login" replace state={{ from: location }} />;

  return (<><Navbar /><main className="flex-1">{children}</main></>);
}

function GuestRoute({ children }) {
  const { loggedIn, authLoading } = useAuth();

  if (authLoading) return <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">Checking your session...</div>;
  if (loggedIn) return <Navigate to="/home" replace />;

  return <div className="flex-1 item-center">{children}</div>;
}

function RootRedirect() {
  const { loggedIn, authLoading } = useAuth();

  if (authLoading) return <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">Checking your session...</div>;
  return <Navigate to={loggedIn ? "/home" : "/login"} replace />;
}

export default function App() {
  const { loggedIn } = useAuth();
  const [notificationsList, setNotificationsList] = useState([]);
  const lastNotificationTime = useRef(0);

  const addNotification = useCallback((message) => {
    const time = Math.max(Date.now(), lastNotificationTime.current + 1);
    lastNotificationTime.current = time;
    const notification = { id: new Date(time).toISOString(), message };
    setNotificationsList((current) => [...current, notification]);
  }, []);

  const removeNotification = useCallback((id) => {
    setNotificationsList((current) => current.filter((notification) => notification.id !== id));
  }, []);

  useEffect(() => {
    if (!loggedIn) setNotificationsList([]);
  }, [loggedIn]);

  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
        {notificationsList.length > 0 && (
          <div className="fixed right-4 top-4 z-50 flex max-w-[calc(100%-2rem)] flex-col gap-2">
            {notificationsList.map(({ id, message }) => (
              <Notification
                key={id}
                message={message}
                id={id}
                onDismiss={removeNotification}
              />
            ))}
          </div>
        )}
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
          <Route path="/register" element={<GuestRoute><Register /></GuestRoute>} />
          <Route path="/home" element={<PrivateRoute><Home /></PrivateRoute>} />
          <Route path="/device/:deviceId" element={<PrivateRoute><Device /></PrivateRoute>} />
          <Route path="/devices" element={<PrivateRoute><Devices /></PrivateRoute>} />
          <Route path="/create_device" element={<PrivateRoute><CreateDevice onNotification={addNotification} /></PrivateRoute>} />
          <Route path="/system" element={<PrivateRoute><System onNotification={addNotification} /></PrivateRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
