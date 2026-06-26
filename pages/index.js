import { useState, useEffect, useCallback } from 'react'
import Head from 'next/head'

// FMCSA Company Census — data.transportation.gov Socrata API
// VERIFIED field names from CSV header:
// LEGAL_NAME, DBA_NAME, PHONE, EMAIL_ADDRESS (sparse), ADD_DATE (integer YYYYMMDD),
// POWER_UNITS, TOTAL_DRIVERS, CARRIER_OPERATION, PHY_STREET, PHY_CITY, PHY_STATE,
// PHY_ZIP, DOT_NUMBER, STATUS_CODE
// Socrata lowercases all field names in the API

const ENDPOINT = 'https://data.transportation.gov/resource/az4n-8mr2.json'

const OP_TYPES = [
  { id: 'all', label: 'All operations' },
  { id: 'A', label: 'Interstate' },
  { id: 'B', label: 'Intrastate HM' },
  { id: 'C', label: 'Intrastate Non-HM' },
]

const FLEET_SIZES = [
  { value: 1,  label: 'Any size' },
  { value: 5,  label: '5+ units' },
  { value: 10, label: '10+ units' },
  { value: 25, label: '25+ units' },
  { value: 50, label: '50+ units' },
]

const DATE_RANGES = [
  { value: 7,   label: 'Last 7 days' },
  { value: 30,  label: 'Last 30 days' },
  { value: 90,  label: 'Last 90 days' },
  { value: 180, label: 'Last 180 days' },
  { value: 365, label: 'Last year' },
]

const US_STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY']

// ADD_DATE is stored as integer YYYYMMDD e.g. 20231020
function sinceInt(days) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return parseInt(`${y}${m}${day}`)
}

function parseDateInt(n) {
  if (!n) return null
  const s = String(n).padStart(8, '0')
  const y = s.slice(0, 4), mo = s.slice(4, 6), d = s.slice(6, 8)
  const dt = new Date(`${y}-${mo}-${d}`)
  return isNaN(dt) ? null : dt
}

function fmtDate(n) {
  const d = parseDateInt(n)
  if (!d) return '—'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function daysAgo(n) {
  const d = parseDateInt(n)
  if (!d) return null
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000))
}

// Carrier operation codes
function opLabel(code) {
  const map = { A: 'Interstate', B: 'Intrastate HM', C: 'Intrastate Non-HM',
    D: 'Intrastate Non-HM', E: 'Interstate', F: 'Interstate', G: 'Interstate' }
  return map[code] || code || '—'
}

const IcoSearch = () => (
  <svg className="sico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="6.5" cy="6.5" r="4.5"/><path d="m10.5 10.5 3 3"/>
  </svg>
)
const IcoRefresh = ({ s }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    style={{ animation: s ? 'spin .65s linear infinite' : 'none' }}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
    <path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
    <path d="M8 16H3v5"/>
  </svg>
)
const IcoDl = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
)
const IcoExt = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
    <polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
  </svg>
)

function DayBadge({ n }) {
  const ago = daysAgo(n)
  if (ago === null) return null
  if (ago <= 7)  return <span className="dp dp-new">{ago === 0 ? 'Today' : `${ago}d ago`}</span>
  if (ago <= 30) return <span className="dp dp-mid">{ago}d ago</span>
  return <span className="dp dp-old">{ago}d ago</span>
}

function OpPill({ code }) {
  const label = opLabel(code)
  const cls = code === 'A' ? 'op-inter' : (code === 'B' ? 'op-haz' : 'op-intra')
  return <span className={`op-pill ${cls}`}>{label}</span>
}

export default function Dashboard() {
  const [records, setRecords]   = useState([])
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState(null)
  const [search, setSearch]     = useState('')
  const [opFilter, setOpFilter] = useState('all')
  const [minFleet, setMinFleet] = useState(5)
  const [daysBack, setDaysBack] = useState(90)
  const [stateFilter, setState] = useState('')
  const [lastUp, setLastUp]     = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // Build WHERE using correct field names and integer date comparison
      const since = sinceInt(daysBack)
      const conds = [
        `add_date >= ${since}`,
        `power_units >= ${minFleet}`,
        `status_code = 'A'`,   // Active only
      ]
      if (opFilter !== 'all') conds.push(`carrier_operation = '${opFilter}'`)
      if (stateFilter) conds.push(`phy_state = '${stateFilter}'`)

      const params = new URLSearchParams({
        '$where': conds.join(' AND '),
        '$order': 'add_date DESC',
        '$limit': '500',
        '$select': 'dot_number,legal_name,dba_name,phone,email_address,add_date,power_units,total_drivers,carrier_operation,phy_street,phy_city,phy_state,phy_zip',
      })

      const res = await fetch(`${ENDPOINT}?${params}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20000),
      })
      if (!res.ok) {
        const txt = await res.text().catch(() => '')
        throw new Error(`HTTP ${res.status} — ${txt.slice(0, 120)}`)
      }
      const data = await res.json()
      setRecords(data)
      setLastUp(new Date())
    } catch (e) {
      setError(e.message)
      setRecords([])
    } finally {
      setLoading(false)
    }
  }, [daysBack, minFleet, opFilter, stateFilter])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const t = setInterval(load, 10 * 60 * 1000)
    return () => clearInterval(t)
  }, [load])

  const filtered = records.filter(r => {
    if (!search) return true
    const s = search.toLowerCase()
    return (
      (r.legal_name || '').toLowerCase().includes(s) ||
      (r.dba_name || '').toLowerCase().includes(s) ||
      (r.phone || '').includes(s) ||
      (r.email_address || '').toLowerCase().includes(s) ||
      (r.phy_city || '').toLowerCase().includes(s) ||
      (r.phy_state || '').toLowerCase().includes(s)
    )
  })

  const withPhone = filtered.filter(r => r.phone && r.phone.replace(/\D/g,'').length >= 7).length
  const withEmail = filtered.filter(r => r.email_address).length
  const thisWeek  = filtered.filter(r => { const a = daysAgo(r.add_date); return a !== null && a <= 7 }).length
  const avgFleet  = filtered.length
    ? Math.round(filtered.reduce((a,r) => a + (parseInt(r.power_units)||0), 0) / filtered.length)
    : 0

  function exportCSV() {
    const h = ['Added','Company','DBA','Phone','Email','Fleet','Drivers','Operation','City','State','ZIP','DOT#']
    const rows = filtered.map(r => [
      fmtDate(r.add_date), r.legal_name, r.dba_name, r.phone, r.email_address,
      r.power_units, r.total_drivers, opLabel(r.carrier_operation),
      r.phy_city, r.phy_state, r.phy_zip, r.dot_number
    ].map(v => `"${String(v||'').replace(/"/g,'""')}"`).join(','))
    const blob = new Blob([[h.join(','), ...rows].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `omen-fmcsa-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
  }

  return (
    <>
      <Head>
        <title>Omen — FMCSA Fleet Leads</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <main className="app">
        <div className="hdr">
          <div className="hdr-top">
            <div>
              <h1>FMCSA fleet leads <em>— Omen</em></h1>
              <p className="hdr-sub">
                New DOT registrations · 4.4M carriers · phone + email · auto-refreshes every 10 min
                {lastUp && ` · Updated ${lastUp.toLocaleTimeString()}`}
              </p>
            </div>
            <span className="live"><span className="ldot"/>Live</span>
          </div>

          <div className="frow" style={{ marginBottom: '0.6rem' }}>
            <span className="flbl">Operation:</span>
            {OP_TYPES.map(o => (
              <button key={o.id} className={`fpill ${opFilter===o.id?'on':''}`}
                onClick={() => setOpFilter(o.id)}>{o.label}</button>
            ))}
          </div>

          <div className="frow">
            <span className="flbl">Min fleet:</span>
            {FLEET_SIZES.map(f => (
              <button key={f.value} className={`fpill ${minFleet===f.value?'on':''}`}
                onClick={() => setMinFleet(f.value)}>{f.label}</button>
            ))}
          </div>
        </div>

        <div className="stats">
          <div className="stat"><div className="sl">Total leads</div><div className="sv">{loading?'—':filtered.length}</div></div>
          <div className="stat"><div className="sl">New this week</div><div className="sv">{loading?'—':thisWeek}</div></div>
          <div className="stat"><div className="sl">With phone</div><div className="sv">{loading?'—':withPhone}</div></div>
          <div className="stat"><div className="sl">With email</div><div className="sv">{loading?'—':withEmail}</div></div>
          <div className="stat"><div className="sl">Avg fleet</div><div className="sv">{loading?'—':avgFleet}</div></div>
        </div>

        <div className="ctrl">
          <div className="srch">
            <IcoSearch/>
            <input type="text" placeholder="Search company, city, phone..."
              value={search} onChange={e => setSearch(e.target.value)}/>
          </div>
          <select className="sel" value={stateFilter} onChange={e => setState(e.target.value)}>
            <option value="">All states</option>
            {US_STATES.map(s => <option key={s}>{s}</option>)}
          </select>
          <select className="sel" value={daysBack} onChange={e => setDaysBack(Number(e.target.value))}>
            {DATE_RANGES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
          <button className="btn btn-p" onClick={load} disabled={loading}>
            <IcoRefresh s={loading}/>{loading?'Loading...':'Refresh'}
          </button>
          <button className="btn" onClick={exportCSV} disabled={loading||!filtered.length}>
            <IcoDl/> Export CSV
          </button>
        </div>

        {error && <div className="errs"><div className="err">⚠ {error}</div></div>}

        <div className="tw">
          <table>
            <thead>
              <tr>
                <th style={{width:'22%'}}>Company</th>
                <th style={{width:'18%'}}>Contact</th>
                <th style={{width:'15%'}} className="hm">Location</th>
                <th style={{width:'8%'}}>Fleet</th>
                <th style={{width:'14%'}}>Operation</th>
                <th style={{width:'11%'}}>Registered</th>
                <th style={{width:'12%'}}>Find</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr className="srow"><td colSpan={7}><span className="sp"/>Loading FMCSA registrations…</td></tr>
              ) : filtered.length === 0 ? (
                <tr className="srow"><td colSpan={7}>No results. Try expanding the date range or lowering minimum fleet size.</td></tr>
              ) : filtered.map((r, i) => {
                const phone = r.phone || ''
                const hasPhone = phone.replace(/\D/g,'').length >= 7
                const addr = [r.phy_city, r.phy_state, r.phy_zip].filter(Boolean).join(', ')
                return (
                  <tr key={r.dot_number || i}>
                    <td>
                      <div className="co-name">{r.legal_name || '—'}</div>
                      {r.dba_name && r.dba_name !== r.legal_name &&
                        <div className="co-addr">DBA: {r.dba_name}</div>}
                      {r.dot_number && <div className="co-dot">DOT #{r.dot_number}</div>}
                    </td>
                    <td>
                      <div className="cc">
                        {hasPhone
                          ? <a href={`tel:${phone}`} className="cph">{phone}</a>
                          : <span className="cno">No phone on file</span>}
                        {r.email_address
                          ? <a href={`mailto:${r.email_address}`} className="cem">{r.email_address}</a>
                          : <span className="cno">No email on file</span>}
                      </div>
                    </td>
                    <td className="hm">
                      <div className="co-addr">{addr || '—'}</div>
                    </td>
                    <td>
                      <div className="fleet-val">{r.power_units || '—'}</div>
                      <div className="fleet-sub">{r.total_drivers || 0} drivers</div>
                    </td>
                    <td><OpPill code={r.carrier_operation}/></td>
                    <td>
                      <div className="date-val">{fmtDate(r.add_date)}</div>
                      <DayBadge n={r.add_date}/>
                    </td>
                    <td>
                      <div style={{display:'flex',flexDirection:'column',gap:4}}>
                        <a href={`https://safer.fmcsa.dot.gov/query.asp?searchtype=ANY&query_type=queryCarrierSnapshot&query_param=USDOT&query_string=${r.dot_number}`}
                          target="_blank" rel="noopener noreferrer" className="btn" style={{fontSize:11,padding:'3px 8px'}}>
                          <IcoExt/> FMCSA
                        </a>
                        <a href={`https://www.google.com/search?q=${encodeURIComponent((r.legal_name||'')+' '+(r.phy_city||'')+' '+(r.phy_state||''))}`}
                          target="_blank" rel="noopener noreferrer" className="btn" style={{fontSize:11,padding:'3px 8px'}}>
                          <IcoExt/> Google
                        </a>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="ftr">
          <span className="fct">
            {!loading && `${filtered.length} carriers · ${withPhone} with phone · ${withEmail} with email · avg ${avgFleet} units`}
          </span>
          <button className="btn" onClick={exportCSV} disabled={loading||!filtered.length}>
            <IcoDl/> Export CSV
          </button>
        </div>
      </main>
    </>
  )
}
