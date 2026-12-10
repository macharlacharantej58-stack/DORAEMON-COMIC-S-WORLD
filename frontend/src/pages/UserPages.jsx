import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BookOpen, Heart, IndianRupee, Library, PlayCircle, TrendingUp } from "lucide-react";
import api from "../services/api";
import ComicCard from "../components/ComicCard";

function Stat({ label, value, icon: Icon }) { return <div className="glass-card p-5"><div className="flex items-center justify-between"><span className="text-sm text-slate-500">{label}</span><span className="feature-icon !h-10 !w-10"><Icon size={18} /></span></div><strong className="mt-4 block text-3xl text-navy">{value}</strong></div>; }

export function DashboardPage() {
  const [books, setBooks] = useState([]);
  const [data, setData] = useState({ favorites: [], progress: [] });
  const [recentVideo, setRecentVideo] = useState(null);
  const [coverUnavailable, setCoverUnavailable] = useState(false);
  useEffect(() => { Promise.all([api.get("/books"), api.get("/user/dashboard")]).then(([a,b]) => { setBooks(a.data.books); setData(b.data); }).catch(() => {}); }, []);
  useEffect(() => {
    api.get("/videos").then(({ data: result }) => {
      setRecentVideo(result.jobs.find((job) => job.status === "succeeded" && job.videoUrl) || null);
    }).catch(() => setRecentVideo(null));
  }, []);
  return <div>
    <div className="dashboard-entrance grid items-center gap-6 overflow-hidden rounded-3xl bg-gradient-to-r from-navy to-royal p-6 text-white sm:grid-cols-[1fr_auto] sm:p-8">
      <div>
        <p className="text-sm text-blue-200">Your reading universe</p>
        <h1 className="mt-2 text-3xl font-black">Continue your next adventure</h1>
        <p className="mt-3 max-w-xl text-blue-100">Discover, collect, and read published comics in a cinematic experience.</p>
      </div>
      {!coverUnavailable ? <img
        src="/assets/comic-cover.png"
        alt="Doraemon comic artwork"
        onError={() => setCoverUnavailable(true)}
        className="mx-auto max-h-40 w-full max-w-40 rounded-2xl object-contain drop-shadow-2xl sm:mx-0"
      /> : <div className="grid h-32 w-32 place-items-center rounded-2xl border border-dashed border-white/30 text-center text-xs text-blue-100">Comic artwork unavailable</div>}
    </div>
    <section className="mt-6 flex flex-col items-start justify-between gap-4 rounded-3xl border border-blue-100 bg-white p-5 sm:flex-row sm:items-center">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-royal">Digital library</p><h2 className="mt-1 text-lg font-bold text-navy">Create and continue your PDF storybooks</h2><p className="mt-1 text-sm text-slate-500">Your dashboard and private reader remain available after sign-in.</p></div>
      <Link to="/storybooks" className="btn-primary shrink-0"><BookOpen size={18} />My storybooks</Link>
    </section>
    {recentVideo ? <section className="glass-card mt-6 overflow-hidden !border-white/10 !bg-[#0b1020] p-5 text-white sm:p-7"><div className="mb-4 flex items-center gap-3"><PlayCircle className="text-sky" /><div><p className="text-xs font-bold uppercase tracking-[.18em] text-sky">Your latest story</p><h2 className="mt-1 text-xl font-bold text-white">{recentVideo.title}</h2></div></div><video className="max-h-[520px] w-full rounded-2xl bg-black object-contain" src={recentVideo.videoUrl} controls playsInline preload="metadata" /></section> : <section className="mt-6 flex flex-col items-start justify-between gap-5 rounded-3xl border border-blue-100 bg-white p-6 sm:flex-row sm:items-center"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-royal">Story studio</p><h2 className="mt-2 text-xl font-bold text-navy">Your video stories will appear here</h2><p className="mt-1 text-sm text-slate-500">Create a video in the studio to watch it from your dashboard.</p></div><Link to="/studio" className="btn-primary shrink-0"><PlayCircle size={18} /> Open studio</Link></section>}
    <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Published comics" value={books.length} icon={BookOpen} /><Stat label="Wishlist" value={data.favorites.length} icon={Heart} /><Stat label="Recently read" value={data.progress.length} icon={TrendingUp} /><Stat label="Library" value={data.progress.length} icon={Library} /></div>
    <h2 className="mt-10 text-2xl font-bold text-navy">Continue reading</h2>
    <div className="mt-5 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{data.progress.map(({ book }) => book && <ComicCard key={book._id} book={book} />)}</div>
    {!data.progress.length && <p className="mt-4 text-sm text-slate-500">Your recently read comics will appear here.</p>}
    <h2 className="mt-10 text-2xl font-bold text-navy">Featured for you</h2>
    <div className="mt-5 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{books.slice(0,3).map((book) => <ComicCard key={book._id} book={book} />)}</div>
  </div>;
}

export function WishlistPage() {
  const [favorites, setFavorites] = useState([]);
  useEffect(() => { api.get("/user/dashboard").then(({ data }) => setFavorites(data.favorites)).catch(() => setFavorites([])); }, []);
  return <div><h1 className="page-title">Wishlist</h1><p className="page-subtitle">Comics saved for later.</p><div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{favorites.map(({ book }) => book && <ComicCard key={book._id} book={book} />)}</div>{!favorites.length && <div className="glass-card mt-8 p-12 text-center text-slate-500">Your wishlist is empty. Save comics from their detail page.</div>}</div>;
}

export function LibraryPage() {
  const [purchases, setPurchases] = useState([]);
  useEffect(() => { api.get("/payments/purchases").then(({ data }) => setPurchases(data.purchases)).catch(() => setPurchases([])); }, []);
  return <div><h1 className="page-title">My Library</h1><p className="page-subtitle">Your verified purchases, ready to read.</p><div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{purchases.map(({ book }) => book && <ComicCard key={book._id} book={book} />)}</div>{!purchases.length && <div className="glass-card mt-8 p-12 text-center text-slate-500">No purchased books yet. Explore the library to add your first comic.</div>}</div>;
}

export function PaymentsPage() {
  const [payments, setPayments] = useState([]);
  useEffect(() => { api.get("/payments/history").then(({ data }) => setPayments(data.payments)).catch(() => setPayments([])); }, []);
  return <div><h1 className="page-title">Payment History</h1><div className="glass-card mt-8 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr><th className="p-4">Purpose</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{payments.map((payment) => <tr className="border-b last:border-0" key={payment._id}><td className="p-4 font-semibold">{payment.purpose === "platform_access" ? "Platform access" : "Book purchase"}</td><td>{new Date(payment.createdAt).toLocaleDateString()}</td><td>₹{(payment.amount / 100).toFixed(2)}</td><td><span className={`badge ${payment.status === "paid" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{payment.status}</span></td></tr>)}</tbody></table>{!payments.length && <p className="p-8 text-center text-slate-500">No payment records.</p>}</div></div>;
}

export function BookPage() {
  const { id } = useParams();
  const [book, setBook] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [favorite, setFavorite] = useState(false);
  useEffect(() => { api.get(`/books/${id}`).then(({ data }) => setBook(data.book)).catch((err) => setError(err.response?.data?.message || "Book unavailable")); }, [id]);
  async function buy() {
    setBusy(true); setError("");
    try {
      if (!window.Razorpay) { const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js"; document.body.appendChild(script); await new Promise((resolve, reject) => { script.onload = resolve; script.onerror = reject; }); }
      const { data } = await api.post(`/payments/book/${id}/order`);
      const checkout = new window.Razorpay({
        key: data.keyId,
        amount: data.order.amount,
        currency: data.order.currency,
        order_id: data.order.id,
        name: "Doraemon Comic & World",
        handler: async (response) => { await api.post("/payments/verify", response); window.location.href = `/reader/${id}`; },
        modal: { ondismiss: () => api.post("/payments/cancel", { orderId: data.order.id }).catch(() => {}) },
        theme: { color: "#165DFF" },
      });
      checkout.on("payment.failed", (response) => api.post("/payments/failure", { orderId: data.order.id, reason: response.error?.description }).catch(() => {}));
      checkout.open();
    } catch (err) { setError(err.response?.data?.message || "Unable to start purchase"); } finally { setBusy(false); }
  }
  async function toggleFavorite() {
    try {
      if (favorite) await api.delete(`/user/favorites/${id}`);
      else await api.post(`/user/favorites/${id}`);
      setFavorite(!favorite);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update wishlist");
    }
  }
  if (!book) return <div className="min-h-[60vh] p-10 text-center">{error || "Loading..."}</div>;
  const cover = book.coverUrl && !/^https?:\/\//i.test(book.coverUrl) ? new URL(book.coverUrl, import.meta.env.VITE_API_URL || "http://localhost:5000/api").toString() : book.coverUrl;
  return <section className="px-5 py-16"><div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[380px_1fr]"><div className="glass-card h-[520px] overflow-hidden">{cover ? <img src={cover} className="h-full w-full object-cover" alt={`${book.title} cover`} /> : <div className="grid h-full place-items-center bg-gradient-to-br from-blue-100 to-white text-royal"><div className="text-center"><BookOpen size={64} className="mx-auto" /><p className="mt-4 font-bold">Cover not uploaded</p></div></div>}</div><div><span className="eyebrow">{book.category}</span><h1 className="mt-5 text-5xl font-black text-navy">{book.title}</h1><p className="mt-4 text-lg leading-8 text-slate-600">{book.description}</p><div className="mt-8 grid gap-3 rounded-2xl bg-ice p-6 text-sm"><p className="flex justify-between"><span>Book price</span><strong>₹{(book.bookPrice / 100).toFixed(2)}</strong></p><p className="flex justify-between"><span>Platform fee</span><strong>₹{(book.platformFee / 100).toFixed(2)}</strong></p>{book.discount > 0 && <p className="flex justify-between text-emerald-600"><span>Discount</span><strong>{book.discount}%</strong></p>}<p className="flex justify-between border-t border-blue-200 pt-3 text-lg"><span>Total</span><strong>₹{(book.totalPrice / 100).toFixed(2)}</strong></p></div>{error && <p className="mt-4 text-sm text-red-700">{error}</p>}<div className="mt-6 flex flex-wrap gap-3"><button className="btn-primary" onClick={buy} disabled={busy}><IndianRupee size={18} />{busy ? "Opening..." : "Buy now"}</button><button className={`btn-ghost ${favorite ? "!border-royal !text-royal" : ""}`} onClick={toggleFavorite}><Heart size={18} fill={favorite ? "currentColor" : "none"} />{favorite ? "Saved" : "Add to wishlist"}</button><Link to={`/reader/${id}`} className="btn-ghost">Open reader</Link></div></div></div></section>;
}

export function ProfilePage() {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const { user, updateUser } = useAuth();
  useEffect(() => setName(user?.name || ""), [user]);
  async function save(event) { event.preventDefault(); try { const { data } = await api.patch("/auth/profile", { name }); updateUser(data.user); setMessage("Profile updated."); } catch (err) { setMessage(err.response?.data?.message || "Unable to update profile"); } }
  return <div><h1 className="page-title">Profile & Settings</h1><form onSubmit={save} className="glass-card mt-8 max-w-xl p-8"><label>Display name<input className="input mt-2" value={name} onChange={(event) => setName(event.target.value)} required /></label><label className="mt-5 block">Email<input className="input mt-2" value={user?.email || ""} disabled /></label><button className="btn-primary mt-6">Save changes</button>{message && <p className="mt-4 text-sm text-slate-600">{message}</p>}</form></div>;
}

