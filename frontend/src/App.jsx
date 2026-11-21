
import React from 'react';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';

import Home from './pages/Home';
import Login from './pages/Login';
import Admin from './pages/Admin';
import DeviceRobot from './pages/DeviceRobot';
import Navigation from './components/Navigation';

import { useAuth } from './context/AuthContext';


const MainLayout = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-200 text-slate-900">
      <Navigation />
      {children}
    </div>
  );
};

const PrivateRoute = ({ children }) => {
  const { loggedIn } = useAuth();

  return loggedIn ? (
    <MainLayout>{children}</MainLayout>
  ) : (
    <Navigate to="/Home" replace />
  );
};

const App = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout><Home /></MainLayout>} />
        <Route path="/Login" element={<MainLayout><Login /></MainLayout>} />
        {/* <Route path="/Admin" element={<PrivateRoute><Admin /></PrivateRoute>}/>
        <Route path="/DeviceRobot" element={<PrivateRoute><DeviceRobot /></PrivateRoute>}/> */}
        <Route path="/Admin" element={<MainLayout><Admin /></MainLayout>} />
        <Route path="/DeviceRobot" element={<MainLayout><DeviceRobot /></MainLayout>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
