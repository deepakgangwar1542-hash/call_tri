export async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })
  if (!res.ok) {
    let msg = `HTTP ${res.status}`
    try {
      const data = await res.json()
      msg = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail || data)
    } catch {
      // ignore
    }
    throw new Error(msg)
  }
  return res.json()
}

export const api = {
  health: () => apiFetch('/api/health'),
  predict: (payload) =>
    apiFetch('/api/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  parseIntake: (text) =>
    apiFetch('/api/intake/parse', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  transcribeAudio: (audio_base64, filename = 'voice_note.webm') =>
    apiFetch('/api/intake/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audio_base64, filename }),
    }),
  lookupPostcode: (postcode) =>
    apiFetch(`/api/lookup/postcode/${encodeURIComponent(postcode)}`),
  getCalls: () => apiFetch('/api/calls'),
  recordOutcome: (callId, outcome) =>
    apiFetch(`/api/calls/${callId}/outcome`, {
      method: 'POST',
      body: JSON.stringify({ outcome }),
    }),
  recordOverride: (callId, decision, reason) =>
    apiFetch(`/api/calls/${callId}/override`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason }),
    }),
  getShiftSummary: () => apiFetch('/api/shift/summary'),
  getRiskGrid: () => apiFetch('/api/map/risk-grid'),
  verifyAudit: () => apiFetch('/api/audit/verify'),
  dossierUrl: (callId) => `/api/calls/${callId}/dossier.pdf`,
}
