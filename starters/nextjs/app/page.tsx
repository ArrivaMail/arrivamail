import { receivedEmails } from "../lib/arrivamail";
import { SignUpForm } from "./form";

export const dynamic = "force-dynamic";

export default async function Page() {
  // The inbox is shown only while you develop. Never show it on a public page.
  const inbox = process.env.NODE_ENV === "development" ? await receivedEmails() : null;
  return (
    <main>
      <h1>Sign up</h1>
      <p>We send you a welcome email.</p>
      <SignUpForm />
      {inbox && (
        <section>
          <h2>Your inbox</h2>
          <p>Send an email to <strong>{process.env.ARRIVAMAIL_FROM}</strong>, then reload this page.</p>
          <ul>{inbox.map((m) => <li key={m.id}><strong>{m.subject || "(no subject)"}</strong><br />{m.from.address}<br />{m.snippet}</li>)}</ul>
        </section>
      )}
    </main>
  );
}
