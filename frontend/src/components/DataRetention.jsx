import { useEffect, useState } from "react";

const MIN_HOURS = 1;
const MAX_HOURS = 400;
const endpoint = "/api/system/retention";

async function request(options) {
  const response = await fetch(endpoint, { credentials: "include", ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not load the retention setting");
  return data;
}

export function DataRetention() {
  const [policy, setPolicy] = useState(null);
  const [hours, setHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    request({ signal: controller.signal }).then((data) => {
      setPolicy(data);
      setHours(String(data.hours));
    }).catch((err) => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, []);

  const value = Number(hours);
  const valid = Number.isInteger(value) && value >= MIN_HOURS && value <= MAX_HOURS;
  const editable = policy?.canUpdate && !saving;

  function changeHours(next) {
    setHours(next);
    setStatus("");
    setError("");
  }

  async function update(event) {
    event.preventDefault();
    if (!editable || !valid || value === policy.hours) return;
    if (value < policy.hours && !window.confirm(
      `Shorten retention to ${value} hours? Readings older than this will be permanently deleted during cleanup.`
    )) return;

    setSaving(true);
    setError("");
    setStatus("");
    try {
      const data = await request({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours: value, previousHours: policy.hours }),
      });
      setPolicy({ ...policy, hours: data.hours });
      setHours(String(data.hours));
      setStatus("Retention updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const stepClass = "grid min-h-7 w-10 place-items-center text-xs text-slate-700 transition hover:bg-slate-200 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:text-slate-400";

  return (
    <section aria-labelledby="retention-title" className="grid gap-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(20rem,0.85fr)] md:items-start md:gap-8">
      <header>
        <h2 id="retention-title" className="text-lg font-semibold tracking-tight text-slate-900">Data Retention</h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-slate-600">
          {policy?.canUpdate
            ? "Choose how long to keep sensor readings across all devices."
            : policy
              ? `Readings from all sensors across all devices are kept for up to ${policy.hours} ${policy.hours === 1 ? "hour" : "hours"}.`
              : "The same retention window applies to readings from all sensors across all devices."}
          {" "}Every 10 minutes, cleanup checks for and permanently deletes readings older than the saved window.
        </p>
      </header>

      <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-4">
        {policy && (
          <dl className="space-y-1">
            <dt className="text-sm font-medium text-slate-600">Current window</dt>
            <dd className="flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tracking-tight tabular-nums text-slate-900">{policy.hours}</span>
              <span className="text-sm font-medium text-slate-600">{policy.hours === 1 ? "hour" : "hours"}</span>
            </dd>
          </dl>
        )}
        {policy?.canUpdate && (
          <form className="mt-4 space-y-2 border-t border-slate-200 pt-4" onSubmit={update}>
            <label htmlFor="retention-hours" className="block text-sm font-medium text-slate-900">
              Keep readings for (hours)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-lg border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-blue-500">
                <input
                  id="retention-hours"
                  type="number"
                  min={MIN_HOURS}
                  max={MAX_HOURS}
                  step={1}
                  required
                  value={hours}
                  disabled={!editable}
                  aria-describedby="retention-range"
                  onChange={(event) => {
                    const next = event.target.value;
                    if (next === "" || /^[0-9]+$/.test(next)) {
                      changeHours(next === "" ? "" : String(Math.max(MIN_HOURS, Math.min(MAX_HOURS, Number(next)))));
                    }
                  }}
                  className="w-20 appearance-none rounded-l-lg bg-transparent px-3 text-base font-medium tabular-nums text-slate-900 outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]"
                />
                <div className="flex flex-col rounded-r-lg border-l border-slate-200 bg-slate-50">
                  <button type="button" aria-label="Increase retention by one hour" className={`${stepClass} rounded-tr-lg`}
                    disabled={!editable || value >= MAX_HOURS} onClick={() => changeHours(String(value + 1))}>▲</button>
                  <button type="button" aria-label="Decrease retention by one hour" className={`${stepClass} rounded-br-lg border-t border-slate-200`}
                    disabled={!editable || value <= MIN_HOURS} onClick={() => changeHours(String(value - 1))}>▼</button>
                </div>
              </div>
              <button type="submit" disabled={!editable || !valid || value === policy.hours}
                className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:bg-slate-200 disabled:text-slate-600">
                {saving ? "Updating…" : "Update"}
              </button>
            </div>
            <p id="retention-range" className="text-xs text-slate-600">1 to 400 whole hours</p>
          </form>
        )}
        {policy && !policy.canUpdate && (
          <p className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-600">
            Only the retention administrator can update this setting.
          </p>
        )}
        {!policy && !error && <p role="status" className="text-sm text-slate-600">Loading retention…</p>}
        {error && <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        {status && <p role="status" className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{status}</p>}
      </div>
    </section>
  );
}
