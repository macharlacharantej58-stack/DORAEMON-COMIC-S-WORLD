import { BookOpen, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";

export default function Logo({ compact = false, light = false }) {
  const [imageUnavailable, setImageUnavailable] = useState(false);

  return (
    <Link to="/" aria-label="Doraemon Comic & World home" className="flex shrink-0 items-center gap-3 font-display font-extrabold tracking-tight">
      {imageUnavailable ? (
        <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-royal to-sky text-white shadow-glow" aria-hidden="true">
          <BookOpen size={20} strokeWidth={2.2} />
          <Sparkles className="absolute right-1 top-1 text-amber-200" size={10} />
        </span>
      ) : (
        <img
          src="/assets/logo.png"
          alt="Doraemon Comic & World"
          onError={() => setImageUnavailable(true)}
          className={`object-contain ${compact ? "h-12 w-[74px]" : "h-14 w-[86px] sm:w-[96px]"}`}
        />
      )}
      {!compact && <span className={light ? "text-white" : "text-navy"}>Doraemon <span className="text-royal">Comic & World</span></span>}
    </Link>
  );
}

