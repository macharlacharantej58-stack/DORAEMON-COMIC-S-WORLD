import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Download, FileText, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../store/auth";

const activeStatuses = ["queued", "extracting", "analyzing", "generating_characters", "generating_panels", "rendering"];

function formatBytes(bytes) {
  if (!bytes) return "Size unavailable";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function StoryBooksPage() {
  const updateUser = useAuth((state) => state.updateUser);
  const fileInputRef = useRef(null);
  const [books, setBooks] = useState([]);
  const [limits, setLimits] = useState({ maxFileSizeMb: 25, maxPages: 500, requiresPlatformAccess: false, requiresEmailVerification: false });
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [language, setLanguage] = useState("English");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const { data } = await api.get("/books/storybooks");
    setBooks(data.books);
  }, []);

  useEffect(() => {
    Promise.all([refresh(), api.get("/books/storybooks/limits")])
      .then(async ([, limitsResponse]) => {
        let currentLimits = limitsResponse.data;
        if (currentLimits.requiresPlatformAccess && !currentLimits.requiresEmailVerification) {
          try {
            await api.post("/payments/access/recover");
            currentLimits = (await api.get("/books/storybooks/limits")).data;
          } catch (requestError) {
            setError(requestError.response?.data?.message || "Unable to verify an existing Cashfree payment.");
          }
        }
        setLimits(currentLimits);
        const currentUser = useAuth.getState().user;
        if (currentUser) {
          updateUser({
            ...currentUser,
            accessPaid: currentLimits.accessPaid,
            accessExpiresAt: currentLimits.accessExpiresAt,
            emailVerified: currentLimits.emailVerified,
          });
        }
      })
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to load your storybooks."))
      .finally(() => setLoading(false));
  }, [refresh, updateUser]);

  const processing = books.some((book) => activeStatuses.includes(book.generationJob?.status));
  useEffect(() => {
    if (!processing) return undefined;
    const timer = window.setInterval(() => {
      refresh().catch((requestError) => setError(requestError.response?.data?.message || "Unable to refresh processing status."));
    }, 5000);
    return () => window.clearInterval(timer);
  }, [processing, refresh]);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!file || !/\.pdf$/i.test(file.name)) {
      setError("Choose a PDF file to upload.");
      return;
    }
    if (file.size > limits.maxFileSizeMb * 1024 * 1024) {
      setError(`This PDF exceeds the ${limits.maxFileSizeMb} MB limit.`);
      return;
    }
    if (!rightsConfirmed) {
      setError("Confirm that you own this PDF or have permission to process it.");
      return;
    }

    const body = new FormData();
    body.append("pdf", file);
    if (title.trim()) body.append("title", title.trim());
    body.append("author", author);
    body.append("language", language);
    body.append("rightsConfirmed", "true");
    setBusy(true);
    setUploadProgress(0);
    try {
      await api.post("/books/storybooks/upload", body, {
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) setUploadProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
        },
      });
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setTitle("");
      setAuthor("");
      setRightsConfirmed(false);
      setMessage("PDF uploaded. Story extraction and book generation have started.");
      await refresh();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "PDF upload failed. Try again after checking your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadPdf(book) {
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
      setError(requestError.response?.data?.message || "Unable to download the original PDF.");
    }
  }

  async function removeBook(book) {
    if (!window.confirm(`Delete "${book.title}" and its private PDF? This cannot be undone.`)) return;
    setError("");
    try {
      await api.delete(`/books/storybooks/${book._id}`);
      setBooks((current) => current.filter((item) => item._id !== book._id));
      setMessage("Storybook and uploaded PDF deleted.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to delete this storybook.");
    }
  }

  async function retry(book) {
    setError("");
    try {
      await api.post(`/books/storybooks/${book._id}/retry`);
      await refresh();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to retry storybook generation.");
    }
  }

  return (
    <div>
      <header className="dashboard-entrance rounded-3xl bg-gradient-to-r from-navy via-blue-900 to-royal p-6 text-white sm:p-8">
        <p className="text-sm font-bold uppercase tracking-[.18em] text-sky">Private digital library</p>
        <h1 className="mt-2 text-3xl font-black sm:text-4xl">Your PDF storybooks</h1>
        <p className="mt-3 max-w-2xl text-blue-100">Upload a PDF you have permission to process. The original story stays intact while AI adds a table of contents, chapter summaries, and grounded character notes.</p>
      </header>

      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{message}</p>}

      <form className="glass-card mt-6 grid gap-5 p-5 sm:p-7" onSubmit={submit}>
        <div>
          <h2 className="text-xl font-bold text-navy">Create a storybook</h2>
          <p className="mt-1 text-sm text-slate-500">PDF limit: {limits.maxFileSizeMb} MB · {limits.maxPages} pages · AI processing requires an active platform pass and configured backend AI.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label>Book title (optional)<input className="input mt-1" maxLength="200" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Uses the PDF filename if left blank" /></label>
          <label>Author (optional)<input className="input mt-1" maxLength="120" value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
          <label>Story language<select className="input mt-1" value={language} onChange={(event) => setLanguage(event.target.value)}><option>English</option><option>Telugu</option><option>Auto detect</option></select></label>
          <label>PDF file<input ref={fileInputRef} className="input mt-1" type="file" accept=".pdf,application/pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>
        </div>
        {file && <p className="text-sm text-slate-500">{file.name} · {formatBytes(file.size)}</p>}
        <label className="flex items-start gap-3 text-sm text-slate-600"><input className="mt-1" type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} />I own this PDF or have permission to upload it and use AI processing on its contents.</label>
        {busy && <div aria-live="polite"><div className="h-2 overflow-hidden rounded-full bg-blue-100"><div className="h-full bg-royal transition-all" style={{ width: `${uploadProgress}%` }} /></div><p className="mt-2 text-xs text-slate-500">Uploading PDF: {uploadProgress}%</p></div>}
        {limits.requiresEmailVerification && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Verify your account email before Cashfree payment recovery or AI processing. Your reader dashboard and existing books remain accessible.</p>}
        {limits.requiresPlatformAccess && !limits.requiresEmailVerification && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">An active platform pass is required for AI processing. Your reader dashboard and existing books remain accessible. <Link className="font-bold underline" to="/payment">View access options</Link></p>}
        <button className="btn-primary w-fit" disabled={busy || limits.requiresPlatformAccess}><UploadCloud size={18} />{busy ? "Uploading..." : "Upload and generate"}</button>
      </form>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 className="text-2xl font-black text-navy">Your library</h2><p className="mt-1 text-sm text-slate-500">Processing status, reading progress, and private PDF actions.</p></div>
          <button className="btn-ghost" onClick={() => refresh().catch((requestError) => setError(requestError.response?.data?.message || "Refresh failed"))}><RefreshCw size={17} />Refresh</button>
        </div>
        {loading ? <div className="glass-card mt-5 p-10 text-center text-slate-500">Loading your storybooks...</div> : books.length ? <div className="mt-5 grid gap-5 xl:grid-cols-2">
          {books.map((book) => {
            const job = book.generationJob;
            const status = job?.status || book.status;
            return <article className="glass-card overflow-hidden p-5 sm:p-6" key={book._id}>
              <div className="flex items-start gap-4">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-blue-50 text-royal"><FileText size={25} /></span>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-lg font-bold text-navy">{book.title}</h3><span className="badge bg-blue-50 text-royal">{status}</span></div><p className="mt-1 truncate text-sm text-slate-500">{book.sourcePdfName} · {formatBytes(book.sourcePdfSizeBytes)}</p><p className="mt-2 text-xs text-slate-500">{job?.sourcePdfPages ? `${job.sourcePdfPages} PDF pages` : "PDF page count pending"} · {job?.ocrUsed ? "OCR used" : "Text extraction"}{job?.inputTokens ? ` · ${job.inputTokens + (job.outputTokens || 0)} AI tokens` : ""}</p></div>
              </div>
              {activeStatuses.includes(status) && <div className="mt-5"><div className="flex justify-between gap-3 text-xs text-slate-500"><span>{job?.stage || "Queued"}</span><span>{job?.progress || 0}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-100"><div className="h-full bg-royal transition-all" style={{ width: `${job?.progress || 0}%` }} /></div></div>}
              {status === "failed" && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"><p>{job?.error || "Generation failed."}</p><button className="mt-2 inline-flex items-center gap-2 font-bold" onClick={() => retry(book)}><RefreshCw size={15} />Retry processing</button></div>}
              {status === "completed" && <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"><p>{book.summary || "Your source PDF is ready to read."}</p><p className="mt-2 text-xs">{book.chapters?.length || 0} chapters · {book.storyCharacters?.length || 0} identified characters{book.readingProgress ? ` · ${book.readingProgress.progressPercent}% read` : ""}</p></div>}
              <div className="mt-5 flex flex-wrap gap-2">
                {status === "completed" && <Link className="btn-primary" to={`/storybooks/${book._id}/read`}><BookOpen size={17} />Read book</Link>}
                <button className="btn-ghost" onClick={() => downloadPdf(book)}><Download size={17} />Download PDF</button>
                <button className="btn-ghost !border-red-200 !text-red-700 hover:!border-red-500" onClick={() => removeBook(book)} disabled={activeStatuses.includes(status)}><Trash2 size={17} />Delete</button>
              </div>
            </article>;
          })}
        </div> : <div className="glass-card mt-5 p-10 text-center"><BookOpen className="mx-auto text-royal" size={40} /><h3 className="mt-4 font-bold text-navy">Your library is ready</h3><p className="mt-2 text-sm text-slate-500">Upload an authorized PDF to create your first digital storybook.</p></div>}
      </section>
    </div>
  );
}