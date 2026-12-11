import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, CreditCard, ShieldCheck } from "lucide-react";
import api from "../services/api";
import { CASHFREE_ENTRY_PAYMENT_URL } from "../services/payment";
import { useAuth } from "../store/auth";

export default function PaymentPage() {
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const { user, updateUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isReturn = location.pathname === "/payment/return";

  useEffect(() => {
    if (!isReturn) {
      if (user?.accessPaid) navigate("/dashboard", { replace: true });
      return undefined;
    }

    let active = true;
    let attempts = 0;
    let timeout;
    async function checkStatus() {
      setStatus("checking");
      setError("");
      try {
        const { data } = await api.get("/payments/access/status");
        if (!active) return;
        if (data.verified) {
          updateUser({ ...user, accessPaid: true });
          navigate("/dashboard", { replace: true });
          return;
        }
        setStatus("pending");
      } catch (requestError) {
        if (!active) return;
        setError(requestError.response?.data?.message || "Unable to verify payment status. Please try again.");
        setStatus("error");
      }

      attempts += 1;
      if (active && attempts < 12) timeout = window.setTimeout(checkStatus, 2500);
    }

    checkStatus();
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [isReturn, navigate, updateUser, user]);

  async function checkAgain() {
    setError("");
    setStatus("checking");
    try {
      const { data } = await api.get("/payments/access/status");
      if (data.verified) {
        updateUser({ ...user, accessPaid: true });
        navigate("/dashboard", { replace: true });
      } else {
        setStatus("pending");
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to verify payment status. Please try again.");
      setStatus("error");
    }
  }

  return (
    <section className="grid min-h-[80vh] place-items-center bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,.22),transparent_50%),linear-gradient(135deg,#eaf5ff,#dbeafe)] px-4 py-12 sm:px-5 sm:py-16">
      <div className="w-full max-w-lg rounded-[2rem] border border-white/80 bg-white/90 p-6 shadow-2xl shadow-blue-900/10 backdrop-blur-xl sm:p-9">
        <span className="feature-icon"><CreditCard /></span>
        <h1 className="mt-6 text-3xl font-black text-navy">Unlock the Comic World</h1>
        <p className="mt-3 text-slate-600">Entry Fee: <strong className="text-navy">₹1 Only</strong></p>
        <div className="mt-7 rounded-2xl border border-blue-100 bg-gradient-to-br from-[#082c69] to-[#145de3] p-5 text-white shadow-lg shadow-blue-900/20">
          <p className="text-sm text-blue-100">One-time entry</p>
          <p className="mt-1 text-4xl font-black">₹1</p>
        </div>
        <ul className="mt-6 grid gap-3 text-sm text-slate-600">
          <li className="flex items-center gap-2"><CheckCircle2 className="text-emerald-500" size={18} />Comic access activates after payment verification</li>
          <li className="flex items-center gap-2"><ShieldCheck className="text-royal" size={18} />Secure payment powered by Cashfree</li>
        </ul>

        {isReturn && (
          <div className={`mt-6 rounded-xl p-4 text-sm ${status === "error" ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-900"}`}>
            {status === "checking" && <p role="status">Checking your payment with the server…</p>}
            {status === "pending" && <p role="status">Payment is not verified yet. If you completed payment, wait a moment and check again. Comics stay locked until Cashfree confirms it.</p>}
            {error && <p role="alert">{error}</p>}
            {status !== "checking" && <button className="mt-3 font-bold underline" onClick={checkAgain}>Check payment status</button>}
          </div>
        )}

        <a
          className="mt-8 flex min-h-14 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-blue-600 via-royal to-sky px-5 py-4 text-center text-base font-black tracking-wide text-white shadow-[0_0_28px_rgba(37,99,235,.4)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_0_42px_rgba(37,99,235,.6)] active:translate-y-0 active:scale-[.98] sm:text-lg"
          href={CASHFREE_ENTRY_PAYMENT_URL}
        >
          PAY ₹1 &amp; ENTER
        </a>
        <p className="mt-4 text-center text-xs text-slate-500">Use the same email as your Doraemon Comic World account for automatic access matching.</p>
        <p className="mt-2 text-center text-xs font-medium text-slate-400">Powered by Cashfree</p>
      </div>
    </section>
  );
}
