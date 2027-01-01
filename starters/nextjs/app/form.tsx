"use client";
import { useActionState } from "react";
import { signUp } from "./actions";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, null);
  const wrong = state?.ok === false;
  return (
    <form action={action}>
      <label htmlFor="email">Your email</label>
      <input id="email" name="email" type="email" autoComplete="email" spellCheck={false} placeholder="ada@example.com…"
        defaultValue={state?.email} key={state?.email} aria-invalid={wrong} aria-describedby="result" required />
      <button disabled={pending}>{pending ? "Signing up…" : "Sign up"}</button>
      <p id="result" role="status" className={wrong ? "bad" : "ok"}>{state?.text}</p>
    </form>
  );
}
