import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, FolderOpen, Trash2, FileUp, Calendar, Database } from 'lucide-react';
import { api, useAsync } from '../lib/api';
import { Panel, Button, Modal, Field, inputStyle, Empty, Spinner, ErrorState, Badge } from '../ui';
import { PageHeader, Page } from '../components/Shell';
import { num, istFull } from '../lib/format';

export default function Cases({ onChanged, toast }) {
  const nav = useNavigate();
  const { data: cases, loading, error, reload } = useAsync(() => api.cases(), []);
  const [creating, setCreating] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);

  const refresh = () => { reload(); onChanged?.(); };

  return (
    <>
      <PageHeader title="Cases"
        subtitle="Every investigation, its imported evidence and record counts."
        actions={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          New case</Button>} />
      <Page>
        <Panel pad={false}>
          {loading ? <Spinner /> : error ? <ErrorState>{error}</ErrorState>
          : !cases.length ? (
            <Empty icon={FolderOpen}
                   action={<Button variant="primary" icon={Plus}
                                   onClick={() => setCreating(true)}>Create the first case</Button>}>
              No cases yet.
            </Empty>
          ) : (
            <div style={{ display: 'grid', gap: 1, background: 'var(--grid)' }}>
              {cases.map((c) => (
                <div key={c.id} style={{ background: 'var(--surface-1)', padding: '13px 16px',
                                         display: 'flex', gap: 14, alignItems: 'center' }}>
                  <button onClick={() => nav(`/case/${c.id}`)} style={{
                    flex: 1, textAlign: 'left', background: 'none', border: 'none',
                    cursor: 'pointer', color: 'inherit', minWidth: 0, padding: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</div>
                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 4,
                                  fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {c.crime_no && <span>FIR {c.crime_no}</span>}
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Database size={12} /> {num(c.records)} records</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <FileUp size={12} /> {c.files} file{c.files === 1 ? '' : 's'}</span>
                      {c.period_start && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={12} /> {istFull(c.period_start).split(',')[0]}
                          {' → '}{istFull(c.period_end).split(',')[0]}</span>
                      )}
                    </div>
                  </button>
                  {Number(c.records) === 0 && <Badge tone="warning" dot>No data</Badge>}
                  <Button icon={FolderOpen} size="sm" onClick={() => nav(`/case/${c.id}`)}>Open</Button>
                  <Button icon={Trash2} size="sm" variant="danger" aria-label="Delete case"
                          onClick={() => setConfirmDel(c)} />
                </div>
              ))}
            </div>
          )}
        </Panel>
      </Page>

      {creating && (
        <NewCase onClose={() => setCreating(false)}
                 onDone={(c) => { setCreating(false); refresh(); toast?.(`Case "${c.name}" created`);
                                  nav(`/case/${c.id}`); }} />
      )}
      {confirmDel && (
        <Modal title="Delete case" onClose={() => setConfirmDel(null)}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            Delete <b style={{ color: 'var(--text-primary)' }}>{confirmDel.name}</b> and all
            {' '}{num(confirmDel.records)} imported records? This cannot be undone.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18 }}>
            <Button onClick={() => setConfirmDel(null)}>Cancel</Button>
            <Button variant="danger" icon={Trash2} onClick={async () => {
              await api.remove(confirmDel.id);
              toast?.(`Case "${confirmDel.name}" deleted`, 'critical');
              setConfirmDel(null); refresh();
            }}>Delete case</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function NewCase({ onClose, onDone }) {
  const [form, setForm] = useState({ name: '', crime_no: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { onDone(await api.create(form)); }
    catch (e) { setErr(e.message); setBusy(false); }
  };

  return (
    <Modal title="New case" onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
        <Field label="Case name">
          <input required value={form.name} onChange={set('name')} style={inputStyle}
                 placeholder="Op Nightingale" />
        </Field>
        <Field label="FIR / crime number" hint="Optional, but it is what the case is filed under.">
          <input value={form.crime_no} onChange={set('crime_no')} style={inputStyle}
                 placeholder="FIR/2026/0912" />
        </Field>
        <Field label="Description">
          <textarea value={form.description} onChange={set('description')} rows={3}
                    style={{ ...inputStyle, resize: 'vertical' }}
                    placeholder="Short summary of the investigation" />
        </Field>
        {err && <div style={{ fontSize: 12, color: 'var(--status-critical)' }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" icon={Plus} disabled={busy || !form.name.trim()}>
            {busy ? 'Creating…' : 'Create case'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
