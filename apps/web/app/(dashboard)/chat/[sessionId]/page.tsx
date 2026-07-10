"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Topbar from "@/components/layout/Topbar";
import { listDocuments } from "@/lib/api-client";
import { streamQuery } from "@/lib/sse";
import type { ChatMessage, Citation, DocumentRecord } from "@/lib/types";

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <ChatPageInner />
    </Suspense>
  );
}

function ChatPageInner() {
  const searchParams = useSearchParams();
  const preselectedDoc = searchParams.get("doc");

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listDocuments().then((docs) => {
      const ready = docs.filter((d) => d.status === "ready");
      setDocuments(ready);
      if (preselectedDoc && ready.some((d) => d.id === preselectedDoc)) {
        setSelectedDocIds(new Set([preselectedDoc]));
      }
    });
  }, [preselectedDoc]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function toggleDoc(id: string) {
    setSelectedDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const question = input.trim();
    if (!question || isStreaming) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: question,
    };
    const assistantId = crypto.randomUUID();
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      streaming: true,
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput("");
    setIsStreaming(true);

    try {
      for await (const evt of streamQuery(question, Array.from(selectedDocIds))) {
        if (evt.event === "answer_chunk") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + evt.data.token } : m
            )
          );
        } else if (evt.event === "citations") {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, citations: evt.data.citations } : m))
          );
        } else if (evt.event === "done") {
          setLastLatencyMs(evt.data.latency_ms);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m))
          );
        }
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, streaming: false, content: m.content || "Query failed — is the vLLM service running?" }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  }

  return (
    <>
      <Topbar title="TiARA Enterprise" searchPlaceholder="Global Neural Search...">
        <span className="flex items-center gap-xs px-2 py-1 bg-surface-container-high rounded-full border border-outline-variant/30">
          <span className="w-2 h-2 rounded-full bg-green-500" />
          <span className="text-[10px] font-mono text-on-surface-variant">
            {lastLatencyMs ? `${lastLatencyMs}ms Latency` : "Idle"}
          </span>
        </span>
      </Topbar>

      <div className="mt-16 flex-1 flex overflow-hidden">
        <section className="flex-1 border-r border-outline-variant bg-surface-container-lowest flex flex-col">
          <div className="h-10 px-md flex items-center justify-between border-b border-outline-variant/10 bg-surface-container-low/30 shrink-0">
            <span className="text-label-sm font-label-md text-outline">Source Preview</span>
          </div>
          <div className="flex-1 p-lg overflow-y-auto space-y-md">
            <div className="p-md bg-surface-container-low rounded-xl border border-outline-variant/30">
              <div className="flex justify-between items-center mb-md">
                <span className="text-label-md font-label-md uppercase text-outline">In-Scope Docs</span>
                <span className="bg-secondary text-on-secondary-fixed px-2 py-0.5 rounded-full text-[10px] font-bold">
                  {selectedDocIds.size} Selected
                </span>
              </div>
              <div className="space-y-sm">
                {documents.length === 0 && (
                  <p className="text-body-sm text-on-surface-variant">
                    No ready documents yet. Upload one from Data Nexus.
                  </p>
                )}
                {documents.map((doc) => {
                  const checked = selectedDocIds.has(doc.id);
                  return (
                    <label
                      key={doc.id}
                      className="flex items-center gap-sm cursor-pointer"
                      onClick={() => toggleDoc(doc.id)}
                    >
                      <div
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checked ? "border-primary bg-primary/20" : "border-outline"
                        }`}
                      >
                        {checked && (
                          <span className="material-symbols-outlined text-[12px] text-primary">check</span>
                        )}
                      </div>
                      <span className="text-body-sm font-body-sm text-on-surface truncate">
                        {doc.filename}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {activeCitation ? (
              <div className="citation-highlight p-md rounded-lg">
                <div className="text-[10px] font-bold text-tertiary mb-xs">
                  {activeCitation.filename} — page {activeCitation.page}
                </div>
                <p className="text-on-surface leading-relaxed">{activeCitation.snippet}</p>
              </div>
            ) : (
              <div className="p-md rounded-lg border border-dashed border-outline-variant text-on-surface-variant text-body-sm">
                Click a citation in the chat to preview its source passage here.
              </div>
            )}
          </div>
        </section>

        <section className="flex-1 flex flex-col bg-surface relative">
          <div className="h-14 px-md border-b border-outline-variant flex items-center justify-between bg-surface-container/50 shrink-0">
            <div className="flex items-center gap-sm">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
                <span className="material-symbols-outlined text-white text-sm">bolt</span>
              </div>
              <div className="flex flex-col">
                <span className="text-body-sm font-bold text-on-surface">Llama-3.1-8B</span>
                <span className="text-[10px] text-outline font-mono">ROCm Hosted • MI300X Optimized</span>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-lg space-y-lg scroll-smooth">
            {messages.length === 0 && (
              <div className="text-center text-on-surface-variant text-body-sm mt-xl">
                Select documents on the left, then ask a question grounded in them.
              </div>
            )}
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] bg-secondary-container/30 border border-secondary-container/50 p-md rounded-2xl rounded-tr-none shadow-sm">
                    <p className="text-body-md text-on-surface">{msg.content}</p>
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex justify-start gap-md">
                  <div className="w-8 h-8 rounded-lg bg-primary-container/20 border border-primary/20 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-primary text-sm">memory</span>
                  </div>
                  <div className="max-w-[90%] space-y-md">
                    <div className="bg-surface-container-high p-md rounded-2xl rounded-tl-none border border-outline-variant/20 shadow-md">
                      <p className="text-on-surface leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                        {msg.streaming && <span className="inline-block w-2 h-4 bg-primary ml-1 animate-pulse" />}
                      </p>
                    </div>
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="grid grid-cols-1 gap-sm">
                        {msg.citations.map((c) => (
                          <button
                            key={c.index}
                            onClick={() => setActiveCitation(c)}
                            className="text-left p-sm bg-surface-container border-l-2 border-primary rounded-r-lg flex gap-md group cursor-pointer hover:bg-surface-container-high transition-all"
                          >
                            <div className="w-10 h-10 bg-white/5 rounded flex items-center justify-center border border-white/10 shrink-0">
                              <span className="material-symbols-outlined text-sm text-outline">description</span>
                            </div>
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-xs">
                                <span className="text-[10px] font-bold text-primary">CITATION [{c.index}]</span>
                                <span className="text-[10px] text-outline">•</span>
                                <span className="text-[10px] text-on-surface-variant truncate font-mono">
                                  {c.filename} (P. {c.page})
                                </span>
                              </div>
                              <p className="text-[11px] text-on-surface italic line-clamp-1">
                                &quot;{c.snippet}&quot;
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSend} className="p-lg bg-gradient-to-t from-surface to-transparent">
            <div className="relative flex items-center">
              <input
                className="w-full bg-surface-container-high/60 backdrop-blur-md border border-outline-variant/30 rounded-full pl-md pr-[60px] py-4 text-body-md focus:border-primary focus:ring-1 focus:ring-primary/30 outline-none transition-all shadow-xl"
                placeholder="Command TiARA..."
                type="text"
                value={input}
                disabled={isStreaming}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                type="submit"
                disabled={isStreaming || !input.trim()}
                className="absolute right-2 p-3 rounded-full bg-gradient-to-br from-primary-container to-secondary-container text-white shadow-lg hover:shadow-primary/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-md">send</span>
              </button>
            </div>
            <div className="mt-md flex justify-center items-center gap-lg">
              <span className="text-[10px] font-mono text-outline uppercase tracking-tighter">
                AMD ROCm MI300X Local Inference Hub
              </span>
              {lastLatencyMs && (
                <>
                  <div className="h-1 w-1 rounded-full bg-outline-variant" />
                  <span className="text-[10px] font-mono text-outline uppercase tracking-tighter">
                    Latency: {lastLatencyMs}ms
                  </span>
                </>
              )}
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
