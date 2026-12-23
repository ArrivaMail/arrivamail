import sys; sys.path.insert(0,"../sdk/python")
from arrivamail import ArrivaMail,ArrivaMailError
def E(f):
    try: f(); return "NO_ERROR"
    except ArrivaMailError as e: return e.code
p=ArrivaMail.provision(); c=ArrivaMail(api_key=p["api_key"]); i=c.create_inbox(); c.simulate(i["id"],"code")
print("golden",c.wait_for(i["id"],for_="code",timeout=10)["code"])
print("insecure",E(lambda:ArrivaMail(api_key="k",base_url="http://example.com")))
print("redirect",E(lambda:c.get_inbox("redir"))); print("encode",E(lambda:c.get_inbox("a/b?c")))
print("filter",c.wait_for(i["id"],for_="code",timeout=1,from_contains="nobody@x")["status"])
print("typed",E(lambda:c.get_message("msg_nope")))
