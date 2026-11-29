import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet'
import { Hospital, Play, Radio, Clock, AlertTriangle, Activity, Shield } from 'lucide-react'
import { api } from '../utils/api'
import ElectricBorder from './ElectricBorder'

// ── Live UTC Clock ────────────────────────────────────────────────────────────
function UtcClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <span className="font-mono text-emerald-200 tabular-nums">
      {now.toUTCString().slice(17, 25)} UTC
    </span>
  )
}

// ── KPI strip card ────────────────────────────────────────────────────────────
function KpiCard({ icon: Icon, label, value, sub, color = 'cyan' }) {
  const colorMap = {
    cyan:   { icon: 'text-emerald-400',   val: 'text-emerald-200',   border: 'border-emerald-500/20' },
    red:    { icon: 'text-red-400',    val: 'text-red-200',    border: 'border-red-500/20' },
    amber:  { icon: 'text-amber-400',  val: 'text-amber-200',  border: 'border-amber-500/20' },
    emerald:{ icon: 'text-emerald-400',val: 'text-emerald-200',border: 'border-emerald-500/20' },
  }
  const c = colorMap[color] || colorMap.cyan
  return (
    <div className={`kpi-card flex items-center gap-4 px-5 py-4 border ${c.border}`}>
      <div className={`shrink-0 ${c.icon}`}>
        <Icon className="h-6 w-6" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400 mb-0.5">
          {label}
        </div>
        <div className={`text-2xl font-black leading-none tabular-nums ${c.val}`}>
          {value}
        </div>
        {sub && <div className="mt-0.5 text-[10px] text-zinc-500">{sub}</div>}
      </div>
    </div>
  )
}

export default function RiskMapReplay({ calls = [], activeResult, metrics }) {
  const [grid, setGrid] = useState({ cells: [], mtcs: [] })
  const [replayIdx, setReplayIdx] = useState(0)

  useEffect(() => {
    api.getRiskGrid().then(setGrid).catch(() => {})
  }, [])

  const replayCalls = calls.slice(0, 25)
  const selectedCall = replayCalls[replayIdx] || null

  const activeLat = selectedCall?.input?.lat ?? activeResult?.input_echo?.lat ?? null
  const activeLon = selectedCall?.input?.lon ?? activeResult?.input_echo?.lon ?? null

  const cellColor = (rate) => {
    if (rate >= 0.35) return '#ef4444'
    if (rate >= 0.25) return '#f59e0b'
    return '#10b981'
  }

  // Compute KPI values from calls + metrics
  const totalCalls = metrics?.total_calls ?? calls.length
  const highRiskCount = calls.filter((c) => c.verdict === 'High risk').length
  const precisionAtK = metrics?.precision_at_k != null
    ? `${(metrics.precision_at_k * 100).toFixed(1)}%`
    : '—'
  const fleetReadiness = '94%' // placeholder — wired from fleet prop if needed

  const verdictBadgeClass = (v) => {
    if (v === 'High risk') return 'call-badge call-badge-high'
    if (v === 'Elevated')  return 'call-badge call-badge-elevated'
    return 'call-badge call-badge-low'
  }

  return (
    <div className="space-y-4">
      {/* ── TOP KPI STRIP ──────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ElectricBorder color="#10b981" glowColor="#ef4444" speed={0.7} chaos={0.3} spread={0.4} strands={2} thickness={1.3} glow={0.6} intensity={0.8} arcs={1} flicker={0.35} borderRadius={14}>
          <KpiCard icon={Radio} label="Calls Logged" value={totalCalls} sub="this shift" color="cyan" />
        </ElectricBorder>
        <ElectricBorder color="#ef4444" glowColor="#dc2626" speed={1.1} chaos={0.55} spread={0.5} strands={3} thickness={1.5} glow={0.75} intensity={0.9} arcs={1} flicker={0.45} borderRadius={14}>
          <KpiCard icon={AlertTriangle} label="High-Risk Flags" value={highRiskCount} sub={`of ${totalCalls} assessed`} color="red" />
        </ElectricBorder>
        <ElectricBorder color="#f59e0b" glowColor="#d97706" speed={0.8} chaos={0.4} spread={0.45} strands={2} thickness={1.3} glow={0.65} intensity={0.82} arcs={1} flicker={0.38} borderRadius={14}>
          <KpiCard icon={Activity} label="Live Precision@K" value={precisionAtK} sub="LightGBM calibrated" color="amber" />
        </ElectricBorder>
        <ElectricBorder color="#10b981" glowColor="#059669" speed={0.65} chaos={0.3} spread={0.42} strands={2} thickness={1.2} glow={0.6} intensity={0.78} arcs={0} flicker={0.3} borderRadius={14}>
          <KpiCard icon={Shield} label="Fleet Readiness" value={fleetReadiness} sub="DCAs · HEMS · Fire" color="emerald" />
        </ElectricBorder>
      </div>

      {/* ── MAP PANEL ──────────────────────────────────── */}
      <ElectricBorder
        color="#10b981"
        glowColor="#0284c7"
        speed={0.5}
        chaos={0.25}
        spread={0.35}
        strands={2}
        thickness={1.2}
        glow={0.5}
        intensity={0.7}
        arcs={1}
        flicker={0.25}
        borderRadius={16}
      >
      <div className="glass-panel rounded-2xl overflow-hidden w-full">
        {/* Map header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-zinc-800/60">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
              UK STATS19 Spatial KSI Risk Grid & 22 Major Trauma Centres
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {grid.cells.length.toLocaleString()} historical 0.05° cells (min 15 collisions) · OSM Dark
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> &lt;25% KSI
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> 25–35% KSI
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> &gt;35% KSI
            </span>
            <span className="flex items-center gap-1.5">
              <Hospital className="h-3.5 w-3.5 text-emerald-400" /> UK MTC
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-zinc-400" />
              <UtcClock />
            </span>
          </div>
        </div>

        {/* Map */}
        <div className="h-[380px] w-full sm:h-[460px] lg:h-[520px]">
          <MapContainer
            center={[53.2, -1.8]}
            zoom={6}
            className="h-full w-full"
            scrollWheelZoom={true}
          >
            <TileLayer
              attribution="&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors"
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {grid.cells.map((c, idx) => (
              <CircleMarker
                key={idx}
                center={[c.lat, c.lon]}
                radius={Math.min(10, Math.max(3, Math.sqrt(c.count) * 0.45))}
                pathOptions={{
                  color: cellColor(c.ksi_rate),
                  fillColor: cellColor(c.ksi_rate),
                  fillOpacity: 0.5,
                  weight: 1,
                }}
              >
                <Popup>
                  <div className="text-xs text-zinc-900">
                    <div className="font-bold">STATS19 Grid Cell</div>
                    <div>Collisions: {c.count}</div>
                    <div>KSI Rate: {(c.ksi_rate * 100).toFixed(1)}%</div>
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {grid.mtcs.map((m) => (
              <CircleMarker
                key={m.name}
                center={[m.lat, m.lon]}
                radius={6}
                pathOptions={{
                  color: '#10b981',
                  fillColor: '#34d399',
                  fillOpacity: 0.9,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="text-xs text-zinc-900">
                    <div className="font-bold">{m.name}</div>
                    <div>{m.city} — Major Trauma Centre</div>
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {activeLat != null && activeLon != null && (
              <CircleMarker
                center={[activeLat, activeLon]}
                radius={12}
                pathOptions={{
                  color: '#ffffff',
                  fillColor: '#ef4444',
                  fillOpacity: 0.9,
                  weight: 2.5,
                }}
              >
                <Popup>
                  <div className="text-xs text-zinc-900">
                    <div className="font-bold">
                      {selectedCall ? `Call #${selectedCall.id}` : 'Active Call'}
                    </div>
                    <div>Verdict: {selectedCall?.verdict ?? activeResult?.verdict}</div>
                  </div>
                </Popup>
              </CircleMarker>
            )}
          </MapContainer>
        </div>
      </div>
      </ElectricBorder>

      {/* ── SHIFT REPLAY SCRUBBER ─────────────────────── */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-zinc-200">
            <Play className="h-4 w-4 text-emerald-400" />
            Shift Replay Scrubber
            <span className="text-xs font-normal text-zinc-400 normal-case tracking-normal">
              (Last {replayCalls.length} Logged Calls)
            </span>
          </div>
          {selectedCall && (
            <span className="font-mono text-xs text-emerald-300">
              Call #{selectedCall.id} · {selectedCall.verdict} ({(selectedCall.ml_score * 100).toFixed(1)}%)
            </span>
          )}
        </div>

        {replayCalls.length === 0 ? (
          <p className="text-sm text-zinc-400">
            No calls logged yet. Assess a call on the Dispatch Desk to replay it here.
          </p>
        ) : (
          <div className="space-y-4">
            {/* Scrubber slider */}
            <input
              type="range"
              min={0}
              max={Math.max(0, replayCalls.length - 1)}
              value={replayIdx}
              onChange={(e) => setReplayIdx(Number(e.target.value))}
              className="w-full accent-emerald-400 cursor-pointer"
            />

            {/* Call badge pills row */}
            <div className="flex flex-wrap gap-2">
              {replayCalls.map((call, idx) => (
                <button
                  key={call.id ?? idx}
                  type="button"
                  onClick={() => setReplayIdx(idx)}
                  className={`${verdictBadgeClass(call.verdict)} ${idx === replayIdx ? 'selected' : ''}`}
                >
                  #{call.id ?? idx + 1}
                  <span className="opacity-70">
                    {(call.ml_score * 100).toFixed(0)}%
                  </span>
                </button>
              ))}
            </div>

            {/* Selected call detail */}
            {selectedCall && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-sm">
                <div className="flex items-center gap-2.5">
                  <Radio className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="font-semibold text-zinc-100">
                    {selectedCall.input?.road_type ?? '—'} · {selectedCall.input?.speed_limit ?? '—'} mph · {selectedCall.input?.weather ?? '—'}
                  </span>
                </div>
                <div className="font-mono text-xs text-zinc-400">
                  {selectedCall.input?.postcode ||
                    (activeLat != null
                      ? `${activeLat.toFixed(3)}, ${activeLon.toFixed(3)}`
                      : 'No GPS')}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
