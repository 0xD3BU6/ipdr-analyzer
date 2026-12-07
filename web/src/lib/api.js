const base = '/api';

async function req(path, opts = {}) {
  const r = await fetch(base + path, {
    headers: opts.body instanceof FormData ? {} : { 'content-type': 'application/json' },
    ...opts,
  });
  if (!r.ok) {
    let msg = `${r.status} ${r.statusText}`;
    try { const j = await r.json(); if (j.error) msg = j.error; } catch { /* keep status */ }
    throw new Error(msg);
  }
  return r.status === 204 ? null : r.json();
}

export const api = {
  cases:    () => req('/cases'),
  create:   (body) => req('/cases', { method: 'POST', body: JSON.stringify(body) }),
  update:   (id, body) => req(`/cases/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  remove:   (id) => req(`/cases/${id}`, { method: 'DELETE' }),
  summary:  (id) => req(`/cases/${id}/summary`),
  calls:    (id) => req(`/cases/${id}/calls`),
  activity: (id) => req(`/cases/${id}/activity`),
  apps:     (id) => req(`/cases/${id}/apps`),
  towers:   (id) => req(`/cases/${id}/towers`),
  graph:    (id) => req(`/cases/${id}/graph`),
  map:      (id) => req(`/cases/${id}/map`),
  audit:    (id) => req(`/cases/${id}/audit`),
  events:   (id, { limit = 100, offset = 0, noDns = false } = {}) =>
              req(`/cases/${id}/events?limit=${limit}&offset=${offset}&noDns=${noDns ? 1 : 0}`),
  geofence: (id, body) => req(`/cases/${id}/map/geofence`,
              { method: 'POST', body: JSON.stringify(body) }),
  upload:   (id, files) => {
    const fd = new FormData();
    for (const f of files) fd.append('files', f);
    return req(`/cases/${id}/files`, { method: 'POST', body: fd });
  },
  removeFile: (id, fileId) => req(`/cases/${id}/files/${fileId}`, { method: 'DELETE' }),
};

/** Tiny data hook: runs fn, tracks loading/error, re-runs on deps change. */
import { useEffect, useState, useCallback } from 'react';
export function useAsync(fn, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const run = useCallback(() => {
    let dead = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.resolve(fn())
      .then((data) => !dead && setState({ loading: false, data, error: null }))
      .catch((e) => !dead && setState({ loading: false, data: null, error: e.message }));
    return () => { dead = true; };
  }, deps);                                     // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(run, [run]);
  return { ...state, reload: run };
}
