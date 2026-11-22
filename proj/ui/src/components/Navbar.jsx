import React from 'react';
import { NavLink } from "react-router-dom";
import UofT from '../assets/UofT.png';

const Navigation = () => {
  return (
    <nav className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">

      <div className="flex items-center gap-3">
        <img src={UofT} alt="University of Toronto" className="h-10 w-10 object-contain"/>

        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Device Floor Simulation Platform
          </h1>
          <p className="text-xs text-slate-500">
            ECE1779 Final Project F2026
          </p>
        </div>
      </div>
      
      <div className="flex flex-wrap gap-2">
      <NavLink
        to="/" end className={({ isActive }) =>
          `rounded border px-4 py-2 font-semibold transition-colors ${isActive 
            ? "border-blue-600 bg-blue-500 text-white"
            : "border-blue-500 bg-transparent text-blue-700 hover:bg-blue-500 hover:text-white"
          }`
        }
      >
        Home
      </NavLink>
      <NavLink
        to="/AllDevices" className={({ isActive }) =>
          `rounded border px-4 py-2 font-semibold transition-colors ${isActive 
            ? "border-blue-600 bg-blue-500 text-white"
            : "border-blue-500 bg-transparent text-blue-700 hover:bg-blue-500 hover:text-white"
          }`
        }
      >
        Devices
      </NavLink>
      <NavLink
        to="/Simulate" className={({ isActive }) =>
          `rounded border px-4 py-2 font-semibold transition-colors ${isActive 
            ? "border-blue-600 bg-blue-500 text-white"
            : "border-blue-500 bg-transparent text-blue-700 hover:bg-blue-500 hover:text-white"
          }`
        }
      >
        Simulate
      </NavLink>
      </div>

    </nav>
  );
};

export default Navigation;