"use client";
import { useActionState } from "react";
import { signUp } from "./actions";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, null);
  return (
    <form action={action}>
      <label htmlFor="email">Your email</label>
      <input id="email" name="email" type="email" autoComplete="email" required />
      <button disabled={pending}>{pending ? "Signing up…" : "Sign up"}</button>
      <p role="status" className={state?.ok ? "ok" : "bad"}>{state?.text}</p>
    </form>
  );
}
