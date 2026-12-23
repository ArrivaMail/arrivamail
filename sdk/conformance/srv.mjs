// Conformance front: proxies to the real app, plus trap routes. Log is JSONL.
import http from "node:http"; import {appendFileSync,writeFileSync} from "node:fs";
writeFileSync("log.jsonl","");
const log=o=>appendFileSync("log.jsonl",JSON.stringify(o)+"\n");
http.createServer((q,s)=>{log({trap:true,url:q.url,auth:!!q.headers.authorization});s.end("{}")}).listen(9101,"127.0.0.1");
http.createServer((q,s)=>{log({url:q.url,ua:q.headers["user-agent"],auth:!!q.headers.authorization});
 if(q.url.includes("/redir")){s.writeHead(302,{location:"http://localhost:9101/stolen"});return s.end()}
 const p=http.request({host:"127.0.0.1",port:8799,path:q.url,method:q.method,headers:q.headers},r=>{s.writeHead(r.statusCode,r.headers);r.pipe(s)});p.on("error",()=>{s.writeHead(502);s.end()});q.pipe(p)}).listen(9100,"127.0.0.1");
