<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail for NestJS

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

A NestJS `DynamicModule` wrapping the base Node client
([`arrivamail`](../node)). Register once, inject
`ArrivaMailService` (golden-path methods) or the client itself
(`@Inject(ARRIVAMAIL_CLIENT)`) anywhere.

## Install

```bash
npm install arrivamail-nestjs arrivamail
```

## Register

```ts
import { ArrivaMailModule } from "arrivamail-nestjs";

@Module({
  imports: [
    ArrivaMailModule.forRoot({ apiKey: process.env.ARRIVAMAIL_API_KEY }),
    // or: ArrivaMailModule.forRootAsync({ useFactory: (cfg) => ({ apiKey: cfg.get("ARRIVAMAIL_API_KEY") }), inject: [ConfigService] })
  ],
})
export class AppModule {}
```

## Use

```ts
@Injectable()
export class SignupChecker {
  constructor(private readonly mail: ArrivaMailService) {}

  async codeFor(signup: () => Promise<void>): Promise<string | null> {
    const inbox = await this.mail.createInbox({ label: "signup-checker" });
    await signup(); // the caller uses inbox.address at the third party
    const result = await this.mail.waitForCode({ inboxId: inbox.id, timeout: 120 });
    return result.code; // already extracted as JSON
  }
}
```

The module is `@Global()` — register it once in the root module. The
base client's errors (`ArrivaMailError` with typed `code` /
`nextAction`) propagate unchanged.

## Verification status

Verified 2026-12-17 on this box: `tsc --noEmit` clean against
@nestjs/common 10 with the base client resolved from the sibling
`sdk/node` package, and the compiled module was instantiated through
Nest's own `Test.createTestingModule` in a runtime smoke — the
service resolved and carried a live client instance. The smoke made
no network calls.
