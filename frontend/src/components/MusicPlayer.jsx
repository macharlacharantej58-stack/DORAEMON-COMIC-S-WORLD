import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useLocation } from "react-router-dom";

function storedVolume() {
  const value = Number(localStorage.getItem("dcw-volume") || 0.35);
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.35;
}

export default function MusicPlayer() {
  const audioRef = useRef(null);
  const location = useLocation();
  const isReaderArea = ["/dashboard", "/storybooks", "/library", "/wishlist", "/profile", "/admin"].some(
    (path) => location.pathname === path || location.pathname.startsWith(`${path}/`),
  );
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(localStorage.getItem("dcw-muted") === "true");
  const [volume, setVolume] = useState(storedVolume);
  const [audioError, setAudioError] = useState("");

  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = volume;
    audioRef.current.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const handleError = () => {
      setPlaying(false);
      setAudioError("Background audio could not be loaded.");
    };
    const handleCanPlay = () => setAudioError("");
    audio.addEventListener("error", handleError);
    audio.addEventListener("canplay", handleCanPlay);
    return () => {
      audio.removeEventListener("error", handleError);
      audio.removeEventListener("canplay", handleCanPlay);
    };
  }, []);

  useEffect(() => {
    if (!isReaderArea || muted) return undefined;
    const startAfterInteraction = () => {
      audioRef.current?.play().catch(() => setAudioError("Press play to start the background audio."));
      window.removeEventListener("pointerdown", startAfterInteraction);
      window.removeEventListener("keydown", startAfterInteraction);
    };
    window.addEventListener("pointerdown", startAfterInteraction, { once: true });
    window.addEventListener("keydown", startAfterInteraction, { once: true });
    return () => {
      window.removeEventListener("pointerdown", startAfterInteraction);
      window.removeEventListener("keydown", startAfterInteraction);
    };
  }, [isReaderArea, muted]);

  async function toggle() {
    if (playing) {
      audioRef.current?.pause();
      return;
    }
    try {
      await audioRef.current?.play();
      setAudioError("");
    } catch {
      setAudioError("Background audio could not be played. Try again after checking the audio file.");
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-1 rounded-full border border-white/20 bg-navy/90 p-1.5 text-white shadow-2xl backdrop-blur-xl">
      <audio ref={audioRef} loop preload="metadata" onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)}>
        <source src="/assets/background-song.mp3" type="audio/mpeg" />
      </audio>
      <button className="icon-button text-white" onClick={toggle} aria-label={playing ? "Pause background audio" : "Play background audio"}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
      <span className="hidden max-w-36 truncate text-xs font-semibold text-blue-100 sm:block" title={audioError || "User-provided background song"}>{audioError || "Background song"}</span>
      <button className="icon-button text-white" onClick={() => { setMuted((value) => { localStorage.setItem("dcw-muted", String(!value)); return !value; }); }} aria-label={muted ? "Unmute background audio" : "Mute background audio"}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
      <input aria-label="Music volume" type="range" min="0" max="1" step=".05" value={volume} onChange={(event) => { setVolume(Number(event.target.value)); localStorage.setItem("dcw-volume", event.target.value); }} className="w-16 accent-sky sm:w-20" />
    </div>
  );
}

