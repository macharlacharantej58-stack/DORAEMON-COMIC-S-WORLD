import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BookOpen, CheckCircle2, Download, FileText, IndianRupee, Sparkles, Trash2, UploadCloud, Users } from "lucide-react";
import api from "../services/api";

function Stat({ label, value, icon: Icon, accent }) {
  return <div className="glass-card p-5"><div className="flex items-center justify-between"><span className="text-sm text-slate-500">{label}</span><span className={`feature-icon !h-10 !w-10 ${accent}`}><Icon size={18} /></span></div><strong className="mt-4 block text-3xl text-navy">{value}</strong></div>;
}

export function AdminDashboard() {
  const [data, setData] = useState(null);
  const [coverUnavailable, setCoverUnavailable] = useState(false);
  useEffect(() => { api.get("/admin/dashboard").then(({ data }) => setData(data)).catch(() => setData(null)); }, []);
  if (!data) return <div className="glass-card p-10 text-center">Loading dashboard...</div>;
  const s = data.stats;
  const chart = [{ name: "Users", value: s.users }, { name: "Comics", value: s.comics }, { name: "Jobs", value: s.jobs }, { name: "Videos", value: s.videos }, { name: "Completed", value: s.completed }];
  return (
    <div>
      <div className="dashboard-entrance grid items-center gap-6 overflow-hidden rounded-3xl bg-gradient-to-r from-navy to-royal p-6 text-white sm:grid-cols-[1fr_auto] sm:p-8">
        <div>
          <p className="text-sm text-blue-200">Doraemon Comic & World</p>
          <h1 className="mt-2 text-3xl font-black">Admin overview</h1>
          <p className="mt-3 max-w-xl text-blue-100">Monitor platform activity and AI conversion health.</p>
        </div>
        {!coverUnavailable ? <img
          src="/assets/comic-cover.png"
          alt="Doraemon comic artwork"
          onError={() => setCoverUnavailable(true)}
          className="mx-auto max-h-40 w-full max-w-40 rounded-2xl object-contain drop-shadow-2xl sm:mx-0"
        /> : <div className="grid h-32 w-32 place-items-center rounded-2xl border border-dashed border-white/30 text-center text-xs text-blue-100">Comic artwork unavailable</div>}
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total users" value={s.users} icon={Users} />
        <Stat label="Active users" value={s.activeUsers} icon={CheckCircle2} />
        <Stat label="Total comics" value={s.comics} icon={BookOpen} />
        <Stat label="Reader storybooks" value={s.storybooks} icon={FileText} />
        <Stat label="PDF uploads" value={s.jobs} icon={FileText} />
        <Stat label="Completed conversions" value={s.completed} icon={CheckCircle2} />
        <Stat label="Pending conversions" value={s.pending} icon={UploadCloud} />
        <Stat label="Cinematic videos" value={s.videos} icon={Sparkles} />
        <Stat label="Gross revenue" value={`₹${(s.revenue / 100).toFixed(2)}`} icon={IndianRupee} />
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="glass-card p-6">
          <h2 className="text-lg font-bold text-navy">Platform activity</h2>
          <div className="mt-6 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" fill="#165DFF" radius={[8,8,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="glass-card p-6">
          <h2 className="text-lg font-bold text-navy">Recent conversions</h2>
          <div className="mt-5 grid gap-3">
            {data.recentJobs.map((job) => (
              <div key={job._id} className="rounded-xl bg-slate-50 p-4">
                <p className="font-semibold text-navy">{job.book?.title || "Untitled"}</p>
                <div className="mt-2 flex justify-between text-xs text-slate-500"><span>{job.stage || job.status}</span><strong>{job.progress}%</strong></div>
                <div className="mt-2 h-2 rounded-full bg-slate-200"><div className="h-full rounded-full bg-royal" style={{ width: `${job.progress}%` }} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="glass-card mt-6 p-6">
        <h2 className="text-lg font-bold text-navy">Recent cinematic videos</h2>
        <div className="mt-5 grid gap-3">
          {data.recentVideos.map((job) => (
            <div key={job._id} className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
              <div><p className="font-semibold text-navy">{job.title}</p><p className="text-xs text-slate-500">{job.user?.email || "Unknown user"}</p></div>
              <span className="badge bg-blue-100 text-royal">{job.status}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="glass-card mt-6 p-6">
        <h2 className="text-lg font-bold text-navy">AI usage</h2>
        <p className="mt-3 text-sm text-slate-600">Recorded provider tokens: {(data.aiUsage?.inputTokens || 0).toLocaleString()} input · {(data.aiUsage?.outputTokens || 0).toLocaleString()} output.</p>
        <p className="mt-1 text-xs text-slate-500">Provider billing is authoritative; token counts are usage telemetry, not a fabricated cost estimate.</p>
      </div>
    </div>
  );
}

export function AdminUpload() {
  const [form, setForm] = useState({ title: "", description: "", author: "", category: "Adventure", language: "English", style: "Modern manga", pageLimit: 20 });
  const [pricing, setPricing] = useState({ bookPrice: "0", platformFee: "0" });
  const [file, setFile] = useState(null);
  const [cover, setCover] = useState(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [message, setMessage] = useState("");
  const [job, setJob] = useState(null);
  async function submit(event) {
    event.preventDefault();
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    body.append("bookPrice", String(Math.round(Number(pricing.bookPrice) * 100)));
    body.append("platformFee", String(Math.round(Number(pricing.platformFee) * 100)));
    body.append("pdf", file);
    if (cover) body.append("cover", cover);
    try {
      const { data } = await api.post("/books/upload", body, { headers: { "Content-Type": "multipart/form-data" } });
      setJob(data.job);
      setMessage("Upload accepted. Conversion is running in the background.");
    } catch (error) { setMessage(error.response?.data?.message || "Upload failed"); }
  }
  useEffect(() => {
    if (!job || ["completed", "failed"].includes(job.status)) return;
    const timer = setInterval(async () => {
      try { const { data } = await api.get(`/books/jobs/${job._id}`); setJob(data.job); }
      catch { clearInterval(timer); }
    }, 3000);
    return () => clearInterval(timer);
  }, [job]);
  const stages = ["queued", "extracting", "analyzing", "generating_characters", "generating_panels", "rendering", "completed"];
  return <div><h1 className="page-title">PDF to AI comic converter</h1><p className="page-subtitle">Upload the story and a cover image. The cover appears on the marketplace after publication.</p><div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]"><form className="glass-card grid gap-5 p-6" onSubmit={submit}>{Object.entries({ title: "Book title", author: "Author name", category: "Category", language: "Language", style: "Comic style" }).map(([key,label]) => <label key={key}>{label}<input className="input mt-1" required value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}<label>Description<textarea className="input mt-1 min-h-28" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><div className="grid gap-4 sm:grid-cols-2"><label>Book price (₹)<input className="input mt-1" type="number" min="0" step="0.01" value={pricing.bookPrice} onChange={(event) => setPricing({ ...pricing, bookPrice: event.target.value })} /></label><label>Platform fee (₹)<input className="input mt-1" type="number" min="0" step="0.01" value={pricing.platformFee} onChange={(event) => setPricing({ ...pricing, platformFee: event.target.value })} /></label></div><p className="-mt-3 text-xs text-slate-500">Listed total: ₹{(Number(pricing.bookPrice || 0) + Number(pricing.platformFee || 0)).toFixed(2)}</p><label>Generation limit (1–90 panels)<input className="input mt-1" type="number" min="1" max="90" value={form.pageLimit} onChange={(event) => setForm({ ...form, pageLimit: event.target.value })} /></label><label>Comic cover image<input className="input mt-1" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files[0]; setCover(file); setCoverPreview(file ? URL.createObjectURL(file) : ""); }} /></label>{coverPreview && <img src={coverPreview} alt="Cover preview" className="h-64 w-full rounded-2xl object-cover" />}<label>PDF file<input className="input mt-1" type="file" accept=".pdf,application/pdf" required onChange={(event) => setFile(event.target.files[0])} /></label><button className="btn-primary">Start AI conversion</button>{message && <p role="status" className="text-sm text-slate-600">{message}</p>}</form><div className="glass-card p-6"><h2 className="text-lg font-bold text-navy">Conversion status</h2>{job ? <><p className="mt-3 font-semibold">{job.stage || job.status}</p><div className="mt-4 h-3 rounded-full bg-slate-200"><div className="h-full rounded-full bg-gradient-to-r from-royal to-sky" style={{ width: `${job.progress}%` }} /></div><p className="mt-2 text-sm text-slate-500">{job.progress}% complete</p><div className="mt-6 grid gap-3">{stages.map((stage) => <div key={stage} className={`flex items-center gap-2 text-sm ${stages.indexOf(stage) <= stages.indexOf(job.status) ? "text-emerald-600" : "text-slate-400"}`}><CheckCircle2 size={17} />{stage.replaceAll("_", " ")}</div>)}</div>{job.error && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{job.error}</p>}</> : <p className="mt-4 text-sm text-slate-500">Upload a PDF to begin.</p>}</div></div></div>;
}

export function AdminBooks() {
  const [books, setBooks] = useState([]);
  const [message, setMessage] = useState("");
  useEffect(() => { api.get("/books/admin/all").then(({ data }) => setBooks(data.books)).catch(() => setBooks([])); }, []);
  async function save(book) {
    try { const { data } = await api.patch(`/books/admin/${book._id}`, book); setBooks((items) => items.map((item) => item._id === data.book._id ? data.book : item)); setMessage("Book updated."); }
    catch (error) { setMessage(error.response?.data?.message || "Update failed"); }
  }
  const coverUrl = (url) => url && !/^https?:\/\//i.test(url) ? new URL(url, import.meta.env.VITE_API_URL || "http://localhost:5000/api").toString() : url;
  return <div><h1 className="page-title">Manage comics</h1>{message && <p className="mt-4 text-sm text-royal">{message}</p>}<div className="mt-8 grid gap-6">{books.map((book) => <div className="glass-card grid gap-4 p-6 lg:grid-cols-[180px_1fr_150px_150px_150px]" key={book._id}><div className="h-52 overflow-hidden rounded-2xl bg-blue-100">{book.coverUrl ? <img src={coverUrl(book.coverUrl)} alt={`${book.title} cover`} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-sm font-bold text-royal">Cover pending</div>}</div><div><h2 className="font-bold text-navy">{book.title}</h2><p className="text-sm text-slate-500">{book.status} · {book.generationJob?.progress || 0}%</p><a href={`/admin/books/${book._id}/preview`} className="mt-3 inline-block text-sm font-bold text-royal">Preview comic</a><div className="mt-4 grid gap-2 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={book.featured} onChange={(event) => setBooks((items) => items.map((item) => item._id === book._id ? { ...item, featured: event.target.checked } : item))} />Featured</label><label className="flex items-center gap-2"><input type="checkbox" checked={book.trending} onChange={(event) => setBooks((items) => items.map((item) => item._id === book._id ? { ...item, trending: event.target.checked } : item))} />Trending</label><label className="flex items-center gap-2"><input type="checkbox" checked={book.popular} onChange={(event) => setBooks((items) => items.map((item) => item._id === book._id ? { ...item, popular: event.target.checked } : item))} />Popular</label></div></div><label>Book price<input className="input mt-1" type="number" value={book.bookPrice / 100} onChange={(event) => setBooks((items) => items.map((item) => item._id === book._id ? { ...item, bookPrice: Number(event.target.value) * 100 } : item))} /></label><label>Platform fee<input className="input mt-1" type="number" value={book.platformFee / 100} onChange={(event) => setBooks((items) => items.map((item) => item._id === book._id ? { ...item, platformFee: Number(event.target.value) * 100 } : item))} /></label><div><label>Discount %<input className="input mt-1" type="number" value={book.discount} onChange={(event) => setBooks((items) => items.map((item) => item._id === book._id ? { ...item, discount: Number(event.target.value) } : item))} /></label><label className="mt-3 block">Status<select className="input mt-1" value={book.status} onChange={(event) => setBooks((items) => items.map((item) => item._id === book._id ? { ...item, status: event.target.value } : item))}><option>draft</option><option>processing</option><option>published</option><option>archived</option></select></label><button className="btn-primary mt-3 w-full" onClick={() => save(book)}>Save</button></div></div>)}</div></div>;
}

export function AdminStoryBooks() {
  const [books, setBooks] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    api.get("/books/storybooks/admin/all")
      .then(({ data }) => setBooks(data.books))
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to load storybooks."));
  }, []);

  async function download(book) {
    setError("");
    try {
      const { data } = await api.get(`/books/storybooks/${book._id}/download`, { responseType: "blob" });
      const objectUrl = URL.createObjectURL(data);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = book.sourcePdfName || `${book.title}.pdf`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to download this PDF.");
    }
  }

  async function remove(book) {
    if (!window.confirm(`Delete "${book.title}" and its uploaded PDF?`)) return;
    setError("");
    try {
      await api.delete(`/books/storybooks/${book._id}`);
      setBooks((current) => current.filter((item) => item._id !== book._id));
      setMessage("Storybook removed.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to delete this storybook.");
    }
  }

  return <div>
    <h1 className="page-title">Reader storybooks</h1>
    <p className="page-subtitle">Monitor private PDF uploads, AI status, OCR use, and recorded token usage.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{message}</p>}
    <div className="mt-8 grid gap-5">
      {books.map((book) => {
        const job = book.generationJob;
        return <article className="glass-card grid gap-4 p-5 md:grid-cols-[1fr_auto]" key={book._id}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-navy">{book.title}</h2><span className="badge bg-blue-50 text-royal">{job?.status || book.status}</span></div>
            <p className="mt-1 truncate text-sm text-slate-500">{book.sourcePdfName} · {book.createdBy?.name || "Unknown user"} · {book.createdBy?.email || ""}</p>
            <p className="mt-2 text-xs text-slate-500">{job?.stage || "Queued"} · {job?.progress || 0}% · {job?.sourcePdfPages || "—"} pages · {job?.ocrUsed ? "OCR" : "text extraction"}</p>
            <p className="mt-1 text-xs text-slate-500">{(job?.inputTokens || 0).toLocaleString()} input tokens · {(job?.outputTokens || 0).toLocaleString()} output tokens{job?.generatedPages ? ` · ${job.generatedPages} book pages` : ""}</p>
            {job?.error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{job.error}</p>}
          </div>
          <div className="flex items-start gap-2"><button className="btn-ghost" onClick={() => download(book)}><Download size={17} />Download PDF</button><button className="btn-ghost !border-red-200 !text-red-700" onClick={() => remove(book)} disabled={["queued", "extracting", "analyzing", "rendering"].includes(job?.status)} aria-label={`Delete ${book.title}`}><Trash2 size={17} /></button></div>
        </article>;
      })}
      {!books.length && !error && <div className="glass-card p-10 text-center text-slate-500">No reader PDFs have been uploaded.</div>}
    </div>
  </div>;
}

export function AdminComicPreview() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get(`/books/admin/${id}/preview`).then(({ data }) => setData(data)).catch((err) => setError(err.response?.data?.message || "Preview unavailable")); }, [id]);
  if (error) return <div className="glass-card p-10 text-center text-red-700">{error}</div>;
  if (!data) return <div className="glass-card p-10 text-center">Loading comic preview...</div>;
  return <div><h1 className="page-title">{data.book.title}</h1><p className="page-subtitle">{data.book.status} preview · {data.pages.length} generated pages</p><div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{data.pages.map((page) => <div className="glass-card overflow-hidden" key={page._id}><img src={page.imageUrl} alt={`Page ${page.pageNumber}`} className="w-full" /><div className="p-4"><p className="text-xs font-bold text-royal">Page {page.pageNumber}</p><p className="mt-2 text-sm text-slate-600">{page.dialogue || page.sceneDescription}</p></div></div>)}</div>{!data.pages.length && <div className="glass-card mt-8 p-12 text-center text-slate-500">No generated pages are available yet.</div>}</div>;
}

export function AdminUsers() {
  const [users, setUsers] = useState([]);
  useEffect(() => { api.get("/admin/users").then(({ data }) => setUsers(data.users)).catch(() => setUsers([])); }, []);
  async function update(id, changes) { const { data } = await api.patch(`/admin/users/${id}`, changes); setUsers((items) => items.map((item) => item._id === id ? data.user : item)); }
  return <div><h1 className="page-title">User management</h1><div className="glass-card mt-8 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr><th className="p-4">Name</th><th>Email</th><th>Access</th><th>Status</th></tr></thead><tbody>{users.map((user) => <tr className="border-b" key={user._id}><td className="p-4 font-semibold">{user.name}</td><td>{user.email}</td><td><button className="badge bg-blue-100 text-royal" onClick={() => update(user._id, { accessPaid: !user.accessPaid })}>{user.accessPaid ? "Paid" : "Pending"}</button></td><td><button className="badge bg-slate-100" onClick={() => update(user._id, { isActive: !user.isActive })}>{user.isActive ? "Active" : "Disabled"}</button></td></tr>)}</tbody></table></div></div>;
}

export function AdminPayments() {
  const [payments, setPayments] = useState([]);
  useEffect(() => { api.get("/admin/payments").then(({ data }) => setPayments(data.payments)).catch(() => setPayments([])); }, []);
  return <div><h1 className="page-title">Payments</h1><div className="glass-card mt-8 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr><th className="p-4">User</th><th>Purpose</th><th>Amount</th><th>Status</th><th>Transaction</th></tr></thead><tbody>{payments.map((payment) => <tr className="border-b" key={payment._id}><td className="p-4">{payment.user?.email || payment.cashfreeCustomerEmail || "—"}</td><td>{payment.purpose}</td><td>₹{(payment.amount / 100).toFixed(2)}</td><td>{payment.status}</td><td className="max-w-xs truncate">{payment.cashfreeTransactionId || payment.razorpayPaymentId || "—"}</td></tr>)}</tbody></table></div></div>;
}

export function AdminSettings() {
  const [settings, setSettings] = useState({ platformAccessFee: 100, platformAccessDurationDays: 365, generationUnitLimit: 90000, generationUnitMeaning: "One AI input/output token", pdfMaxMb: 25, pdfMaxPages: 500, allowRegistration: true });
  const [limits, setLimits] = useState({ maxPdfMb: 25, maxPdfPages: 500 });
  const [message, setMessage] = useState("");
  useEffect(() => { api.get("/admin/settings").then(({ data }) => { if (data.settings) setSettings({ ...settings, ...data.settings }); if (data.limits) setLimits(data.limits); }).catch((error) => setMessage(error.response?.data?.message || "Unable to load settings.")); }, []);
  async function save(event) { event.preventDefault(); try { const { data } = await api.put("/admin/settings", settings); setSettings(data.settings); setMessage("Settings saved."); } catch (error) { setMessage(error.response?.data?.message || "Save failed"); } }
  return <div><h1 className="page-title">Platform settings</h1><form className="glass-card mt-8 max-w-2xl grid gap-5 p-6" onSubmit={save}><p className="rounded-xl bg-blue-50 p-4 text-sm text-blue-900">Comic entry is fixed at ₹1 through the Cashfree payment link. Manage its amount and return URL in Cashfree.</p><label>Platform pass duration (days)<input className="input mt-1" type="number" min="1" max="3650" value={settings.platformAccessDurationDays} onChange={(event) => setSettings({ ...settings, platformAccessDurationDays: Number(event.target.value) })} /></label><label>Generation unit limit (max 90,000)<input className="input mt-1" type="number" min="1" max="90000" value={settings.generationUnitLimit} onChange={(event) => setSettings({ ...settings, generationUnitLimit: Number(event.target.value) })} /></label><label>Generation unit definition<input className="input mt-1" value={settings.generationUnitMeaning} onChange={(event) => setSettings({ ...settings, generationUnitMeaning: event.target.value })} /></label><label>PDF maximum MB (server ceiling {limits.maxPdfMb} MB)<input className="input mt-1" type="number" min="1" max={limits.maxPdfMb} value={settings.pdfMaxMb} onChange={(event) => setSettings({ ...settings, pdfMaxMb: Number(event.target.value) })} /></label><label>PDF maximum pages (server ceiling {limits.maxPdfPages})<input className="input mt-1" type="number" min="1" max={limits.maxPdfPages} value={settings.pdfMaxPages} onChange={(event) => setSettings({ ...settings, pdfMaxPages: Number(event.target.value) })} /></label><label className="flex items-center gap-3"><input type="checkbox" checked={settings.allowRegistration} onChange={(event) => setSettings({ ...settings, allowRegistration: event.target.checked })} />Allow registration</label><button className="btn-primary">Save settings</button>{message && <p role="status" className="text-sm text-slate-600">{message}</p>}</form><p className="mt-3 max-w-2xl text-xs text-slate-500">The server-level PDF_MAX_MB and PDF_MAX_PAGES variables are hard ceilings. Lower per-platform limits take effect on the next upload request.</p></div>;
}

export function AdminCharacters() {
  const [form, setForm] = useState({
    slug: "",
    name: "",
    description: "",
    personality: "",
    abilities: "",
    clothing: "",
    facialFeatures: "",
    voiceSettings: '{"voice":"warm","pitch":0,"speed":1}',
    licenseStatus: "licensed",
    sourceName: "",
    sourceUrl: "",
    licenseNote: "",
    animations: "idle,walking,talking",
  });
  const [model, setModel] = useState(null);
  const [referenceImage, setReferenceImage] = useState(null);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (!model && !referenceImage) {
      setMessage("Select a reference image or GLB/GLTF model.");
      return;
    }
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    if (model) body.append("model", model);
    if (referenceImage) body.append("referenceImage", referenceImage);
    try {
      await api.post("/characters/admin", body, { headers: { "Content-Type": "multipart/form-data" } });
      setMessage("Authorized 3D character asset uploaded.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Character upload failed");
    }
  }

  return <div><h1 className="page-title">Character consistency library</h1><p className="page-subtitle">Upload authorized 2D references or GLB/GLTF assets and lock appearance details for generation.</p><form className="glass-card mt-8 max-w-2xl grid gap-5 p-6" onSubmit={submit}>{Object.entries({ slug: "Slug", name: "Character name", sourceName: "Asset source", sourceUrl: "License/source URL", licenseNote: "License note" }).map(([key, label]) => <label key={key}>{label}<input className="input mt-1" required value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}<label>Description<textarea className="input mt-1" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label>Personality (comma-separated)<input className="input mt-1" value={form.personality} onChange={(event) => setForm({ ...form, personality: event.target.value })} /></label><label>Abilities (comma-separated)<input className="input mt-1" value={form.abilities} onChange={(event) => setForm({ ...form, abilities: event.target.value })} /></label><label>Clothing (comma-separated)<input className="input mt-1" value={form.clothing} onChange={(event) => setForm({ ...form, clothing: event.target.value })} /></label><label>Facial features (comma-separated)<input className="input mt-1" value={form.facialFeatures} onChange={(event) => setForm({ ...form, facialFeatures: event.target.value })} /></label><label>Voice settings JSON<input className="input mt-1" value={form.voiceSettings} onChange={(event) => setForm({ ...form, voiceSettings: event.target.value })} /></label><label>Animation names<input className="input mt-1" value={form.animations} onChange={(event) => setForm({ ...form, animations: event.target.value })} /></label><label>License status<select className="input mt-1" value={form.licenseStatus} onChange={(event) => setForm({ ...form, licenseStatus: event.target.value })}><option value="licensed">Licensed</option><option value="original">Original</option></select></label><label>2D reference image<input className="input mt-1" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => setReferenceImage(event.target.files[0])} /></label><label>GLB or GLTF model (optional)<input className="input mt-1" type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" onChange={(event) => setModel(event.target.files[0])} /></label><button className="btn-primary">Save character reference</button>{message && <p className="text-sm text-slate-600">{message}</p>}</form></div>;
}

