import { motion } from "framer-motion";
import { ArrowRight, BookOpen } from "lucide-react";
import { Link } from "react-router-dom";

function coverUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return new URL(url, import.meta.env.VITE_API_URL || "http://localhost:5000/api").toString();
}

export default function ComicCard({ book }) {
  const label = book.featured ? "Featured" : book.trending ? "Trending" : book.popular ? "Popular" : book.category || "Comic";
  return (
    <motion.article whileHover={{ y: -6 }} transition={{ duration: .2 }} className="group h-full overflow-hidden rounded-3xl border border-blue-100/80 bg-white shadow-[0_8px_30px_rgba(7,26,63,.06)] transition-shadow hover:shadow-[0_18px_42px_rgba(22,93,255,.14)]">
      <div className="relative h-64 overflow-hidden bg-gradient-to-br from-blue-50 via-white to-indigo-100">
        {book.coverUrl ? <img src={coverUrl(book.coverUrl)} alt={`${book.title} cover`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" /> : <div className="grid h-full place-items-center bg-gradient-to-br from-blue-50 via-white to-indigo-100 text-royal"><div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-blue-100 bg-white/80 shadow-sm"><BookOpen size={30} strokeWidth={1.5} /></span><p className="mt-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Publisher cover</p></div></div>}
        <span className="absolute left-4 top-4 rounded-full border border-white/80 bg-white/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-royal shadow-sm backdrop-blur">{label}</span>
      </div>
      <div className="flex min-h-[204px] flex-col p-5">
        <div className="flex items-center justify-between gap-3 text-xs text-slate-500"><span className="truncate">{book.language || "English"}</span><span className="truncate">{book.author || "Independent creator"}</span></div>
        <h3 className="mt-3 line-clamp-1 text-lg font-extrabold tracking-tight text-navy">{book.title}</h3>
        <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500">{book.description || "Discover a new story from the community."}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5"><strong className="text-base text-navy">{book.totalPrice > 0 ? `₹${(book.totalPrice / 100).toFixed(2)}` : "Free"}</strong><Link to={`/book/${book._id}`} className="flex items-center gap-1 text-sm font-bold text-royal transition group-hover:gap-2">Discover <ArrowRight size={16} /></Link></div>
      </div>
    </motion.article>
  );
}
