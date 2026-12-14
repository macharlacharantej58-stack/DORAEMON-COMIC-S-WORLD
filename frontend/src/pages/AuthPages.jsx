import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../store/auth";
import Logo from "../components/Logo";

function AuthCard({ mode }) {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { setSession, user } = useAuth();
  const register = mode === "register";

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const { data } = await api.post(register ? "/auth/register" : "/auth/login", form);
      setSession(data);
      navigate(location.state?.from || (data.user.role === "admin" ? "/admin" : "/dashboard"), { replace: true });
    } catch (err) { setError(err.response?.data?.message || (err.code === "ERR_NETWORK" ? "The API could not be reached. Check your connection and try again." : "Unable to authenticate")); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || !window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({ client_id: clientId, callback: async ({ credential }) => {
      try {
        const { data } = await api.post("/auth/google", { idToken: credential });
        setSession(data);
        navigate(data.user.role === "admin" ? "/admin" : "/dashboard");
      } catch (err) { setError(err.response?.data?.message || "Google sign-in failed"); }
    } });
    window.google.accounts.id.renderButton(document.getElementById("google-button"), { theme: "outline", size: "large", width: 360 });
  }, [navigate, setSession]);

  if (user) return <Navigate to={user.role === "admin" ? "/admin" : "/dashboard"} replace />;

  return <section className="grid min-h-screen place-items-center bg-gradient-to-br from-ice to-blue-100 px-5 py-12"><div className="glass-card w-full max-w-md p-8"><Logo /><h1 className="mt-8 text-3xl font-black text-navy">{register ? "Create your account" : "Welcome back"}</h1><p className="mt-2 text-sm text-slate-500">{register ? "Start your comic journey today." : "Sign in to continue to your world."}</p>{error && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}<form className="mt-6 grid gap-4" onSubmit={submit}>{register && <label>Full name<input className="input mt-1" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>}<label>Email address<input className="input mt-1" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Password<input className="input mt-1" type="password" minLength={register ? 8 : 1} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>{!register && <Link to="/forgot-password" className="text-right text-sm font-semibold text-royal">Forgot password?</Link>}<button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait..." : register ? "Create account" : "Sign in"}</button></form><div className="my-6 border-t border-slate-200" /><div id="google-button" className="flex justify-center" /><p className="mt-6 text-center text-sm text-slate-500">{register ? "Already have an account?" : "New to the platform?"} <Link to={register ? "/login" : "/register"} className="font-bold text-royal">{register ? "Sign in" : "Create account"}</Link></p></div></section>;
}

export function LoginPage() { return <AuthCard mode="login" />; }
export function RegisterPage() { return <AuthCard mode="register" />; }

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event) { event.preventDefault(); try { const { data } = await api.post("/auth/forgot-password", { email }); setMessage(data.message); } catch (err) { setMessage(err.response?.data?.message || "Unable to request reset"); } }
  return <section className="grid min-h-screen place-items-center bg-ice px-5"><form onSubmit={submit} className="glass-card w-full max-w-md p-8"><Logo /><h1 className="mt-8 text-2xl font-bold text-navy">Reset your password</h1><p className="mt-2 text-sm text-slate-500">Enter your account email. If SMTP is configured, a secure reset token will be sent.</p><input className="input mt-6" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /><button className="btn-primary mt-4 w-full">Send reset instructions</button>{message && <p className="mt-4 text-sm text-slate-600">{message}</p>}<Link to="/login" className="mt-6 block text-center text-sm font-bold text-royal">Back to sign in</Link></form></section>;
}

export function ResetPasswordPage() {
  const [form, setForm] = useState({ token: "", password: "" });
  const [message, setMessage] = useState("");
  async function submit(event) {
    event.preventDefault();
    try {
      const { data } = await api.post("/auth/reset-password", form);
      setMessage(data.message);
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to reset password");
    }
  }
  return <section className="grid min-h-screen place-items-center bg-ice px-5"><form onSubmit={submit} className="glass-card w-full max-w-md p-8"><Logo /><h1 className="mt-8 text-2xl font-bold text-navy">Choose a new password</h1><label className="mt-6 block">Reset token<input className="input mt-1" required value={form.token} onChange={(event) => setForm({ ...form, token: event.target.value })} /></label><label className="mt-4 block">New password<input className="input mt-1" type="password" minLength={8} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label><button className="btn-primary mt-6 w-full">Reset password</button>{message && <p className="mt-4 text-sm text-slate-600">{message}</p>}<Link to="/login" className="mt-6 block text-center text-sm font-bold text-royal">Back to sign in</Link></form></section>;
}

export function VerifyEmailPage() {
  const [status, setStatus] = useState("checking");
  const [message, setMessage] = useState("");
  const location = useLocation();
  const { token: sessionToken, user, updateUser } = useAuth();
  const verificationToken = new URLSearchParams(location.search).get("token");

  useEffect(() => {
    let active = true;
    if (!verificationToken) {
      setStatus("missing");
      setMessage("Sign in and use the verification email button to request a new link.");
      return () => { active = false; };
    }

    api.post("/auth/verify-email", { token: verificationToken })
      .then(({ data }) => {
        if (!active) return;
        const currentUser = useAuth.getState().user;
        if (sessionToken && currentUser) updateUser({ ...currentUser, ...data.user });
        setStatus("verified");
        setMessage("Your email is verified. Cashfree payments can now be matched securely to this account.");
      })
      .catch((error) => {
        if (!active) return;
        setStatus("error");
        setMessage(error.response?.data?.message || "Unable to verify this email link.");
      });

    return () => { active = false; };
  }, [location.search, sessionToken, updateUser, verificationToken]);

  return (
    <section className="grid min-h-[70vh] place-items-center bg-ice px-5 py-12">
      <div className="glass-card w-full max-w-md p-8">
        <Logo />
        <h1 className="mt-8 text-2xl font-bold text-navy">Email verification</h1>
        <p className={`mt-4 text-sm ${status === "error" || status === "missing" ? "text-red-700" : "text-slate-600"}`} role="status">
          {status === "checking" ? "Verifying your email link..." : message}
        </p>
        <Link to={sessionToken ? (user?.role === "admin" ? "/admin" : "/dashboard") : "/login"} className="btn-primary mt-6 block text-center">
          {sessionToken ? "Continue to dashboard" : "Sign in"}
        </Link>
      </div>
    </section>
  );
}

export function AdminSetupPage() {
  const [form, setForm] = useState({ setupToken: "", name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const { setSession } = useAuth();
  const navigate = useNavigate();
  async function submit(event) { event.preventDefault(); try { const { data } = await api.post("/admin/setup", form); setSession(data); navigate("/admin"); } catch (err) { setError(err.response?.data?.message || "Setup failed"); } }
  return <section className="grid min-h-screen place-items-center bg-navy px-5 py-12"><form onSubmit={submit} className="glass-card w-full max-w-md p-8"><h1 className="text-2xl font-bold text-navy">Secure administrator setup</h1><p className="mt-2 text-sm text-slate-500">This endpoint only works before the first administrator exists and requires the server setup token.</p>{error && <p className="mt-4 text-sm text-red-700">{error}</p>}{Object.entries({ setupToken: "Setup token", name: "Name", email: "Email", password: "Password" }).map(([key, label]) => <label className="mt-4 block" key={key}>{label}<input className="input mt-1" type={key === "password" ? "password" : key === "email" ? "email" : "text"} required minLength={key === "password" ? 12 : undefined} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}<button className="btn-primary mt-6 w-full">Create administrator</button></form></section>;
}

