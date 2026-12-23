import { ArrivaMail } from "arrivamail";
import type { SendOptions, SendResult } from "arrivamail";

/**
 * ArrivaMail for Better Auth.
 *
 * Better Auth sends two kinds of mail through callbacks YOUR app
 * supplies: email verification (`emailVerification.sendVerificationEmail`)
 * and password reset (`emailAndPassword.sendResetPassword`). This
 * package builds those callbacks on top of the ArrivaMail Node
 * client, so both land as ordinary ArrivaMail sends
 * (POST /v1/messages/send):
 *
 *   import { betterAuth } from "better-auth";
 *   import { arrivamailAuthEmail } from "arrivamail-better-auth";
 *
 *   const email = arrivamailAuthEmail({ from: "auth@example.com" });
 *
 *   export const auth = betterAuth({
 *     emailAndPassword: { enabled: true, sendResetPassword: email.sendResetPassword },
 *     emailVerification: { sendOnSignUp: true, sendVerificationEmail: email.sendVerificationEmail },
 *   });
 *
 * The handler argument shapes below are Better Auth 1.x's documented
 * callback shapes ({ user, url, token }, request?) — declared
 * structurally, with only the fields this package reads, so the
 * returned handlers drop into the config without a cast. `better-auth`
 * is an optional peer: nothing here imports it.
 */

/** The user fields Better Auth hands its mail callbacks (subset read here). */
export interface AuthEmailUser {
  id?: string;
  email: string;
  name?: string | null;
}

/** Better Auth's sendVerificationEmail argument (emailVerification config). */
export interface SendVerificationEmailArgs {
  user: AuthEmailUser;
  url: string;
  token: string;
}

/** Better Auth's sendResetPassword argument (emailAndPassword config). */
export interface SendResetPasswordArgs {
  user: AuthEmailUser;
  url: string;
  token: string;
}

export interface ArrivaMailAuthEmailOptions {
  /** API key. Omit to read ARRIVAMAIL_API_KEY (the client does). */
  apiKey?: string;
  /** API host root. Default https://api.arrivamail.com (ARRIVAMAIL_BASE_URL overrides). */
  baseUrl?: string;
  /** Bring your own configured client — wins over apiKey/baseUrl. */
  client?: ArrivaMail;
  /**
   * Sender, as a verified domain address or one of the account's
   * inbox addresses. Exactly one of `from` / `fromInboxId` is
   * required — auth mail must come from an address you control.
   */
  from?: string;
  /** Sender, as an ArrivaMail inbox id. Wins over `from` when both are set. */
  fromInboxId?: string;
  /** Subject lines. Defaults: "Verify your email" / "Reset your password". */
  verificationSubject?: string;
  resetSubject?: string;
  /** Full body builders (return the plain-text body); override to localise or brand. */
  verificationText?: (args: SendVerificationEmailArgs) => string;
  resetText?: (args: SendResetPasswordArgs) => string;
  /** Extra SendOptions merged into every send (tags, labels, html…). `to`/`subject`/`text` from the flow win. */
  sendOptions?: Partial<SendOptions>;
}

export interface ArrivaMailAuthEmail {
  sendVerificationEmail: (args: SendVerificationEmailArgs, request?: unknown) => Promise<SendResult>;
  sendResetPassword: (args: SendResetPasswordArgs, request?: unknown) => Promise<SendResult>;
  /** The primitive both handlers call — send any auth-flow mail yourself. */
  sendAuthEmail: (opts: { to: string; subject: string; text: string; html?: string }) => Promise<SendResult>;
  /** The underlying client (inboxes, waits, jobs — the full surface). */
  client: ArrivaMail;
}

const defaultVerificationText = ({ user, url }: SendVerificationEmailArgs): string =>
  [
    `Hi${user.name ? ` ${user.name}` : ""},`,
    "",
    "Verify your email address by opening this link:",
    url,
    "",
    "If you did not create an account, you can ignore this email.",
  ].join("\n");

const defaultResetText = ({ user, url }: SendResetPasswordArgs): string =>
  [
    `Hi${user.name ? ` ${user.name}` : ""},`,
    "",
    "Reset your password by opening this link:",
    url,
    "",
    "If you did not request a password reset, you can ignore this email.",
  ].join("\n");

export function arrivamailAuthEmail(options: ArrivaMailAuthEmailOptions = {}): ArrivaMailAuthEmail {
  if (!options.from && !options.fromInboxId) {
    throw new Error(
      "arrivamail-better-auth: a sender is required — pass `from` (a verified address) or `fromInboxId` (an inbox id). Auth mail must come from an address you control.",
    );
  }
  const client = options.client ?? new ArrivaMail({ apiKey: options.apiKey, baseUrl: options.baseUrl });

  const sendAuthEmail: ArrivaMailAuthEmail["sendAuthEmail"] = ({ to, subject, text, html }) =>
    client.send({
      ...(options.sendOptions ?? {}),
      ...(options.fromInboxId ? { fromInboxId: options.fromInboxId } : { from: options.from }),
      to: [to],
      subject,
      text,
      ...(html !== undefined ? { html } : {}),
    });

  return {
    client,
    sendAuthEmail,
    async sendVerificationEmail(args) {
      return sendAuthEmail({
        to: args.user.email,
        subject: options.verificationSubject ?? "Verify your email",
        text: (options.verificationText ?? defaultVerificationText)(args),
      });
    },
    async sendResetPassword(args) {
      return sendAuthEmail({
        to: args.user.email,
        subject: options.resetSubject ?? "Reset your password",
        text: (options.resetText ?? defaultResetText)(args),
      });
    },
  };
}

export default arrivamailAuthEmail;
