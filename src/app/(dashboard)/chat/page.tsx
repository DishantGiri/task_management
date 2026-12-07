import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatPageClient } from "@/components/chat/chat-page-client";

export const metadata: Metadata = {
  title: "Chat",
};

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <ChatPageClient />
    </Suspense>
  );
}
