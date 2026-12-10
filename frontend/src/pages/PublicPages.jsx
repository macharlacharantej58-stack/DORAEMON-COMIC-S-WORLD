import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Bot, BookOpen, Globe2, Search, ShieldCheck, Sparkles, WandSparkles } from "lucide-react";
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
  useEffect(() => {
    api.get("/books").then(({ data }) => setBooks(data.books)).catch(() => setBooks([])).finally(() => setLoading(false));
  }, []);
  const featured = books.filter((book) => book.featured);
  const trending = books.filter((book) => book.trending);
  const popular = books.filter((book) => book.popular);
  const recentlyAdded = [...books].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const rails = [
    ["Featured Comics", featured.length ? featured : books.slice(0, 8)],
    ["New Releases", recentlyAdded.slice(0, 8)],
    ["Popular Comics", popular.length ? popular : books.slice(8, 16)],
    ["Trending Comics", trending.length ? trending : books.slice(16, 24)],
  ];
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-white via-ice to-blue-100 px-5 py-20 lg:py-28">
        <div className="orb left-[8%] top-20" /><div className="orb right-[12%] top-32" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
            <span className="eyebrow"><Sparkles size={16} /> A new dimension of storytelling</span>
            <h1 className="mt-6 font-display text-5xl font-black leading-[1.05] text-navy md:text-7xl">Discover your next <span className="gradient-text">comic adventure.</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">Explore premium comic stories, build your library and read every page in a cinematic experience.</p>
            <div className="mt-8 flex flex-wrap gap-4"><Link to="/explore" className="btn-primary">Explore comics <ArrowRight size={18} /></Link><Link to="/register" className="btn-ghost">Create free account</Link></div>
            <div className="mt-10 flex gap-8 text-sm text-slate-500"><span><strong className="block text-2xl text-navy">Curated</strong>Stories</span><span><strong className="block text-2xl text-navy">Secure</strong>Purchases</span><span><strong className="block text-2xl text-navy">Premium</strong>Reading</span></div>
          </motion.div>
          <AnimeHero />
        </div>
      </section>
      <section className="px-5 py-16"><div className="mx-auto max-w-7xl">
        {loading ? <div className="grid gap-6 md:grid-cols-3">{[1,2,3].map((item) => <div key={item} className="h-96 animate-pulse rounded-3xl bg-blue-100" />)}</div> : !books.length ? <div className="glass-card overflow-hidden p-10 text-center"><div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-blue-100 text-royal"><BookOpen size={36} /></div><h2 className="mt-6 text-3xl font-black text-navy">The first comic is coming soon</h2><p className="mx-auto mt-3 max-w-lg text-slate-500">The library is ready. Published comics and their admin-uploaded covers will appear here automatically.</p><Link to="/register" className="btn-primary mt-6">Join the community</Link></div> : rails.map(([title, items]) => items.length ? <div className="mb-14" key={title}><div className="flex items-end justify-between"><div><span className="text-sm font-bold uppercase tracking-[.18em] text-royal">{title}</span><h2 className="mt-2 text-3xl font-black text-navy">{title}</h2></div><Link to="/explore" className="hidden items-center gap-2 font-bold text-royal md:flex">View all <ArrowRight size={18} /></Link></div><div className="mt-6 flex snap-x gap-5 overflow-x-auto pb-5">{items.map((book) => <div className="w-[280px] shrink-0 snap-start" key={book._id}><ComicCard book={book} /></div>)}</div></div> : null)}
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

