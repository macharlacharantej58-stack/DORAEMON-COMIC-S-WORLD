import { Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export default function Logo({ compact = false }) {
  return (
    <Link to="/" className="flex items-center gap-2 font-display font-extrabold tracking-tight">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-royal to-sky text-white shadow-glow">
        <Sparkles size={20} />
      </span>
      {!compact && <span className="text-navy">Doraemon <span className="text-royal">Comic & World</span></span>}
    </Link>
  );
}

