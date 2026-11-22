import { useEffect, useState } from "react";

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
