import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Mail, CheckCircle2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import SuratLogo from "@/assets/SuratLogo.png";

/* ------------------------------------------------------------------ */
/*  Tricolor flowing bands (same as Login)                            */
/* ------------------------------------------------------------------ */

const TricolorBands = () => (
  <svg
    className="absolute inset-0 w-full h-full pointer-events-none"
    viewBox="0 0 1440 900"
    preserveAspectRatio="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      d="M0,280 C200,220 500,180 750,250 C1000,320 1200,200 1440,240 L1440,300 C1200,260 1000,380 750,310 C500,240 200,280 0,340 Z"
      fill="#FF9933"
      opacity="0.85"
    />
    <path
      d="M0,300 C200,240 500,200 750,270 C1000,340 1200,220 1440,260 L1440,340 C1200,300 1000,420 750,350 C500,280 200,320 0,380 Z"
      fill="#FF9933"
      opacity="0.5"
    />
    <path
      d="M0,370 C250,320 500,290 780,340 C1060,390 1250,300 1440,340 L1440,380 C1250,340 1060,430 780,380 C500,330 250,360 0,410 Z"
      fill="#FFFFFF"
      opacity="0.6"
    />
    <path
      d="M0,420 C300,370 550,350 800,400 C1050,450 1280,360 1440,400 L1440,470 C1280,430 1050,520 800,470 C550,420 300,440 0,490 Z"
      fill="#138808"
      opacity="0.75"
    />
    <path
      d="M0,460 C300,410 550,390 800,440 C1050,490 1280,400 1440,440 L1440,500 C1280,460 1050,550 800,500 C550,450 300,470 0,520 Z"
      fill="#138808"
      opacity="0.4"
    />
  </svg>
);

/* ------------------------------------------------------------------ */
/*  Main Component                                                      */
/* ------------------------------------------------------------------ */

export default function ForgotPassword() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [identifier, setIdentifier] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmed = identifier.trim();
    if (!trimmed) {
      setError("Please enter your email address or badge ID.");
      return;
    }

    setIsLoading(true);
    try {
      await api.auth.forgotPassword(trimmed);
    } catch {
      // Intentionally swallowed — always show success to prevent enumeration
    } finally {
      setIsLoading(false);
      setSuccess(true);
      toast({
        title: "Check your email",
        description:
          "If an account exists with that email or badge ID, a reset link has been sent.",
      });
    }
  };

  return (
    <div className="min-h-screen flex relative overflow-hidden bg-gradient-to-br from-[#2d2461] via-[#3b2f7a] to-[#4a3d8f]">

      {/* Background tricolor bands */}
      <TricolorBands />

      {/* Right wash */}
      <div className="absolute right-0 top-0 w-[55%] h-full bg-gradient-to-l from-[#5a4a8f]/60 via-[#4a3d7a]/40 to-transparent z-[1]" />

      {/* ---------- Card ---------- */}
      <div className="relative z-10 w-full flex items-center justify-center p-4">
        <div className="w-full max-w-md">

          {/* Card */}
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-2xl overflow-hidden">

            {/* Top tricolor accent */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

            {/* Header */}
            <div className="bg-gradient-to-br from-[#2d2461] to-[#3b2f7a] px-8 pt-8 pb-7 text-center">
              <div className="flex items-center justify-center gap-3 mb-3">
                <img
                  src={SuratLogo}
                  alt="Surat Police Logo"
                  className="w-12 h-12 object-contain drop-shadow-lg"
                />
                <div className="text-left">
                  <h1 className="text-2xl font-bold text-white tracking-wide leading-tight">
                    SPANDAN
                  </h1>
                  <p className="text-white/60 text-[10px] font-medium tracking-[0.2em] uppercase">
                    Surat Police Rural District
                  </p>
                </div>
              </div>
              <p className="text-white/80 text-sm mt-2">
                Password Recovery
              </p>
            </div>

            {/* Body */}
            <div className="px-8 py-7">
              {!success ? (
                <>
                  {/* Icon + title */}
                  <div className="flex flex-col items-center mb-6">
                    <div className="w-14 h-14 rounded-full bg-[#2d2461]/10 flex items-center justify-center mb-3">
                      <ShieldAlert className="w-7 h-7 text-[#2d2461]" />
                    </div>
                    <h2 className="text-lg font-bold text-[#2d2461]">Forgot Your Password?</h2>
                    <p className="text-sm text-slate-500 text-center mt-1 leading-snug">
                      Enter your registered email or badge ID. We'll send a secure reset link if an account is found.
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Email Address or Karmyogi ID
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <Input
                          type="text"
                          placeholder="e.g. officer@suratpolice.gov.in or GJ-2024-001"
                          value={identifier}
                          onChange={(e) => { setIdentifier(e.target.value); setError(""); }}
                          className="pl-9 h-12 rounded-lg border-slate-300 focus:border-[#2d2461] focus:ring-[#2d2461]/20 text-sm"
                          disabled={isLoading}
                          autoFocus
                        />
                      </div>
                      {error && (
                        <p className="text-xs text-red-600 font-medium mt-1.5">{error}</p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-12 bg-[#1e1650] hover:bg-[#2d2461] text-white font-bold rounded-lg shadow-md hover:shadow-lg transition-all duration-200 text-base tracking-wide"
                    >
                      {isLoading ? (
                        <span className="flex items-center gap-2">
                          <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                          </svg>
                          Sending…
                        </span>
                      ) : (
                        "Send Reset Link"
                      )}
                    </Button>
                  </form>
                </>
              ) : (
                /* ---- Success state ---- */
                <div className="flex flex-col items-center py-4 text-center">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
                    <CheckCircle2 className="w-9 h-9 text-emerald-600" />
                  </div>
                  <h2 className="text-lg font-bold text-[#2d2461] mb-2">Email Sent</h2>
                  <p className="text-sm text-slate-500 leading-relaxed max-w-xs">
                    If an account is registered with{" "}
                    <span className="font-semibold text-slate-700">{identifier}</span>, you will receive a password reset link shortly.
                  </p>
                  <p className="text-xs text-slate-400 mt-3">
                    The link expires in <span className="font-semibold">60 minutes</span>. Check your spam folder if you don't see it.
                  </p>
                </div>
              )}

              {/* Back to Login */}
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="mt-6 w-full flex items-center justify-center gap-1.5 text-sm text-[#2d2461] font-semibold hover:underline transition-all"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Login
              </button>
            </div>

            {/* Bottom tricolor accent */}
            <div className="h-1 w-full bg-gradient-to-r from-[#138808] via-white to-[#FF9933]" />
          </div>

          {/* Helpdesk note */}
          <p className="text-center text-white/50 text-xs mt-5">
            Need help? Call 0261-2651831 or email{" "}
            <span className="text-white/70">support@suratpolice.gov.in</span>
          </p>
        </div>
      </div>

      {/* Copyright bar */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-[#d4c89e]/80 backdrop-blur-sm border-t border-[#c4b78e] py-2.5 px-6">
        <p className="text-center text-xs text-[#3d3520]">
          Copyright © 2026, All Rights Reserved By General Administration Department. Design &amp; Developed By{" "}
          <span className="font-semibold">Gujarat Informatics Limited</span>
        </p>
      </div>
    </div>
  );
}
