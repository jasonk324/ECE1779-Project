import { useEffect } from "react";

export default function Notification({ id, message, onDismiss }) {
  useEffect(() => {
    if (!onDismiss) return;

    const timer = setTimeout(() => onDismiss(id), 5000);
    return () => clearTimeout(timer);
  }, [onDismiss, id]);

  return (
    <div className="w-72 max-w-full overflow-hidden rounded border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-blue-100 bg-blue-50 px-3 py-1">
        <span className="text-sm font-semibold text-blue-700">Notification</span>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss?.(id)}
          className="flex size-6 items-center justify-center rounded text-lg leading-none text-slate-600 hover:bg-blue-100 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <p role="status" className="max-h-32 overflow-y-auto whitespace-pre-wrap wrap-anywhere px-3 py-2 text-sm text-slate-700">
        {message}
      </p>
    </div>
  );
}
