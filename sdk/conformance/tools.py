import sys,os; sys.path.insert(0,"../sdk/python")
from arrivamail import ArrivaMail; from arrivamail_tools import AgentTools
c=ArrivaMail(api_key=os.environ["CK"]); t=AgentTools(c); i=t.run("create_inbox",{"label":"x"}); c.simulate(i["id"])
print("code",t.run("wait_for_code",{"inbox_id":i["id"],"timeout_seconds":5})); print("again",t.run("wait_for_code",{"inbox_id":i["id"],"timeout_seconds":1})["status"])
print("bad",t.run("read_message",{"message_id":"nope"})["error"],t.run("zzz")["error"],t.run("create_inbox","{")["error"])
L=t.langchain(); j=L[0].invoke({}); print("langchain",len(L),bool(j["address"]))
