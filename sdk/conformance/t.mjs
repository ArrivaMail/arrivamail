import {ArrivaMail} from "../sdk/node/arrivamail.mjs";
const P=(k,v)=>console.log(k,v); const E=async f=>{try{await f();return "NO_ERROR"}catch(e){return e.code}};
const p=await ArrivaMail.provision(); const c=new ArrivaMail({apiKey:p.api_key}); const i=await c.createInbox();
await c.simulate(i.id,"code"); P("golden",(await c.waitFor({inboxId:i.id,for:"code",timeout:10})).code);
P("insecure",await E(()=>new ArrivaMail({apiKey:"k",baseUrl:"http://example.com"})));
P("redirect",await E(()=>c.getInbox("redir"))); P("encode",await E(()=>c.getInbox("a/b?c")));
P("filter",(await c.waitFor({inboxId:i.id,for:"code",timeout:1,fromContains:"nobody@x"})).status);
P("typed",await E(()=>c.getMessage("msg_nope")));
