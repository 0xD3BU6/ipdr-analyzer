import { useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Upload, FileText, Trash2, ShieldCheck, Clock, Loader2 } from 'lucide-react';
import { api, useAsync } from '../lib/api';
import { Panel, Button, Table, Badge, Empty, Spinner, Modal } from '../ui';
import { PageHeader, Page } from '../components/Shell';
import { num, istFull, bytes } from '../lib/format';

export default function Evidence() {
  const { summary: s, caseId, reload, toast } = useOutletContext();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [drop, setDrop] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const audit = useAsync(() => api.audit(caseId), [caseId]);

  const doUpload = async (files) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const { results } = await api.upload(caseId, files);
      const ok = results.filter((r) => r.imported > 0);
      const dup = results.filter((r) => r.duplicate);
      const bad = results.filter((r) => r.error);
      if (ok.length) toast(`Imported ${num(ok.reduce((t, r) => t + r.imported, 0))} records from ${ok.length} file(s)`);
      if (dup.length) toast(`${dup.length} file(s) already in this case`, 'warning');
      for (const b of bad) toast(`${b.file}: ${b.error}`, 'critical');
      reload(); audit.reload();
    } catch (e) {
      toast(e.message, 'critical');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const fileCols = [
    { key: 'name', header: 'File', min: 230, render: (f) => (
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <FileText size={14} style={{ marginTop: 2, color: 'var(--text-muted)', flex: 'none' }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 500, wordBreak: 'break-all' }}>{f.filename}</div>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)',
                                         wordBreak: 'break-all' }}>sha256 {f.sha256}</div>
        </div>
      </div>
    ) },
    { key: 'op', header: 'Operator', min: 130, render: (f) => f.operator ?? '—' },
    { key: 'tgt', header: 'Target', min: 110,
      render: (f) => <span className="tnum">{f.target_msisdn ?? '—'}</span> },
    { key: 'rows', header: 'Records', min: 92, align: 'right', render: (f) => (
      <>
        <b className="tnum">{num(f.row_count)}</b>
        {f.rejected_count > 0 && (
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            {f.rejected_count} skipped</div>
        )}
      </>
    ) },
    { key: 'period', header: 'Period', min: 150, render: (f) => f.period_start ? (
      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
        {istFull(f.period_start).split(',')[0]}<br />→ {istFull(f.period_end).split(',')[0]}
      </span>
    ) : '—' },
    { key: 'imported', header: 'Imported', min: 150,
      render: (f) => <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
        {istFull(f.imported_at)}</span> },
    { key: 'act', header: '', min: 44, align: 'right', render: (f) => (
      <Button size="sm" variant="danger" icon={Trash2} aria-label="Remove file"
              onClick={() => setConfirmDel(f)} />
    ) },
  ];

  const auditCols = [
    { key: 'at', header: 'When', min: 168,
      render: (a) => <span className="tnum">{istFull(a.at)}</span> },
    { key: 'actor', header: 'Actor', min: 90, render: (a) => a.actor ?? '—' },
    { key: 'action', header: 'Action', min: 120, render: (a) => <Badge>{a.action}</Badge> },
    { key: 'detail', header: 'Detail', min: 300, render: (a) => (
      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)',
                                      wordBreak: 'break-all' }}>
        {JSON.stringify(a.detail)}
      </span>
    ) },
  ];

  return (
    <>
      <PageHeader title="Evidence"
        subtitle="Imported files, their hashes, and the full activity trail for this case."
        actions={
          <>
            <input ref={fileRef} type="file" multiple hidden accept=".csv,.xls,.xlsx,.txt,.zip"
                   onChange={(e) => doUpload([...e.target.files])} />
            <Button variant="primary" icon={busy ? Loader2 : Upload} disabled={busy}
                    onClick={() => fileRef.current?.click()}>
              {busy ? 'Importing…' : 'Import IPDR'}
            </Button>
          </>
        } />
      <Page>
        <div onDragOver={(e) => { e.preventDefault(); setDrop(true); }}
             onDragLeave={() => setDrop(false)}
             onDrop={(e) => { e.preventDefault(); setDrop(false); doUpload([...e.dataTransfer.files]); }}
             style={{
               border: `1.5px dashed ${drop ? 'var(--series-1)' : 'var(--border-strong)'}`,
               background: drop ? 'var(--surface-2)' : 'transparent',
               borderRadius: 'var(--radius)', padding: '18px 20px', textAlign: 'center',
               color: 'var(--text-muted)', fontSize: 12.5,
             }}>
          {busy
            ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite',
                  verticalAlign: -3, marginRight: 7 }} />Parsing and importing…</>
            : <>Drop IPDR files here, or use <b style={{ color: 'var(--text-secondary)' }}>Import
               IPDR</b>. Duplicate files are detected by SHA-256 and skipped.</>}
        </div>

        <Panel title="Source files" pad={false}
               hint="Every import is hashed on arrival so the chain of custody survives challenge.">
          <div style={{ padding: '0 16px 16px' }}>
            <Table columns={fileCols} rows={s.files} rowKey={(f) => f.id}
                   empty="No files imported yet." />
          </div>
        </Panel>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))',
                      gap: 12 }}>
          <Fact icon={ShieldCheck} label="Integrity"
                value={`${s.files.length} file${s.files.length === 1 ? '' : 's'} hashed`}
                sub="SHA-256 recorded at import" />
          <Fact icon={Clock} label="Timezone handling" value="IST → UTC on import"
                sub="Offset is explicit (UTC+05:30), never inferred from the server clock" />
          <Fact icon={FileText} label="Rejected rows"
                value={num(s.files.reduce((t, f) => t + (f.rejected_count || 0), 0))}
                sub="Operator preamble and trailer lines" />
        </div>

        <Panel title="Activity log" pad={false}
               hint="Who did what in this case, newest first.">
          <div style={{ padding: '0 16px 16px' }}>
            {audit.loading ? <Spinner />
              : <Table columns={auditCols} rows={audit.data ?? []} rowKey={(a) => a.id}
                       maxHeight={340} empty="Nothing logged yet." />}
          </div>
        </Panel>
      </Page>

      {confirmDel && (
        <Modal title="Remove file" onClose={() => setConfirmDel(null)}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            Remove <b style={{ color: 'var(--text-primary)' }}>{confirmDel.filename}</b> and its
            {' '}{num(confirmDel.row_count)} records from this case?
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18 }}>
            <Button onClick={() => setConfirmDel(null)}>Cancel</Button>
            <Button variant="danger" icon={Trash2} onClick={async () => {
              await api.removeFile(caseId, confirmDel.id);
              toast(`Removed ${confirmDel.filename}`, 'critical');
              setConfirmDel(null); reload(); audit.reload();
            }}>Remove</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Fact({ icon: Icon, label, value, sub }) {
  return (
    <div style={{ background: 'var(--surface-1)', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)', padding: '13px 15px', display: 'flex', gap: 11 }}>
      <span style={{ width: 30, height: 30, borderRadius: 8, flex: 'none',
                     background: 'var(--surface-sunken)', display: 'grid', placeItems: 'center',
                     color: 'var(--text-muted)' }}>
        <Icon size={15} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', textTransform: 'uppercase',
                      letterSpacing: '.06em', fontWeight: 600 }}>{label}</div>
        <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>{value}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>
      </div>
    </div>
  );
}
