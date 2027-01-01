import Link from "next/link";
import { SignUpForm } from "./form";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <main>
      <h1>Sign up</h1>
      <p>We send you a welcome email.</p>
      <SignUpForm />
      {process.env.NODE_ENV === "development" && <p>Running on your computer: <Link href="/inbox">open your inbox</Link> to see customers reply.</p>}
    </main>
  );
}
