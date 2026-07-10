"use client";

import { useEffect, useState } from "react";
import Topbar from "@/components/layout/Topbar";
import { getGpuStats } from "@/lib/api-client";
import type { GpuStats } from "@/lib/types";

export default function SystemPage() {
  const [stats, setStats] = useState<GpuStats | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  async function refresh() {
    try {
      const data = await getGpuStats();
      setStats(data);
      setHistory((prev) => [...prev.slice(-29), data.utilization_pct]);
      setLoadError(null);
    } catch {
      setLoadError("Could not reach the SovereignRAG API / rocm-smi on the MI300X host.");
    }
  }

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 2000);
    return () => clearInterval(interval);
  }, []);

  const memoryPct = stats ? Math.round((stats.memory_used_gb / stats.memory_total_gb) * 100) : 0;
  const powerPct = stats ? Math.round((stats.power_draw_w / stats.power_limit_w) * 100) : 0;
  const circumference = 2 * Math.PI * 28;
  const dashOffset = circumference - (circumference * memoryPct) / 100;

  const sparklinePoints = history
    .map((v, i) => `${(i / Math.max(history.length - 1, 1)) * 1000},${200 - (v / 100) * 180}`)
    .join(" ");

  return (
    <>
      <Topbar title="TiARA Enterprise">
        <button
          onClick={refresh}
          className="px-md py-sm bg-primary text-on-primary font-bold flex items-center gap-sm hover:opacity-90 transition-all rounded-lg shadow-lg active:scale-95"
        >
          <span className="material-symbols-outlined text-[18px]">refresh</span>
          <span className="font-label-md text-label-md">Refresh Data</span>
        </button>
      </Topbar>

      <div className="mt-16 p-lg lg:px-xl flex-1 overflow-y-auto">
        <div className="mb-xl flex flex-col md:flex-row md:items-end justify-between gap-md">
          <div>
            <h1 className="font-display-lg text-display-lg text-on-surface mb-xs">
              System Health &amp; GPU Telemetry
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant flex items-center gap-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
              Real-time monitoring of {stats?.gpu_name ?? "the"} local MI300X inference infrastructure
            </p>
          </div>
        </div>

        {loadError && (
          <div className="text-[12px] font-mono text-error bg-error-container/10 border border-error/20 rounded-lg px-md py-sm mb-lg">
            {loadError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter mb-xl">
          <div className="glass-panel p-md rounded-xl flex items-center justify-between border-l-4 border-l-primary">
            <div className="flex flex-col">
              <span className="font-label-md text-label-md text-on-surface-variant">GPU Memory</span>
              <span className="font-headline-sm text-headline-sm text-on-surface mt-xs">
                {stats ? `${stats.memory_used_gb.toFixed(0)}/${stats.memory_total_gb.toFixed(0)} GB` : "--"}
              </span>
              <span className="font-label-sm text-label-sm text-primary">{memoryPct}% Capacity</span>
            </div>
            <div className="relative w-16 h-16">
              <svg className="w-full h-full -rotate-90">
                <circle className="text-surface-variant" cx="32" cy="32" fill="transparent" r="28" stroke="currentColor" strokeWidth="4" />
                <circle
                  className="text-primary glow-indigo"
                  cx="32"
                  cy="32"
                  fill="transparent"
                  r="28"
                  stroke="currentColor"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  strokeWidth="4"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center font-label-sm text-on-surface">
                {memoryPct}%
              </div>
            </div>
          </div>

          <div className="glass-panel p-md rounded-xl flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-label-md text-label-md text-on-surface-variant">Core Temperature</span>
              <span className="font-headline-sm text-headline-sm text-on-surface mt-xs">
                {stats ? `${stats.temperature_c}°C` : "--"}
              </span>
              <span className="font-label-sm text-label-sm text-emerald-400">
                {stats && stats.temperature_c < 85 ? "Stable Condition" : "Monitor"}
              </span>
            </div>
            <div className="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-[28px]">thermostat</span>
            </div>
          </div>

          <div className="glass-panel p-md rounded-xl flex flex-col">
            <div className="flex justify-between items-start mb-sm">
              <div className="flex flex-col">
                <span className="font-label-md text-label-md text-on-surface-variant">Power Draw</span>
                <span className="font-headline-sm text-headline-sm text-on-surface mt-xs">
                  {stats ? `${stats.power_draw_w}W` : "--"}{" "}
                  <span className="text-body-sm text-on-surface-variant">
                    / {stats ? stats.power_limit_w : "--"}W
                  </span>
                </span>
              </div>
              <span className="material-symbols-outlined text-amber-400 text-[24px]">bolt</span>
            </div>
            <div className="w-full bg-surface-variant h-2 rounded-full overflow-hidden mt-auto">
              <div className="bg-gradient-to-r from-primary to-secondary h-full glow-indigo" style={{ width: `${powerPct}%` }} />
            </div>
          </div>

          <div className="glass-panel p-md rounded-xl flex items-center justify-between">
            <div className="flex flex-col">
              <span className="font-label-md text-label-md text-on-surface-variant">Throughput</span>
              <span className="font-headline-sm text-headline-sm text-on-surface mt-xs">
                {stats ? stats.throughput_tokens_per_sec.toFixed(0) : "--"}{" "}
                <span className="text-body-sm">t/s</span>
              </span>
              <span className="font-label-sm text-label-sm text-on-surface-variant">Global Inference Rate</span>
            </div>
            <div className="w-12 h-12 flex items-center justify-center relative">
              <div className="absolute w-8 h-8 bg-primary rounded-full pulse-active opacity-20" />
              <span className="material-symbols-outlined text-primary text-[28px] relative z-10">bolt</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter mb-xl">
          <div className="lg:col-span-8 flex flex-col gap-gutter">
            <div className="glass-panel rounded-xl p-md flex flex-col">
              <div className="flex justify-between items-start mb-md">
                <div>
                  <h3 className="font-title-lg text-title-lg text-on-surface">GPU Utilization</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Live rocm-smi reading, last {history.length * 2}s
                  </p>
                </div>
                <span className="font-label-md text-label-md text-primary bg-primary/10 px-2 py-1 rounded">
                  Now: {stats ? `${stats.utilization_pct}%` : "--"}
                </span>
              </div>
              <div className="h-48 relative w-full overflow-hidden">
                <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 1000 200">
                  <polyline points={sparklinePoints} fill="none" stroke="#c0c1ff" strokeWidth="2" />
                </svg>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-gutter">
            <div className="glass-panel rounded-xl flex flex-col">
              <div className="p-md border-b border-outline-variant">
                <h3 className="font-title-lg text-title-lg text-on-surface">Active Session</h3>
              </div>
              <table className="w-full text-left border-collapse">
                <tbody>
                  <tr className="hover:bg-surface-variant transition-colors">
                    <td className="p-md">
                      <p className="font-label-md text-label-md text-primary">Llama-3.1-8B-Instruct</p>
                      <p className="font-label-sm text-label-sm text-on-surface-variant">vLLM · ROCm</p>
                    </td>
                    <td className="p-md font-label-md text-label-md text-on-surface">
                      {stats ? `${stats.memory_used_gb.toFixed(1)} GB` : "--"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="glass-panel rounded-xl p-md flex flex-col gap-md">
              <div className="flex items-center gap-md">
                <div className="w-10 h-10 rounded-lg bg-surface-variant flex items-center justify-center">
                  <span className="material-symbols-outlined text-primary">dns</span>
                </div>
                <div>
                  <h3 className="font-title-lg text-title-lg text-on-surface">
                    {stats?.gpu_name ?? "AMD Instinct MI300X"}
                  </h3>
                  <p className="font-label-sm text-label-sm text-emerald-400">AMD Developer Cloud</p>
                </div>
              </div>
              <div className="flex flex-col gap-xs mt-xs">
                <div className="flex justify-between font-label-sm text-label-sm mb-1">
                  <span className="text-on-surface-variant">Memory Bus Width</span>
                  <span className="text-on-surface">8192-bit HBM3</span>
                </div>
                <div className="flex justify-between font-label-sm text-label-sm">
                  <span className="text-on-surface-variant">Compute Stack</span>
                  <span className="text-primary font-bold">ROCm + vLLM</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
