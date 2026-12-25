"""Opens a free ArrivaMail account and saves its key in .env."""
import os

from arrivamail_client import ENV, call

if ENV.exists():
    raise SystemExit(".env already exists, so nothing was changed.")
made = call("POST", "/v1/sandbox/provision", {"source": "starter-python"})
fd = os.open(ENV, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "w") as f:
    f.write(f"ARRIVAMAIL_API_KEY={made['api_key']}\nARRIVAMAIL_INBOX_ID={made['inbox']['id']}\nARRIVAMAIL_FROM={made['inbox']['address']}\n")
print(f"""Your email address: {made['inbox']['address']}
Your key is saved in .env. Keep that file private.

Keep the account and allow sending to new people (free, no card):
{made['claim_url']}

Next: uvicorn main:app --reload""")
