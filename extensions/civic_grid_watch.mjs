import { Type } from "@sinclair/typebox";

const BASE = "https://an-lin-civic-grid-watch.moonlightlabs.workers.dev";

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  const text = await res.text();
  try {
    return { status: res.status, data: JSON.parse(text) };
  } catch {
    return { status: res.status, data: text };
  }
}

export default function (pi) {
  pi.registerTool({
    name: "civic_telemetry",
    label: "CivicGrid Telemetry",
    description:
      "Fetch live verifiable civic telemetry (UK National Grid carbon intensity, US NWS weather alerts, USGS M2.5+ earthquakes, Open-Meteo AQI) with SHA-256 provenance.",
    parameters: Type.Object({
      area: Type.Optional(Type.String({ description: "Optional 2-letter US state code for NWS alerts (e.g. CA, TX, NY)" })),
    }),
    async execute(_toolCallId, params) {
      const qs = params.area ? `?area=${encodeURIComponent(params.area)}` : "";
      const result = await fetchJson(`${BASE}/api/telemetry${qs}`);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        details: result,
      };
    },
  });

  pi.registerTool({
    name: "civic_weather_alerts",
    label: "CivicGrid NWS Alerts",
    description: "Fetch live US National Weather Service active alerts by state/area with SHA-256 provenance.",
    parameters: Type.Object({
      area: Type.Optional(Type.String({ description: "2-letter US state code (e.g. CA, FL, NY)" })),
      limit: Type.Optional(Type.Number({ description: "Max alerts to return (1..25)" })),
    }),
    async execute(_toolCallId, params) {
      const q = new URLSearchParams();
      if (params.area) q.set("area", params.area);
      if (params.limit) q.set("limit", String(params.limit));
      const qs = q.toString() ? `?${q.toString()}` : "";
      const result = await fetchJson(`${BASE}/api/weather${qs}`);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        details: result,
      };
    },
  });
}
