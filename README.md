# Omen — FMCSA Fleet Leads Dashboard

Live feed of new DOT fleet registrations from the FMCSA Company Census File.
Sorted by newest first. Includes phone, email, fleet size, and operation type.
Auto-refreshes every 10 minutes.

## Deploy to Vercel

```bash
unzip fmcsa-leads.zip
cd fmcsa-leads
vercel
```

Or: GitHub → vercel.com → New Project → Import → Deploy (no config needed)

## Run locally

```bash
npm install
npm run dev
# http://localhost:3000
```

## Data source

FMCSA Company Census File — `data.transportation.gov/resource/az4n-8mr2.json`
- 4.4 million registered US carriers
- Updated daily
- Free, no API key required
- Fields: company name, phone, email, fleet size (power units), drivers, operation type, address, DOT number, registration date

## Filters for Omen

**Operation type:**
- Interstate — companies hauling freight across state lines, large fleets
- Intrastate Hazmat — chemical, oil & gas, industrial operations

**Fleet size:**
- 5+ units — eliminates solo owner-operators
- 10+ units — solid fleet, worth a call
- 25+ units — large fleet, high value prospect

**Date range:**
- Last 30 days = freshest leads, just registered
- Last 90 days = broader pool, still relatively new

## Call opener

"Hi, I saw your company recently registered with the DOT — we work with fleet operators to prevent hydraulic equipment breakdowns through fluid testing. Do you have any equipment with hydraulic systems in your fleet?"
