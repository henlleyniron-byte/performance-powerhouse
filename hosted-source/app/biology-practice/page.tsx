import type { Metadata } from "next";
import { headers } from "next/headers";
import { chatGPTSignInPath } from "../chatgpt-auth";
import { ownerKey } from "../api/biology-practice/access-policy";
import Journal from "./Journal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Biology exam work · Performance Powerhouse",
  robots: { index: false, follow: false },
  openGraph: null, twitter: null,
  icons: { icon: "data:," },
};

export default async function BiologyPractice({ searchParams }: { searchParams: Promise<{ share?: string | string[] }> }) {
  const params = await searchParams;
  const shared = [params.share].flat().includes("1");
  const identity = await headers();
  if (shared || !await ownerKey(identity)) {
    const anonymous = !identity.get("oai-authenticated-user-id");
    return <main className="private-journal-entry">
      <h1>Private Biology practice</h1>
      <p>{shared ? "The practice journal is closed in shared views." : "This journal belongs to the Powerhouse owner."}</p>
      {anonymous && !shared && <p><a href={chatGPTSignInPath("/biology-practice")} target="_top">Sign in with ChatGPT</a></p>}
      <a href={shared ? "/?share=1" : "/"} target="_top">Back to Powerhouse</a>
    </main>;
  }
  return <div className="private-journal-scroll"><Journal /></div>;
}
