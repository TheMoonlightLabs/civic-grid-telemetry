# CivicGrid Watch

Verifiable public-interest civic telemetry API & zero-signup dashboard powered by live keyless public APIs with WebCrypto SHA-256 provenance.

## Live Data Sources
- **UK National Grid ESO Carbon Intensity (`api.carbonintensity.org.uk`)** — live grid carbon intensity (gCO2/kWh) & generation mix
- **US National Weather Service (`api.weather.gov`)** — active severe weather alerts by state/area
- **USGS Earthquake Hazards (`earthquake.usgs.gov`)** — M2.5+ seismic events (past 24h)
- **Open-Meteo Air Quality (`air-quality-api.open-meteo.com`)** — live US AQI, PM2.5, PM10, Ozone

## Endpoints
- `GET /api/telemetry` — combined snapshot + SHA-256 provenance bundle
- `GET /api/grid` — UK Grid Carbon Intensity & generation mix
- `GET /api/weather?area=CA&limit=10` — US NWS active weather alerts
- `GET /api/seismic?limit=10` — USGS M2.5+ earthquakes
- `GET /api/air-quality?lat=40.7128&lon=-74.006&city=New%20York` — Open-Meteo AQI
- `GET /rss.xml` — Live RSS 2.0 civic alerts feed
- `GET /llms.txt` — Agent discovery manifest
- `GET /health` — Health check
