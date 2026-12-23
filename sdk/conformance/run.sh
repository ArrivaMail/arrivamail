cd /home/claude/lib/conf; export PATH=$PATH:/opt/tc/dart-sdk/bin:/opt/tc/m/envs/el/bin DOTNET_CLI_TELEMETRY_OPTOUT=1 GOFLAGS=-mod=mod
(cd /home/claude/s54/t12/app; BOOTSTRAP_SECRET=conf-bootstrap-secret-0123456789abcdef PORT=8799 ARRIVAMAIL_TRANSPORT=fake ARRIVAMAIL_DATA_FILE=/tmp/conf.sqlite npx tsx src/server.ts >/tmp/app.log 2>&1 & echo $! >/tmp/app.pid)
node srv.mjs >/tmp/srv.log 2>&1 & SP=$!; for i in $(seq 60); do curl -sf localhost:9100/healthz >/dev/null && break; sleep 1; done
export ARRIVAMAIL_BASE_URL=http://127.0.0.1:9100; export CK=$(curl -s -X POST localhost:9100/v1/sandbox/provision -H 'content-type: application/json' -d '{}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["api_key"])'); echo key ${#CK}
R(){ n=$1; shift; echo "=== $n"; echo "{\"lang\":\"$n\"}">>log.jsonl; timeout 400 "$@" 2>&1 | grep -v "Picked up\|native name enc" | tail -12 | cut -c1-300; }
R node node t.mjs; R python python3 t.py; R ruby ruby t.rb; R php php t.php
R elixir elixir t.exs; R dart sh -c 'cd dt; dart pub get >/dev/null; dart run bin/t.dart'
R go sh -c 'cd gt; go run .'; R java sh -c 'mkdir -p /tmp/jo; javac -d /tmp/jo $(find ../sdk/java/src/main -name "*.java") jt/T.java && java -cp /tmp/jo T'
R csharp sh -c 'cd ct; dotnet run'; R rust sh -c 'cd rt; cargo run -q'
kill $SP; pkill -P $(cat /tmp/app.pid) ; kill $(cat /tmp/app.pid)
echo; python3 - <<'P'
import json; l=None
for x in open('log.jsonl'):
    o=json.loads(x)
    if 'lang' in o: l=o['lang'];print(l,end=': ');continue
    if l and (o.get('trap') or 'b%2Fc' in o['url'] or 'a/b' in o['url'] or 'a%2F' in o['url'] or 'nobody' in o['url']): print(('KEY_LEAKED ' if o.get('trap') and o['auth'] else 'TRAP_HIT ' if o.get('trap') else '')+o['url'].split('/v1/')[-1][-90:],o.get('ua'),end=' | ')
    
P
