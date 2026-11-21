
import React from 'react';
import Navigation from '../components/Navigation.jsx';

const Login = () => {
  return (
    <div>
      {/* Main Content */}
      <main className="flex items-center justify-center px-6 py-16">

        {/* Login Card */}
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">

          {/* Heading */}
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-bold">
              Welcome Back
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Sign in to access your robotic agent dashboard.
            </p>
          </div>

          {/* Login Form */}
          <form className="space-y-5">

            {/* Username */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Username
              </label>
              <input
                type="text"
                placeholder="Enter your username"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Password */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                type="password"
                placeholder="Enter your password"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Sign In
            </button>

          </form>

          {/* Footer */}
          <div className="mt-8 border-t border-slate-200 pt-5 text-center">
            <p className="text-xs text-slate-500">
              Device Floor Simulation Platform
            </p>
            <p className="mt-1 text-xs text-slate-400">
              ECE1779 Final Project F2026
            </p>
          </div>

        </div>

      </main>

    </div>
  );
};

export default Login;
