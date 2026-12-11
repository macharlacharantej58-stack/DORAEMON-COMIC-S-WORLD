import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Bot, BookOpen, CreditCard, Globe2, PlayCircle, RotateCw, Search, ShieldCheck, Sparkles, WandSparkles } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api";
import ComicCard from "../components/ComicCard";
import CinematicWorld from "../components/CinematicWorld";
import AnimeHero from "../components/AnimeHero";
import { CASHFREE_ENTRY_PAYMENT_URL } from "../services/payment";

const features = [
  [Bot, "AI Comic Conversion", "Turn long-form stories into structured, illustrated comic narratives."],
  [BookOpen, "Immersive Reader", "Enjoy a cinematic page experience with progress and bookmarks."],
  [Globe2, "Original World", "Explore original characters and licensed assets."],
  [ShieldCheck, "Secure Access", "Protected purchases, verified payments, and role-based permissions."],
];

export function HomePage() {
  const [books, setBooks] = useState([]);
  const [characters, setCharacters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [heroVideoUnavailable, setHeroVideoUnavailable] = useState(false);
  const loadBooks = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const { data } = await api.get("/books");
      setBooks(data.books);
    } catch (error) {
      setLoadError(error.response?.data?.message || "We couldn't load the comic library. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { loadBooks(); }, [loadBooks]);
  useEffect(() => {
    api.get("/characters")
      .then(({ data }) => setCharacters(data.characters.filter((character) => character.imageUrl && ["original", "licensed"].includes(character.licenseStatus)).slice(0, 6)))
      .catch(() => setCharacters([]));
  }, []);
  const featured = books.filter((book) => book.featured);
  const trending = books.filter((book) => book.trending);
  const popular = books.filter((book) => book.popular);
  const newestFirst = [...books].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const rails = [
    ["Featured Comics", "Handpicked for your next reading break", featured],
    ["New Releases", "Fresh stories, newly published", newestFirst.slice(0, 8)],
    ["Popular Comics", "Reader favorites from the collection", popular],
    ["Trending Comics", "Stories making their way around the world", trending],
    ["Recently Added", "More from the latest additions", newestFirst.slice(8, 16)],
  ];
  return (
    <main className="bg-[#07090e] text-white">
      <section className="relative isolate overflow-hidden bg-[#07090e] px-5 py-14 md:py-20">
        {!heroVideoUnavailable && <video
          className="absolute inset-0 z-0 h-full w-full object-cover"
          src="/assets/hero-video.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          onError={() => setHeroVideoUnavailable(true)}
        />}
        <div className="absolute inset-0 z-[1] bg-[#07090e]/75" />
        <div className="absolute inset-0 z-[2] bg-gradient-to-r from-[#07090e]/90 via-[#07090e]/65 to-[#07090e]/45" />
        <div className="orb left-[8%] top-20 z-[3] !bg-royal/20" /><div className="orb right-[12%] top-32 z-[3] !bg-sky/15" />
        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.95fr_1.05fr]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65 }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-300/20 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-[.18em] text-blue-200"><Sparkles size={16} /> A universe of stories</span>
            <h1 className="mt-6 max-w-2xl font-display text-5xl font-black leading-[1.05] tracking-tight text-white md:text-7xl">Welcome to <span className="gradient-text">Doraemon Comic &amp; World</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">Enter the magical world of comics, stories and adventures.</p>
            <div className="mt-8 flex flex-wrap gap-4"><Link to="/explore" className="btn-primary">Explore Comics <ArrowRight size={18} /></Link><Link to="/studio" className="btn-ghost !border-white/15 !bg-white/5 !text-white hover:!border-sky hover:!text-sky"><PlayCircle size={18} /> Watch Stories</Link></div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-4 text-sm text-slate-400"><span><strong className="block text-2xl text-white">Creator-led</strong>Stories</span><span><strong className="block text-2xl text-white">Secure</strong>Purchases</span><span><strong className="block text-2xl text-white">Made for</strong>Readers</span></div>
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: .6, delay: .25 }}
              className="mt-9 max-w-xl rounded-[1.75rem] border border-sky-300/25 bg-gradient-to-br from-blue-950/90 via-blue-900/80 to-sky-900/70 p-6 shadow-[0_18px_70px_rgba(14,116,230,.22)] backdrop-blur-xl sm:p-7"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-200/20 bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wide text-sky-100"><CreditCard size={15} /> Secure Cashfree entry</span>
              <p className="mt-4 text-sm font-bold text-blue-100">🎬 Welcome to Doraemon Comic World!</p>
              <h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">Unlock the Comic World</h2>
              <p className="mt-2 text-blue-100">Entry Fee: <strong className="text-white">₹1 Only</strong></p>
              <a
                href={CASHFREE_ENTRY_PAYMENT_URL}
                className="mt-5 flex min-h-14 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-blue-500 via-blue-600 to-sky-500 px-5 py-4 text-center text-base font-black tracking-wide text-white shadow-[0_0_30px_rgba(56,189,248,.42)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_0_44px_rgba(56,189,248,.65)] active:translate-y-0 active:scale-[.98] sm:text-lg"
              >
                PAY ₹1 &amp; ENTER
              </a>
              <p className="mt-3 text-center text-xs font-medium text-blue-100/80">Powered by Cashfree</p>
            </motion.div>
          </motion.div>
          <AnimeHero />
        </div>
      </section>
      <section className="border-y border-white/5 bg-[#090c14] px-5 py-16 md:py-20">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-amber-300">Character gallery</p><h2 className="mt-2 text-3xl font-black tracking-tight text-white md:text-4xl">Featured characters</h2><p className="mt-2 text-sm text-slate-400">Portraits added by the admin appear here.</p></div><Link to="/world" className="flex items-center gap-2 text-sm font-bold text-sky transition hover:gap-3">Explore the world <ArrowRight size={17} /></Link></div>
          {characters.length ? <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{characters.map((character) => <article key={character._id} className="overflow-hidden rounded-3xl border border-white/10 bg-white/[.04] shadow-xl shadow-black/20"><img src={assetUrl(character.imageUrl)} alt={character.name} loading="lazy" className="h-64 w-full object-cover" /><div className="p-5"><h3 className="text-lg font-bold text-white">{character.name}</h3><p className="mt-2 line-clamp-2 text-sm text-slate-400">{character.description || "Character profile"}</p></div></article>)}</div> : <div className="mt-8 rounded-3xl border border-dashed border-white/15 bg-white/[.03] p-8 text-center"><p className="font-semibold text-slate-200">No character portraits have been uploaded yet.</p><p className="mt-2 text-sm text-slate-400">Only admin-uploaded original or licensed character artwork will be shown here.</p></div>}
        </div>
      </section>
      <section className="px-5 py-16 md:py-20"><div className="mx-auto max-w-7xl">
        {loading ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{[1,2,3,4].map((item) => <div key={item} className="overflow-hidden rounded-3xl border border-white/10 bg-white/5"><div className="h-64 animate-pulse bg-gradient-to-br from-slate-800 to-slate-900" /><div className="space-y-3 p-5"><div className="h-4 w-1/3 animate-pulse rounded bg-slate-700" /><div className="h-6 w-3/4 animate-pulse rounded bg-slate-700" /><div className="h-4 w-full animate-pulse rounded bg-slate-800" /></div></div>)}</div> : loadError ? <div className="rounded-3xl border border-white/10 bg-white/5 p-10 text-center"><BookOpen className="mx-auto text-sky" size={40} /><h2 className="mt-4 text-2xl font-black text-white">The library is taking a moment</h2><p role="alert" className="mt-2 text-slate-400">{loadError}</p><button className="btn-primary mt-6" onClick={loadBooks}><RotateCw size={17} /> Try again</button></div> : !books.length ? <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#101827] to-[#0c1019] p-10 text-center md:p-16"><div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl border border-blue-300/20 bg-blue-400/10 text-sky"><BookOpen size={36} /></div><span className="mt-6 inline-block text-xs font-bold uppercase tracking-[.2em] text-amber-300">A fresh chapter begins</span><h2 className="mt-3 text-3xl font-black text-white md:text-4xl">Your next favorite story is on its way</h2><p className="mx-auto mt-3 max-w-lg text-slate-400">There aren’t any published comics just yet. When a creator publishes a book, it will appear here with its uploaded cover.</p><Link to="/explore" className="btn-ghost mt-6 !border-white/15 !bg-white/5 !text-white hover:!border-sky hover:!text-sky">Explore the library <ArrowRight size={17} /></Link></div> : rails.map(([title, description, items]) => items.length ? <div className="mb-14" key={title}><div className="flex items-end justify-between gap-4"><div><span className="text-xs font-bold uppercase tracking-[.2em] text-amber-300">{title}</span><h2 className="mt-2 text-3xl font-black tracking-tight text-white md:text-4xl">{title}</h2><p className="mt-2 text-sm text-slate-400">{description}</p></div><Link to="/explore" className="mb-1 hidden shrink-0 items-center gap-2 font-bold text-sky transition hover:gap-3 md:flex">View all <ArrowRight size={18} /></Link></div><div className="mt-6 flex snap-x gap-5 overflow-x-auto pb-5">{items.map((book) => <div className="w-[260px] shrink-0 snap-start sm:w-[280px]" key={book._id}><ComicCard book={book} dark /></div>)}</div></div> : null)}
      </div></section>
      <section className="bg-[#0b1020] px-5 py-16 text-white md:py-20"><div className="mx-auto max-w-7xl"><div className="section-heading !text-left"><span className="!text-sky">Made for readers</span><h2 className="!text-white">A better way to enjoy every story</h2></div><div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">{features.map(([Icon, title, text]) => <div className="rounded-3xl border border-white/10 bg-white/[.04] p-6 backdrop-blur-xl" key={title}><span className="feature-icon !bg-blue-400/10 !text-sky"><Icon /></span><h3 className="mt-5 text-xl font-bold">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-300">{text}</p></div>)}</div></div></section>
      <section className="px-5 py-16 md:py-20"><div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 rounded-[2rem] border border-amber-300/20 bg-[radial-gradient(ellipse_at_80%_50%,rgba(22,93,255,.2),transparent_45%),linear-gradient(120deg,#101827,#0b1020)] p-8 md:flex-row md:items-center md:p-12"><div><span className="text-xs font-bold uppercase tracking-[.2em] text-amber-300">Premium membership</span><h2 className="mt-3 max-w-2xl text-3xl font-black text-white md:text-4xl">Make room for another adventure.</h2><p className="mt-3 max-w-xl text-slate-300">Build your library, keep your reading progress, and return to stories you love.</p></div><Link to="/register" className="btn-primary shrink-0">Become a member <ArrowRight size={18} /></Link></div></section>
    </main>
  );
}

export function ExplorePage() {
  const [books, setBooks] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  useEffect(() => { api.get("/books").then(({ data }) => setBooks(data.books)).catch(() => setBooks([])); }, []);
  const categories = ["All", ...new Set(books.map((book) => book.category).filter(Boolean))];
  const filtered = books.filter((book) => `${book.title} ${book.description || ""} ${book.category || ""}`.toLowerCase().includes(query.toLowerCase()) && (category === "All" || book.category === category));
  return <section className="min-h-[70vh] px-5 py-16"><div className="mx-auto max-w-7xl"><div className="section-heading"><span>Comic library</span><h2>Explore every universe</h2></div><div className="mt-8 flex flex-col gap-3 md:flex-row"><div className="relative max-w-xl flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} /><input className="input pl-11" placeholder="Search title, description or category..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><select className="input max-w-xs" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></div><div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">{filtered.map((book) => <ComicCard key={book._id} book={book} />)}</div>{!filtered.length && <div className="glass-card mt-10 p-12 text-center"><BookOpen className="mx-auto text-royal" size={42} /><p className="mt-4 font-bold text-navy">No comics match this view</p><p className="mt-2 text-sm text-slate-500">Try another search or category. Admin-published books appear automatically.</p></div>}</div></section>;
}

const originalCharacters = [
  ["doraemon", "Doraemon", "The inventive blue companion", "🔵"],
  ["nobita", "Nobita", "An imaginative dreamer", "🟡"],
  ["shizuka", "Shizuka", "A kind and talented friend", "🌸"],
  ["gian", "Gian", "A bold, loyal powerhouse", "🟠"],
  ["suneo", "Suneo", "A clever, stylish storyteller", "🟢"],
  ["dekisugi", "Dekisugi", "A thoughtful academic", "🟣"],
];

function assetUrl(url) {
  if (!url) return undefined;
  return new URL(url, import.meta.env.VITE_API_URL || "http://localhost:5000/api").toString();
}

export function WorldPage() {
  const [characters, setCharacters] = useState(originalCharacters);
  const [selected, setSelected] = useState(originalCharacters[0]);
  useEffect(() => {
    api.get("/characters").then(({ data }) => {
      if (!data.characters.length) return;
      setCharacters(data.characters.map((character) => [character.slug, character.name, character.description, character.imageUrl ? <img src={assetUrl(character.imageUrl)} alt="" className="h-14 w-14 rounded-xl object-cover" /> : "◉", character]));
      setSelected([data.characters[0].slug, data.characters[0].name, data.characters[0].description, "◉", data.characters[0]]);
    }).catch(() => {});
  }, []);
  const character = selected[4];
  return <section className="min-h-[80vh] px-5 py-16"><div className="mx-auto max-w-7xl"><div className="section-heading"><span>Cinematic original scene</span><h2>Doraemon World 🌍</h2><p>A moonlit 3D composition built with original characters and no copied artwork.</p></div><div className="mt-10 h-[620px] overflow-hidden rounded-[2.5rem] border border-blue-200/30 bg-navy shadow-glow"><CinematicWorld /></div><div className="mt-14 section-heading"><span>Authorized character showcase</span><h3 className="mt-3 text-3xl font-black text-navy">Choose a character</h3></div><div className="mt-8 grid gap-8 lg:grid-cols-[1fr_420px]"><div className="glass-card h-[540px] overflow-hidden"><ThreeScene interactive modelUrl={assetUrl(character?.modelUrl)} characterSlug={selected[0]} /></div><div className="grid gap-3">{characters.map((item) => <button key={item[0]} onClick={() => setSelected(item)} className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition ${selected[0] === item[0] ? "border-royal bg-blue-50" : "border-slate-200 bg-white"}`}><span className="grid h-14 w-14 place-items-center rounded-2xl bg-ice text-3xl">{item[3]}</span><span><strong className="block text-navy">{item[1]}</strong><small className="text-slate-500">{item[2]}</small></span></button>)}</div></div><div className="glass-card mt-8 p-8"><h3 className="text-2xl font-bold text-navy">{selected[1]}</h3><p className="mt-3 text-slate-600">{selected[2]}</p>{character?.licenseNote && <p className="mt-4 text-sm text-slate-500">Asset license: {character.licenseNote}</p>}</div></div></section>;
}

export function AboutPage() {
  return <section className="px-5 py-20"><div className="mx-auto max-w-5xl"><div className="section-heading"><span>About us</span><h2>Doraemon Comic & World</h2></div><div className="mt-12 grid gap-8 md:grid-cols-2"><div className="glass-card p-8"><div className="grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-royal to-sky text-4xl font-black text-white">MC</div><h3 className="mt-6 text-2xl font-bold text-navy">M. Charan Tej</h3><p className="text-royal">Founder</p><p className="mt-4 text-slate-600">Building an accessible, secure and imaginative reading platform through full-stack development, AI and 3D web technology.</p></div><div className="glass-card p-8"><WandSparkles className="text-royal" /><h3 className="mt-5 text-2xl font-bold text-navy">Our mission</h3><p className="mt-4 leading-7 text-slate-600">Make stories more interactive, empower creators with responsible AI tools, and provide a polished reading experience that respects copyright and user privacy.</p><div className="mt-6 grid gap-2 text-sm text-slate-600"><p><strong>Technology:</strong> MERN, Artificial Intelligence, 3D Web</p><p><strong>Contact:</strong> +91 81061 97764</p><p><strong>Email:</strong> Marcharalacharantej@gmail.com</p></div></div></div></div></section>;
}

