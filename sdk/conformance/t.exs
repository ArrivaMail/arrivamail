Code.require_file("../sdk/elixir/lib/arrivamail.ex")
e=fn {:error,x}->x.code; _->"NO_ERROR" end
k=System.get_env("CK"); b="http://127.0.0.1:9100"; c=ArrivaMail.new(api_key: k, base_url: b)
{:ok,i}=ArrivaMail.create_inbox(c); {:ok,_}=ArrivaMail.simulate(c,i["id"]); {:ok,r}=ArrivaMail.wait_for_code(c,i,timeout: 10)
IO.puts "golden #{r["code"]}"; IO.puts "insecure #{e.(ArrivaMail.me(ArrivaMail.new(api_key: "k", base_url: "http://example.com")))}"
IO.puts "redirect #{e.(ArrivaMail.get_inbox(c,"redir"))}"; IO.puts "encode #{e.(ArrivaMail.get_inbox(c,"a/b?c"))}"
{:ok,f}=ArrivaMail.wait_for_code(c,i["id"],timeout: 1, from: "nobody@x"); IO.puts "filter #{f["status"]}"
IO.puts "typed #{e.(ArrivaMail.get_message(c,"msg_nope"))}"
