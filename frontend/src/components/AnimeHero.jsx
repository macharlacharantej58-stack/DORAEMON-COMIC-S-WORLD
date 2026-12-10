import { motion } from "framer-motion";
import { BookOpen, Sparkles } from "lucide-react";

const covers = [
  { className: "hero-cover hero-cover-back", accent: "bg-sky-300" },
  { className: "hero-cover hero-cover-middle", accent: "bg-indigo-300" },
  { className: "hero-cover hero-cover-front", accent: "bg-blue-300" },
];

export default function AnimeHero() {
  return (
    <div className="perspective relative mx-auto h-[360px] w-full max-w-[620px] sm:h-[440px]" aria-label="Original comic book display with blank cover placeholders">
      <div className="absolute inset-5 rounded-[3rem] bg-gradient-to-br from-royal via-blue-600 to-navy shadow-glow sm:inset-2" />
      <div className="absolute inset-5 overflow-hidden rounded-[3rem] sm:inset-2">
        <div className="hero-grid absolute inset-0 opacity-30" />
        <div className="absolute -left-20 -top-20 h-64 w-64 rounded-full border border-white/15" />
        <div className="absolute -bottom-32 -right-16 h-80 w-80 rounded-full border border-white/10" />
        <div className="absolute left-[12%] top-[15%] h-2 w-2 rounded-full bg-white/80 shadow-[120px_48px_0_1px_rgba(255,255,255,.55),250px_-24px_0_0_rgba(255,255,255,.7),330px_118px_0_1px_rgba(255,255,255,.6)]" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative h-[260px] w-[280px] sm:h-[320px] sm:w-[360px]">
            {covers.map(({ className, accent }, index) => (
              <motion.div
                key={className}
                className={`${className} absolute flex flex-col overflow-hidden rounded-2xl border border-white/70 bg-white/95 p-4 shadow-2xl sm:rounded-3xl sm:p-5`}
                initial={{ opacity: 0, y: 30, rotate: index === 0 ? -16 : index === 1 ? 9 : -4 }}
                animate={{ opacity: 1, y: 0, rotate: index === 0 ? -16 : index === 1 ? 9 : -4 }}
                transition={{ duration: .65, delay: index * .12, type: "spring", stiffness: 90 }}
              >
                <div className={`h-2 w-12 rounded-full ${accent}`} />
                <div className="mt-4 flex flex-1 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-200">
                  <BookOpen size={index === 2 ? 52 : 38} strokeWidth={1.2} />
                </div>
                <div className="mt-3 h-2 w-3/4 rounded-full bg-slate-200" />
                <div className="mt-2 h-2 w-1/2 rounded-full bg-slate-100" />
              </motion.div>
            ))}
            <motion.div
              className="absolute -right-10 top-4 z-10 rounded-2xl border border-white/60 bg-white/90 p-3 text-navy shadow-xl backdrop-blur-xl sm:-right-12 sm:p-4"
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            >
              <Sparkles className="text-royal" size={20} />
            </motion.div>
          </div>
        </div>
        <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white backdrop-blur-xl sm:bottom-7 sm:left-7 sm:right-7 sm:px-5">
          <span className="text-sm font-semibold">A whole world in every page</span>
          <span className="rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[.15em]">Your next read</span>
        </div>
      </div>
    </div>
  );
}
