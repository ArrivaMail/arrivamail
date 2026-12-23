import com.arrivamail.*; import java.util.*;
public class T { interface F{void r();} static String e(F f){try{f.r();return "NO_ERROR";}catch(ArrivaMailException x){return x.code();}}
 public static void main(String[] a){ ArrivaMail c=ArrivaMail.builder().apiKey(System.getenv("CK")).build(); Inbox i=c.createInbox(); c.simulate(i.id());
 System.out.println("golden "+c.waitForCode(i.id()).code()); System.out.println("insecure "+e(()->ArrivaMail.builder().apiKey("k").baseUrl("http://example.com").build()));
 System.out.println("redirect "+e(()->c.getInbox("redir"))); System.out.println("encode "+e(()->c.getInbox("a/b?c"))); System.out.println("typed "+e(()->c.getMessage("msg_nope")));
 System.out.println("filter n/a"); } }
