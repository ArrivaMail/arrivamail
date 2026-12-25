"""A small ArrivaMail client. Standard library only."""
import json
import os
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.arrivamail.com"
ENV = Path(__file__).with_name(".env")


class ArrivaMailError(Exception):
    pass


def load_env():
    if ENV.exists():
        for line in ENV.read_text().splitlines():
            name, sep, value = line.partition("=")
            if sep:
                os.environ.setdefault(name.strip(), value.strip())


def call(method, path, body=None, key=None):
    headers = {"user-agent": "arrivamail-python-starter"}
    if key:
        headers["authorization"] = f"Bearer {key}"
    if body is not None:
        headers["content-type"] = "application/json"
    req = urllib.request.Request(API + path, method=method, headers=headers, data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            return json.loads(res.read())
    except urllib.error.HTTPError as e:
        error = json.loads(e.read()).get("error", {})
        raise ArrivaMailError(f"{error.get('message')} {error.get('next_action') or ''}".strip()) from None


def send_email(to, subject, text):
    return call("POST", "/v1/messages/send", {"from": os.environ["ARRIVAMAIL_FROM"], "to": [to], "subject": subject, "text": text}, os.environ["ARRIVAMAIL_API_KEY"])


def received_emails():
    data = call("GET", f"/v1/inboxes/{os.environ['ARRIVAMAIL_INBOX_ID']}/messages", key=os.environ["ARRIVAMAIL_API_KEY"])["data"]
    return [m for m in data if m["direction"] == "inbound"]
