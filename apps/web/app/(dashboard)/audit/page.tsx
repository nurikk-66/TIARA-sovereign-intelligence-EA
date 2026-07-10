"use client";

import { useEffect, useState } from "react";
import Topbar from "@/components/layout/Topbar";
import { getAuditLog } from "@/lib/api-client";
import type { AuditLogEntry } from "@/lib/types";

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [userFilter, setUserFilter] = useState("all");

  useEffect(() => {
    getAuditLog(1)
      .then(setEntries)
      .catch(() => setLoadError("Could not reach the SovereignRAG API. Is the backend running?"));
  }, []);

  const uniqueUsers = Array.from(new Set(entries.map((e) => e.user_email)));
  const visibleEntries =
    userFilter === "all" ? entries : entries.filter((e) => e.user_email === userFilter);

  function downloadExport() {
    const blob = new Blob([JSON.stringify(visibleEntries, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sovereignrag-audit-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <Topbar title="TiARA Enterprise" searchPlaceholder="Search logs...">
        <button
          onClick={downloadExport}
          className="flex items-center gap-sm bg-surface-container-high border border-outline-variant text-on-surface px-lg py-sm rounded-lg hover:bg-surface-variant transition-all font-label-md text-label-md"
        >
          <span className="material-symbols-outlined text-primary text-[18px]">download</span>
          Export Log
        </button>
      </Topbar>

      <div className="mt-16 p-lg flex-1 overflow-y-auto">
        <div className="flex justify-between items-end mb-lg">
          <div>
            <div className="flex items-center gap-sm mb-2">
              <span className="material-symbols-outlined text-secondary">verified_user</span>
              <h2 className="text-headline-md font-headline-md">Compliance Audit Log</h2>
            </div>
            <p className="text-on-surface-variant text-body-md max-w-2xl">
              Every query, every user, every document — logged for compliance. Every entry below ran
              entirely on local AMD ROCm infrastructure.
            </p>
          </div>
        </div>

        <div className="flex gap-sm bg-surface-container rounded-xl p-sm border border-outline-variant mb-lg w-fit">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-on-surface-variant text-[18px]">
              person
            </span>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="bg-surface-container-low border-outline-variant rounded-lg pl-10 pr-lg py-2 text-label-md font-label-md appearance-none text-on-surface focus:border-primary transition-all"
            >
              <option value="all">All Identities</option>
              {uniqueUsers.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadError && (
          <div className="text-[12px] font-mono text-error bg-error-container/10 border border-error/20 rounded-lg px-md py-sm mb-md">
            {loadError}
          </div>
        )}

        <div className="glass-panel rounded-xl overflow-hidden shadow-2xl border border-outline-variant/50">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-high/50 border-b border-outline-variant">
                  <th className="px-md py-4 text-[10px] monospaced uppercase tracking-widest text-on-surface-variant font-bold">
                    Timestamp
                  </th>
                  <th className="px-md py-4 text-[10px] monospaced uppercase tracking-widest text-on-surface-variant font-bold">
                    User Identity
                  </th>
                  <th className="px-md py-4 text-[10px] monospaced uppercase tracking-widest text-on-surface-variant font-bold">
                    Question
                  </th>
                  <th className="px-md py-4 text-[10px] monospaced uppercase tracking-widest text-on-surface-variant font-bold">
                    Documents
                  </th>
                  <th className="px-md py-4 text-[10px] monospaced uppercase tracking-widest text-on-surface-variant font-bold text-center">
                    Latency
                  </th>
                  <th className="px-md py-4 text-[10px] monospaced uppercase tracking-widest text-on-surface-variant font-bold text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/30">
                {visibleEntries.length === 0 && !loadError && (
                  <tr>
                    <td colSpan={6} className="px-md py-xl text-center text-on-surface-variant">
                      No queries logged yet.
                    </td>
                  </tr>
                )}
                {visibleEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-surface-container-high transition-colors group">
                    <td className="px-md py-4 text-label-md monospaced text-on-surface-variant">
                      {new Date(entry.created_at).toISOString()}
                    </td>
                    <td className="px-md py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-primary/20 flex items-center justify-center">
                          <span className="material-symbols-outlined text-[14px] text-primary">person</span>
                        </div>
                        <span className="text-body-sm font-medium">{entry.user_email}</span>
                      </div>
                    </td>
                    <td className="px-md py-4 text-body-sm text-on-surface-variant max-w-xs truncate" title={entry.question}>
                      {entry.question}
                    </td>
                    <td className="px-md py-4">
                      <div className="flex gap-1 flex-wrap">
                        {entry.document_ids.slice(0, 2).map((id) => (
                          <span
                            key={id}
                            className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] monospaced text-on-surface-variant border border-outline-variant"
                          >
                            {id.slice(0, 8)}
                          </span>
                        ))}
                        {entry.document_ids.length > 2 && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] monospaced text-on-surface-variant border border-outline-variant">
                            +{entry.document_ids.length - 2} more
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-md py-4 text-center">
                      <span className="text-label-md monospaced text-on-surface">{entry.latency_ms}ms</span>
                    </td>
                    <td className="px-md py-4 text-right">
                      <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold uppercase monospaced">
                        <span className="material-symbols-outlined text-[14px]">shield</span>
                        Local Only
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
