
import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import UofT from "../assets/UofT.png";
import { useAuth } from "../context/AuthContext";

const Navbar = () => {
  const { logout, currentUser } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <nav className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-screen-2xl flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">

      <div className="flex items-center gap-3">
        <img src={UofT} alt="University of Toronto" className="h-10 w-10 object-contain"/>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Device Floor Simulation Platform</h1>
          <p className="text-xs text-slate-500">ECE1779 Final Project F2026</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        
        <NavLink to="/home" className={({ isActive }) => `rounded border px-4 py-2 font-semibold transition-colors ${isActive
          ? "border-blue-600 bg-blue-500 text-white" : "border-blue-500 bg-transparent text-blue-700 hover:bg-blue-500 hover:text-white"}`}
        >
          Home
        </NavLink>
        <NavLink to="/devices" className={({ isActive }) => `rounded border px-4 py-2 font-semibold transition-colors ${isActive
          ? "border-blue-600 bg-blue-500 text-white" : "border-blue-500 bg-transparent text-blue-700 hover:bg-blue-500 hover:text-white"}`}
        >
          Devices
        </NavLink>
        <NavLink to="/create_device" className={({ isActive }) => `rounded border px-4 py-2 font-semibold transition-colors ${isActive
          ? "border-blue-600 bg-blue-500 text-white" : "border-blue-500 bg-transparent text-blue-700 hover:bg-blue-500 hover:text-white"}`}
        >
          Simulate
        </NavLink>
        <NavLink to="/system" className={({ isActive }) => `rounded border px-4 py-2 font-semibold transition-colors ${isActive
          ? "border-blue-600 bg-blue-500 text-white" : "border-blue-500 bg-transparent text-blue-700 hover:bg-blue-500 hover:text-white"}`}
        >
          System
        </NavLink>

        <div className="mx-2 hidden h-8 border-l border-slate-900 sm:block" />

        <span className="hidden text-sm text-slate-600 mx-2 md:block">{currentUser?.username}</span>
        <button onClick={handleLogout} className="rounded border border-red-500 px-4 py-2 font-semibold text-red-600 transition-colors hover:bg-red-500 hover:text-white">
          Log Out
        </button>
        
      </div>
      </div>
    </nav>
  );
};

export default Navbar;
