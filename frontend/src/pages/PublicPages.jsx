import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Bot, BookOpen, Globe2, RotateCw, Search, ShieldCheck, Sparkles, WandSparkles } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api";
import ComicCard from "../components/ComicCard";
import CinematicWorld from "../components/CinematicWorld";
import AnimeHero from "../components/AnimeHero";

const features = [
  [Bot, "AI Comic Conversion", "Turn long-form stories into structured, illustrated comic narratives."],
  [BookOpen, "Immersive Reader", "Enjoy a cinematic page experience with progress and bookmarks."],
  [Globe2, "Original World", "Explore original characters and licensed assets."],
  [ShieldCheck, "Secure Access", "Protected purchases, verified payments, and role-based permissions."],
];

export function HomePage() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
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
    <>
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-white via-ice to-blue-100 px-5 py-14 md:py-20">
        <div className="orb left-[8%] top-20" /><div className="orb right-[12%] top-32" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.95fr_1.05fr]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65 }}>
            <span className="eyebrow"><Sparkles size={16} /> A new dimension of storytelling</span>
            <h1 className="mt-6 font-display text-5xl font-black leading-[1.05] tracking-tight text-navy md:text-7xl">Turn the page on <span className="gradient-text">ordinary.</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">Find your next favorite story, build a library that’s yours, and enjoy every page in a cinematic reader.</p>
            <div className="mt-8 flex flex-wrap gap-4"><Link to="/explore" className="btn-primary">Explore comics <ArrowRight size={18} /></Link><Link to="/register" className="btn-ghost">Join the community</Link></div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-4 text-sm text-slate-500"><span><strong className="block text-2xl text-navy">Creator-led</strong>Stories</span><span><strong className="block text-2xl text-navy">Secure</strong>Purchases</span><span><strong className="block text-2xl text-navy">Made for</strong>Readers</span></div>
          </motion.div>
          <AnimeHero />
        </div>
      </section>
      <section className="px-5 py-16 md:py-20"><div className="mx-auto max-w-7xl">
        {loading ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{[1,2,3,4].map((item) => <div key={item} className="overflow-hidden rounded-3xl border border-blue-100 bg-white"><div className="h-64 animate-pulse bg-gradient-to-br from-blue-100 to-slate-100" /><div className="space-y-3 p-5"><div className="h-4 w-1/3 animate-pulse rounded bg-blue-100" /><div className="h-6 w-3/4 animate-pulse rounded bg-blue-100" /><div className="h-4 w-full animate-pulse rounded bg-slate-100" /></div></div>)}</div> : loadError ? <div className="glass-card p-10 text-center"><BookOpen className="mx-auto text-royal" size={40} /><h2 className="mt-4 text-2xl font-black text-navy">The library is taking a moment</h2><p role="alert" className="mt-2 text-slate-500">{loadError}</p><button className="btn-primary mt-6" onClick={loadBooks}><RotateCw size={17} /> Try again</button></div> : !books.length ? <div className="glass-card overflow-hidden p-10 text-center md:p-16"><div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-blue-100 text-royal"><BookOpen size={36} /></div><span className="mt-6 inline-block text-xs font-bold uppercase tracking-[.2em] text-royal">A fresh chapter begins</span><h2 className="mt-3 text-3xl font-black text-navy md:text-4xl">Your next favorite story is on its way</h2><p className="mx-auto mt-3 max-w-lg text-slate-500">There aren’t any published comics just yet. When a creator publishes a book, it will appear here with its uploaded cover.</p><Link to="/explore" className="btn-ghost mt-6">Explore the library <ArrowRight size={17} /></Link></div> : rails.map(([title, description, items]) => items.length ? <div className="mb-14" key={title}><div className="flex items-end justify-between gap-4"><div><span className="text-xs font-bold uppercase tracking-[.2em] text-royal">{title}</span><h2 className="mt-2 text-3xl font-black tracking-tight text-navy md:text-4xl">{title}</h2><p className="mt-2 text-sm text-slate-500">{description}</p></div><Link to="/explore" className="mb-1 hidden shrink-0 items-center gap-2 font-bold text-royal transition hover:gap-3 md:flex">View all <ArrowRight size={18} /></Link></div><div className="mt-6 flex snap-x gap-5 overflow-x-auto pb-5">{items.map((book) => <div className="w-[260px] shrink-0 snap-start sm:w-[280px]" key={book._id}><ComicCard book={book} /></div>)}</div></div> : null)}
      </div></section>
      <section className="bg-navy px-5 py-20 text-white"><div className="mx-auto max-w-7xl"><div className="section-heading !text-left"><span className="text-sky">Built for readers</span><h2 className="text-white">Everything your story needs</h2></div><div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">{features.map(([Icon, title, text]) => <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl" key={title}><span className="feature-icon"><Icon /></span><h3 className="mt-5 text-xl font-bold">{title}</h3><p className="mt-3 text-sm leading-6 text-blue-100">{text}</p></div>)}</div></div></section>
    </>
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

