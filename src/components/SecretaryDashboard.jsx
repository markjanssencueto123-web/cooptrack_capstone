import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck, ClipboardList, Download, Eye, FileImage, FileText,
  Landmark, LogOut, Megaphone, RefreshCw, Trash2, Upload, Users,
} from 'lucide-react';
import Modal from './Modal.jsx';

const ts = (v) => v ? new Date(v).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const dateOnly = (v) => v ? new Date(v).toLocaleDateString('en-PH', { dateStyle: 'medium' }) : '—';

const tabs = [
  { id: 'members',       label: 'Members',          icon: Users },
  { id: 'announcements', label: 'Announcements',    icon: Megaphone },
  { id: 'papers',        label: 'Papers & Files',   icon: FileText },
  { id: 'audit',         label: 'Audit Trail',      icon: ClipboardList },
];

export default function SecretaryDashboard({
  overview, onRefresh, onSignOut, onAction, busy, onBack,
  announcements: initialAnnouncements = [], onAnnouncementsChange,
}) {
  const [activeTab, setActiveTab] = useState('members');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const members = overview.members || [];
  const transactions = overview.transactions || [];

  async function perform(action, message) {
    setActionError('');
    setActionSuccess('');
    try {
      const result = await action();
      setActionSuccess(message);
      await onRefresh();
      return result;
    } catch (err) {
      setActionError(err.message);
      throw err;
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={onBack} aria-label="Return to homepage" className="rounded-xl p-2 text-slate-500 hover:bg-coop-50">
              <Landmark size={18} />
            </button>
            <div className="h-7 w-px bg-slate-200" />
            <img src="/cooptrack-logo.png" alt="NProFaCo Logo" className="h-10 w-10 rounded-xl object-contain" />
            <div>
              <p className="font-display font-extrabold text-slate-900">
                COOPTRACK <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] text-violet-800">Secretary Console</span>
              </p>
              <p className="text-[11px] text-slate-500">NProFaCo • Barcenaga, Naujan</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={async () => { setActionError(''); try { await onRefresh(); } catch (e) { setActionError(e.message); } }} disabled={busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw size={14} /> Refresh
            </button>
            <button onClick={onSignOut} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-700">
              <LogOut size={14} /><span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        {/* Welcome */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <span className="rounded-full bg-violet-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-violet-900">Secretary</span>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900">Secretary Dashboard</h1>
            <p className="mt-1 text-xs text-slate-500">Member records, announcements, cooperative papers & file repository.</p>
          </div>
          <div className="text-xs text-slate-500">
            Signed in as <span className="font-bold capitalize text-coop-800">{overview.profile?.role}</span>
          </div>
        </section>

        {actionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{actionError}</p>}
        {actionSuccess && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{actionSuccess}</p>}

        {/* Tab nav */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <div className="flex min-w-max gap-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setActiveTab(id)} className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${activeTab === id ? 'bg-coop-800 text-white' : 'text-slate-600 hover:bg-coop-50 hover:text-coop-800'}`}>
                <Icon size={15} />{label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Members tab ── */}
        {activeTab === 'members' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Member Register</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">View-only member records. Approvals and financial actions require Admin or Treasurer access.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>{['Member ID', 'Full name', 'Classification', 'Email', 'Phone', 'Fee paid'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-3 font-mono text-slate-500">{m.member_code}</td>
                      <td className="px-3 py-3 font-bold text-slate-800">{m.full_name}</td>
                      <td className="px-3 py-3 capitalize">{m.classification?.replace('_', ' ')}</td>
                      <td className="px-3 py-3">{m.email || '—'}</td>
                      <td className="px-3 py-3">{m.phone || '—'}</td>
                      <td className="px-3 py-3">
                        {m.membership_fee_paid
                          ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">Yes</span>
                          : <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900">No</span>}
                      </td>
                    </tr>
                  ))}
                  {members.length === 0 && <tr><td colSpan="6" className="px-3 py-8 text-center text-slate-500">No members.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── Announcements tab ── */}
        {activeTab === 'announcements' && (
          <AnnouncementsTab
            onAction={onAction}
            busy={busy}
            onAnnouncementsChange={onAnnouncementsChange}
          />
        )}

        {/* ── Papers & Files tab ── */}
        {activeTab === 'papers' && (
          <PapersTab onAction={onAction} busy={busy} />
        )}

        {/* ── Audit tab ── */}
        {activeTab === 'audit' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Transaction Audit Trail</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">Timestamped records of all financial and membership activity.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[800px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>{['Timestamp', 'Category / action', 'Member', 'Description', 'Amount', 'By'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-3 py-3 text-slate-600">{ts(entry.created_at)}</td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-coop-50 px-2 py-1 font-bold text-coop-800">{entry.category}</span>
                        <p className="mt-1 text-[10px] text-slate-500">{entry.action}</p>
                      </td>
                      <td className="px-3 py-3 font-semibold">{entry.member_name || '—'}</td>
                      <td className="max-w-sm px-3 py-3 text-slate-600">{entry.description}</td>
                      <td className="px-3 py-3 text-right">{entry.amount ? `₱${Number(entry.amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : '—'}</td>
                      <td className="px-3 py-3">{entry.actor_name || 'System'}</td>
                    </tr>
                  ))}
                  {transactions.length === 0 && <tr><td colSpan="6" className="px-3 py-8 text-center text-slate-500">No transaction log entries.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

// ── Announcements management ───────────────────────────────────────────────
function AnnouncementsTab({ onAction, busy, onAnnouncementsChange }) {
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', published: true });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  async function load() {
    setLoading(true); setErr('');
    try {
      const data = await onAction({ method: 'GET', path: '/officer/announcements' });
      setItems(data.announcements || []);
      setLoaded(true);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  }

  async function create(e) {
    e.preventDefault(); setErr(''); setOk('');
    try {
      await onAction({ method: 'POST', path: '/officer/announcements', body: form });
      setOk('Announcement created.');
      setShowForm(false);
      setForm({ title: '', body: '', published: true });
      await load();
      // refresh public announcements
      try {
        const pub = await onAction({ method: 'GET', path: '/announcements-public' });
        onAnnouncementsChange?.(pub.announcements || []);
      } catch { /* non-critical */ }
    } catch (e) { setErr(e.message); }
  }

  async function toggle(item) {
    setErr(''); setOk('');
    try {
      await onAction({ method: 'PATCH', path: `/officer/announcements/${item.id}`, body: { published: !item.published } });
      setOk(`Announcement ${item.published ? 'unpublished' : 'published'}.`);
      await load();
    } catch (e) { setErr(e.message); }
  }

  async function remove(item) {
    if (!window.confirm(`Delete announcement "${item.title}"?`)) return;
    setErr(''); setOk('');
    try {
      await onAction({ method: 'DELETE', path: `/officer/announcements/${item.id}` });
      setOk('Announcement deleted.');
      await load();
    } catch (e) { setErr(e.message); }
  }

  if (!loaded) return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Announcements</h2>
          <p className="mt-1 text-xs text-slate-500">Manage cooperative notices displayed on the landing page.</p>
        </div>
        <button onClick={load} disabled={loading} className="rounded-xl bg-coop-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
          {loading ? 'Loading…' : 'Load announcements'}
        </button>
      </div>
      {err && <p className="mt-3 text-xs text-red-700">{err}</p>}
    </section>
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Announcements</h2>
          <p className="mt-1 text-xs text-slate-500">Published announcements appear on the cooperative landing page.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading || busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={() => setShowForm((v) => !v)} className="rounded-xl bg-coop-800 px-4 py-2 text-xs font-bold text-white hover:bg-coop-950">
            {showForm ? 'Cancel' : '+ New announcement'}
          </button>
        </div>
      </div>

      {err && <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{err}</p>}
      {ok && <p className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{ok}</p>}

      {showForm && (
        <form onSubmit={create} className="mb-6 space-y-3 rounded-2xl border border-coop-100 bg-coop-50 p-5">
          <label className="block text-xs font-bold text-slate-700">
            Title
            <input required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Body / message
            <textarea required rows="4" value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.published} onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))} className="rounded" />
            Publish immediately (visible on landing page)
          </label>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-coop-800 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            {busy ? 'Saving…' : 'Create announcement'}
          </button>
        </form>
      )}

      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900">{item.title}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.published ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    {item.published ? 'Published' : 'Draft'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.body}</p>
                <p className="mt-1 text-[10px] text-slate-400">
                  {item.published_at ? `Published ${dateOnly(item.published_at)}` : 'Not yet published'} • Created {dateOnly(item.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => toggle(item)} disabled={busy} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50 ${item.published ? 'border border-slate-200 text-slate-600 hover:bg-slate-100' : 'bg-coop-800 text-white hover:bg-coop-950'}`}>
                  {item.published ? 'Unpublish' : 'Publish'}
                </button>
                <button onClick={() => remove(item)} disabled={busy} className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50">
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
            No announcements yet. Create one above.
          </div>
        )}
      </div>
    </section>
  );
}

// ── Papers & File Repository ───────────────────────────────────────────────
const FILE_TYPES = {
  'image/jpeg': { icon: FileImage, label: 'Image' },
  'image/png':  { icon: FileImage, label: 'Image' },
  'image/gif':  { icon: FileImage, label: 'Image' },
  'image/webp': { icon: FileImage, label: 'Image' },
  'application/pdf':  { icon: FileText, label: 'PDF' },
  'application/msword': { icon: FileText, label: 'Word' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { icon: FileText, label: 'Word' },
};
const isImage = (mime) => mime?.startsWith('image/');

function PapersTab({ onAction, busy }) {
  const [files, setFiles] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [preview, setPreview] = useState(null); // { name, url, mime }
  const [category, setCategory] = useState('all');
  const fileRef = useRef();
  const [uploadMeta, setUploadMeta] = useState({ category: 'general', description: '' });

  const categories = ['all', 'general', 'minutes', 'financial', 'legal', 'photos'];

  async function load() {
    setLoading(true); setErr('');
    try {
      const data = await onAction({ method: 'GET', path: '/officer/papers' });
      setFiles(data.files || []);
      setLoaded(true);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  }

  async function upload(e) {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    setErr(''); setOk(''); setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('category', uploadMeta.category);
      fd.append('description', uploadMeta.description);
      await onAction({ method: 'POST', path: '/officer/papers', formData: fd });
      setOk(`"${selectedFile.name}" uploaded.`);
      e.target.value = '';
      await load();
    } catch (e) { setErr(e.message); }
    setUploading(false);
  }

  async function remove(file) {
    if (!window.confirm(`Delete "${file.original_name}"? This cannot be undone.`)) return;
    setErr(''); setOk('');
    try {
      await onAction({ method: 'DELETE', path: `/officer/papers/${file.id}` });
      setOk('File deleted.');
      await load();
    } catch (e) { setErr(e.message); }
  }

  const filtered = category === 'all' ? files : files.filter((f) => f.category === category);

  if (!loaded) return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Papers & File Repository</h2>
          <p className="mt-1 text-xs text-slate-500">Upload, organize and manage cooperative documents, photos, and files.</p>
        </div>
        <button onClick={load} disabled={loading} className="rounded-xl bg-coop-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
          {loading ? 'Loading…' : 'Load files'}
        </button>
      </div>
      {err && <p className="mt-3 text-xs text-red-700">{err}</p>}
    </section>
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Papers & File Repository</h2>
          <p className="mt-1 text-xs text-slate-500">Cooperative documents, meeting minutes, photos and official files.</p>
        </div>
        <button onClick={load} disabled={loading || busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {err && <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{err}</p>}
      {ok && <p className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{ok}</p>}

      {/* Upload area */}
      <div className="mb-5 rounded-2xl border-2 border-dashed border-coop-200 bg-coop-50/50 p-5">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <label className="block text-xs font-bold text-slate-700">
            Category
            <select value={uploadMeta.category} onChange={(e) => setUploadMeta((m) => ({ ...m, category: e.target.value }))} className="mt-1 block rounded-xl border border-slate-300 px-3 py-2 text-sm">
              {categories.filter((c) => c !== 'all').map((c) => <option key={c} value={c} className="capitalize">{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
            </select>
          </label>
          <label className="block flex-1 text-xs font-bold text-slate-700 min-w-[160px]">
            Description (optional)
            <input value={uploadMeta.description} onChange={(e) => setUploadMeta((m) => ({ ...m, description: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Brief file description" />
          </label>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-coop-300 bg-white px-5 py-3 text-sm font-bold text-coop-800 shadow-sm hover:bg-coop-50 transition w-fit">
          <Upload size={16} />
          {uploading ? 'Uploading…' : 'Choose file to upload'}
          <input ref={fileRef} type="file" className="hidden" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={upload} disabled={uploading || busy} />
        </label>
        <p className="mt-2 text-[10px] text-slate-500">Supported: images, PDF, Word, Excel, PowerPoint, text files. Max 10 MB.</p>
      </div>

      {/* Category filter */}
      <div className="mb-4 flex flex-wrap gap-2">
        {categories.map((c) => (
          <button key={c} onClick={() => setCategory(c)} className={`rounded-full px-3 py-1 text-xs font-bold transition capitalize ${category === c ? 'bg-coop-800 text-white' : 'border border-slate-200 text-slate-600 hover:border-coop-300 hover:text-coop-800'}`}>
            {c === 'all' ? `All (${files.length})` : `${c.charAt(0).toUpperCase() + c.slice(1)} (${files.filter((f) => f.category === c).length})`}
          </button>
        ))}
      </div>

      {/* File grid */}
      {filtered.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((file) => {
            const Icon = FILE_TYPES[file.mime_type]?.icon || FileText;
            const img = isImage(file.mime_type);
            return (
              <div key={file.id} className="group relative rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition">
                {/* Thumbnail */}
                {img && file.url ? (
                  <div className="relative h-32 bg-slate-100 overflow-hidden">
                    <img src={file.url} alt={file.original_name} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition" />
                  </div>
                ) : (
                  <div className="flex h-32 items-center justify-center bg-slate-50">
                    <Icon size={40} className="text-slate-300" />
                  </div>
                )}
                {/* File info */}
                <div className="p-3">
                  <p className="truncate text-xs font-bold text-slate-900" title={file.original_name}>{file.original_name}</p>
                  <div className="mt-1 flex items-center gap-2 flex-wrap">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold capitalize text-slate-600">{file.category}</span>
                    <span className="text-[10px] text-slate-400">{formatBytes(file.size)}</span>
                  </div>
                  {file.description && <p className="mt-1 text-[10px] text-slate-500 line-clamp-1">{file.description}</p>}
                  <p className="mt-1 text-[10px] text-slate-400">{ts(file.created_at)}</p>
                  {/* Actions */}
                  <div className="mt-2 flex gap-1.5">
                    {img && file.url && (
                      <button onClick={() => setPreview({ name: file.original_name, url: file.url, mime: file.mime_type })} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50">
                        <Eye size={11} /> Preview
                      </button>
                    )}
                    {file.url && (
                      <a href={file.url} download={file.original_name} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50">
                        <Download size={11} /> Download
                      </a>
                    )}
                    <button onClick={() => remove(file)} disabled={busy} className="ml-auto flex items-center gap-1 rounded-lg border border-red-100 px-2 py-1 text-[10px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50">
                      <Trash2 size={11} /> Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500">
          <FileText size={32} className="mx-auto mb-3 text-slate-300" />
          {category === 'all' ? 'No files uploaded yet.' : `No files in "${category}" category.`}
        </div>
      )}

      {/* Image preview modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPreview(null)}>
          <div className="relative max-h-[90vh] max-w-4xl rounded-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <img src={preview.url} alt={preview.name} className="max-h-[85vh] max-w-full object-contain" />
            <div className="absolute bottom-0 inset-x-0 bg-black/60 px-4 py-2 text-xs text-white font-bold">{preview.name}</div>
            <button onClick={() => setPreview(null)} className="absolute top-3 right-3 rounded-xl bg-black/50 px-3 py-1.5 text-xs font-bold text-white hover:bg-black/70">Close</button>
          </div>
        </div>
      )}
    </section>
  );
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
