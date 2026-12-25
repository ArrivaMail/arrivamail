"""FastAPI app that sends a welcome email and reads the replies."""
import re

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel

from arrivamail_client import ArrivaMailError, load_env, received_emails, send_email

load_env()
app = FastAPI(title="ArrivaMail + FastAPI starter")


class SignUp(BaseModel):
    email: str


@app.post("/signup")
def sign_up(body: SignUp):
    """Sends a welcome email. Add a rate limit before you launch, so nobody can use this to email strangers."""
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", body.email):
        raise HTTPException(422, "Enter a valid email address.")
    try:
        sent = send_email(body.email, "Welcome!", "Thanks for signing up. Reply to this email and we will read it.")
    except ArrivaMailError as e:
        raise HTTPException(502, str(e)) from None
    if sent["status"] == "pending_approval":
        return {"status": "waiting", "message": "Your email is waiting for your approval. Open the link that setup_account.py printed to approve it."}
    return {"status": "sent", "message": "Your welcome email is on its way."}


@app.get("/inbox")
def inbox(request: Request):
    """The emails you received. Works only from your own computer: put your own sign-in in front of it before you deploy."""
    if request.client is None or request.client.host not in ("127.0.0.1", "::1"):
        raise HTTPException(403, "The inbox can be read only from this computer.")
    return [{"from": m["from"]["address"], "subject": m["subject"], "text": m["snippet"]} for m in received_emails()]
