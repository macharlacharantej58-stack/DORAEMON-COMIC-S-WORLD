import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Bot, BookOpen, Globe2, ShieldCheck, Sparkles, WandSparkles } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../services/api";
import ComicCard from "../components/ComicCard";
import CinematicWorld from "../components/CinematicWorld";
import AnimeHero from "../components/AnimeHero";

const features = [
  [Bot, "AI Comic Conversion", "Turn long-form stories into structured, illustrated comic narratives."],
  [BookOpen, "Immersive Reader", "Enjoy a cinematic 2D anime page experience with progress and bookmarks."],
  [Globe2, "Original World", "Explore original characters and replaceable licensed 3D assets."],
  [ShieldCheck, "Secure Access", "Protected purchases, verified payments, and role-based permissions."],
];

export function HomePage() {
  const [books, setBooks] = useState([]);
  useEffect(() => { api.get("/books").then(({ data }) => setBooks(data.books.slice(0, 3))).catch(() => setBooks([])); }, []);
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-white via-ice to-blue-100 px-5 py-20 lg:py-28">
        <div className="orb left-[8%] top-20" /><div className="orb right-[12%] top-32" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
            <span className="eyebrow"><Sparkles size={16} /> A new dimension of storytelling</span>
            <h1 className="mt-6 font-display text-5xl font-black leading-[1.05] text-navy md:text-7xl">Stories that <span className="gradient-text">come alive.</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">Discover original anime-inspired comics, convert PDFs with AI, and generate cinematic scenes with consistent characters.</p>
            <div className="mt-8 flex flex-wrap gap-4"><Link to="/explore" className="btn-primary">Explore comics <ArrowRight size={18} /></Link><Link to="/world" className="btn-ghost">Enter the world</Link></div>
            <div className="mt-10 flex gap-8 text-sm text-slate-500"><span><strong className="block text-2xl text-navy">AI</strong>Powered</span><span><strong className="block text-2xl text-navy">2D</strong>Anime</span><span><strong className="block text-2xl text-navy">Secure</strong>Payments</span></div>
          </motion.div>
          <AnimeHero />
        </div>
      </section>
      <section className="px-5 py-20"><div className="mx-auto max-w-7xl"><div className="section-heading"><span>Built for imagination</span><h2>Everything your story needs</h2></div><div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">{features.map(([Icon, title, text]) => <div className="glass-card p-6" key={title}><span className="feature-icon"><Icon /></span><h3 className="mt-5 text-xl font-bold text-navy">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-500">{text}</p></div>)}</div></div></section>
      <section className="bg-navy px-5 py-20 text-white"><div className="mx-auto max-w-7xl"><div className="flex items-end justify-between gap-5"><div><span className="text-sm font-bold uppercase tracking-[.2em] text-sky">Featured library</span><h2 className="mt-3 text-4xl font-black">Fresh worlds to explore</h2></div><Link to="/explore" className="hidden items-center gap-2 font-bold text-sky md:flex">View all <ArrowRight size={18} /></Link></div><div className="mt-10 grid gap-6 md:grid-cols-3">{books.length ? books.map((book) => <ComicCard key={book._id} book={book} />) : [1,2,3].map((item) => <div key={item} className="h-96 animate-pulse rounded-3xl bg-white/10" />)}</div></div></section>
    </>
  );
}

export function ExplorePage() {
  const [books, setBooks] = useState([]);
  const [query, setQuery] = useState("");
  useEffect(() => { api.get("/books").then(({ data }) => setBooks(data.books)).catch(() => setBooks([])); }, []);
  const filtered = books.filter((book) => `${book.title} ${book.category}`.toLowerCase().includes(query.toLowerCase()));
  return <section className="min-h-[70vh] px-5 py-16"><div className="mx-auto max-w-7xl"><div className="section-heading"><span>Comic library</span><h2>Explore every universe</h2></div><input className="input mt-8 max-w-xl" placeholder="Search title or category..." value={query} onChange={(event) => setQuery(event.target.value)} /><div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">{filtered.map((book) => <ComicCard key={book._id} book={book} />)}</div>{!filtered.length && <div className="glass-card mt-10 p-12 text-center text-slate-500">No published comics are available yet.</div>}</div></section>;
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

