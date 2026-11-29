import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Ambulance,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileDown,
  Flame,
  Hospital,
  Mic,
  MicOff,
  Plane,
  RotateCcw,
  ShieldAlert,
  Siren,
  Upload,
  Zap,
} from 'lucide-react'
import { api } from '../utils/api'
import ElectricBorder from './ElectricBorder'
import Strands from './Strands'
import VoicePill from './VoicePill'

const SIMULATOR_PRESETS = [
  {
    id: 'rural_headon',
    title: 'Rural 60 mph Head-On',
    badge: 'CRITICAL',
    desc: 'Unlit country A-road, heavy rain + high winds, entrapment reported.',
    payload: {
      road_type: 'Single carriageway',
      speed_limit: 60,
      weather: 'Raining, high winds',
      light_condition: 'Darkness - no lighting',
      junction_detail: 'Not at junction / roundabout / slip road',
      urban_or_rural_area: '2',
      first_road_class: '3',
      road_surface_conditions: '2',
      ev_involved: false,
      entrapment: true,
      vru_involved: false,
      heavy_or_hazmat: false,
      postcode: 'YO1 1AA',
      lat: 53.9591,
      lon: -1.0815,
    },
  },
  {
    id: 'urban_roundabout',
    title: 'Urban 20 mph Roundabout',
    badge: 'LOW',
    desc: 'Low-speed city roundabout bump, fine daylight, no hazards.',
    payload: {
      road_type: 'Roundabout',
      speed_limit: 20,
      weather: 'Fine, no high winds',
      light_condition: 'Daylight',
      junction_detail: 'Not at junction / roundabout / slip road',
      urban_or_rural_area: '1',
      road_surface_conditions: '1',
      ev_involved: false,
      entrapment: false,
      vru_involved: false,
      heavy_or_hazmat: false,
      postcode: 'SW1A 1AA',
      lat: 51.501,
      lon: -0.1416,
      hour: 12,
    },
  },
  {
    id: 'motorway_ev_fog',
    title: 'Motorway 70 mph EV + HGV Fog',
    badge: 'CRITICAL',
    desc: 'Dense fog on M62/M1, EV battery smoke + lorry pile-up.',
    payload: {
      road_type: 'Dual carriageway',
      speed_limit: 70,
      weather: 'Fog or mist',
      light_condition: 'Darkness - lights unlit',
      junction_detail: 'Not at junction / roundabout / slip road',
      urban_or_rural_area: '2',
      first_road_class: '1',
      road_surface_conditions: '2',
      ev_involved: true,
      entrapment: true,
      vru_involved: false,
      heavy_or_hazmat: true,
      postcode: 'M1 1AE',
      lat: 53.4794,
      lon: -2.2352,
    },
  },
  {
    id: 'suburban_icy_pedestrian',
    title: 'Suburban 40 mph Icy Pedestrian',
    badge: 'HIGH',
    desc: 'Pedestrian struck at T-junction on frost/ice at dusk.',
    payload: {
      road_type: 'Single carriageway',
      speed_limit: 40,
      weather: 'Fine, no high winds',
      light_condition: 'Darkness - lights lit',
      junction_detail: 'T or staggered junction',
      urban_or_rural_area: '1',
      road_surface_conditions: '4',
      ev_involved: false,
      entrapment: false,
      vru_involved: true,
      heavy_or_hazmat: false,
      postcode: 'B1 1BB',
      lat: 52.4797,
      lon: -1.9027,
    },
  },
]

export const DEFAULT_FORM = {
  road_type: 'Single carriageway',
  speed_limit: 30,
  weather: 'Fine, no high winds',
  light_condition: 'Daylight',
  junction_detail: 'Not at junction / roundabout / slip road',
  urban_or_rural_area: '-1',
  first_road_class: '-1',
  junction_control: '-1',
  road_surface_conditions: '-1',
  police_force: '-1',
  ev_involved: false,
  entrapment: false,
  vru_involved: false,
  heavy_or_hazmat: false,
  postcode: '',
  lat: null,
  lon: null,
}

// ── Circular arc gauge (SVG) ─────────────────────────────────────────────────
function CircularGauge({ pct = 0, verdict = 'Low risk' }) {
  const r = 54
  const circumference = 2 * Math.PI * r
  // We show 240° arc (from 150° to 390°)
  const arcLen = circumference * (240 / 360)
  const filled = arcLen * Math.min(1, Math.max(0, pct / 100))
  const offset = arcLen - filled

  const arcColor =
    verdict === 'High risk'
      ? '#ef4444'
      : verdict === 'Elevated'
        ? '#f59e0b'
        : '#10b981'

  const textColor =
    verdict === 'High risk'
      ? '#fca5a5'
      : verdict === 'Elevated'
        ? '#fcd34d'
        : '#67e8f9'

  return (
    <div className="flex flex-col items-center">
      <svg width="140" height="140" viewBox="0 0 140 140">
        <defs>
          <filter id="gaugeglow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* Track arc */}
        <circle
          cx="70" cy="70" r={r}
          className="gauge-track"
          strokeDasharray={`${arcLen} ${circumference - arcLen}`}
          strokeDashoffset={circumference * (60 / 360)}
          transform="rotate(150 70 70)"
        />
        {/* Value arc */}
        <circle
          cx="70" cy="70" r={r}
          className="gauge-arc"
          stroke={arcColor}
          strokeDasharray={`${arcLen} ${circumference - arcLen}`}
          strokeDashoffset={`${offset}`}
          transform="rotate(150 70 70)"
          filter="url(#gaugeglow)"
        />
        {/* Center text */}
        <text
          x="70" y="64"
          textAnchor="middle"
          dominantBaseline="middle"
          fill={textColor}
          fontSize="22"
          fontWeight="800"
          fontFamily="ui-monospace, monospace"
        >
          {pct.toFixed(1)}%
        </text>
        <text
          x="70" y="84"
          textAnchor="middle"
          dominantBaseline="middle"
          fill="#94a3b8"
          fontSize="9"
          fontWeight="600"
          letterSpacing="2"
        >
          KSI PROB
        </text>
      </svg>
    </div>
  )
}

// ── Audio waveform visualiser (animated CSS bars) ────────────────────────────
function WaveformViz({ active = false, bars = 24 }) {
  return (
    <div className="flex items-end justify-center gap-[3px] h-10 w-full">
      {Array.from({ length: bars }).map((_, i) => {
        const peak = active ? Math.floor(8 + Math.random() * 28) : 6
        return (
          <div
            key={i}
            className="wave-bar rounded-sm"
            style={{
              '--peak': `${peak}px`,
              '--delay': `${(i * 0.04).toFixed(2)}s`,
              height: active ? `${peak}px` : '6px',
              opacity: active ? 1 : 0.35,
            }}
          />
        )
      })}
    </div>
  )
}

// ── Redacted text renderer ────────────────────────────────────────────────────
function renderRedactedText(text) {
  const parts = text.split(/(\[(?:name|phone|email|postcode)\])/g)
  return parts.map((part, i) =>
    /^\[(?:name|phone|email|postcode)\]$/.test(part) ? (
      <mark key={i} className="rounded bg-amber-400/25 px-1 py-0.5 font-mono text-xs text-amber-200">
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

// ── Main DispatchDesk component ───────────────────────────────────────────────
export default function DispatchDesk({ fleet, onTriageResult, activeResult, onCallLogged }) {
  const [intakeTab, setIntakeTab] = useState('notes')
  const [resultTab, setResultTab] = useState('dispatch')
  const [showMethane, setShowMethane] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [rawNotes, setRawNotes] = useState(
    'My name is Sarah Connor, phone 07700900456, near M1 1AE. Multi-car crash on 60 mph dual carriageway in heavy rain, electric car smoking and driver trapped.'
  )
  const [parsedIntake, setParsedIntake] = useState(null)
  const [form, setForm] = useState(DEFAULT_FORM)

  const [overrideDecision, setOverrideDecision] = useState('Agree')
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideSaved, setOverrideSaved] = useState('')
  const [copiedMethane, setCopiedMethane] = useState(false)

  const [listening, setListening] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [micLevel, setMicLevel] = useState(0)
  const mediaRecorderRef = useRef(null)
  const audioMonitorRef = useRef(null)
  const cancelRecordingRef = useRef(false)

  const parseAndApplyNotes = async (text) => {
    const res = await api.parseIntake(text)
    setParsedIntake(res)
    let nextForm = { ...DEFAULT_FORM, ...res.extracted }
    if (res.extracted?.postcode) {
      try {
        const geo = await api.lookupPostcode(res.extracted.postcode)
        nextForm = {
          ...nextForm,
          postcode: geo.postcode || res.extracted.postcode,
          lat: geo.lat,
          lon: geo.lon,
          urban_or_rural_area:
            nextForm.urban_or_rural_area !== '-1'
              ? nextForm.urban_or_rural_area
              : geo.urban_or_rural_area || '-1',
          police_force: geo.police_force || '-1',
        }
      } catch { /* ignore */ }
    }
    setForm(nextForm)
    return nextForm
  }

  const runPredict = async (overridePayload = null) => {
    setLoading(true)
    setError('')
    setOverrideSaved('')
    try {
      let payload = overridePayload
      if (!payload) {
        if (intakeTab === 'notes' && rawNotes.trim()) {
          payload = await parseAndApplyNotes(rawNotes)
        } else {
          payload = form
        }
      }
      const res = await api.predict(payload)
      onTriageResult(res)
      onCallLogged?.()
    } catch (err) {
      setError(err.message || 'Prediction failed')
    } finally {
      setLoading(false)
    }
  }

  // Ctrl+Enter shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        runPredict()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const stopAudioMonitor = () => {
    if (audioMonitorRef.current) {
      cancelAnimationFrame(audioMonitorRef.current.raf)
      audioMonitorRef.current.ctx?.close().catch(() => {})
      audioMonitorRef.current = null
    }
    setMicLevel(0)
  }

  useEffect(() => () => stopAudioMonitor(), [])

  const startVoiceCapture = async () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone not available in this browser.')
      return
    }
    cancelRecordingRef.current = false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks = []

      // Real-time mic level monitor for Strands orb
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext
        if (AudioCtx) {
          const ctx = new AudioCtx()
          const source = ctx.createMediaStreamSource(stream)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 256
          source.connect(analyser)
          const data = new Uint8Array(analyser.frequencyBinCount)
          const tick = () => {
            analyser.getByteTimeDomainData(data)
            let sum = 0
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128
              sum += v * v
            }
            const rms = Math.sqrt(sum / data.length)
            setMicLevel(Math.min(1, rms * 4.5))
            if (audioMonitorRef.current) {
              audioMonitorRef.current.raf = requestAnimationFrame(tick)
            }
          }
          audioMonitorRef.current = { ctx, raf: requestAnimationFrame(tick) }
        }
      } catch { /* fallback to listening animation */ }

      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }
      recorder.onstop = async () => {
        stopAudioMonitor()
        stream.getTracks().forEach((t) => t.stop())
        mediaRecorderRef.current = null
        if (cancelRecordingRef.current || chunks.length === 0) {
          cancelRecordingRef.current = false
          return
        }
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        setTranscribing(true)
        setError('')
        try {
          const reader = new FileReader()
          reader.onloadend = async () => {
            try {
              const res = await api.transcribeAudio(reader.result, 'voice_note.webm')
              if (res.text) {
                setRawNotes(res.text)
                await parseAndApplyNotes(res.text)
              }
            } catch (err) {
              setError(err.message || 'Transcription failed')
            } finally {
              setTranscribing(false)
            }
          }
          reader.readAsDataURL(blob)
        } catch (err) {
          setError(err.message || 'Audio read failed')
          setTranscribing(false)
        }
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setListening(true)
      setError('')
    } catch (err) {
      setError(err.message || 'Microphone permission denied')
    }
  }

  const stopVoiceCapture = (reason) => {
    if (reason === 'cancel' || reason === 'mic-denied' || reason === 'unmount') {
      cancelRecordingRef.current = true
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    stopAudioMonitor()
    setListening(false)
  }

  const handleVoiceDictation = async () => {
    if (listening && mediaRecorderRef.current) {
      stopVoiceCapture('tap')
      return
    }
    await startVoiceCapture()
  }

  const handleAudioUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setTranscribing(true)
    setError('')
    const reader = new FileReader()
    reader.onloadend = async () => {
      try {
        const res = await api.transcribeAudio(reader.result, file.name)
        if (res.text) {
          setRawNotes(res.text)
          await parseAndApplyNotes(res.text)
        }
      } catch (err) {
        setError(err.message || 'Transcription failed')
      } finally {
        setTranscribing(false)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleAskNextClick = (field, value) => {
    const updated = { ...form, [field]: value }
    setForm(updated)
    runPredict(updated)
  }

  const handleOverrideSubmit = async (e) => {
    e.preventDefault()
    const callId = activeResult?.audit?.call_id
    if (!callId) return
    try {
      await api.recordOverride(callId, overrideDecision, overrideReason)
      setOverrideSaved(`Recorded: ${overrideDecision}`)
      onCallLogged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  const copyMethane = () => {
    if (!activeResult?.methane) return
    const text = Object.entries(activeResult.methane).map(([k, v]) => `${k}: ${v}`).join('\n')
    navigator.clipboard.writeText(text)
    setCopiedMethane(true)
    setTimeout(() => setCopiedMethane(false), 1800)
  }

  const verdict = activeResult?.verdict
  const verdictClass =
    verdict === 'High risk' ? 'verdict-high' :
    verdict === 'Elevated'  ? 'verdict-elevated' : 'verdict-low'

  const mutualAidShortage = verdict === 'High risk' && (fleet.dcas === 0 || fleet.hems === 0)

  const scorePct = activeResult ? activeResult.ml_score * 100 : 0

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
      {/* ══════════════════════════════════════════════════
          LEFT COLUMN — CALL INTAKE
      ══════════════════════════════════════════════════ */}
      <ElectricBorder
        color="#10b981"
        glowColor="#ef4444"
        speed={0.8}
        chaos={0.4}
        spread={0.5}
        strands={3}
        thickness={1.5}
        glow={0.7}
        intensity={0.85}
        arcs={1}
        flicker={0.4}
        borderRadius={16}
        className="xl:col-span-6 min-w-0"
      >
      <div className="glass-panel min-w-0 rounded-2xl p-5 w-full">
        {/* Header + tab switcher */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold uppercase tracking-widest text-zinc-100">
            999 Call Intake
          </h2>
          <div className="flex rounded-xl bg-zinc-900/80 p-1 text-xs gap-1">
            {[
              ['notes', '999 Call Intake'],
              ['sim', '999 Call Simulator'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setIntakeTab(id)}
                className={`rounded-lg px-4 py-2 font-semibold transition cursor-pointer ${
                  intakeTab === id
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Simulator tab ── */}
        {intakeTab === 'sim' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SIMULATOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  const next = { ...DEFAULT_FORM, ...preset.payload }
                  setForm(next)
                  runPredict(next)
                }}
                className="flex flex-col justify-between rounded-xl border border-zinc-700/70 bg-zinc-900/70 p-4 text-left transition hover:border-emerald-400/60 hover:bg-zinc-800/80 cursor-pointer"
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-zinc-100">{preset.title}</span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        preset.badge === 'CRITICAL'
                          ? 'bg-red-500/25 text-red-200'
                          : preset.badge === 'HIGH'
                            ? 'bg-amber-500/25 text-amber-200'
                            : 'bg-emerald-500/20 text-emerald-200'
                      }`}
                    >
                      {preset.badge}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{preset.desc}</p>
                </div>
                <span className="mt-3 text-xs font-semibold text-emerald-300">
                  Load & Assess →
                </span>
              </button>
            ))}
          </div>
        )}

        {/* ── Voice/Notes tab ── */}
        {intakeTab === 'notes' && (
          <div className="space-y-4">
            {/* Voice / Strands visualiser */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 transition-all duration-300">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs text-zinc-400">
                <span className="font-semibold">
                  {listening ? '🔴 Recording Audio…' : transcribing ? '⏳ Transcribing Audio…' : 'Voice / Notes'}
                </span>
                <div className="flex items-center gap-2.5">
                  {(listening || transcribing) && (
                    <span className="animate-pulse text-emerald-300 font-mono">
                      {listening ? 'MIC LIVE' : 'WHISPER'}
                    </span>
                  )}
                  <VoicePill
                    accentColor="#67e8f9"
                    iconColor="#94a3b8"
                    background="#0f172a"
                    size={32}
                    shape="pill"
                    reach={8}
                    showTime
                    waveform
                    slideToCancel
                    cancelDistance={64}
                    attack={40}
                    release={240}
                    sensitivity={1}
                    floor={0.1}
                    openDuration={200}
                    pressScale={0.95}
                    mode="auto"
                    holdAfter={300}
                    reactive="mic"
                    disabled={transcribing}
                    ariaLabel="Record 999 voice note"
                    onStart={() => startVoiceCapture()}
                    onStop={({ reason }) => stopVoiceCapture(reason)}
                  />
                </div>
              </div>
              {listening || transcribing ? (
                <div className="relative h-52 w-full overflow-hidden rounded-lg">
                  <Strands
                    listening={transcribing || micLevel < 0.02}
                    level={listening && micLevel >= 0.02 ? micLevel : undefined}
                    glass={true}
                    intensity={1.15}
                    glow={1.1}
                    energy={0.7}
                  />
                </div>
              ) : (
                <WaveformViz active={false} />
              )}
            </div>

            {/* Transcript text area */}
            <textarea
              rows={5}
              value={rawNotes}
              onChange={(e) => setRawNotes(e.target.value)}
              placeholder="Paste 999 caller transcript or voice notes…"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950/70 p-4 text-sm leading-relaxed text-zinc-100 focus:border-emerald-400 focus:outline-none resize-none"
            />

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleVoiceDictation}
                disabled={transcribing}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold cursor-pointer ${
                  listening
                    ? 'border-red-500/60 bg-red-500/20 text-red-200 animate-pulse'
                    : 'border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:border-emerald-400'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {transcribing ? 'Transcribing…' : listening ? 'Stop & Transcribe' : 'Record Voice Note'}
              </button>
              <label className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:border-emerald-400 cursor-pointer">
                <Upload className="h-4 w-4" />
                Upload Audio
                <input type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
              </label>
            </div>

            {/* PII Redacted Transcript */}
            {parsedIntake && (
              <div className="rounded-xl border border-zinc-700/80 bg-zinc-900/70 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                  <span>PII Redacted Transcript</span>
                  <span className="font-mono">
                    {parsedIntake.redaction_count} redactions · {parsedIntake.extractor || 'local'}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-zinc-200">
                  {renderRedactedText(parsedIntake.redacted_text)}
                </p>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800">
                  <span className="rounded-lg bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-200">
                    {parsedIntake.extracted.road_type}
                  </span>
                  <span className="rounded-lg bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-200">
                    {parsedIntake.extracted.speed_limit} mph
                  </span>
                  <span className="rounded-lg bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-200">
                    {parsedIntake.extracted.weather}
                  </span>
                  <span className="rounded-lg bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-200">
                    {parsedIntake.extracted.light_condition}
                  </span>
                  {parsedIntake.extracted.postcode && (
                    <span className="rounded-lg bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-200">
                      GPS: {parsedIntake.extracted.postcode}
                    </span>
                  )}
                  {parsedIntake.extracted.ev_involved && (
                    <span className="rounded-lg bg-red-500/20 px-3 py-1 font-mono text-xs text-red-200">⚡ EV</span>
                  )}
                  {parsedIntake.extracted.entrapment && (
                    <span className="rounded-lg bg-red-500/20 px-3 py-1 font-mono text-xs text-red-200">🚪 Entrapment</span>
                  )}
                  {parsedIntake.extracted.vru_involved && (
                    <span className="rounded-lg bg-red-500/20 px-3 py-1 font-mono text-xs text-red-200">🚶 VRU</span>
                  )}
                  {parsedIntake.extracted.heavy_or_hazmat && (
                    <span className="rounded-lg bg-red-500/20 px-3 py-1 font-mono text-xs text-red-200">🚛 HGV/Hazmat</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Primary CTA */}
        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => runPredict()}
            disabled={loading}
            className="flex flex-1 items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <Siren className="h-5 w-5" />
            {loading ? 'Scoring Call…' : '🚨 Assess & Log 999 Call'}
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(DEFAULT_FORM)
              setParsedIntake(null)
              setError('')
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/70 px-4 py-3.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>
        <div className="mt-2 text-right font-mono text-[10px] text-zinc-500">
          Shortcut: Ctrl + Enter to assess
        </div>
      </div>
      </ElectricBorder>

      {/* ══════════════════════════════════════════════════
          RIGHT COLUMN — TRIAGE & DISPATCH
      ══════════════════════════════════════════════════ */}
      <div className="min-w-0 space-y-4 xl:col-span-6">
        {!activeResult ? (
          <ElectricBorder
            color="#10b981"
            speed={0.6}
            chaos={0.3}
            spread={0.45}
            strands={2}
            thickness={1.2}
            glow={0.5}
            intensity={0.7}
            arcs={0}
            flicker={0.3}
            borderRadius={16}
          >
          <div className="glass-panel flex min-h-[480px] flex-col items-center justify-center rounded-2xl p-10 text-center w-full">
            <Siren className="mb-4 h-12 w-12 text-emerald-400/60" />
            <h3 className="text-lg font-semibold text-zinc-200">Awaiting 999 Call Assessment</h3>
            <p className="mt-2 max-w-xs text-sm text-zinc-400">
              Paste a 999 caller transcript and click Assess, or pick a simulator preset to generate
              calibrated KSI triage, MTC routing, and JESIP METHANE dispatch.
            </p>
          </div>
          </ElectricBorder>
        ) : (
          <>
            {/* Mutual Aid Shortage Banner */}
            {mutualAidShortage && (
              <div className="flex items-center gap-3 rounded-xl border border-red-500/70 bg-red-950/70 px-5 py-3 text-sm font-semibold text-red-100">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
                MUTUAL-AID SHORTAGE: High-risk call with {fleet.dcas} DCAs / {fleet.hems} HEMS — initiate cross-border request.
              </div>
            )}

            {/* ── VERDICT CARD with Circular Gauge ── */}
            <ElectricBorder
              color={
                verdict === 'High risk' ? '#ef4444' :
                verdict === 'Elevated'  ? '#f59e0b' : '#10b981'
              }
              glowColor={
                verdict === 'High risk' ? '#dc2626' :
                verdict === 'Elevated'  ? '#d97706' : '#10b981'
              }
              speed={verdict === 'High risk' ? 1.6 : verdict === 'Elevated' ? 1.1 : 0.7}
              chaos={verdict === 'High risk' ? 0.8 : 0.45}
              spread={0.55}
              strands={verdict === 'High risk' ? 4 : 3}
              thickness={verdict === 'High risk' ? 1.8 : 1.5}
              glow={verdict === 'High risk' ? 0.9 : 0.7}
              intensity={verdict === 'High risk' ? 1.0 : 0.85}
              arcs={verdict === 'High risk' ? 2 : 1}
              flicker={verdict === 'High risk' ? 0.6 : 0.4}
              borderRadius={16}
            >
            <div className={`rounded-2xl border p-5 transition-all duration-300 w-full ${verdictClass}`}>
              <div className="flex items-start justify-between gap-4">
                {/* Left: label + badge */}
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-2">
                    Call #{activeResult.audit?.call_id ?? '—'} · Tier {activeResult.tier} ({activeResult.provided_context_count} context fields)
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`text-3xl font-black tracking-tight leading-none ${
                        verdict === 'High risk'
                          ? 'text-red-400'
                          : verdict === 'Elevated'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {verdict?.toUpperCase()}
                    </span>
                    {activeResult.escalated_by_rule && (
                      <span className="rounded-full border border-red-400/50 bg-red-500/20 px-3 py-1 text-[10px] font-bold uppercase text-red-200">
                        Safety Rule Escalated
                      </span>
                    )}
                  </div>
                  <div className="mt-3 text-xs text-zinc-400">
                    Threshold: <span className="font-mono text-zinc-200">{(activeResult.effective_threshold * 100).toFixed(1)}%</span>
                  </div>
                  {/* Linear bar */}
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-900/90">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        verdict === 'High risk'
                          ? 'bg-gradient-to-r from-amber-500 to-red-500'
                          : verdict === 'Elevated'
                            ? 'bg-gradient-to-r from-emerald-400 to-amber-400'
                            : 'bg-gradient-to-r from-emerald-400 to-emerald-400'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(4, scorePct))}%` }}
                    />
                  </div>
                </div>
                {/* Right: circular gauge */}
                <div className="shrink-0">
                  <CircularGauge pct={scorePct} verdict={verdict} />
                </div>
              </div>
            </div>
            </ElectricBorder>

            {/* ── Result sub-tabs ── */}
            <div className="glass-panel rounded-2xl p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                <div className="flex gap-1.5 text-xs flex-wrap">
                  {[
                    ['dispatch', 'Dispatch & Protocol'],
                    ['explain', 'Explain & Ask Next'],
                    ['audit', 'Safety & Audit'],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setResultTab(id)}
                      className={`rounded-xl px-4 py-2 font-semibold transition cursor-pointer ${
                        resultTab === id
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {activeResult.audit?.call_id && (
                  <a
                    href={api.dossierUrl(activeResult.audit.call_id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-400/50"
                  >
                    <FileDown className="h-3.5 w-3.5 text-emerald-300" />
                    Coroner PDF
                  </a>
                )}
              </div>

              {/* ── DISPATCH tab ── */}
              {resultTab === 'dispatch' && (
                <div className="space-y-4">
                  {/* Required vs Not Required Dispatch Allocation */}
                  {(() => {
                    const d = activeResult.dispatch || {}
                    const hemsRequired = d.hems && !/not indicated|not required|none|standby/i.test(d.hems)
                    const fireRequired = d.fire_rescue && !/routine standby|not required|none/i.test(d.fire_rescue)
                    const policeRequired = d.roads_policing && /rpu|priority|closure/i.test(d.roads_policing)

                    const agencies = [
                      {
                        name: 'Ambulance',
                        detail: d.ambulance,
                        required: true,
                      },
                      {
                        name: 'HEMS Air Ambulance',
                        detail: d.hems,
                        required: hemsRequired,
                      },
                      {
                        name: 'Fire & Rescue',
                        detail: d.fire_rescue,
                        required: fireRequired,
                      },
                      {
                        name: 'Roads Policing',
                        detail: d.roads_policing,
                        required: policeRequired,
                      },
                    ]

                    const requiredList = agencies.filter((a) => a.required)
                    const notRequiredList = agencies.filter((a) => !a.required)

                    return (
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                            Suggested Dispatch Allocation
                          </span>
                          <span className="font-mono text-[11px] text-emerald-300">
                            {requiredList.length} Required · {notRequiredList.length} Not Required
                          </span>
                        </div>

                        <div>
                          <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                            Dispatch Required
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {requiredList.map((a) => (
                              <div
                                key={a.name}
                                className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-emerald-300">{a.name}</span>
                                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-200">
                                    Required
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-zinc-100 leading-snug">{a.detail}</div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {notRequiredList.length > 0 && (
                          <div>
                            <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                              Not Required / Standby Only
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {notRequiredList.map((a) => (
                                <div
                                  key={a.name}
                                  className="rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-1.5 text-xs text-zinc-400"
                                >
                                  <span className="font-semibold text-zinc-300">{a.name}:</span>{' '}
                                  <span>{a.detail || 'Not required'}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  {/* 2×2 Agency cards */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="agency-card">
                      <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-emerald-300">
                        <Ambulance className="h-4 w-4" /> Ambulance
                      </div>
                      <p className="text-sm leading-snug text-zinc-100">{activeResult.dispatch.ambulance}</p>
                    </div>
                    <div className="agency-card">
                      <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-amber-300">
                        <Plane className="h-4 w-4" /> HEMS Air Ambulance
                      </div>
                      <p className="text-sm leading-snug text-zinc-100">{activeResult.dispatch.hems}</p>
                    </div>
                    <div className="agency-card">
                      <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-red-300">
                        <Flame className="h-4 w-4" /> Fire & Rescue
                      </div>
                      <p className="text-sm leading-snug text-zinc-100">{activeResult.dispatch.fire_rescue}</p>
                    </div>
                    <div className="agency-card">
                      <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-blue-300">
                        <ShieldAlert className="h-4 w-4" /> Roads Policing
                      </div>
                      <p className="text-sm leading-snug text-zinc-100">{activeResult.dispatch.roads_policing}</p>
                    </div>
                  </div>

                  {/* Scene Safety */}
                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-3 text-sm text-amber-100">
                    <span className="font-bold text-amber-300">Responder Scene Safety: </span>
                    {activeResult.dispatch.scene_safety}
                  </div>

                  {/* MTC ETA card */}
                  {activeResult.mtc && (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-4 py-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-emerald-200">
                          <Hospital className="h-4 w-4" />
                          Nearest MTC: {activeResult.mtc.name} ({activeResult.mtc.city})
                        </div>
                        <span className="font-mono text-sm font-bold text-emerald-300">
                          {activeResult.mtc.distance_km} km
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300">
                        <span>
                          Road ETA: <b className="text-zinc-100">{activeResult.mtc.road_eta_min} min</b>
                          {' '}· HEMS ETA: <b className="text-zinc-100">{activeResult.mtc.hems_eta_min} min</b>
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold ${
                            activeResult.mtc.bypass_recommended
                              ? 'bg-red-500/25 text-red-200'
                              : 'bg-emerald-500/20 text-emerald-200'
                          }`}
                        >
                          {activeResult.mtc.recommendation}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* JESIP METHANE */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/50">
                    <div className="flex items-center justify-between px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setShowMethane((s) => !s)}
                        className="flex items-center gap-2 text-sm font-bold text-zinc-200 cursor-pointer"
                      >
                        JESIP METHANE CAD Brief
                        {showMethane ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={copyMethane}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                      >
                        {copiedMethane ? (
                          <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Copied</>
                        ) : (
                          <><Copy className="h-3.5 w-3.5" /> Copy CAD Brief</>
                        )}
                      </button>
                    </div>
                    {showMethane && (
                      <div className="space-y-2 border-t border-zinc-800 p-4 font-mono text-xs">
                        {Object.entries(activeResult.methane).map(([k, v]) => (
                          <div key={k} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                            <span className="shrink-0 text-emerald-300 sm:w-44">{k}:</span>
                            <span className="break-words text-zinc-200">{v}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── EXPLAIN tab ── */}
              {resultTab === 'explain' && (
                <div className="space-y-5">
                  <div>
                    <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Top LightGBM Feature Contributions (SHAP)
                    </h4>
                    <div className="space-y-2.5">
                      {activeResult.top_factors.map((f) => {
                        const pos = f.contribution >= 0
                        const widthPct = Math.min(100, Math.max(8, Math.abs(f.contribution) * 90))
                        return (
                          <div key={f.feature} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-mono text-zinc-300">
                                {f.feature} = <span className="text-zinc-100">{f.value}</span>
                              </span>
                              <span className={`font-mono ${pos ? 'text-red-300' : 'text-emerald-300'}`}>
                                {pos ? '+' : ''}{f.contribution.toFixed(3)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-zinc-900">
                              <div
                                className={`h-full rounded-full ${pos ? 'bg-red-500' : 'bg-emerald-400'}`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <Zap className="h-3.5 w-3.5 text-amber-300" />
                      Interactive "Ask Next" Questions (Click to Re-Score)
                    </h4>
                    {activeResult.ask_next.length === 0 ? (
                      <p className="text-sm text-zinc-400">All optional context fields already supplied.</p>
                    ) : (
                      <div className="space-y-3">
                        {activeResult.ask_next.map((q) => (
                          <div key={q.field} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                            <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-zinc-200">
                              <span>{q.question}</span>
                              <span className="font-mono text-[10px] text-amber-300">
                                max Δ {(q.max_abs_delta * 100).toFixed(1)}%
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {q.options.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => handleAskNextClick(q.field, opt.value)}
                                  className="rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-400 hover:text-emerald-200 cursor-pointer"
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── AUDIT tab ── */}
              {resultTab === 'audit' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Deterministic Safety Invariants
                    </h4>
                    {activeResult.invariants.length === 0 ? (
                      <p className="text-sm text-zinc-400">No deterministic safety overrides triggered.</p>
                    ) : (
                      <div className="space-y-2">
                        {activeResult.invariants.map((inv, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-red-500/30 bg-red-950/20 px-4 py-2.5 text-sm"
                          >
                            <span className="font-bold text-red-300">[{inv.severity}] {inv.rule}: </span>
                            <span className="text-zinc-200">{inv.reason}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {activeResult.audit && (
                    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 font-mono text-[10px] text-zinc-400 space-y-1.5 break-all">
                      <div className="text-sm font-sans font-semibold text-zinc-300 mb-2">
                        SHA-256 Tamper-Evident Audit Chain
                      </div>
                      <div>Input Hash : {activeResult.audit.input_hash}</div>
                      <div>Output Hash: {activeResult.audit.output_hash}</div>
                      <div>Prev Hash  : {activeResult.audit.prev_hash}</div>
                      <div className="text-emerald-300">Chain Hash : {activeResult.audit.chain_hash}</div>
                    </div>
                  )}

                  {activeResult.audit?.call_id && (
                    <form onSubmit={handleOverrideSubmit} className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
                      <div className="text-sm font-semibold text-zinc-200">Dispatcher Decision / Override</div>
                      <div className="flex gap-2 flex-wrap">
                        {['Agree', 'Escalate', 'Downgrade'].map((dec) => (
                          <button
                            key={dec}
                            type="button"
                            onClick={() => setOverrideDecision(dec)}
                            className={`rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer ${
                              overrideDecision === dec
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            {dec}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Optional clinical/operational justification…"
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-4 py-2.5 text-sm text-zinc-100"
                      />
                      <div className="flex items-center justify-between">
                        <button
                          type="submit"
                          className="rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-4 py-2 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                        >
                          Save Decision
                        </button>
                        {overrideSaved && <span className="text-sm text-emerald-300">{overrideSaved}</span>}
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
