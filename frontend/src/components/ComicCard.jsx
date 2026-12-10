import { motion } from "framer-motion";
import { ArrowRight, BookOpen } from "lucide-react";
import { Link } from "react-router-dom";

function coverUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return new URL(url, import.meta.env.VITE_API_URL || "http://localhost:5000/api").toString();
}

export default function ComicCard({ book, dark = false }) {
  const label = book.featured ? "Featured" : book.trending ? "Trending" : book.popular ? "Popular" : book.category || "Comic";
  return (
    <motion.article whileHover={{ y: -6 }} transition={{ duration: .2 }} className={`group h-full overflow-hidden rounded-3xl border transition-shadow ${dark ? "border-white/10 bg-[#111623] shadow-[0_14px_38px_rgba(0,0,0,.24)] hover:shadow-[0_20px_46px_rgba(22,93,255,.18)]" : "border-blue-100/80 bg-white shadow-[0_8px_30px_rgba(7,26,63,.06)] hover:shadow-[0_18px_42px_rgba(22,93,255,.14)]"}`}>
      <div className={`relative h-64 overflow-hidden ${dark ? "bg-gradient-to-br from-[#101827] via-[#131a29] to-[#1d2b45]" : "bg-gradient-to-br from-blue-50 via-white to-indigo-100"}`}>
        {book.coverUrl ? <img src={coverUrl(book.coverUrl)} alt={`${book.title} cover`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" /> : <div className={`grid h-full place-items-center ${dark ? "bg-gradient-to-br from-[#101827] via-[#131a29] to-[#1d2b45] text-blue-200/80" : "bg-gradient-to-br from-blue-50 via-white to-indigo-100 text-royal"}`}><div className="text-center"><span className={`mx-auto grid h-16 w-16 place-items-center rounded-2xl shadow-sm ${dark ? "border border-white/10 bg-white/5" : "border border-blue-100 bg-white/80"}`}><BookOpen size={30} strokeWidth={1.5} /></span><p className={`mt-3 text-[10px] font-bold uppercase tracking-[.18em] ${dark ? "text-slate-400" : "text-slate-400"}`}>Cover not uploaded</p></div></div>}
        <span className={`absolute left-4 top-4 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider shadow-sm backdrop-blur ${dark ? "border-white/10 bg-black/50 text-blue-100" : "border-white/80 bg-white/90 text-royal"}`}>{label}</span>
        <span className={`absolute right-4 top-4 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur ${book.totalPrice > 0 ? "bg-amber-300/95 text-slate-950" : "bg-emerald-300/95 text-emerald-950"}`}>{book.totalPrice > 0 ? "Premium" : "Free"}</span>
      </div>
      <div className="flex min-h-[204px] flex-col p-5">
        <div className={`flex items-center justify-between gap-3 text-xs ${dark ? "text-slate-400" : "text-slate-500"}`}><span className="truncate">{book.language || "English"}</span><span className="truncate">{book.author || "Author not listed"}</span></div>
        <h3 className={`mt-3 line-clamp-1 text-lg font-extrabold tracking-tight ${dark ? "text-white" : "text-navy"}`}>{book.title}</h3>
        <p className={`mt-2 line-clamp-2 min-h-10 text-sm leading-5 ${dark ? "text-slate-400" : "text-slate-500"}`}>{book.description || "Discover a new story from the community."}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5"><strong className={`text-base ${dark ? "text-white" : "text-navy"}`}>{book.totalPrice > 0 ? `₹${(book.totalPrice / 100).toFixed(2)}` : "Free"}</strong><Link to={`/book/${book._id}`} className={`flex items-center gap-1 text-sm font-bold transition group-hover:gap-2 ${dark ? "text-sky" : "text-royal"}`}>Read now <ArrowRight size={16} /></Link></div>
      </div>
    </motion.article>
  );
}
