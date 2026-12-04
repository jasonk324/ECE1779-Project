import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdUsername, setCreatedUsername] = useState("");

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      console.log("Account registration failed: passwords do not match.");
      setError("Passwords do not match.");
      return;
    }

    if (form.password.length < 6) {
      console.log("Account registration failed: password is too short.");
      setError("Password must contain at least 6 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username: form.username.trim(), password: form.password }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        console.log("Account registration failed:", response.status, data.error || "Request rejected.");
        setError(data.error || "Registration failed.");
        return;
      }

      console.log("Account registered successfully.");
      setCreatedUsername(data.user?.username || form.username.trim());
    } catch (err) {
      console.log("Account registration request failed:", err);
      setError("Unable to connect to the server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl justify-center p-6 pt-12">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Create an Account</h1>
          <p className="mt-2 text-sm text-slate-500">
            Register to access your simulation platform.
          </p>
        </div>

        {createdUsername ? (
          <div className="space-y-5 text-center">
            <div className="rounded-lg border border-green-200 bg-green-50 p-4">
              <h2 className="font-semibold text-green-800">Registration Successful</h2>
              <p className="mt-2 text-sm text-green-700">
                Your account has been created. Sign in to continue.
              </p>
            </div>
            <button
              onClick={() => navigate("/Login", { state: { username: createdUsername }, replace: true })}
              className="w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Continue to Sign In
            </button>
          </div>
        ) : (
          <>
            {error && (
              <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              onInvalid={({ target }) => {
                console.log("Account registration blocked:", target.name, target.validationMessage);
              }}
              className="space-y-5"
            >
              <div>
                <label htmlFor="username" className="mb-2 block text-sm font-medium text-slate-700">Username</label>
                <input
                  id="username"
                  type="text"
                  name="username"
                  value={form.username}
                  onChange={handleChange}
                  placeholder="Choose a username"
                  minLength={3}
                  maxLength={32}
                  pattern="[a-zA-Z0-9_\\-]{3,32}"
                  title="Use 3-32 letters, numbers, underscores, or hyphens."
                  autoComplete="username"
                  required
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-700">Password</label>
                <input
                  id="password"
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Create a password"
                  minLength={6}
                  maxLength={72}
                  autoComplete="new-password"
                  required
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium text-slate-700">Confirm Password</label>
                <input
                  id="confirmPassword"
                  type="password"
                  name="confirmPassword"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                  required
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Creating Account..." : "Create Account"}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-5 text-center">
              <p className="text-sm text-slate-500">
                Already have an account?{" "}
                <Link to="/Login" className="font-semibold text-blue-600 hover:text-blue-700">Sign in</Link>
              </p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export { Register };
