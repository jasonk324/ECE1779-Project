import React, {useContext, useState, useEffect} from 'react'

const AuthContext = React.createContext()

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
    const [loading, setLoading] = useState(false)
    const [loggedIn, setLoggedIn] = useState(false)

    const value = {
        loading,
        setLoading,
        loggedIn,
        setLoggedIn
    }

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    )
}