export default function AnimeHero() {
  return (
    <div className="relative h-[430px] overflow-hidden rounded-[3rem] border border-white/80 bg-gradient-to-br from-navy via-royal to-sky shadow-glow">
      <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(circle at 20% 30%, white 0 2px, transparent 3px), radial-gradient(circle at 75% 20%, white 0 3px, transparent 4px), radial-gradient(circle at 55% 70%, white 0 2px, transparent 3px)", backgroundSize: "80px 80px, 110px 110px, 65px 65px" }} />
      <div className="absolute -left-20 bottom-[-110px] h-80 w-80 rounded-full border-[42px] border-white/10" />
      <div className="absolute -right-24 top-[-90px] h-72 w-72 rounded-full border-[36px] border-white/10" />
      <svg viewBox="0 0 760 430" className="h-full w-full" role="img" aria-label="Original comic marketplace hero artwork">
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
        <g transform="translate(380 208)">
          <rect x="-118" y="-132" width="236" height="292" rx="28" fill="#fff" opacity=".97" transform="rotate(-8)" />
          <rect x="-94" y="-110" width="188" height="248" rx="20" fill="#dceeff" transform="rotate(-8)" />
          <path d="M-66-52 L58-52 L58 74 L-66 74Z" fill="#165DFF" opacity=".18" />
          <path d="M-42-25 L31-25 M-42 3 L50 3 M-42 31 L24 31" stroke="#165DFF" strokeWidth="11" strokeLinecap="round" opacity=".7" />
          <circle cx="84" cy="-102" r="24" fill="#ffd85c" />
          <path d="M78-104l6 7 14-18" fill="none" stroke="#071a3f" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g fill="#fff" opacity=".65">
          <path d="M0 400 Q120 378 240 408T480 402T760 408V430H0Z" />
        </g>
        <g transform="translate(380 58)" textAnchor="middle">
          <text y="0" fill="#071a3f" stroke="#fff" strokeWidth="10" paintOrder="stroke" fontSize="48" fontWeight="900" fontFamily="Manrope, sans-serif">Comic &amp; World</text>
          <text y="38" fill="#fff" stroke="#165DFF" strokeWidth="5" paintOrder="stroke" fontSize="18" fontWeight="800" letterSpacing="4" fontFamily="Manrope, sans-serif">READ · EXPLORE · ENJOY</text>
        </g>
      </svg>
      <div className="absolute bottom-5 left-5 rounded-full border border-white/70 bg-white/80 px-4 py-2 text-xs font-bold text-navy backdrop-blur-xl">Original comic marketplace artwork</div>
    </div>
  );
}
