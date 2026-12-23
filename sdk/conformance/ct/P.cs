using ArrivaMail;
async Task<string> E(Func<Task> f){try{await f();return "NO_ERROR";}catch(ArrivaMailException x){return x.Code;}}
var c=new ArrivaMailClient(Environment.GetEnvironmentVariable("CK")!); var i=await c.CreateInboxAsync(); var id=i.GetProperty("id").GetString()!; await c.SimulateAsync(id);
Console.WriteLine("golden "+(await c.WaitForAsync(id,new WaitForOptions{For="code",TimeoutSeconds=10})).GetProperty("code").GetString());
Console.WriteLine("insecure "+await E(()=>{new ArrivaMailClient("k","http://example.com");return Task.CompletedTask;}));
Console.WriteLine("redirect "+await E(()=>c.GetInboxAsync("redir"))); Console.WriteLine("encode "+await E(()=>c.GetInboxAsync("a/b?c")));
Console.WriteLine("filter "+(await c.WaitForAsync(id,new WaitForOptions{For="code",TimeoutSeconds=1,FromContains="nobody@x"})).GetProperty("status").GetString()); Console.WriteLine("typed "+await E(()=>c.GetMessageAsync("msg_nope")));
