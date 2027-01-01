import type { ReactNode } from "react";
import Link from "next/link";
import { demo } from "../lib/demo";
import "./style.css";

export const metadata = {
  title: { default: "Acme", template: "%s · Acme" },
  description: "A Next.js app that sends email and answers the replies, with ArrivaMail.",
};
export const viewport = {
  colorScheme: "light dark",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f5f7fa" }, { media: "(prefers-color-scheme: dark)", color: "#0e141c" }],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#content">Skip to content</a>
        {demo && (
          <p className="demo">
            Demo with made-up customers. No email is sent. <a href="https://github.com/ArrivaMail/arrivamail/tree/main/starters/nextjs">Get the code</a>
          </p>
        )}
        <header>
          <Link href="/" className="brand" translate="no">Acme</Link>
          {/* Your visitors do not need this link. On a live site, open /inbox yourself. */}
          {(demo || process.env.NODE_ENV === "development") && <nav><Link href="/inbox">Inbox</Link></nav>}
        </header>
        <main id="content">{children}</main>
      </body>
    </html>
  );
}
