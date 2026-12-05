// Calls the simulator service on behalf of a user (authenticated with the shared service token).
const simulatorUrl = process.env.SIMULATOR_URL || "http://simulator:4000";
const serviceToken = process.env.SIMULATOR_SERVICE_TOKEN || "local-simulator-service-token";

export async function simulatorRequest(path, { method = "GET", ownerId, sessionId } = {}) {
  const url = new URL(path, simulatorUrl);
  url.searchParams.set("ownerid", String(ownerId));
  url.searchParams.set("sessionid", String(sessionId));
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "x-simulator-token": serviceToken },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Simulator request failed (${response.status})`);
  return response.status === 204 ? null : response.json();
}
