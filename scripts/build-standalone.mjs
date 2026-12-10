import { readFile,writeFile,readdir } from 'node:fs/promises';
import { resolve,extname,relative,sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root=fileURLToPath(new URL('../',import.meta.url)),dist=resolve(root,'dist'),publicRoot=resolve(root,'public');
const mime={'.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg','.m4a':'audio/mp4','.glb':'model/gltf-binary'};
const cache=new Map();
function localPath(base,url){
  if(/^[a-z]+:/i.test(url))throw new Error(`Standalone requires a local asset: ${url}`);
  const path=resolve(base,url.replace(/^\//,''));if(!path.startsWith(base+sep))throw new Error(`Asset escapes root: ${url}`);return path;
}
async function dataURI(url){
  if(url.startsWith('data:'))return url;
  if(!cache.has(url)){const bytes=await readFile(localPath(publicRoot,url));cache.set(url,{bytes,uri:`data:${mime[extname(url)]??'application/octet-stream'};base64,${bytes.toString('base64')}`});}
  return cache.get(url).uri;
}
let html=await readFile(resolve(dist,'index.html'),'utf8');
const embedded={json:{},spareAudio:[]};
for(const name of (await readdir(resolve(publicRoot,'content'))).filter(n=>n.endsWith('.json')).sort()){
  const value=JSON.parse(await readFile(resolve(publicRoot,'content',name),'utf8'));
  for(const source of Object.values(value.sources??{}))source.url=await dataURI(source.url);
  for(const visual of Object.values(value.assets??{}))if(visual.source==='glb')visual.url=await dataURI(visual.url);
  embedded.json[`/content/${name}`]=value;
}
for(const name of (await readdir(resolve(publicRoot,'audio'))).filter(n=>n.endsWith('.wav')).sort()){
  const url=`/audio/${name}`;if(!cache.has(url))embedded.spareAudio.push(await dataURI(url));
}
const defaultContent=html.match(/data-content="([^"]+)"/)?.[1];if(!embedded.json[defaultContent])throw new Error(`Default content not embedded: ${defaultContent}`);
const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g)];if(scripts.length!==1)throw new Error('Expected one bundled application script');
const js=await readFile(localPath(dist,scripts[0][1]),'utf8');
if(/\bimport\s*\(/.test(js)||/(?:^|\n)\s*import\s[\s\S]*?from\s*['"]/.test(js))throw new Error('Bundle has external JS chunks; inline them before standalone delivery');
for(const link of [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)]){
  const url=link[0].match(/href="([^"]+)"/)?.[1];if(!url)throw new Error('Stylesheet URL missing');
  const css=await readFile(localPath(dist,url),'utf8');if(/@import|url\(\s*['"]?(?:https?:|\/)/i.test(css))throw new Error('CSS has external assets');
  html=html.replace(link[0],`<style>${css.replace(/<\/style/gi,'<\\/style')}</style>`);
}
const json=JSON.stringify(embedded).replaceAll('<','\\u003c');
const boot=`<script id="dream-dj-embedded" type="application/json">${json}</script><script>globalThis.__DREAM_DJ_EMBEDDED__=JSON.parse(document.getElementById('dream-dj-embedded').textContent);</script>`;
html=html.replace(scripts[0][0],()=>`${boot}<script type="module">${js.replace(/<\/script/gi,'<\\/script')}</script>`);
if(/\/src\/main\.js|<script\b[^>]*\bsrc=|<link\b[^>]*\bhref=|["']\/audio\/[^"']+\.(?:wav|mp3|ogg)/i.test(html))throw new Error('Standalone still contains a required external reference');
for(const {bytes,uri} of cache.values()){
  const decoded=Buffer.from(uri.split(',')[1],'base64');if(!decoded.equals(bytes))throw new Error('Embedded asset byte mismatch');
}
const output=resolve(root,'On_Deck.html');await writeFile(output,html);
console.log(`${relative(root,output)}: ${Buffer.byteLength(html)} bytes (${(Buffer.byteLength(html)/1048576).toFixed(2)} MiB)`);
console.log(`Embedded ${Object.keys(embedded.json).length} JSON files and ${cache.size} byte-identical assets; JS/CSS inline; no required external references.`);
console.log(`SHA256 ${createHash('sha256').update(html).digest('hex')}`);
