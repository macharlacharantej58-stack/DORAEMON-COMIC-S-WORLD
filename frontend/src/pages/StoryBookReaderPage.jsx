import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Bookmark, ChevronLeft, ChevronRight, Expand, Minus, Plus, Search, Sparkles, Volume2 } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../store/auth";

export default function StoryBookReaderPage() {
  const { id } = useParams();
  const { user, updateUser } = useAuth();
  const [book, setBook] = useState(null);
  const [page, setPage] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [bookmarks, setBookmarks] = useState([]);
  const [zoom, setZoom] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [word, setWord] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [accessError, setAccessError] = useState("");
  const [busy, setBusy] = useState(false);
  const [narrating, setNarrating] = useState(false);

  useEffect(() => {
    let active = true;
    api.get("/payments/access/status")
      .then(({ data }) => {
        if (!active) return;
        const currentUser = useAuth.getState().user;
        if (currentUser) {
          updateUser({
            ...currentUser,
            accessPaid: data.verified,
            accessExpiresAt: data.expiresAt,
          });
        }
      })
      .catch((requestError) => {
        if (active) setAccessError(requestError.response?.data?.message || "Unable to refresh your platform pass status.");
      });
    return () => { active = false; };
  }, [updateUser]);

  useEffect(() => {
    let active = true;
    Promise.all([api.get(`/books/storybooks/${id}`), api.get(`/user/bookmarks/${id}`)])
      .then(([bookResponse, bookmarkResponse]) => {
        if (!active) return;
        const loadedBook = bookResponse.data.book;
        setBook(loadedBook);
        setPageNumber(bookResponse.data.readingProgress?.currentPage || 1);
        setBookmarks(bookmarkResponse.data.bookmarks.map((item) => item.pageNumber));
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Unable to open this private storybook.");
      });
    return () => { active = false; };
  }, [id]);

  const totalPages = book?.generationJob?.generatedPages || 0;
  const isReady = book?.generationJob?.status === "completed";
  useEffect(() => {
    if (!isReady || pageNumber > totalPages) return undefined;
    let active = true;
    setPage(null);
    api.get(`/books/storybooks/${id}/pages/${pageNumber}`)
      .then(({ data }) => { if (active) setPage(data.page); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Unable to load this page."); });
    return () => { active = false; };
  }, [id, isReady, pageNumber, totalPages]);

  useEffect(() => {
    if (!isReady || !totalPages || pageNumber > totalPages) return;
    api.put(`/user/progress/${id}`, { currentPage: pageNumber, totalPages })
      .catch((requestError) => setError(requestError.response?.data?.message || "Unable to save reading progress."));
  }, [id, isReady, pageNumber, totalPages]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const chapter = useMemo(
    () => book?.chapters?.find((item) => page?.chapterNumber && item.number === page.chapterNumber),
    [book?.chapters, page?.chapterNumber],
  );
  const isBookmarked = bookmarks.includes(pageNumber);

  async function toggleBookmark() {
    setError("");
    try {
      if (isBookmarked) {
        await api.delete(`/user/bookmarks/${id}/${pageNumber}`);
        setBookmarks((current) => current.filter((value) => value !== pageNumber));
      } else {
        await api.post(`/user/bookmarks/${id}`, { pageNumber });
        setBookmarks((current) => [...current, pageNumber]);
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to update bookmark.");
    }
  }

  async function searchBook(event) {
    event.preventDefault();
    setError("");
    try {
      const { data } = await api.get(`/books/storybooks/${id}/search`, { params: { q: searchText } });
      setSearchResults(data.results);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to search this book.");
    }
  }

  async function askAi(action, options = {}) {
    setError("");
    setAnswer("");
    setBusy(true);
    try {
      const { data } = await api.post(`/books/storybooks/${id}/assistant`, {
        action,
        pageNumber,
        chapterNumber: chapter?.number,
        ...options,
      });
      setAnswer(data.answer);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "The AI feature is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function illustratePage() {
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post(`/books/storybooks/${id}/pages/${pageNumber}/illustration`);
      setPage((current) => ({ ...current, illustrationUrl: data.illustrationUrl }));
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Illustration generation failed.");
    } finally {
      setBusy(false);
    }
  }

  function toggleNarration() {
    if (!window.speechSynthesis) {
      setError("Text-to-speech is not available in this browser.");
      return;
    }
    if (narrating) {
      window.speechSynthesis.cancel();
      setNarrating(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(page?.content || page?.title || "");
    utterance.lang = book?.language?.toLowerCase().includes("telugu") ? "te-IN" : "en-US";
    utterance.onend = () => setNarrating(false);
    utterance.onerror = () => setNarrating(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setNarrating(true);
  }

  function goToChapter(event) {
    const selected = book?.chapters?.find((item) => item.number === Number(event.target.value));
    if (selected) setPageNumber(selected.firstReaderPage);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setError("Fullscreen mode is unavailable in this browser or was blocked.");
    }
  }

  if (error && !book) return <section className="grid min-h-screen place-items-center bg-navy p-5 text-center text-white"><div><h1 className="text-3xl font-bold">Reader unavailable</h1><p role="alert" className="mt-3 text-blue-200">{error}</p><Link className="btn-primary mt-6" to="/storybooks">Back to my storybooks</Link></div></section>;
  if (!book) return <section className="grid min-h-screen place-items-center bg-navy text-white">Loading your storybook...</section>;
  if (!isReady) return <section className="grid min-h-screen place-items-center bg-navy p-6 text-center text-white"><div><h1 className="text-3xl font-black">{book.title}</h1><p className="mt-3 text-blue-200">{book.generationJob?.stage || "Processing your PDF"}</p><p className="mt-2 text-sm text-blue-300">{book.generationJob?.progress || 0}% · {book.generationJob?.status || "queued"}</p>{book.generationJob?.status === "failed" && <p role="alert" className="mt-4 text-red-200">{book.generationJob.error}</p>}<Link className="btn-primary mt-6" to="/storybooks">Back to my storybooks</Link></div></section>;

  return (
    <main className="min-h-screen bg-[#070d1d] p-3 text-white sm:p-5 lg:p-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0"><Link to="/storybooks" className="text-sm font-bold text-sky">My storybooks</Link><h1 className="mt-1 truncate text-2xl font-black sm:text-3xl">{book.title}</h1><p className="mt-1 text-sm text-blue-200">{book.author || "Author not listed"} · {book.language || "Original language"}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="reader-button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(.8, value - .1))}><Minus /></button>
            <span className="reader-button text-sm">{Math.round(zoom * 100)}%</span>
            <button className="reader-button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(1.6, value + .1))}><Plus /></button>
            <button className={`reader-button ${isBookmarked ? "text-sky" : ""}`} onClick={toggleBookmark} aria-label={isBookmarked ? "Remove bookmark" : "Bookmark page"}><Bookmark fill={isBookmarked ? "currentColor" : "none"} /></button>
            <button className="reader-button" onClick={toggleFullscreen} aria-label="Toggle full screen"><Expand /></button>
            <button className="reader-button" onClick={toggleNarration} aria-label={narrating ? "Stop narration" : "Narrate page"}><Volume2 /></button>
          </div>
        </header>

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-950/70 p-3 text-sm text-red-200">{error}</p>}
        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0">
            <div className="relative grid min-h-[65vh] place-items-center overflow-hidden rounded-[1.5rem] bg-[#dbeafe] p-3 text-slate-800 shadow-2xl sm:rounded-[2rem] sm:p-7">
              {page ? <article key={page.pageNumber} className="comic-page min-h-[58vh] w-full max-w-4xl rounded-2xl bg-[#fffdf8] p-6 shadow-xl sm:p-10" style={{ fontSize: `${zoom}em` }}>
                {page.pageType === "cover" ? <div className="grid min-h-[48vh] place-items-center rounded-xl bg-gradient-to-br from-navy via-blue-900 to-royal p-8 text-center text-white"><div><p className="text-xs font-bold uppercase tracking-[.24em] text-sky">Digital storybook</p><h2 className="mt-5 text-4xl font-black sm:text-6xl">{page.title}</h2><p className="mt-5 text-lg text-blue-100">{book.author || " "}</p></div></div>
                  : page.pageType === "contents" ? <div><p className="text-xs font-bold uppercase tracking-[.2em] text-royal">Table of contents</p><h2 className="mt-2 text-3xl font-black text-navy">Contents</h2><div className="mt-7 grid gap-3">{book.chapters.map((item) => <button key={item.number} className="flex justify-between gap-4 border-b border-blue-100 pb-3 text-left text-navy hover:text-royal" onClick={() => setPageNumber(item.firstReaderPage)}><span>{item.number}. {item.title}</span><span>{item.firstReaderPage}</span></button>)}</div></div>
                    : page.pageType === "character" ? <div><p className="text-xs font-bold uppercase tracking-[.2em] text-royal">Character guide</p><h2 className="mt-2 text-3xl font-black text-navy">{page.title}</h2><p className="mt-6 whitespace-pre-wrap leading-8 text-slate-700">{page.content}</p></div>
                      : <div><p className="text-xs font-bold uppercase tracking-[.2em] text-royal">{chapter?.title || `Story · source page ${page.sourcePageNumber || ""}`}</p>{page.title && <h2 className="mt-2 text-2xl font-black text-navy">{page.title}</h2>}{page.illustrationUrl && <img className="my-5 max-h-[50vh] w-full rounded-xl object-contain" src={page.illustrationUrl} alt={`AI illustration for ${chapter?.title || book.title}`} />}<p className="mt-5 whitespace-pre-wrap leading-8 text-slate-700">{page.content}</p></div>}
                <p className="mt-8 border-t border-blue-100 pt-3 text-right text-xs text-slate-400">{page.pageNumber}</p>
              </article> : <p className="text-slate-500">Loading page...</p>}
              <button className="reader-nav left-3 text-white sm:left-5" disabled={pageNumber <= 1} onClick={() => setPageNumber((value) => Math.max(1, value - 1))} aria-label="Previous page"><ChevronLeft /></button>
              <button className="reader-nav right-3 text-white sm:right-5" disabled={pageNumber >= totalPages} onClick={() => setPageNumber((value) => Math.min(totalPages, value + 1))} aria-label="Next page"><ChevronRight /></button>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 text-sm text-blue-200"><span>Page {pageNumber} of {totalPages}</span><span>{totalPages ? Math.round((pageNumber / totalPages) * 100) : 0}% read</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-sky transition-all" style={{ width: `${totalPages ? (pageNumber / totalPages) * 100 : 0}%` }} /></div>
          </section>

          <aside className="grid content-start gap-4">
            <section className="rounded-3xl border border-white/10 bg-white/[.06] p-5 backdrop-blur-xl">
              <h2 className="font-bold">Chapter navigation</h2>
              <select className="input mt-3" value={chapter?.number || ""} onChange={goToChapter}><option value="" disabled>Select a chapter</option>{book.chapters.map((item) => <option key={item.number} value={item.number}>{item.number}. {item.title}</option>)}</select>
              {chapter?.summary && <p className="mt-3 text-sm leading-6 text-blue-100">{chapter.summary}</p>}
            </section>

            <section className="rounded-3xl border border-white/10 bg-white/[.06] p-5 backdrop-blur-xl">
              <h2 className="flex items-center gap-2 font-bold"><Search size={17} className="text-sky" />Search this book</h2>
              <form className="mt-3 flex gap-2" onSubmit={searchBook}><input className="input min-w-0" minLength="2" maxLength="100" value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Find a word or phrase" required /><button className="btn-primary px-3" aria-label="Search"><Search size={17} /></button></form>
              {searchResults.map((result) => <button key={result._id} onClick={() => setPageNumber(result.pageNumber)} className="mt-3 block w-full rounded-xl bg-white/5 p-3 text-left text-xs text-blue-100 hover:bg-white/10"><strong>Page {result.pageNumber}</strong><span className="mt-1 block line-clamp-3">{result.content}</span></button>)}
            </section>

            <section className="rounded-3xl border border-white/10 bg-white/[.06] p-5 backdrop-blur-xl">
              <h2 className="flex items-center gap-2 font-bold"><Sparkles size={17} className="text-sky" />Optional AI tools</h2>
              {accessError && <p role="alert" className="mt-3 text-xs text-red-200">{accessError}</p>}
              {!user?.accessPaid && <p className="mt-3 text-xs leading-5 text-amber-200">AI tools require an active platform pass. <Link className="underline" to="/payment">View access options</Link></p>}
              <div className="mt-3 grid gap-2">
                <button className="btn-ghost !justify-start" disabled={busy || !user?.accessPaid} onClick={() => askAi("summary")}>Story summary</button>
                <div className="flex gap-2"><input className="input min-w-0" value={word} onChange={(event) => setWord(event.target.value)} placeholder="Difficult word" /><button className="btn-ghost" disabled={busy || !user?.accessPaid || !word.trim()} onClick={() => askAi("explain-word", { word })}>Explain</button></div>
                <button className="btn-ghost !justify-start" disabled={busy || !user?.accessPaid || !chapter} onClick={() => askAi("chapter-summary")}>Summarize current chapter</button>
                {page?.pageType === "story" && <>
                  <button className="btn-ghost !justify-start" disabled={busy || !user?.accessPaid} onClick={() => askAi("dialogue-conversion")}>Adapt this page into dialogue</button>
                  <button className="btn-ghost !justify-start" disabled={busy || !user?.accessPaid} onClick={() => askAi("translate", { targetLanguage: book.language.toLowerCase().includes("telugu") ? "English" : "Telugu" })}>Translate page to {book.language.toLowerCase().includes("telugu") ? "English" : "Telugu"}</button>
                  <button className="btn-ghost !justify-start" disabled={busy || !user?.accessPaid} onClick={illustratePage}>Generate scene illustration</button>
                </>}
              </div>
              {busy && <p className="mt-3 text-xs text-sky">Waiting for the configured AI provider...</p>}
              {answer && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-black/20 p-3 text-sm leading-6 text-blue-50">{answer}</p>}
            </section>

            {book.storyCharacters?.length > 0 && <section className="rounded-3xl border border-white/10 bg-white/[.06] p-5 backdrop-blur-xl"><h2 className="font-bold">Characters identified</h2><div className="mt-3 grid gap-3">{book.storyCharacters.map((character) => <div key={character.name} className="rounded-xl bg-white/5 p-3"><h3 className="font-semibold text-sky">{character.name}</h3><p className="mt-1 text-xs leading-5 text-blue-100">{character.description || "No description stated in source."}</p>{character.role && <p className="mt-1 text-xs text-blue-200">Role: {character.role}</p>}<button className="mt-2 text-xs font-bold text-sky underline disabled:opacity-50" disabled={busy || !user?.accessPaid} onClick={() => askAi("character-explanation", { characterName: character.name })}>Explain character</button></div>)}</div></section>}
          </aside>
        </div>
      </div>
    </main>
  );
}
