import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

import SuratLogo from "@/assets/SuratLogo.png";

/* ------------------------------------------------------------------ */
/*  SVG graphic components for the left panel                         */
/* ------------------------------------------------------------------ */

/** Ashoka Emblem (Satyamev Jayate national emblem) */
const AshokaEmblem = ({ className = 'w-16 h-16' }: { className?: string }) => (
  <svg viewBox="0 0 100 120" className={className} xmlns="http://www.w3.org/2000/svg">
    {/* Pillar capital base */}
    <rect x="30" y="90" width="40" height="6" rx="1" fill="#3d2e1c" />
    <rect x="34" y="84" width="32" height="7" rx="1" fill="#5a431f" />
    {/* Abacus band */}
    <rect x="28" y="74" width="44" height="10" rx="2" fill="#6b5226" />
    {/* Dharma Chakra on abacus */}
    <circle cx="50" cy="79" r="4" stroke="#2d1e0e" strokeWidth="1" fill="none" />
    <circle cx="50" cy="79" r="1" fill="#2d1e0e" />
    {[...Array(12)].map((_, i) => (
      <line key={`s${i}`} x1="50" y1="76" x2="50" y2="75" stroke="#2d1e0e" strokeWidth="0.8" transform={`rotate(${i * 30} 50 79)`} />
    ))}
    {/* Lions silhouette (simplified 3-head front view) */}
    {/* Center lion */}
    <ellipse cx="50" cy="52" rx="12" ry="16" fill="#6b5226" />
    <ellipse cx="50" cy="44" rx="8" ry="9" fill="#7d6330" />
    <circle cx="47" cy="42" r="1.2" fill="#2d1e0e" />
    <circle cx="53" cy="42" r="1.2" fill="#2d1e0e" />
    <ellipse cx="50" cy="46" rx="2.5" ry="1.5" fill="#5a431f" />
    {/* Mane */}
    <ellipse cx="50" cy="38" rx="10" ry="6" fill="#8a7040" opacity="0.7" />
    {/* Left lion (partial) */}
    <ellipse cx="34" cy="56" rx="8" ry="12" fill="#5a431f" />
    <ellipse cx="34" cy="50" rx="6" ry="7" fill="#6b5226" />
    {/* Right lion (partial) */}
    <ellipse cx="66" cy="56" rx="8" ry="12" fill="#5a431f" />
    <ellipse cx="66" cy="50" rx="6" ry="7" fill="#6b5226" />
    {/* Text */}
    <text x="50" y="108" textAnchor="middle" fill="#3d2e1c" fontSize="5.5" fontWeight="bold" fontFamily="serif" letterSpacing="0.5">
      सत्यमेव जयते
    </text>
  </svg>
);

/** Gujarat map silhouette */
const GujaratMap = ({ className = 'w-full h-full' }: { className?: string }) => (
  <svg viewBox="0 0 400 450" className={className} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="mapGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4a3d8f" stopOpacity="0.3" />
        <stop offset="100%" stopColor="#6b5b9a" stopOpacity="0.15" />
      </linearGradient>
    </defs>
    <path
      d="M200,20 L230,25 L260,15 L290,30 L310,28 L330,40 L345,60 L360,55 
         L370,70 L380,90 L375,110 L365,125 L370,145 L360,165 L350,180 
         L355,200 L340,220 L320,230 L310,250 L320,270 L310,290 L290,300 
         L280,320 L260,330 L250,350 L230,360 L210,370 L200,390 L180,400 
         L160,395 L140,385 L120,370 L100,360 L90,340 L80,320 L70,290 
         L60,270 L55,250 L50,230 L60,210 L55,190 L65,170 L80,160 
         L75,140 L85,120 L100,110 L110,90 L120,75 L140,65 L155,50 
         L170,35 L185,25 Z"
      fill="url(#mapGrad)"
      stroke="#6b5b9a"
      strokeWidth="1.5"
      strokeOpacity="0.3"
    />
    {/* Surat marker */}
    <circle cx="190" cy="280" r="6" fill="#FF9933" opacity="0.8" />
    <circle cx="190" cy="280" r="10" fill="none" stroke="#FF9933" strokeWidth="1" opacity="0.4" />
    <circle cx="190" cy="280" r="16" fill="none" stroke="#FF9933" strokeWidth="0.5" opacity="0.2" />
    <text x="205" y="284" fill="#FF9933" fontSize="11" fontWeight="600" opacity="0.9" fontFamily="sans-serif">Surat</text>
  </svg>
);

/** Statue of Unity silhouette */
const StatueOfUnity = ({ className = 'h-full' }: { className?: string }) => (
  <svg viewBox="0 0 80 300" className={className} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="statueGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#5a4f7d" stopOpacity="0.6" />
        <stop offset="100%" stopColor="#5a4f7d" stopOpacity="0.2" />
      </linearGradient>
    </defs>
    {/* Base/pedestal */}
    <rect x="15" y="260" width="50" height="40" rx="2" fill="#4a3d6e" opacity="0.3" />
    <rect x="20" y="250" width="40" height="12" rx="1" fill="#4a3d6e" opacity="0.25" />
    {/* Body */}
    <path
      d="M35,250 L35,160 L30,155 L28,140 L32,130 L30,110 L33,100 
         L32,80 L35,70 L34,55 L37,45 L36,35 L40,25 L44,35 L43,45 
         L45,55 L44,70 L47,80 L46,100 L48,110 L50,130 L46,140 
         L48,155 L45,160 L45,250 Z"
      fill="url(#statueGrad)"
    />
    {/* Head */}
    <ellipse cx="40" cy="22" rx="6" ry="8" fill="#5a4f7d" opacity="0.5" />
    {/* Right arm extended */}
    <path d="M46,100 L58,95 L62,90 L60,88 L56,92 L46,96" fill="#5a4f7d" opacity="0.35" />
  </svg>
);

/** Asiatic Lion silhouette */
const AsiaticLion = ({ className = 'w-full h-full' }: { className?: string }) => (
  <svg viewBox="0 0 200 140" className={className} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="lionGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#6b5b9a" stopOpacity="0.4" />
        <stop offset="100%" stopColor="#4a3d6e" stopOpacity="0.2" />
      </linearGradient>
    </defs>
    <path
      d="M30,120 L28,95 L25,80 L30,70 L28,60 L32,55 L30,48 L25,45 L28,38 
         L35,35 L42,30 L48,28 L55,25 L60,22 L65,24 L70,22 L75,25 L78,30 
         L82,28 L85,32 L82,38 L78,42 L80,48 L85,52 L88,58 L92,55 L95,52 
         L100,54 L105,58 L110,62 L115,68 L120,72 L130,78 L140,82 L150,85 
         L155,88 L160,92 L165,88 L168,92 L165,96 L160,100 L155,105 
         L150,108 L145,106 L140,108 L138,115 L135,120 
         L125,120 L128,108 L130,100 L125,95 L120,100 L115,105 L112,115 L110,120 
         L95,120 L98,108 L100,100 L95,92 L88,88 L80,90 L75,95 L70,100 
         L68,110 L65,120 L50,120 L55,105 L52,95 L48,88 L42,85 
         L38,90 L35,100 L32,115 L30,120 Z"
      fill="url(#lionGrad)"
    />
    {/* Tail */}
    <path d="M158,88 L170,75 L175,68 L178,72 L172,80 L165,88" fill="#6b5b9a" opacity="0.3" />
  </svg>
);

/** Decorative dot grid pattern */
const DotGrid = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 100 160" className={className} xmlns="http://www.w3.org/2000/svg">
    {[...Array(10)].map((_, row) =>
      [...Array(6)].map((_, col) => (
        <circle
          key={`${row}-${col}`}
          cx={col * 16 + 8}
          cy={row * 16 + 8}
          r="2"
          fill="#6b5b9a"
          opacity="0.25"
        />
      ))
    )}
  </svg>
);

/** Tricolor flowing bands SVG */
const TricolorBands = () => (
  <svg
    className="absolute inset-0 w-full h-full pointer-events-none"
    viewBox="0 0 1440 900"
    preserveAspectRatio="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Saffron band */}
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

    {/* White band */}
    <path
      d="M0,370 C250,320 500,290 780,340 C1060,390 1250,300 1440,340 L1440,380 C1250,340 1060,430 780,380 C500,330 250,360 0,410 Z"
      fill="#FFFFFF"
      opacity="0.6"
    />

    {/* Green band */}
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
/*  Main Login Component                                               */
/* ------------------------------------------------------------------ */

const Login = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loginMethod, setLoginMethod] = useState<'email' | 'mobile' | 'badge' | 'karmyogi'>('badge');
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const [captchaA, setCaptchaA] = useState(() => Math.floor(Math.random() * 9) + 1);
  const [captchaB, setCaptchaB] = useState(() => Math.floor(Math.random() * 9) + 1);

  const refreshCaptcha = () => {
    setCaptchaA(Math.floor(Math.random() * 9) + 1);
    setCaptchaB(Math.floor(Math.random() * 9) + 1);
    setCaptchaAnswer('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginMethod === 'karmyogi') {
      const isEightDigits = /^\d{8}$/.test(identifier);
      if (!isEightDigits) {
        setError('Karmyogi No. must be exactly 8 digits.');
        return;
      }
    }
    if (parseInt(captchaAnswer) !== captchaA + captchaB) {
      setError('Incorrect captcha. Please try again.');
      return;
    }
    const success = await login(identifier, password);
    if (success) {
      navigate('/dashboard');
    } else {
      setError('Invalid credentials');
    }
  };

  const methods = [
    { key: 'badge' as const, label: 'Karmyogi ID' },
    // The 8-digit number derived from the Karmyogi ID
    { key: 'karmyogi' as const, label: 'Karmyogi No.' },
    { key: 'mobile' as const, label: 'Mobile' },
    { key: 'email' as const, label: 'Email' },
  ];

  return (
    <div className="min-h-screen flex relative overflow-hidden bg-gradient-to-br from-[#2d2461] via-[#3b2f7a] to-[#4a3d8f]">

      {/* ---------- Background layers ---------- */}
      <TricolorBands />

      {/* Right-side darker purple wash */}
      <div className="absolute right-0 top-0 w-[55%] h-full bg-gradient-to-l from-[#5a4a8f]/60 via-[#4a3d7a]/40 to-transparent z-[1]" />

      {/* ---------- Decorative dot grids ---------- */}
      <DotGrid className="absolute right-4 top-8 w-20 h-32 z-[2] opacity-60" />
      <DotGrid className="absolute right-4 bottom-24 w-16 h-28 z-[2] opacity-40" />
      <DotGrid className="absolute left-6 bottom-8 w-14 h-24 z-[2] opacity-30" />

      {/* ---------- Left panel: Gujarat graphics ---------- */}
      <div className="hidden lg:flex lg:w-[50%] relative z-[5] flex-col">
        {/* Top branding */}
        <div className="flex items-center gap-4 px-10 pt-8">
          <img src={SuratLogo} alt="Logo" width={32} height={32} className="object-contain" />
          <div>
            <h1 className="text-xl font-bold text-white tracking-wide leading-tight">
              SPANDAN
            </h1>
            <p className="text-white/60 text-xs font-medium tracking-[0.2em] uppercase">
              Surat Police Rural District
            </p>
          </div>
        </div>

        {/* Central graphic area */}
        <div className="flex-1 relative flex items-center justify-center">
          {/* Gujarat map in background */}
          <div className="absolute inset-0 flex items-center justify-center opacity-80">
            <GujaratMap className="w-[70%] max-w-[340px]" />
          </div>

          {/* Statue of Unity - left side */}
          <div className="absolute left-6 bottom-4">
            <StatueOfUnity className="h-[240px] w-auto" />
          </div>

          {/* Gujarati text overlay */}
          <div className="relative z-10 text-center mt-8">
            <p className="text-white/80 text-3xl font-bold leading-snug" style={{ fontFamily: 'serif' }}>
              જય જય
            </p>
            <p className="text-white/90 text-4xl font-bold" style={{ fontFamily: 'serif' }}>
              ગરવી ગુજરાત
            </p>
          </div>

          {/* Decorative birds */}
          <svg className="absolute left-12 top-8 w-16 h-12 opacity-40" viewBox="0 0 80 50" xmlns="http://www.w3.org/2000/svg">
            <path d="M5,25 Q15,10 25,20 Q35,10 40,25" fill="none" stroke="white" strokeWidth="2" />
            <path d="M30,20 Q40,5 50,15 Q60,5 65,20" fill="none" stroke="white" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Asiatic Lion - bottom right of left panel */}
        <div className="absolute right-2 bottom-0 w-[200px]">
          <AsiaticLion className="w-full h-auto" />
        </div>
      </div>

      {/* ---------- Right panel: Login card ---------- */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 z-10">
        <div className="w-full max-w-[420px]">
          {/* Mobile branding */}
          <div className="lg:hidden mb-8 text-center">
            <AshokaEmblem className="w-16 h-16 mx-auto mb-3" />
            <p className="text-lg font-bold text-[#2d2461]">Spandan</p>
            <p className="text-xs text-[#2d2461]/60 tracking-widest uppercase">Surat Police Rural District</p>
          </div>

          {/* Card */}
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-xl border border-white/60 overflow-hidden">
            {/* Emblem on top of card */}
            <div className="flex justify-center pt-7 pb-2">
              <AshokaEmblem className="w-[60px] h-[60px]" />
            </div>

            <div className="px-8 pb-8 pt-2 sm:px-10 sm:pb-10">
              {/* Login method tabs (Karmyogi style) */}
              <div className="flex border-b border-slate-200 mb-7">
                {methods.map((m) => (
                  <button
                    key={m.key}
                    onClick={() => setLoginMethod(m.key)}
                    className={`flex-1 text-sm font-bold py-3 transition-all duration-200 border-b-2 -mb-[1px] ${loginMethod === m.key
                      ? 'text-[#2d2461] border-[#2d2461] bg-[#2d2461]/5'
                      : 'text-slate-400 border-transparent hover:text-slate-600'
                      }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleLogin} className="space-y-5">
                {/* Identifier field */}
                <Input
                  placeholder={
                    loginMethod === 'badge' ? 'Karmyogi ID' :
                      loginMethod === 'karmyogi' ? 'Karmyogi No. (8-digit)' :
                        loginMethod === 'mobile' ? 'Mobile Number' :
                          'Email Address'
                  }
                  value={identifier}
                  onChange={(e) => { setIdentifier(e.target.value); setError(''); }}
                  className="h-12 rounded-lg border-slate-300 focus:border-[#2d2461] focus:ring-[#2d2461]/20 placeholder:text-slate-400 text-sm"
                />

                {/* Password field */}
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(''); }}
                    className="h-12 pr-11 rounded-lg border-slate-300 focus:border-[#2d2461] focus:ring-[#2d2461]/20 placeholder:text-slate-400 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>

                {/* Forgot password */}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate('/forgot-password')}
                    className="text-sm text-[#2d2461] font-bold hover:underline transition-all"
                  >
                    Forgot Password?
                  </button>
                </div>

                {/* Captcha row */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 px-4 py-3 rounded-lg border-2 border-[#2d2461]/30 text-lg font-mono font-bold text-[#2d2461] bg-white min-w-[110px] justify-center">
                    {captchaA} + {captchaB} =
                  </div>
                  <button
                    type="button"
                    onClick={refreshCaptcha}
                    className="p-2.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition-colors"
                    title="Refresh captcha"
                  >
                    <RefreshCw className="w-5 h-5" />
                  </button>
                  <Input
                    placeholder="Captcha"
                    value={captchaAnswer}
                    onChange={(e) => setCaptchaAnswer(e.target.value)}
                    className="h-12 flex-1 rounded-lg border-slate-300 focus:border-[#2d2461] focus:ring-[#2d2461]/20 placeholder:text-slate-400 text-sm"
                  />
                </div>

                {/* Error */}
                {error && (
                  <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3">
                    <p className="text-sm text-red-600 font-medium">{error}</p>
                  </div>
                )}

                {/* Login button */}
                <Button
                  type="submit"
                  className="w-full h-12 bg-[#1e1650] hover:bg-[#2d2461] text-white font-bold rounded-lg shadow-md hover:shadow-lg transition-all duration-200 text-base tracking-wide"
                >
                  Login
                </Button>
              </form>

              {/* Helpdesk */}
              <div className="mt-7 pt-5 border-t border-slate-200 space-y-2 text-center">
                <p className="text-sm font-semibold text-[#2d2461]">
                  Helpdesk Number: 0261-2651831
                </p>
                <p className="text-sm text-slate-600">
                  Email: support@suratpolice.gov.in
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Bottom copyright bar ---------- */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-[#d4c89e]/80 backdrop-blur-sm border-t border-[#c4b78e] py-2.5 px-6">
        <p className="text-center text-xs text-[#3d3520]">
          Copyright © 2026, All Rights Reserved By General Administration Department. Design & Developed By{' '}
          <span className="font-semibold">Gujarat Informatics Limited</span>
          {' | '}
          <button type="button" className="underline hover:text-[#2d2461] transition-colors">Privacy Policy</button>
        </p>
      </div>
    </div>
  );
};

export default Login;