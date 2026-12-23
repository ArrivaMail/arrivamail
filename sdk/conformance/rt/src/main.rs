use arrivamail::*; use serde_json::json;
fn e<T>(r:Result<T>)->String{match r{Ok(_)=>"NO_ERROR".into(),Err(x)=>x.code}}
#[tokio::main] async fn main(){ let c=ArrivaMail::new(ArrivaMailConfig::new().api_key(std::env::var("CK").unwrap())).unwrap();
 let i=c.create_inbox(json!({}),None).await.unwrap(); let id=i["id"].as_str().unwrap(); c.simulate(id,json!({"scenario":"code"})).await.unwrap();
 println!("golden {}",c.wait_for(id,WaitOptions::new(WaitFor::Code).timeout_secs(10)).await.unwrap()["code"].as_str().unwrap());
 println!("insecure {}",e(ArrivaMail::new(ArrivaMailConfig::new().api_key("k").base_url("http://example.com")))); println!("redirect {}",e(c.get_inbox("redir").await)); println!("encode {}",e(c.get_inbox("a/b?c").await));
 println!("filter {}",c.wait_for(id,WaitOptions::new(WaitFor::Code).timeout_secs(1).from_contains("nobody@x")).await.unwrap()["status"].as_str().unwrap()); println!("typed {}",e(c.get_message("msg_nope",None).await)); }
