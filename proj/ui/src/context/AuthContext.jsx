import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const loggedIn = currentUser !== null;

  const checkAuth = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        setCurrentUser(null);
        return false;
      }

      const data = await response.json();
      setCurrentUser(data.user);
      return true;
    } catch (error) {
      console.error("Authentication check failed:", error);
      setCurrentUser(null);
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  async function login(username, password) {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        return { success: false, message: data.error || "Login failed." };
      }

      setCurrentUser(data.user);
      return { success: true };
    } catch (error) {
      console.error("Login request failed:", error);
      return { success: false, message: "Unable to connect to the server." };
    }
  }

  async function logout() {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) throw new Error("Logout failed.");
    } catch (error) {
      console.error("Logout request failed:", error);
      throw error;
    } finally {
      setCurrentUser(null);
    }
  }

  return (
    <AuthContext.Provider
      value={{ loggedIn, currentUser, authLoading, login, logout, checkAuth }}
    >
      {children}
    </AuthContext.Provider>
  );
}
