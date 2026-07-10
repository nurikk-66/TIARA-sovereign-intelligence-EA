"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Topbar from "@/components/layout/Topbar";
import { deleteDocument, listDocuments, uploadDocument } from "@/lib/api-client";
import type { DocumentRecord } from "@/lib/types";

const STATUS_STYLES: Record<DocumentRecord["status"], string> = {
  ready: "bg-emerald-500/10 text-emerald-400 status-pulse-green border-emerald-500/20",
  processing: "bg-tertiary-container/10 text-tertiary status-pulse-amber border-tertiary/20",
  failed: "bg-error-container/10 text-error border-error/20",
};

export default function DocumentsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const docs = await listDocuments();
      setDocuments(docs);
      setLoadError(null);
    } catch {
      setLoadError("Could not reach the SovereignRAG API. Is the backend running?");
    }
  }, []);

  useEffect(() => {
    refresh();
    const hasProcessing = () => documents.some((d) => d.status === "processing");
    const interval = setInterval(() => {
      if (hasProcessing()) refresh();
    }, 2000);
    return () => clearInterval(interval);
  }, [refresh, documents]);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await uploadDocument(file);
      }
      await refresh();
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    await deleteDocument(id);
    await refresh();
  }

  function openInChat(documentId: string) {
    const sessionId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    router.push(`/chat/${sessionId}?doc=${documentId}`);
  }

  const readyCount = documents.filter((d) => d.status === "ready").length;
  const processingCount = documents.filter((d) => d.status === "processing").length;
  const failedCount = documents.filter((d) => d.status === "failed").length;

  return (
    <>
      <Topbar title="TiARA Enterprise" searchPlaceholder="Search knowledge base...">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="group flex items-center gap-sm bg-[#111625] border border-[#1E2538] hover:border-indigo-500 hover:bg-[#171E30] text-primary-fixed-dim px-lg py-md rounded-lg transition-all active:scale-[0.98]"
        >
          <span className="material-symbols-outlined text-lg">cloud_upload</span>
          <span className="font-label-md text-label-md">Ingest Documents</span>
        </button>
      </Topbar>

      <section className="mt-16 p-lg space-y-lg flex-1">
        <div className="flex justify-between items-end">
          <div>
            <h2 className="text-headline-md font-headline-md text-on-surface tracking-tight">
              Document Vault
            </h2>
            <p className="text-body-md font-body-md text-on-surface-variant">
              Secure enterprise document ingestion and status logs.
            </p>
          </div>
        </div>

        {loadError && (
          <div className="text-[12px] font-mono text-error bg-error-container/10 border border-error/20 rounded-lg px-md py-sm">
            {loadError}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.txt"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`group relative p-xl border-2 border-dashed rounded-xl bg-surface-container-low transition-all duration-300 flex flex-col items-center justify-center gap-md cursor-pointer overflow-hidden ${
            isDragging ? "border-primary bg-surface-container" : "border-outline-variant hover:border-primary/50 hover:bg-surface-container"
          }`}
        >
          <div className="relative w-20 h-20 rounded-full flex items-center justify-center bg-secondary-container/20 group-hover:scale-110 transition-transform duration-500">
            <span className="material-symbols-outlined text-4xl text-primary">
              {uploading ? "sync" : "folder_open"}
            </span>
          </div>
          <div className="text-center z-10">
            <p className="text-title-lg font-title-lg text-on-surface">
              {uploading ? "Uploading..." : "Drop files to secure vault"}
            </p>
            <p className="text-body-sm font-body-sm text-on-surface-variant">
              PDF, DOCX, or TXT up to 25MB each
            </p>
          </div>
        </div>

        <div className="glass-panel rounded-xl overflow-hidden shadow-2xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-high/50 border-b border-outline-variant">
                <th className="px-lg py-md text-label-sm font-label-sm text-on-surface-variant uppercase tracking-widest">
                  Filename
                </th>
                <th className="px-md py-md text-label-sm font-label-sm text-on-surface-variant uppercase tracking-widest text-center">
                  Pages
                </th>
                <th className="px-md py-md text-label-sm font-label-sm text-on-surface-variant uppercase tracking-widest text-center">
                  Status
                </th>
                <th className="px-md py-md text-label-sm font-label-sm text-on-surface-variant uppercase tracking-widest">
                  Uploaded By
                </th>
                <th className="px-md py-md text-label-sm font-label-sm text-on-surface-variant uppercase tracking-widest">
                  Date
                </th>
                <th className="px-lg py-md text-label-sm font-label-sm text-on-surface-variant uppercase tracking-widest text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="text-body-sm">
              {documents.length === 0 && !loadError && (
                <tr>
                  <td colSpan={6} className="px-lg py-xl text-center text-on-surface-variant">
                    No documents yet — drop a file above to begin.
                  </td>
                </tr>
              )}
              {documents.map((doc) => (
                <tr
                  key={doc.id}
                  className="border-b border-outline-variant/30 hover:bg-[#171E30] transition-colors group/row"
                >
                  <td className="px-lg py-md">
                    <div className="flex items-center gap-md">
                      <span className="material-symbols-outlined text-primary">description</span>
                      <div className="font-bold text-on-surface">{doc.filename}</div>
                    </div>
                  </td>
                  <td className="px-md py-md text-center font-label-md">
                    {doc.status === "ready" ? doc.page_count : "--"}
                  </td>
                  <td className="px-md py-md">
                    <div className="flex justify-center">
                      <span
                        className={`inline-flex items-center gap-xs px-sm py-xs rounded-full text-[10px] font-bold border ${STATUS_STYLES[doc.status]}`}
                      >
                        {doc.status.toUpperCase()}
                      </span>
                    </div>
                  </td>
                  <td className="px-md py-md text-on-surface-variant font-label-sm">
                    {doc.uploaded_by}
                  </td>
                  <td className="px-md py-md text-on-surface-variant font-label-sm">
                    {new Date(doc.created_at).toLocaleString()}
                  </td>
                  <td className="px-lg py-md text-right">
                    <div className="flex items-center justify-end gap-md">
                      {doc.status === "ready" && (
                        <button
                          onClick={() => openInChat(doc.id)}
                          className="bg-primary-container/20 text-primary-container px-sm py-1 rounded text-[10px] font-bold hover:bg-primary-container/40"
                        >
                          ANALYZE IN CHAT
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(doc.id)}
                        className="material-symbols-outlined text-on-surface-variant hover:text-error text-[18px]"
                      >
                        delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-md mt-lg">
          <div className="glass-panel p-md rounded-lg flex items-center justify-between">
            <div>
              <p className="text-[10px] font-label-sm text-on-surface-variant tracking-widest uppercase">
                Total Documents
              </p>
              <h4 className="text-headline-sm font-headline-sm text-on-surface">{documents.length}</h4>
            </div>
            <span className="material-symbols-outlined text-primary/30 text-3xl">storage</span>
          </div>
          <div className="glass-panel p-md rounded-lg flex items-center justify-between">
            <div>
              <p className="text-[10px] font-label-sm text-on-surface-variant tracking-widest uppercase">
                Active Ingestions
              </p>
              <h4 className="text-headline-sm font-headline-sm text-tertiary">{processingCount}</h4>
            </div>
            <span className="material-symbols-outlined text-tertiary/30 text-3xl">sync</span>
          </div>
          <div className="glass-panel p-md rounded-lg flex items-center justify-between">
            <div>
              <p className="text-[10px] font-label-sm text-on-surface-variant tracking-widest uppercase">
                Ready
              </p>
              <h4 className="text-headline-sm font-headline-sm text-emerald-400">{readyCount}</h4>
            </div>
            <span className="material-symbols-outlined text-emerald-400/30 text-3xl">verified_user</span>
          </div>
          <div className="glass-panel p-md rounded-lg flex items-center justify-between">
            <div>
              <p className="text-[10px] font-label-sm text-on-surface-variant tracking-widest uppercase">
                Failed
              </p>
              <h4 className="text-headline-sm font-headline-sm text-error">{failedCount}</h4>
            </div>
            <span className="material-symbols-outlined text-error/30 text-3xl">warning</span>
          </div>
        </div>
      </section>
    </>
  );
}
