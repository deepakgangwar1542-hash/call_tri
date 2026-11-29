import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Copy, Download } from 'lucide-react'
import { api } from '../utils/api'
import LaserFlow from './LaserFlow'

export default function ShiftCapacity({ calls = [], metrics, fleet, onRefresh }) {
  const [summary, setSummary] = useState(null)
  const [copied, setCopied] = useState(false)
  const recorderCardRef = useRef(null)

  const loadSummary = () => {
    api.getShiftSummary().then(setSummary).catch(() => {})
  }

  useEffect(() => {
    loadSummary()
  }, [calls.length])

  const handleOutcome = async (callId, outcome) => {
    await api.recordOutcome(callId, outcome)
    onRefresh?.()
    loadSummary()
  }

  const m = metrics || summary?.metrics || {
    total_calls: calls.length,
    high_risk_count: 0,
    elevated_count: 0,
    outcomes_recorded: 0,
    outcomes_pending: 0,
    precision_at_k: null,
  }

  const brief = summary?.handover_brief || 'Loading shift handover brief...'

  const copyBrief = () => {
    navigator.clipboard.writeText(brief)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const downloadBrief = () => {
    const blob = new Blob([brief], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'shift_handover_brief.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  const totalFleetUnits = fleet.dcas + fleet.hems + fleet.fire

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Calls Logged</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zinc-100">{m.total_calls}</div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">High-Risk Flags</div>
          <div className="mt-1 font-mono text-2xl font-bold text-red-400">{m.high_risk_count}</div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Live Precision@K</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
            {m.precision_at_k != null ? `${(m.precision_at_k * 100).toFixed(1)}%` : 'Pending'}
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Outcomes Pending</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-300">{m.outcomes_pending}</div>
        </div>
      </div>

      {/* Fleet Capacity Bar */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold uppercase tracking-wider text-zinc-300">
            Active Fleet Readiness
          </span>
          <span className="font-mono text-emerald-300">
            DCAs: {fleet.dcas} · HEMS: {fleet.hems} · Fire: {fleet.fire} ({totalFleetUnits} total units)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className={`h-full rounded-full transition-all ${
              fleet.dcas === 0 ? 'bg-red-500' : fleet.dcas <= 2 ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
            style={{ width: `${Math.min(100, (totalFleetUnits / 21) * 100)}%` }}
          />
        </div>
      </div>

      {/* LaserFlow Stage -> Outcome Recorder */}
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800/70 bg-[#070a10]/80 px-4 pb-5 pt-28 sm:px-6">
        {/* LaserFlow background/border overlay */}
        <div className="pointer-events-none absolute inset-0 z-20">
          <LaserFlow
            surfaceRef={recorderCardRef}
            beamPosition={0.62}
            color="#10b981"
            intensity={1.7}
            beamWidth={1.4}
            flare={1.5}
            spread={1.6}
            spill={1.0}
            fog={0.22}
            dust={1.5}
            streaks={1.5}
            dots={0.9}
            pulse={1.4}
            speed={1.35}
            seed={3}
            mouseInteraction={true}
          />
        </div>

        {/* Floating stage label in the laser headroom */}
        <div className="pointer-events-none absolute left-5 top-5 z-10 sm:left-6">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-widest text-emerald-300/90">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Live Outcome Telemetry · Precision@K Calibration
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Record confirmed hospital outcomes to update live shift precision
          </p>
        </div>

        {/* Target surface card */}
        <div
          ref={recorderCardRef}
          className="relative z-10 rounded-2xl border border-emerald-500/25 bg-[#0c0d10]/95 p-5 shadow-2xl"
        >
          <h3 className="mb-3.5 text-sm font-bold uppercase tracking-wider text-zinc-200">
            Outcome Recorder (Updates Live Precision@K)
          </h3>
          {calls.length === 0 ? (
            <p className="text-sm text-zinc-400">No calls logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-[11px] uppercase text-zinc-400">
                    <th className="py-2.5 pr-3">ID</th>
                    <th className="py-2.5 pr-3">Scenario</th>
                    <th className="py-2.5 pr-3">Verdict</th>
                    <th className="py-2.5 pr-3">Score</th>
                    <th className="py-2.5 pr-3">Outcome</th>
                    <th className="py-2.5">Record Actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {calls.slice(0, 20).map((c) => (
                    <tr key={c.id} className="hover:bg-zinc-900/60">
                      <td className="py-2.5 pr-3 font-mono text-zinc-300">#{c.id}</td>
                      <td className="py-2.5 pr-3 text-zinc-200">
                        {c.input?.road_type ?? '—'} · {c.input?.speed_limit ?? '—'} mph
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            c.verdict === 'High risk'
                              ? 'bg-red-500/20 text-red-300'
                              : c.verdict === 'Elevated'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {c.verdict}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-zinc-300">
                        {(c.ml_score * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-zinc-300">
                        {c.actual_outcome || 'Pending'}
                      </td>
                      <td className="py-2.5 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOutcome(c.id, 'serious_fatal')}
                          className="rounded border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/30 cursor-pointer"
                        >
                          Serious/Fatal
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOutcome(c.id, 'slight')}
                          className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                        >
                          Slight
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Shift Handover Brief */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Auto-Generated Shift Handover Brief
          </h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyBrief}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-emerald-400 cursor-pointer"
            >
              {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={downloadBrief}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-emerald-400 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download .txt
            </button>
          </div>
        </div>
        <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
          {brief}
        </pre>
      </div>
    </div>
  )
}
