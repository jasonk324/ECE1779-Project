
import React, { createContext, useContext, useState } from "react";

const AuthContext = createContext();

const DEMO_USERS = [
  { username: "admin", password: "admin123" },
  { username: "demo", password: "demo123" },
  { username: "test", password: "test123" }
];

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [loggedIn, setLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  function login(username, password) {
    const user = DEMO_USERS.find(
      (account) =>
        account.username === username &&
        account.password === password
    );

    if (!user) {
      return { success: false, message: "Invalid username or password." };
    }

    setLoggedIn(true);
    setCurrentUser(user.username);

    return { success: true };
  }

  function logout() {
    setLoggedIn(false);
    setCurrentUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        loggedIn,
        currentUser,
        login,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
