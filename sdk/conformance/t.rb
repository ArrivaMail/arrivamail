$:.unshift "../sdk/ruby/lib"; require "arrivamail"
def e; yield; "NO_ERROR"; rescue ArrivaMail::Error=>x; x.code; end
k=ENV["CK"]; c=ArrivaMail::Client.new(api_key:k); i=c.create_inbox; c.simulate(i["id"])
puts "golden #{c.wait_for_code(i["id"],timeout:10)["code"]}"
puts "insecure #{e{ArrivaMail::Client.new(api_key:"k",base_url:"http://example.com")}}"
puts "redirect #{e{c.get_inbox("redir")}}"; puts "encode #{e{c.get_inbox("a/b?c")}}"
puts "filter #{c.wait_for_code(i["id"],timeout:1,from_contains:"nobody@x")["status"]}"
puts "typed #{e{c.get_message("msg_nope")}}"
