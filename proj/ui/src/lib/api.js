import { useEffect, useState } from "react";

// Fetches `url` immediately and then every `intervalMs`, keeping the last good data on errors.
export function usePolling(url, intervalMs = 2000) {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        setData(null);
        setError(null);
        if (!url) return undefined;
        let cancelled = false;
        async function load() {
            try {
                const response = await fetch(url, { credentials: "include" });
                if (!response.ok) throw new Error(`Request failed (${response.status})`);
                const body = await response.json();
                if (!cancelled) {
                    setData(body);
                    setError(null);
                }
            } catch (err) {
                if (!cancelled) setError(err.message);
            }
        }
        load();
        const timer = setInterval(load, intervalMs);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [url, intervalMs]);

    return { data, error };
}

export function formatValue(value, unit) {
    if (value === null || value === undefined) return unit === "na" ? "N/A" : "—";
    if (unit === "2d" && typeof value === "object") return `(${value.x}, ${value.y})`;
    if (unit === "b") return value ? "true" : "false";
    if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(2);
    return String(value);
}

export function formatTime(iso) {
    return iso ? new Date(iso).toLocaleTimeString() : "never";
}
