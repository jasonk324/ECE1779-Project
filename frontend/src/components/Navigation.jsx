import React from 'react';
import { Link } from 'react-router-dom';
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
      
      <div className='flex justify-between gap-3'>
        <Link
          to="/"
          className="bg-transparent hover:bg-blue-500 text-blue-700 font-semibold hover:text-white py-2 px-4 border border-blue-500 hover:border-transparent rounded"
        >
          Home
        </Link>
        <Link
          to="/Login"
          className="bg-transparent hover:bg-blue-500 text-blue-700 font-semibold hover:text-white py-2 px-4 border border-blue-500 hover:border-transparent rounded"
        >
          Login
        </Link>
      </div>

    </nav>
  );
};

export default Navigation;