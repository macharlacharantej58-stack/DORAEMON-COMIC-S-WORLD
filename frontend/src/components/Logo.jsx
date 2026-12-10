import { BookOpen, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export default function Logo({ compact = false, light = false }) {
  return (
    <Link to="/" className="flex items-center gap-2 font-display font-extrabold tracking-tight">
      <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-royal to-sky text-white shadow-glow">
        <BookOpen size={20} strokeWidth={2.2} />
        <Sparkles className="absolute right-1 top-1 text-amber-200" size={10} />
      </span>
      {!compact && <span className={light ? "text-white" : "text-navy"}>Doraemon <span className="text-royal">Comic & World</span></span>}
    </Link>
  );
}

