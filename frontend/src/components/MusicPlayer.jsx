import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useLocation } from "react-router-dom";

export default function MusicPlayer() {
  const audioRef = useRef(null);
  const synthRef = useRef(null);
  const location = useLocation();
  const isDashboard = location.pathname === "/dashboard" || location.pathname === "/admin" || location.pathname.startsWith("/admin/");
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(localStorage.getItem("dcw-muted") === "true");
  const [volume, setVolume] = useState(Number(localStorage.getItem("dcw-volume") || 0.35));

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = muted;
    }
  }, [volume, muted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const handleError = () => {
      if (synthRef.current) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = muted ? 0 : volume * 0.08;
      gain.connect(context.destination);
      const notes = [261.63, 329.63, 392, 493.88];
      let index = 0;
      const playNote = () => {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = "triangle";
        oscillator.frequency.value = notes[index % notes.length];
        envelope.gain.setValueAtTime(0.0001, context.currentTime);
        envelope.gain.exponentialRampToValueAtTime(0.16, context.currentTime + 0.08);
        envelope.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.2);
        oscillator.connect(envelope).connect(gain);
        oscillator.start();
        oscillator.stop(context.currentTime + 1.25);
        index += 1;
      };
      synthRef.current = { context, gain, timer: window.setInterval(playNote, 850) };
      playNote();
      setPlaying(true);
    };
    audio.addEventListener("error", handleError);
    return () => audio.removeEventListener("error", handleError);
  }, [muted, volume]);

  useEffect(() => {
    if (!isDashboard || muted) return;
    const startOnInteraction = () => {
      audioRef.current?.play().then(() => setPlaying(true)).catch(() => {});
      window.removeEventListener("pointerdown", startOnInteraction);
      window.removeEventListener("keydown", startOnInteraction);
    };
    window.addEventListener("pointerdown", startOnInteraction, { once: true });
    window.addEventListener("keydown", startOnInteraction, { once: true });
    return () => {
      window.removeEventListener("pointerdown", startOnInteraction);
      window.removeEventListener("keydown", startOnInteraction);
    };
  }, [isDashboard, muted]);

  async function toggle() {
    if (playing) {
      audioRef.current?.pause();
      if (synthRef.current) {
        window.clearInterval(synthRef.current.timer);
        synthRef.current.context.close();
        synthRef.current = null;
      }
      setPlaying(false);
      return;
    }
    try {
      await audioRef.current?.play();
      setPlaying(true);
    } catch {
      audioRef.current?.dispatchEvent(new Event("error"));
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full border border-white/50 bg-navy/90 p-2 text-white shadow-2xl backdrop-blur-xl">
      <audio ref={audioRef} loop preload="auto" src="/dashboard-theme.mpeg" onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />
      <button className="icon-button text-white" onClick={toggle} aria-label={playing ? "Pause music" : "Play music"}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
      <span className="hidden text-xs font-semibold text-blue-100 sm:block">Dashboard theme</span>
      <button className="icon-button text-white" onClick={() => { setMuted(!muted); localStorage.setItem("dcw-muted", String(!muted)); }} aria-label="Mute music">{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
      <input aria-label="Music volume" type="range" min="0" max="1" step=".05" value={volume} onChange={(event) => { setVolume(Number(event.target.value)); localStorage.setItem("dcw-volume", event.target.value); }} className="w-20 accent-sky" />
    </div>
  );
}

