"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { login, register, ApiError } from "@/lib/api-client";

export default function LoginPage() {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function resize() {
      canvas!.width = window.innerWidth;
      canvas!.height = window.innerHeight;
    }
    window.addEventListener("resize", resize);
    resize();

    interface Particle {
      x: number;
      y: number;
      size: number;
      speedX: number;
      speedY: number;
      alpha: number;
    }

    function makeParticle(): Particle {
      return {
        x: Math.random() * canvas!.width,
        y: Math.random() * canvas!.height,
        size: Math.random() * 1.5 + 0.5,
        speedX: (Math.random() - 0.5) * 0.2,
        speedY: (Math.random() - 0.5) * 0.2,
        alpha: Math.random() * 0.5,
      };
    }

    const particles: Particle[] = Array.from({ length: 60 }, makeParticle);
    let frameId: number;

    function animate() {
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      for (const p of particles) {
        p.x += p.speedX;
        p.y += p.speedY;
        if (p.x < 0 || p.x > canvas!.width || p.y < 0 || p.y > canvas!.height) {
          Object.assign(p, makeParticle());
        }
        ctx!.fillStyle = `rgba(99, 102, 241, ${p.alpha})`;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx!.fill();
      }
      frameId = requestAnimationFrame(animate);
    }
    animate();

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frameId);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password, tenantName);
      }
      router.push("/documents");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to reach SovereignRAG API");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden">
      <div
        className="absolute w-[600px] h-[600px] pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(99,102,241,0.15) 0%, rgba(139,92,246,0.05) 50%, rgba(7,10,19,0) 70%)",
          filter: "blur(40px)",
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none opacity-20" />

      <main className="relative z-10 w-full max-w-[420px] px-md">
        <div
          className="rounded-[10px] p-xl flex flex-col items-center"
          style={{
            backgroundColor: "#111625",
            border: "1px solid #1E2538",
            boxShadow: "0 32px 64px -12px rgba(0,0,0,0.5)",
          }}
        >
          <div className="mb-lg flex flex-col items-center gap-sm">
            <div className="w-14 h-14 mb-sm rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
              <span className="material-symbols-outlined text-on-primary text-3xl">token</span>
            </div>
            <h1 className="font-headline-sm text-headline-sm text-on-surface tracking-tight uppercase">
              TiARA
            </h1>
            <p className="font-body-sm text-body-sm text-outline text-center opacity-80">
              Sovereign Intelligence Enterprise Access
            </p>
          </div>

          <form className="w-full space-y-lg mt-md" onSubmit={handleSubmit}>
            {mode === "register" && (
              <div className="relative group">
                <input
                  className="technical-input w-full bg-polished-slate border border-border-navy rounded-lg px-md py-sm font-body-md text-on-surface transition-all"
                  placeholder="Organization Name"
                  required
                  type="text"
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                />
              </div>
            )}

            <div className="relative group">
              <input
                className="technical-input w-full bg-polished-slate border border-border-navy rounded-lg px-md py-sm font-body-md text-on-surface transition-all"
                placeholder="Enterprise Email"
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="relative group">
              <input
                className="technical-input w-full bg-polished-slate border border-border-navy rounded-lg px-md py-sm pr-12 font-body-md text-on-surface transition-all"
                placeholder="Access Key"
                required
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-md top-1/2 -translate-y-1/2 text-outline-variant hover:text-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {showPassword ? "visibility" : "visibility_off"}
                </span>
              </button>
            </div>

            {error && (
              <div className="text-[12px] font-mono text-error bg-error-container/10 border border-error/20 rounded-lg px-md py-sm">
                {error}
              </div>
            )}

            <button
              className="btn-gradient w-full py-md rounded-lg font-headline-sm text-body-md text-white font-bold flex items-center justify-center gap-sm disabled:opacity-50"
              type="submit"
              disabled={loading}
            >
              {loading ? "Authorizing..." : mode === "login" ? "Authorize & Enter" : "Create Tenant"}
              <span className="material-symbols-outlined text-[18px]">key</span>
            </button>
          </form>

          <button
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            className="mt-md font-label-sm text-label-sm text-primary hover:text-secondary transition-colors uppercase"
          >
            {mode === "login" ? "New tenant? Register your organization" : "Already have access? Sign in"}
          </button>

          <div className="mt-xl text-center">
            <div className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-[#102a1e]/30 border border-[#1e5c3b]/30">
              <span className="material-symbols-outlined text-[14px] text-[#4ade80] secure-pulse">
                shield
              </span>
              <span className="font-label-sm text-label-sm text-[#4ade80]/90 tracking-wide">
                Protected by SovereignRAG Local GPU Infrastructure.
              </span>
            </div>
            <p className="mt-sm font-label-sm text-label-sm text-outline-variant/60">
              No external APIs used. Data remains in containment.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
