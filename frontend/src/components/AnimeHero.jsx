import { motion } from "framer-motion";

function OriginalHeroCharacter({ x, y, scale = 1, color = "#1687ff", accent = "#fff", flip = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <ellipse cx="0" cy="86" rx="58" ry="12" fill="#0b3f72" opacity=".18" />
      <circle cx="0" cy="-18" r="48" fill={accent} stroke="#071a3f" strokeWidth="5" />
      <path d="M-30-44 Q0-78 32-43 Q20-55 8-48 Q-8-65-30-44Z" fill="#071a3f" />
      <ellipse cx="-18" cy="-22" rx="12" ry="18" fill="#fff" stroke="#071a3f" strokeWidth="4" />
      <ellipse cx="18" cy="-22" rx="12" ry="18" fill="#fff" stroke="#071a3f" strokeWidth="4" />
      <circle cx="-15" cy="-18" r="5" fill="#071a3f" />
      <circle cx="15" cy="-18" r="5" fill="#071a3f" />
      <path d="M-17 8 Q0 25 18 7" fill="none" stroke="#071a3f" strokeWidth="5" strokeLinecap="round" />
      <path d="M-44 18 Q0 2 44 18 L52 72 Q0 90-52 72Z" fill={color} stroke="#071a3f" strokeWidth="5" />
      <path d="M-48 30 Q-82 48-86 72" fill="none" stroke={accent} strokeWidth="18" strokeLinecap="round" />
      <path d="M48 30 Q82 48 86 72" fill="none" stroke={accent} strokeWidth="18" strokeLinecap="round" />
      <path d="M-28 78 Q-37 108-52 126" fill="none" stroke="#071a3f" strokeWidth="19" strokeLinecap="round" />
      <path d="M28 78 Q37 108 52 126" fill="none" stroke="#071a3f" strokeWidth="19" strokeLinecap="round" />
    </g>
  );
}

export default function AnimeHero() {
  return (
    <motion.div initial={{ opacity: 0, scale: .95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .8 }} className="relative h-[430px] overflow-hidden rounded-[3rem] border border-white/80 bg-gradient-to-b from-sky via-blue-200 to-[#fff2b6] shadow-glow">
      <svg viewBox="0 0 760 430" className="h-full w-full" role="img" aria-label="Original anime-inspired cinematic scene">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#63c9ff" /><stop offset="1" stopColor="#eaf8ff" /></linearGradient>
          <linearGradient id="hill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2f9a77" /><stop offset="1" stopColor="#93d25f" /></linearGradient>
        </defs>
        <rect width="760" height="430" fill="url(#sky)" />
        <g fill="#fff" opacity=".85">
          <ellipse cx="80" cy="82" rx="72" ry="26" /><ellipse cx="640" cy="116" rx="86" ry="30" />
          <circle cx="56" cy="64" r="26" /><circle cx="105" cy="64" r="34" /><circle cx="615" cy="90" r="30" /><circle cx="665" cy="88" r="38" />
        </g>
        <g fill="#fff" opacity=".8">
          <circle cx="144" cy="58" r="8" /><circle cx="218" cy="92" r="5" /><circle cx="530" cy="56" r="7" /><circle cx="686" cy="42" r="5" />
        </g>
        <path d="M0 300 Q130 178 285 285 Q420 175 560 277 Q660 210 760 286V430H0Z" fill="url(#hill)" />
        <path d="M0 350 Q130 258 270 342 Q410 260 570 343 Q680 286 760 342V430H0Z" fill="#67b95f" />
        <g opacity=".28" fill="#fff">
          <path d="M40 330l20-65 18 65M120 344l16-55 20 55M230 340l22-72 20 72M620 342l22-68 20 68M690 330l19-58 18 58" />
        </g>
        <g transform="translate(0 22)">
          <motion.g animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 3.2, ease: "easeInOut" }}>
            <OriginalHeroCharacter x={310} y={270} scale={1.18} color="#1687ff" accent="#f7fbff" />
          </motion.g>
          <motion.g animate={{ x: [0, 10, 0], y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }}>
            <OriginalHeroCharacter x={502} y={288} scale={.82} color="#f4b83f" accent="#ffd9b5" flip />
          </motion.g>
          <motion.g animate={{ y: [0, -12, 0] }} transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}>
            <OriginalHeroCharacter x={155} y={314} scale={.68} color="#f16f9b" accent="#ffe8d4" />
          </motion.g>
        </g>
        <g fill="#fff" opacity=".65">
          <path d="M0 400 Q120 378 240 408T480 402T760 408V430H0Z" />
        </g>
        <g transform="translate(380 58)" textAnchor="middle">
          <text y="0" fill="#071a3f" stroke="#fff" strokeWidth="10" paintOrder="stroke" fontSize="48" fontWeight="900" fontFamily="Manrope, sans-serif">Comic &amp; World</text>
          <text y="38" fill="#fff" stroke="#165DFF" strokeWidth="5" paintOrder="stroke" fontSize="18" fontWeight="800" letterSpacing="4" fontFamily="Manrope, sans-serif">READ · EXPLORE · ENJOY</text>
        </g>
      </svg>
      <div className="absolute bottom-5 left-5 rounded-full border border-white/70 bg-white/80 px-4 py-2 text-xs font-bold text-navy backdrop-blur-xl">Original 2D anime artwork</div>
    </motion.div>
  );
}
