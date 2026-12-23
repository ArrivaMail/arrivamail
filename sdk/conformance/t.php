<?php foreach(['ArrivaMailException','Client'] as $f) require "../sdk/php/src/$f.php";
use ArrivaMail\Client; function e($f){try{$f();return "NO_ERROR";}catch(\ArrivaMail\ArrivaMailException $x){return $x->errorCode;}}
$p=(new Client())->provisionSandbox(); $c=new Client($p['api_key']); $i=$c->createInbox(); $c->simulate($i['id'],'code');
echo "golden ",$c->waitForCode($i['id'],['timeout'=>10])['code'],"\n","insecure ",e(fn()=>new Client('k','http://example.com')),"\n";
echo "redirect ",e(fn()=>$c->getInbox('redir')),"\nencode ",e(fn()=>$c->getInbox('a/b?c')),"\n";
echo "filter ",$c->waitForCode($i['id'],['timeout'=>1,'fromContains'=>'nobody@x'])['status'],"\ntyped ",e(fn()=>$c->getMessage('msg_nope')),"\n";
