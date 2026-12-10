import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, CreditCard, ShieldCheck } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../store/auth";

function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function PaymentPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amount, setAmount] = useState(100);
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (user?.accessPaid) navigate("/dashboard", { replace: true }); }, [user, navigate]);

  async function pay() {
    setBusy(true); setError("");
    try {
      const loaded = await loadRazorpay();
      if (!loaded) throw new Error("Payment checkout could not load");
      const { data } = await api.post("/payments/access/order");
      setAmount(data.order.amount);
      const checkout = new window.Razorpay({
        key: data.keyId,
        amount: data.order.amount,
        currency: data.order.currency,
        name: "Doraemon Comic & World",
        description: "Platform access",
        order_id: data.order.id,
        handler: async (response) => {
          try {
            await api.post("/payments/verify", response);
            updateUser({ ...user, accessPaid: true });
            navigate("/dashboard");
          } catch (err) { setError(err.response?.data?.message || "Payment verification failed"); }
        },
        modal: {
          ondismiss: async () => {
            await api.post("/payments/cancel", { orderId: data.order.id }).catch(() => {});
            setBusy(false);
          },
        },
        theme: { color: "#165DFF" },
      });
      checkout.on("payment.failed", async (response) => {
        await api.post("/payments/failure", { orderId: data.order.id, reason: response.error?.description }).catch(() => {});
        setError(response.error?.description || "Payment failed");
      });
      checkout.open();
    } catch (err) { setError(err.response?.data?.message || err.message); setBusy(false); }
  }

  return <section className="grid min-h-[80vh] place-items-center bg-gradient-to-br from-ice to-blue-100 px-5 py-16"><div className="glass-card w-full max-w-lg p-8"><span className="feature-icon"><CreditCard /></span><h1 className="mt-6 text-3xl font-black text-navy">Activate platform access</h1><p className="mt-3 text-slate-600">A one-time access fee unlocks the library, reading tools, and your personal dashboard.</p><div className="mt-8 rounded-2xl bg-navy p-6 text-white"><p className="text-sm text-blue-200">Platform access fee</p><p className="mt-2 text-4xl font-black">₹{(amount / 100).toFixed(2)}</p></div><ul className="mt-6 grid gap-3 text-sm text-slate-600"><li className="flex gap-2"><CheckCircle2 className="text-emerald-500" size={18} />Verified server-side payment</li><li className="flex gap-2"><ShieldCheck className="text-royal" size={18} />Secure Razorpay checkout</li></ul>{error && <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button className="btn-primary mt-8 w-full" onClick={pay} disabled={busy}>{busy ? "Opening checkout..." : "Pay now"}</button><p className="mt-4 text-center text-xs text-slate-400">Razorpay minimum transaction requirements apply. Production payments are never simulated.</p></div></section>;
}

