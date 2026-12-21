// Renders the pictures on /platform (assets/platform/*.jpg) and /who-we-serve (assets/who/: factory, wholesale, makers). Run from a folder holding scene.html and three@0.170.0
// in node_modules: node render.cjs hubris poneglyph argo hermes. Saved as JPEG quality 82 into assets/platform/.
const { chromium } = require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const srv=http.createServer((q,res)=>{const f=path.join(process.cwd(),decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)){res.writeHead(404);return res.end();}res.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});fs.createReadStream(f).pipe(res);}).listen(8766,async()=>{
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const s of process.argv.slice(2)){const p=await b.newPage({viewport:{width:1400,height:760}});p.on('console',m=>console.log(s,m.text()));p.on('pageerror',e=>console.log(s,e.message));
await p.goto('http://localhost:8766/scene.html?s='+s);await p.waitForFunction('window.done',null,{timeout:90000});
await p.screenshot({path:`./${s}.jpg`,type:'jpeg',quality:86});console.log('ok',s);await p.close();}
await b.close();srv.close();});
