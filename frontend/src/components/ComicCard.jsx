import { motion } from "framer-motion";
import { ArrowRight, BookOpen, Star } from "lucide-react";
import { Link } from "react-router-dom";

function coverUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return new URL(url, import.meta.env.VITE_API_URL || "http://localhost:5000/api").toString();
}

export default function ComicCard({ book }) {
  return (
    <motion.article whileHover={{ y: -8 }} className="glass-card overflow-hidden">
      <div className="relative h-64 overflow-hidden bg-gradient-to-br from-blue-100 to-indigo-100">
        {book.coverUrl ? <img src={coverUrl(book.coverUrl)} alt={`${book.title} cover`} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-gradient-to-br from-blue-100 via-white to-blue-200 text-royal"><div className="text-center"><BookOpen size={52} className="mx-auto" /><p className="mt-3 text-xs font-bold uppercase tracking-widest">Cover pending</p></div></div>}
        <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-royal">{book.category || "Comic"}</span>
      </div>
      <div className="p-5">
        <div className="flex items-center justify-between text-xs text-slate-500"><span>{book.language}</span><span className="flex items-center gap-1 text-amber-500"><Star size={14} fill="currentColor" /> Featured</span></div>
        <h3 className="mt-2 text-xl font-bold text-navy">{book.title}</h3>
        <p className="mt-2 line-clamp-2 text-sm text-slate-500">{book.description || "An immersive comic adventure awaits."}</p>
        <div className="mt-5 flex items-center justify-between"><strong className="text-navy">₹{(book.totalPrice / 100).toFixed(2)}</strong><Link to={`/book/${book._id}`} className="flex items-center gap-1 font-bold text-royal">View <ArrowRight size={16} /></Link></div>
      </div>
    </motion.article>
  );
}
