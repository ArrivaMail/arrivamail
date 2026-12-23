package main
import ("context";"errors";"fmt";"os";am "github.com/arrivamail/arrivamail/sdk/go")
func e(err error) string { var x *am.Error; if errors.As(err,&x){return x.Code}; if err==nil{return "NO_ERROR"}; return "UNTYPED "+err.Error() }
func main(){ ctx:=context.Background(); c,err:=am.NewClient(os.Getenv("CK"),""); if err!=nil{panic(err)}
 i,err:=c.CreateInbox(ctx,nil); if err!=nil{panic(err)}; _,err=c.Simulate(ctx,i.ID,nil); if err!=nil{panic(err)}
 r,err:=c.WaitForCode(ctx,i.ID,&am.WaitForOptions{TimeoutSeconds:10}); if err!=nil{panic(err)}; fmt.Println("golden",r.Code)
 _,err=am.NewClient("k","http://example.com"); fmt.Println("insecure",e(err)); _,err=c.GetInbox(ctx,"redir"); fmt.Println("redirect",e(err)); _,err=c.GetInbox(ctx,"a/b?c"); fmt.Println("encode",e(err))
 f,err:=c.WaitForCode(ctx,i.ID,&am.WaitForOptions{TimeoutSeconds:1,FromContains:"nobody@x"}); if err!=nil{panic(err)}; fmt.Println("filter",f.Status); _,err=c.GetMessage(ctx,"msg_nope",nil); fmt.Println("typed",e(err)) }
