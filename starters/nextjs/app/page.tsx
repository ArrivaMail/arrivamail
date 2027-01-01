import { welcomePreview } from "../lib/emails";
import { SignUpForm } from "./form";

export const dynamic = "force-dynamic";

export default async function Page() {
  return (
    <div className="split">
      <section>
        <h1>Create your account</h1>
        <p className="lead">We send you a welcome email. Reply to it and a person answers.</p>
        <SignUpForm />
      </section>
      <figure>
        <figcaption><strong>Acme</strong><span className="soft">The email we send</span></figcaption>
        <iframe title="The welcome email" srcDoc={await welcomePreview()} sandbox="" />
      </figure>
    </div>
  );
}
