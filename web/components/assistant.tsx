"use client";
import { SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { call } from "@/lib/client";
import type { Me, Message } from "@/lib/types";
import { Problem, useAction } from "./ui";

export function Assistant({ tailoringId, me, initial, locked, onReply }: {
  tailoringId: string; me: Me; initial: Message[]; locked: boolean; onReply: () => Promise<void>;
}) {
  const [messages, setMessages] = useState<Pick<Message, "id" | "role" | "content">[]>(initial);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const { busy, problem, run } = useAction();
  useEffect(() => { end.current?.parentElement?.scrollTo({ top: end.current.offsetTop }); }, [messages, busy]);
  const send = () => run("send", async () => {
    const content = text.trim();
    if (!content) return;
    const mine = { id: `mine-${messages.length}`, role: "user" as const, content };
    setMessages([...messages, mine]);
    setText("");
    try {
      const reply = await call<Message>("POST", `/tailorings/${tailoringId}/messages`, { content });
      setMessages([...messages, mine, reply]);
      await onReply();
    } catch (error) {
      setMessages(messages);
      setText(content);
      throw error;
    }
  });
  if (!me.ai_connected) return <p className="panel p-5 text-sm text-muted">The assistant needs AI, which isn&apos;t connected to this site yet.</p>;
  return (
    <section className="panel flex h-[70dvh] flex-col" aria-label="Assistant">
      <div className="relative grow space-y-3 overflow-y-auto p-4" role="log" aria-live="polite" tabIndex={0}>
        {!messages.length && <p className="text-sm text-muted">Ask for different wording, or tell it something your resume leaves out. It suggests edits. You decide them.</p>}
        {messages.map((message) => (
          <div key={message.id} className={`w-fit max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap ${message.role === "user" ? "ml-auto bg-accent text-white" : "bg-canvas"}`}>
            <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>{message.content}
          </div>
        ))}
        {busy && <p className="text-sm text-muted">Thinking…</p>}
        <div ref={end} />
      </div>
      <div className="space-y-2 border-t border-line p-3">
        <Problem>{problem}</Problem>
        <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <textarea className="field" rows={2} aria-label="Message the assistant" maxLength={4000} value={text} disabled={locked}
            placeholder={locked ? "This tailoring is finished" : "Make the second bullet shorter"} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <button className="btn btn-primary px-3" aria-label="Send" disabled={!!busy || locked || !text.trim()}><SendHorizontal size={17} aria-hidden /></button>
        </form>
      </div>
    </section>
  );
}
