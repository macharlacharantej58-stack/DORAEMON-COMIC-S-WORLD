import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Bookmark, ChevronLeft, ChevronRight, Maximize2, Minus, Plus, Rotate3D } from "lucide-react";
import api from "../services/api";
import ThreeScene from "../components/ThreeScene";

export default function ReaderPage() {
  const { id } = useParams();
  const [pages, setPages] = useState([]);
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");
  const [bookmarked, setBookmarked] = useState(false);
  useEffect(() => {
    api.get(`/books/${id}/pages`).then(({ data }) => setPages(data.pages)).catch((err) => setError(err.response?.data?.message || "Unable to open reader"));
  }, [id]);
  useEffect(() => {
    if (!pages.length) return;
    api.put(`/user/progress/${id}`, { currentPage: page + 1, totalPages: pages.length }).catch(() => {});
  }, [id, page, pages.length]);
  async function bookmark() {
    try { await api.post(`/user/bookmarks/${id}`, { pageNumber: page + 1 }); setBookmarked(true); }
    catch (err) { setError(err.response?.data?.message || "Unable to save bookmark"); }
  }
  const current = pages[page];
  if (error) return <section className="grid min-h-screen place-items-center bg-navy p-5 text-center text-white"><div><h1 className="text-3xl font-bold">Reader unavailable</h1><p className="mt-3 text-blue-200">{error}</p></div></section>;
  if (!pages.length) return <section className="grid min-h-screen place-items-center bg-navy text-white">Loading comic...</section>;
  return <section className="min-h-screen bg-navy p-4 text-white lg:p-8"><div className="mx-auto max-w-[1500px]"><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs uppercase tracking-[.2em] text-sky">Interactive comic reader</p><h1 className="text-2xl font-bold">Page {page + 1} of {pages.length}</h1></div><div className="flex gap-2"><button className="reader-button" onClick={() => setZoom(Math.max(.7, zoom - .1))}><Minus /></button><span className="reader-button">{Math.round(zoom * 100)}%</span><button className="reader-button" onClick={() => setZoom(Math.min(1.6, zoom + .1))}><Plus /></button><button className={`reader-button ${bookmarked ? "text-sky" : ""}`} onClick={bookmark}><Bookmark /></button><button className="reader-button" onClick={() => document.documentElement.requestFullscreen()}><Maximize2 /></button></div></div><div className="mt-6 grid gap-6 xl:grid-cols-[1fr_360px]"><div className="relative grid min-h-[68vh] place-items-center overflow-auto rounded-[2rem] bg-[#dbeafe] p-6 perspective"><div className="comic-page origin-center transition-transform" style={{ transform: `scale(${zoom})` }}>{current.imageUrl ? <img src={current.imageUrl} alt={current.sceneDescription || `Comic page ${page + 1}`} className="max-h-[72vh] rounded-xl shadow-2xl" /> : <div className="grid h-[70vh] w-[52vw] place-items-center rounded-xl bg-white text-navy">Panel artwork unavailable</div>}<div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-2xl bg-white/95 px-5 py-3 text-center text-sm text-navy shadow-xl">{current.dialogue || current.sceneDescription}</div></div><button className="reader-nav left-4" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></button><button className="reader-nav right-4" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)}><ChevronRight /></button></div><aside className="glass-card !bg-white/10 p-5 text-white"><div className="flex items-center gap-2"><Rotate3D className="text-sky" /><h2 className="font-bold">Interactive character</h2></div><div className="mt-4 h-72 rounded-2xl bg-white/10"><ThreeScene compact /></div><p className="mt-4 text-sm text-blue-100">Original 3D placeholder. A licensed GLB/GLTF model can be supplied through character metadata.</p><p className="mt-3 text-xs text-sky">Drag to rotate · Scroll to zoom</p></aside></div><div className="mt-5 h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-sky transition-all" style={{ width: `${((page + 1) / pages.length) * 100}%` }} /></div></div></section>;
}

