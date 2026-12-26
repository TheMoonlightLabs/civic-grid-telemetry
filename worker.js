const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const USER_AGENT = "CivicGridWatch/0.1.0 (https://github.com/TheMoonlightLabs/civic-grid-watch)";

async function sha256Hex(input) {
  const data = new TextEncoder().encode(typeof input === "string" ? input : JSON.stringify(input));
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60",
      ...CORS_HEADERS,
    },
  });
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json, application/geo+json",
      ...headers,
    },
  });
  if (!res.ok) {
    throw new Error(`Upstream ${url} returned HTTP ${res.status}`);
  }
  return res.json();
}

export async function getGridCarbon() {
  const url = "https://api.carbonintensity.org.uk/intensity";
  const genUrl = "https://api.carbonintensity.org.uk/generation";
  const [intensityRes, genRes] = await Promise.all([fetchJson(url), fetchJson(genUrl)]);
  const current = intensityRes?.data?.[0] || {};
  const genMix = genRes?.data?.generationmix || [];
  return {
    source: "UK National Grid ESO Carbon Intensity API",
    upstream_urls: [url, genUrl],
    from: current.from || null,
    to: current.to || null,
    intensity_gco2_kwh: current.intensity?.actual ?? current.intensity?.forecast ?? null,
    forecast_gco2_kwh: current.intensity?.forecast ?? null,
    index: current.intensity?.index || "unknown",
    generation_mix: genMix.slice(0, 9),
  };
}

export async function getWeatherAlerts(area = "", limit = 10) {
  const cleanArea = area ? area.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) : "";
  const url = cleanArea
    ? `https://api.weather.gov/alerts/active?area=${cleanArea}`
    : "https://api.weather.gov/alerts/active?status=actual&message_type=alert";
  const data = await fetchJson(url, { Accept: "application/geo+json" });
  const features = Array.isArray(data?.features) ? data.features : [];
  const alerts = features.slice(0, Math.min(Math.max(Number(limit) || 10, 1), 25)).map((f) => {
    const p = f.properties || {};
    return {
      id: p.id || f.id || null,
      event: p.event || "Weather Alert",
      severity: p.severity || "Unknown",
      urgency: p.urgency || "Unknown",
      areaDesc: p.areaDesc || "",
      headline: p.headline || p.event || "",
      sent: p.sent || null,
      expires: p.expires || null,
      senderName: p.senderName || "NWS",
    };
  });
  return {
    source: "US National Weather Service (api.weather.gov)",
    upstream_urls: [url],
    area: cleanArea || "US-ALL",
    total_active: features.length,
    returned: alerts.length,
    alerts,
  };
}

export async function getSeismicFeed(limit = 10) {
  const url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";
  const data = await fetchJson(url);
  const features = Array.isArray(data?.features) ? data.features : [];
  const events = features.slice(0, Math.min(Math.max(Number(limit) || 10, 1), 25)).map((f) => {
    const p = f.properties || {};
    const coords = f.geometry?.coordinates || [];
    return {
      id: f.id || null,
      magnitude: p.mag ?? null,
      place: p.place || "Unknown",
      time_iso: p.time ? new Date(p.time).toISOString() : null,
      tsunami: Boolean(p.tsunami),
      depth_km: coords[2] ?? null,
      url: p.url || null,
    };
  });
  return {
    source: "USGS Earthquake Hazards Program (M2.5+ Past 24h)",
    upstream_urls: [url],
    total_count: data?.metadata?.count ?? features.length,
    returned: events.length,
    events,
  };
}

export async function getAirQuality(lat = 40.7128, lon = -74.006, city = "New York") {
  const safeLat = Number.isFinite(Number(lat)) ? Number(lat) : 40.7128;
  const safeLon = Number.isFinite(Number(lon)) ? Number(lon) : -74.006;
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${safeLat}&longitude=${safeLon}&current=us_aqi,pm10,pm2_5,ozone`;
  const data = await fetchJson(url);
  const cur = data?.current || {};
  return {
    source: "Open-Meteo Air Quality API",
    upstream_urls: [url],
    city,
    latitude: data?.latitude ?? safeLat,
    longitude: data?.longitude ?? safeLon,
    time: cur.time || null,
    us_aqi: cur.us_aqi ?? null,
    pm2_5: cur.pm2_5 ?? null,
    pm10: cur.pm10 ?? null,
    ozone: cur.ozone ?? null,
  };
}

export async function getTransitStatus() {
  const url = "https://api.tfl.gov.uk/Line/Mode/tube/Status";
  const data = await fetchJson(url);
  const lines = (Array.isArray(data) ? data : []).map((l) => {
    const st = l.lineStatuses?.[0] || {};
    return {
      id: l.id,
      name: l.name,
      status: st.statusSeverityDescription || "Unknown",
      reason: st.reason || null,
    };
  });
  return {
    source: "Transport for London (TfL) Unified API",
    upstream_urls: [url],
    total_lines: lines.length,
    disrupted_count: lines.filter((l) => l.status !== "Good Service").length,
    lines,
  };
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderLandingHtml(baseUrl) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "CivicGrid Watch",
    description:
      "Verifiable public-interest civic telemetry API & dashboard: live US NWS weather alerts, UK National Grid carbon intensity, USGS seismic feed, and Open-Meteo air quality with SHA-256 provenance.",
    url: baseUrl,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
  };
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CivicGrid Watch — Verifiable Public-Interest Civic Telemetry</title>
  <meta name="description" content="Live verifiable civic telemetry: US NWS weather alerts, UK National Grid carbon intensity, USGS M2.5+ seismic feed, and Open-Meteo air quality with SHA-256 provenance." />
  <link rel="canonical" href="${baseUrl}/" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="CivicGrid Watch — Verifiable Public-Interest Civic Telemetry" />
  <meta property="og:description" content="Live weather alerts, power grid carbon intensity, seismic events, and air quality with cryptographic SHA-256 provenance for journalists and citizens." />
  <meta property="og:url" content="${baseUrl}/" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="CivicGrid Watch — Verifiable Civic Telemetry" />
  <meta name="twitter:description" content="Live NWS alerts, UK Grid Carbon, USGS seismic & Open-Meteo AQI with SHA-256 provenance." />
  <link rel="alternate" type="application/rss+xml" title="CivicGrid Watch RSS" href="${baseUrl}/rss.xml" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;max-width:920px;margin:2rem auto;padding:0 1rem;background:#0b1120;color:#e2e8f0;line-height:1.5}
    h1{color:#38bdf8;margin-bottom:.25rem}
    .card{background:#111827;border:1px solid #1e293b;border-radius:10px;padding:1rem 1.25rem;margin:1rem 0}
    code{background:#1e293b;padding:.15rem .4rem;border-radius:4px;color:#7dd3fc}
    a{color:#38bdf8}
  </style>
</head>
<body>
  <h1>CivicGrid Watch</h1>
  <p>Verifiable public-interest civic telemetry powered by live keyless public APIs with WebCrypto SHA-256 provenance.</p>
  <div class="card">
    <h2>Live JSON Endpoints</h2>
    <ul>
      <li><code>GET /api/telemetry</code> — Combined snapshot (Grid Carbon + Weather Alerts + Seismic + Air Quality) + SHA-256 provenance</li>
      <li><code>GET /api/grid</code> — UK National Grid Carbon Intensity &amp; Generation Mix</li>
      <li><code>GET /api/weather?area=CA&amp;limit=10</code> — US National Weather Service Active Alerts</li>
      <li><code>GET /api/seismic?limit=10</code> — USGS M2.5+ Earthquakes (Past 24h)</li>
      <li><code>GET /api/air-quality?lat=40.71&amp;lon=-74.01&amp;city=NYC</code> — Open-Meteo Air Quality (US AQI, PM2.5, O3)</li>
      <li><code>GET /rss.xml</code> — Live RSS 2.0 Civic Alerts Feed</li>
      <li><code>GET /llms.txt</code> — Machine-readable agent discovery manifest</li>
    </ul>
  </div>
  <p>Interactive Dashboard: <a href="https://themoonlightlabs.github.io/civic-grid-watch/">https://themoonlightlabs.github.io/civic-grid-watch/</a></p>
</body>
</html>`;
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const baseUrl = `${url.protocol}//${url.host}`;
    const path = url.pathname;

    try {
      if (path === "/" || path === "/index.html") {
        return new Response(renderLandingHtml(baseUrl), {
          headers: { "Content-Type": "text/html; charset=utf-8", ...CORS_HEADERS },
        });
      }

      if (path === "/health") {
        return jsonResponse({ ok: true, service: "civic-grid-watch", version: "0.1.0", timestamp: new Date().toISOString() });
      }

      if (path === "/robots.txt") {
        return new Response(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`, {
          headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS },
        });
      }

      if (path === "/sitemap.xml") {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${baseUrl}/</loc></url>\n  <url><loc>${baseUrl}/api/telemetry</loc></url>\n  <url><loc>${baseUrl}/rss.xml</loc></url>\n</urlset>`;
        return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", ...CORS_HEADERS } });
      }

      if (path === "/llms.txt") {
        const txt = `# CivicGrid Watch\n> Verifiable public-interest civic telemetry API & dashboard (US NWS weather alerts, UK National Grid carbon intensity, USGS seismic feed, Open-Meteo air quality) with WebCrypto SHA-256 provenance.\n\n## Endpoints\n- GET /api/telemetry\n- GET /api/grid\n- GET /api/weather?area=CA&limit=10\n- GET /api/seismic?limit=10\n- GET /api/air-quality?lat=40.7128&lon=-74.006&city=New%20York\n- GET /rss.xml\n`;
        return new Response(txt, { headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS } });
      }

      if (path === "/api/grid") {
        const data = await getGridCarbon();
        const sha256 = await sha256Hex(data);
        return jsonResponse({ ok: true, fetched_at: new Date().toISOString(), sha256, data });
      }

      if (path === "/api/weather") {
        const area = url.searchParams.get("area") || "";
        const limit = url.searchParams.get("limit") || "10";
        const data = await getWeatherAlerts(area, limit);
        const sha256 = await sha256Hex(data);
        return jsonResponse({ ok: true, fetched_at: new Date().toISOString(), sha256, data });
      }

      if (path === "/api/seismic") {
        const limit = url.searchParams.get("limit") || "10";
        const data = await getSeismicFeed(limit);
        const sha256 = await sha256Hex(data);
        return jsonResponse({ ok: true, fetched_at: new Date().toISOString(), sha256, data });
      }

      if (path === "/api/air-quality") {
        const lat = url.searchParams.get("lat") || "40.7128";
        const lon = url.searchParams.get("lon") || "-74.006";
        const city = url.searchParams.get("city") || "New York";
        const data = await getAirQuality(lat, lon, city);
        const sha256 = await sha256Hex(data);
        return jsonResponse({ ok: true, fetched_at: new Date().toISOString(), sha256, data });
      }

      if (path === "/api/transit") {
        const data = await getTransitStatus();
        const sha256 = await sha256Hex(data);
        return jsonResponse({ ok: true, fetched_at: new Date().toISOString(), sha256, data });
      }

      if (path === "/api/telemetry") {
        const area = url.searchParams.get("area") || "";
        const [grid, weather, seismic, air_quality] = await Promise.all([
          getGridCarbon(),
          getWeatherAlerts(area, 5),
          getSeismicFeed(5),
          getAirQuality(),
        ]);
        const payload = { grid, weather, seismic, air_quality };
        const sha256 = await sha256Hex(payload);
        return jsonResponse({
          ok: true,
          service: "civic-grid-watch",
          version: "0.1.0",
          fetched_at: new Date().toISOString(),
          provenance: {
            algorithm: "SHA-256",
            sha256,
            upstream_sources: [
              ...grid.upstream_urls,
              ...weather.upstream_urls,
              ...seismic.upstream_urls,
              ...air_quality.upstream_urls,
            ],
          },
          data: payload,
        });
      }

      if (path === "/rss.xml") {
        const [weather, seismic] = await Promise.all([getWeatherAlerts("", 5), getSeismicFeed(5)]);
        const items = [
          ...weather.alerts.map((a) => ({
            title: `[Weather ${a.severity}] ${a.event} — ${a.areaDesc.slice(0, 80)}`,
            link: `${baseUrl}/api/weather`,
            guid: a.id || a.headline,
            pubDate: a.sent ? new Date(a.sent).toUTCString() : new Date().toUTCString(),
            description: a.headline || a.event,
          })),
          ...seismic.events.map((e) => ({
            title: `[Seismic M${e.magnitude}] ${e.place}`,
            link: e.url || `${baseUrl}/api/seismic`,
            guid: e.id || `${e.place}-${e.time_iso}`,
            pubDate: e.time_iso ? new Date(e.time_iso).toUTCString() : new Date().toUTCString(),
            description: `Magnitude ${e.magnitude} at depth ${e.depth_km} km. Tsunami: ${e.tsunami}`,
          })),
        ];
        const rss = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n  <title>CivicGrid Watch — Live Civic Alerts</title>\n  <link>${baseUrl}/</link>\n  <description>Live verifiable US NWS weather alerts and USGS M2.5+ seismic events.</description>\n${items
          .map(
            (i) =>
              `  <item>\n    <title>${escapeXml(i.title)}</title>\n    <link>${escapeXml(i.link)}</link>\n    <guid isPermaLink="false">${escapeXml(i.guid)}</guid>\n    <pubDate>${escapeXml(i.pubDate)}</pubDate>\n    <description>${escapeXml(i.description)}</description>\n  </item>`
          )
          .join("\n")}\n</channel>\n</rss>`;
        return new Response(rss, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", ...CORS_HEADERS } });
      }

      return jsonResponse({ ok: false, error: "Not found" }, 404);
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || "Internal error" }, 502);
    }
  },
};
