import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Expand, ImagePlus, Pause, Play, RotateCw, Sparkles, UploadCloud, Volume2 } from "lucide-react";
import api from "../services/api";

function VideoPlayer({ job }) {
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [scene, setScene] = useState(0);
  const [downloadError, setDownloadError] = useState("");
  const scenes = useMemo(() => job.scenes?.length ? job.scenes : [{ title: "Full cinematic", start: 0 }], [job.scenes]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume;
  }, [volume]);

  async function toggle() {
    if (!videoRef.current) return;
    if (videoRef.current.paused) await videoRef.current.play();
    else videoRef.current.pause();
  }

  function selectScene(index) {
    setScene(index);
    if (videoRef.current) videoRef.current.currentTime = scenes[index]?.start || 0;
  }

  async function downloadVideo() {
    setDownloadError("");
    try {
      const { data } = await api.get(`/videos/${job._id}/download`, { responseType: "blob" });
      const downloadUrl = URL.createObjectURL(data);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = `${job.title.replace(/[^\w.-]+/g, "-").slice(0, 100) || "video"}.mp4`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (error) {
      setDownloadError(error.response?.data?.message || "Unable to download the generated video.");
    }
  }

  return (
    <div className="overflow-hidden rounded-3xl bg-navy shadow-2xl">
      <video ref={videoRef} className="aspect-video w-full bg-black object-contain" src={job.videoUrl} controls={false} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)} onEnded={() => setPlaying(false)}>
        {job.subtitlesUrl && <track kind="subtitles" src={job.subtitlesUrl} srcLang="en" label="English" default />}
      </video>
      <div className="grid gap-4 p-5 text-white">
        <div className="flex items-center gap-3">
          <button className="reader-button" onClick={toggle} aria-label={playing ? "Pause video" : "Play video"}>{playing ? <Pause /> : <Play />}</button>
          <input aria-label="Video progress" className="w-full accent-sky" type="range" min="0" max={duration || 1} step="0.1" value={current} onChange={(event) => { const value = Number(event.target.value); setCurrent(value); if (videoRef.current) videoRef.current.currentTime = value; }} />
          <span className="text-xs text-blue-200">{Math.floor(current)}s / {Math.floor(duration || 0)}s</span>
          <Volume2 size={18} />
          <input aria-label="Video volume" className="w-20 accent-sky" type="range" min="0" max="1" step=".05" value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
          <button className="reader-button" onClick={() => videoRef.current?.requestFullscreen()} aria-label="Fullscreen"><Expand /></button>
          <button className="reader-button" onClick={downloadVideo} aria-label="Download video"><Download /></button>
        </div>
        {downloadError && <p role="alert" className="text-sm text-red-200">{downloadError}</p>}
        <div className="flex gap-2 overflow-x-auto">
          {scenes.map((item, index) => <button key={`${item.title}-${index}`} onClick={() => selectScene(index)} className={`rounded-xl px-4 py-2 text-xs font-bold ${scene === index ? "bg-royal text-white" : "bg-white/10 text-blue-100"}`}>{item.title}</button>)}
        </div>
      </div>
    </div>
  );
}

export default function VideoStudio() {
  const [form, setForm] = useState({ title: "", sceneDescription: "", characterReferences: "", animationStyle: "anime-cinematic", characterIds: [] });
  const [characterImage, setCharacterImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [comicPage, setComicPage] = useState(null);
  const [storyPdf, setStoryPdf] = useState(null);
  const [subtitles, setSubtitles] = useState(null);
  const [characters, setCharacters] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [activeJob, setActiveJob] = useState(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [loadError, setLoadError] = useState("");
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);

  useEffect(() => {
    if (!characterImage) {
      setImagePreview("");
      return undefined;
    }
    const previewUrl = URL.createObjectURL(characterImage);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [characterImage]);

  async function refresh() {
    setLoadingJobs(true);
    setLoadError("");
    try {
      const { data } = await api.get("/videos");
      setJobs(data.jobs);
      setActiveJob((current) => data.jobs.find((job) => job._id === current?._id) || data.jobs.find((job) => job.status === "succeeded") || data.jobs[0] || null);
    } catch (error) {
      setLoadError(error.response?.data?.message || "Unable to load your video projects.");
    } finally {
      setLoadingJobs(false);
    }
  }

  useEffect(() => {
    api.get("/characters").then(({ data }) => setCharacters(data.characters)).catch((error) => {
      setLoadError(error.response?.data?.message || "Unable to load character references.");
    });
    refresh();
  }, []);

  useEffect(() => {
    if (!activeJob || ["succeeded", "failed", "cancelled"].includes(activeJob.status)) return;
    const timer = setInterval(async () => {
      try {
        const { data } = await api.get(`/videos/${activeJob._id}`);
        setActiveJob(data.job);
        setJobs((items) => items.map((item) => item._id === data.job._id ? data.job : item));
      } catch (error) {
        clearInterval(timer);
        setLoadError(error.response?.data?.message || "Unable to refresh the video generation status.");
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [activeJob]);

  async function submit(event) {
    event.preventDefault();
    if (!characterImage) {
      setMessageType("error");
      setMessage("Upload an image to use as the video source.");
      return;
    }
    if (!rightsConfirmed) {
      setMessageType("error");
      setMessage("Confirm that you own or are authorized to use this image.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => body.append(key, Array.isArray(value) ? JSON.stringify(value) : value));
      body.append("characterImage", characterImage);
      body.append("imageRightsConfirmed", "true");
      if (comicPage) body.append("comicPage", comicPage);
      if (storyPdf) body.append("storyPdf", storyPdf);
      if (subtitles) body.append("subtitles", subtitles);
      const { data } = await api.post("/videos/generate", body, { headers: { "Content-Type": "multipart/form-data" } });
      setActiveJob(data.job);
      setJobs((items) => [data.job, ...items]);
      setMessageType("success");
      setMessage("Generation submitted to the configured AI video provider.");
    } catch (error) {
      setMessageType("error");
      setMessage(error.response?.data?.message || "Video generation request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="rounded-3xl bg-gradient-to-r from-navy via-blue-900 to-royal p-8 text-white">
        <span className="inline-flex items-center gap-2 text-sm font-bold text-sky"><Sparkles size={18} /> AI cinematic video studio</span>
        <h1 className="mt-3 text-4xl font-black">Turn your anime scene into motion</h1>
        <p className="mt-3 max-w-2xl text-blue-100">Upload a consistent character reference, comic page and story. The backend submits a real image-to-video request to your configured provider.</p>
      </div>
      <div className="mt-8 grid gap-8 xl:grid-cols-[440px_1fr]">
        <form className="glass-card grid gap-5 p-6" onSubmit={submit}>
          <label>Project title<input className="input mt-1" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>Scene description<textarea className="input mt-1 min-h-32" required value={form.sceneDescription} onChange={(event) => setForm({ ...form, sceneDescription: event.target.value })} placeholder="Characters walk through a colorful anime city at sunset..." /></label>
          <label>Animation style<select className="input mt-1" value={form.animationStyle} onChange={(event) => setForm({ ...form, animationStyle: event.target.value })}><option value="anime-cinematic">Anime cinematic</option><option value="anime-action">Anime action</option><option value="anime-emotional">Anime emotional</option><option value="comic-motion">Comic motion</option></select></label>
          <label>Character consistency references<textarea className="input mt-1 min-h-24" value={form.characterReferences} onChange={(event) => setForm({ ...form, characterReferences: event.target.value })} placeholder="Describe appearance, clothing, personality, or details that must stay consistent..." /></label>
          {characters.length > 0 && <label>Saved character references (optional)<select className="input mt-1" multiple value={form.characterIds} onChange={(event) => setForm({ ...form, characterIds: [...event.target.selectedOptions].map((option) => option.value) })}>{characters.map((character) => <option key={character._id} value={character._id}>{character.name}</option>)}</select></label>}
          <div>
            <label htmlFor="video-reference-image" className="mb-2 block text-sm font-semibold text-navy">Image-to-video source <span className="text-rose-500">*</span></label>
            <div className="overflow-hidden rounded-2xl border border-dashed border-blue-300 bg-blue-50/60">
              {imagePreview ? <img src={imagePreview} alt="Selected video source preview" className="max-h-64 w-full bg-white object-contain" /> : <div className="grid min-h-40 place-items-center text-center text-slate-500"><div><ImagePlus className="mx-auto text-royal" size={32} /><p className="mt-2 text-sm font-semibold text-navy">Choose an image to animate</p><p className="mt-1 text-xs">JPG, PNG or WebP · up to 25 MB</p></div></div>}
              <input id="video-reference-image" className="input rounded-none border-x-0 border-b-0 bg-white" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" required onChange={(event) => { setCharacterImage(event.target.files[0] || null); setRightsConfirmed(false); }} />
            </div>
            {characterImage && <p className="mt-2 truncate text-xs text-slate-500">{characterImage.name}</p>}
            <p className="mt-2 text-xs leading-5 text-slate-500">The selected image is sent to your configured AI provider as the visual reference. Use only artwork you created or have permission to use.</p>
            <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-600"><input className="mt-1" type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} />I own this image or have permission to use it for AI video generation.</label>
          </div>
          <label>Comic page (optional)<input className="input mt-1" type="file" accept=".jpg,.jpeg,.png,.webp" onChange={(event) => setComicPage(event.target.files[0])} /></label>
          <label>Story PDF (optional)<input className="input mt-1" type="file" accept=".pdf" onChange={(event) => setStoryPdf(event.target.files[0])} /></label>
          <label>WebVTT subtitles (optional)<input className="input mt-1" type="file" accept=".vtt,text/vtt" onChange={(event) => setSubtitles(event.target.files[0])} /></label>
          <button className="btn-primary" disabled={busy}><UploadCloud size={18} />{busy ? "Submitting..." : "Generate cinematic video"}</button>
          {message && <p role={messageType === "error" ? "alert" : "status"} className={`text-sm ${messageType === "error" ? "text-red-700" : "text-emerald-700"}`}>{message}</p>}
        </form>
        <div>
          {activeJob?.videoUrl ? <VideoPlayer job={activeJob} /> : <div className="glass-card grid min-h-[420px] place-items-center p-8 text-center"><div><Sparkles className="mx-auto text-royal" size={36} /><h2 className="mt-4 text-xl font-bold text-navy">{activeJob ? activeJob.stage : "Your cinematic video appears here"}</h2>{activeJob && <><p className="mt-2 text-sm text-slate-500">{activeJob.progress}% · {activeJob.status}</p><div className="mt-5 h-3 w-72 rounded-full bg-slate-200"><div className="h-full rounded-full bg-gradient-to-r from-royal to-sky" style={{ width: `${activeJob.progress}%` }} /></div></>} {activeJob?.error && <p className="mt-4 text-sm text-red-700">{activeJob.error}</p>}</div></div>}
          {loadError && <div role="alert" className="glass-card mt-6 flex items-center justify-between gap-4 p-4 text-sm text-red-700"><span>{loadError}</span><button className="icon-button shrink-0" onClick={refresh} aria-label="Retry loading video projects"><RotateCw size={17} /></button></div>}
          <div className="mt-6 grid gap-3">{loadingJobs ? <div className="glass-card animate-pulse p-5 text-sm text-slate-500">Loading video projects...</div> : jobs.map((job) => <button key={job._id} onClick={() => setActiveJob(job)} className={`rounded-2xl border p-4 text-left ${activeJob?._id === job._id ? "border-royal bg-blue-50" : "border-slate-200 bg-white"}`}><strong className="block text-navy">{job.title}</strong><span className="text-xs text-slate-500">{job.status} · {job.stage}</span></button>)}</div>
        </div>
      </div>
    </div>
  );
}
