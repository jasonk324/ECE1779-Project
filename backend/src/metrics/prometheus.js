export function writePrometheusMetrics(res, samples) {
  const cpu = process.cpuUsage();
  const metrics = [
    ["process_cpu_seconds_total", "counter", (cpu.user + cpu.system) / 1e6],
    ["process_resident_memory_bytes", "gauge", process.memoryUsage().rss],
    ...samples,
  ];
  const body = metrics.map(([name, type, value]) => `# TYPE ${name} ${type}\n${name} ${value}\n`).join("");
  res.writeHead(200, { "Content-Type": "text/plain; version=0.0.4; charset=utf-8" });
  res.end(body);
}
