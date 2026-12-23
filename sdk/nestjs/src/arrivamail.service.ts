import { Inject, Injectable } from "@nestjs/common";
import { ArrivaMail } from "arrivamail";
import type {
  CreateInboxOptions,
  Inbox,
  Job,
  SendOptions,
  SendResult,
  VerificationJobOptions,
  WaitForOptions,
  WaitResult,
} from "arrivamail";
import { ARRIVAMAIL_CLIENT } from "./arrivamail.constants.js";

/**
 * Injectable ArrivaMail service. Delegates to the base Node client —
 * the full surface is always reachable via `.client`; the named
 * methods cover the golden path (inbox → wait → job → send) without
 * reaching through.
 */
@Injectable()
export class ArrivaMailService {
  constructor(@Inject(ARRIVAMAIL_CLIENT) readonly client: ArrivaMail) {}

  createInbox(opts?: CreateInboxOptions): Promise<Inbox> {
    return this.client.createInbox(opts);
  }

  listInboxes() {
    return this.client.listInboxes();
  }

  getInbox(inboxId: string): Promise<Inbox> {
    return this.client.getInbox(inboxId);
  }

  send(opts: SendOptions): Promise<SendResult> {
    return this.client.send(opts);
  }

  waitForCode(opts: Omit<WaitForOptions, "for">): Promise<WaitResult> {
    return this.client.waitForCode(opts);
  }

  verificationJob(opts?: VerificationJobOptions): Promise<Job> {
    return this.client.verificationJob(opts);
  }

  me() {
    return this.client.me();
  }
}
