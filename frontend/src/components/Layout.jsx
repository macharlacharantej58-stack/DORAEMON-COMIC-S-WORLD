import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, UserRound, ShieldCheck, Compass, House, Library, CreditCard, Sparkles, Info, BookOpen } from "lucide-react";
import Logo from "./Logo";
import { useAuth } from "../store/auth";
import api from "../services/api";

const publicLinks = [
  ["Home", "/", House],
  ["Explore", "/explore", Compass],
  ["AI Video Studio", "/studio", Sparkles],
  ["Doraemon World", "/world", Sparkles],
  ["About", "/about", Info],
];

function EmailVerificationNotice() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (!user || user.emailVerified === true) return null;

  async function resendVerification() {
    setBusy(true);
    setMessage("");
    try {
      const { data } = await api.post("/auth/email-verification/resend");
      setMessage(data.message);
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to send a verification link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-b border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between lg:px-8">
      <div>
        <p className="font-bold">Verify your email to recover Cashfree payments securely.</p>
        <p className="mt-1">{message || "Your current session remains available. AI processing and payment recovery require verified email ownership."}</p>
      </div>
      <button className="shrink-0 font-bold underline disabled:opacity-50" onClick={resendVerification} disabled={busy}>
        {busy ? "Sending..." : "Resend verification email"}
      </button>
    </div>
  );
}

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-[#f7fbff]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07090e]/90 text-white backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5">
          <Logo light />
          <nav className="hidden items-center gap-7 lg:flex">
            {publicLinks.map(([label, to]) => <NavLink key={to} to={to} className={({ isActive }) => `nav-link-dark ${isActive ? "active" : ""}`}>{label}</NavLink>)}
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            {user ? <NavLink to={user.role === "admin" ? "/admin" : "/dashboard"} className="btn-primary">Open dashboard</NavLink> : <>
              <NavLink to="/login" className="btn-ghost">Sign in</NavLink>
              <NavLink to="/register" className="btn-primary">Create account</NavLink>
            </>}
          </div>
          <button className="icon-button !text-white hover:!bg-white/10 lg:hidden" onClick={() => setOpen(!open)} aria-label="Toggle navigation">{open ? <X /> : <Menu />}</button>
        </div>
        {open && <div className="border-t border-white/10 bg-[#090c14] p-5 text-white lg:hidden">
          {publicLinks.map(([label, to]) => <NavLink key={to} to={to} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 font-semibold text-blue-100 hover:bg-white/5">{label}</NavLink>)}
          <NavLink to={user ? (user.role === "admin" ? "/admin" : "/dashboard") : "/login"} className="btn-primary mt-4 block text-center">{user ? "Dashboard" : "Sign in"}</NavLink>
        </div>}
      </header>
      <EmailVerificationNotice />
      <Outlet />
      <footer className="bg-navy px-5 py-12 text-blue-100">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-3">
          <div><Logo light /><p className="mt-4 max-w-sm text-sm leading-6">A premium, original comic-reading experience powered by thoughtful AI and interactive 3D.</p></div>
          <div><p className="font-bold text-white">Platform</p><div className="mt-3 grid gap-2 text-sm"><NavLink to="/explore">Explore comics</NavLink><NavLink to="/world">Doraemon World</NavLink><NavLink to="/about">About us</NavLink></div></div>
          <div><p className="font-bold text-white">Contact</p><p className="mt-3 text-sm">Marcharalacharantej@gmail.com<br />+91 81061 97764</p></div>
        </div>
      </footer>
    </div>
  );
}

export function DashboardLayout({ admin = false }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const links = admin
    ? [["Overview", "/admin", House], ["Upload PDF", "/admin/upload", Sparkles], ["Manage Comics", "/admin/books", Library], ["Reader Storybooks", "/admin/storybooks", BookOpen], ["Characters", "/admin/characters", Sparkles], ["AI Video Studio", "/admin/videos", Sparkles], ["Users", "/admin/users", UserRound], ["Payments", "/admin/payments", CreditCard], ["Settings", "/admin/settings", ShieldCheck]]
    : [["Home", "/dashboard", House], ["My Storybooks", "/storybooks", BookOpen], ["Explore", "/explore", Compass], ["AI Video Studio", "/studio", Sparkles], ["My Library", "/library", Library], ["Wishlist", "/wishlist", Sparkles], ["Payments", "/payments", CreditCard], ["Profile", "/profile", UserRound]];
  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 bg-navy p-5 text-white transition-transform lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between"><Logo compact /><button className="icon-button text-white lg:hidden" onClick={() => setOpen(false)}><X /></button></div>
        <p className="mt-8 px-3 text-xs font-bold uppercase tracking-[.22em] text-blue-300">{admin ? "Admin console" : "Reader space"}</p>
        <nav className="mt-4 grid gap-2">{links.map(([label, to, Icon]) => <NavLink key={to} to={to} end={to === "/admin" || to === "/dashboard"} onClick={() => setOpen(false)} className={({ isActive }) => `side-link ${isActive ? "active" : ""}`}><Icon size={19} />{label}</NavLink>)}</nav>
        <button className="side-link mt-8 w-full" onClick={() => { logout(); navigate("/"); }}><LogOut size={19} />Logout</button>
      </aside>
      {open && <button className="fixed inset-0 z-40 bg-navy/50 lg:hidden" aria-label="Close sidebar" onClick={() => setOpen(false)} />}
      <main className="min-w-0 flex-1">
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-5 lg:px-8">
          <button className="icon-button lg:hidden" onClick={() => setOpen(true)}><Menu /></button>
          <p className="text-sm text-slate-500">Welcome back, <strong className="text-navy">{user?.name}</strong></p>
          <div className="h-10 w-10 rounded-full bg-gradient-to-br from-royal to-sky text-center font-bold leading-10 text-white">{user?.name?.[0]?.toUpperCase()}</div>
        </header>
        <EmailVerificationNotice />
        <div className="p-5 lg:p-8"><Outlet /></div>
      </main>
    </div>
  );
}

