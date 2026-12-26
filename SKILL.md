---
name: civic-grid-watch
description: Query live verifiable civic telemetry (US NWS weather alerts, UK National Grid carbon intensity, USGS seismic events, Open-Meteo air quality) with SHA-256 provenance.
---

# CivicGrid Watch Skill

Use `curl` to fetch live, verifiable civic telemetry with WebCrypto SHA-256 provenance:

```bash
# Combined civic telemetry snapshot
curl -sS https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/api/telemetry | jq .

# US NWS active weather alerts for California
curl -sS "https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/api/weather?area=CA&limit=5" | jq .

# UK National Grid carbon intensity & generation mix
curl -sS https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/api/grid | jq .

# USGS M2.5+ earthquakes (past 24h)
curl -sS "https://an-lin-civic-grid-watch.moonlightlabs.workers.dev/api/seismic?limit=5" | jq .
```
