import Stripe from "stripe";
import { sendReceipt } from "../../../../lib/arrivamail/emails";

// Currencies Stripe counts in whole units, not cents.
const WHOLE = new Set("bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf".split(" "));
const money = (amount, currency) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(WHOLE.has(currency) ? amount : amount / 100);

export async function POST(request) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret)
        return new Response("STRIPE_WEBHOOK_SECRET is not set", { status: 500 });

    let event;
    try {
        event = await Stripe.webhooks.constructEventAsync(await request.text(), request.headers.get("stripe-signature") ?? "", secret);
    }
    catch {
        return new Response("Invalid signature", { status: 400 });
    }

    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
        const { id, payment_status, customer_details, amount_total, currency } = event.data.object;
        if (payment_status === "paid" && customer_details?.email && currency) {
            try {
                await sendReceipt(customer_details.email, { id, total: money(amount_total ?? 0, currency) });
            }
            catch (e) {
                console.error(e);
                return new Response("Receipt not sent", { status: 500 }); // Stripe tries again later
            }
        }
    }
    return new Response("ok");
}
