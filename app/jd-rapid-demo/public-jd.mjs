import http from 'node:http';
import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {BlockList,isIPv4} from 'node:net';
import {networkInterfaces} from 'node:os';
const deny=new BlockList();
for(const range of '0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.0.2.0/24 192.88.99.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/3 168.63.129.16/32'.split(' ')){
 const [ip,n]=range.split('/');deny.addSubnet(ip,Number(n));
}
export function allowed(ip){
 return isIPv4(ip)&&!deny.check(ip)&&!Object.values(networkInterfaces()).flat().some(x=>x.address===ip);
}
export function publicUrl(value){
 const u=new URL(value);
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||u.hostname.includes(':')||!u.hostname.includes('.')||/(^|\.)(localhost|local|internal)\.?$/i.test(u.hostname)||isIPv4(u.hostname)&&!allowed(u.hostname))throw Error('url');
 return u;
}
async function load(u,signal,hops=0){
 if(hops>4)throw Error();
 const {address}=await lookup(u.hostname,{family:4});
 if(!allowed(address))throw Error();
 const client=u.protocol==='https:'?https:http;
 const res=await new Promise((resolve,reject)=>{
   client.get(u,{agent:false,family:4,signal,lookup:(_host,_opts,cb)=>cb(null,address,4),
    headers:{Accept:'text/html, application/xhtml+xml, text/plain','Accept-Encoding':'identity','User-Agent':'JD-Lens/1.0'}},resolve).on('error',reject);
 });
 if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
   res.destroy();return load(publicUrl(new URL(res.headers.location,u)),signal,hops+1);
 }
 const type=res.headers['content-type']||'';
 if(res.statusCode!==200||! /^(text\/(html|plain)|application\/xhtml\+xml)\b/i.test(type)){res.destroy();throw Error()}
 const chunks=[];let size=0;
 for await(const chunk of res){if((size+=chunk.length)>4000000)throw Error();chunks.push(chunk)}
 const bytes=Buffer.concat(chunks);
 const charset=(type+' '+bytes.subarray(0,2048).toString('latin1')).match(/charset=["']?([\w-]+)/i)?.[1]||'utf-8';
 return {html:new TextDecoder(charset).decode(bytes),url:u};
}
function plain(s){
 return String(s).replace(/<(script|style|svg|nav|footer|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 .replace(/<\/?(?:br|p|div|li|h[1-6]|tr|section)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'')
 .replace(/&(?:amp|nbsp|quot|lt|gt|apos|#\d+|#x[\da-f]+);/gi,x=>({'&amp;':'&','&nbsp;':' ','&quot;':'"','&lt;':'<','&gt;':'>','&apos;':"'"}[x]??(x[1]==='#'?String.fromCodePoint(parseInt(x.slice(2,-1).replace(/^x/i,'0x'))):' ')))
 .replace(/[ \t]+/g,' ').replace(/\s*\n\s*/g,'\n').trim();
}
// Keep table cells in reading order, including shared labels from merged rows.
function tableText(table){
 const spans=new Map(),rows=[];
 for(const [,html] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=[];
   for(const [col,v] of spans){
     cells[col]=v.text;
     if(--v.left===0)spans.delete(col);
   }
   let col=0;
   for(const [,attrs,content] of html.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)){
     while(cells[col]!==undefined)col++;
     const value=plain(content).replace(/\s*\n\s*/g,' ').replace(/ +/g,' ');
     const height=Number(attrs.match(/rowspan\s*=\s*["']?(\d+)/i)?.[1]||1);
     const width=Math.min(64,Number(attrs.match(/colspan\s*=\s*["']?(\d+)/i)?.[1]||1));
     cells[col]=value;
     if(height>1)spans.set(col,{text:value,left:height-1});
     col+=width;
   }
   if(cells.some(Boolean))rows.push(cells.join(' | '));
 }
 return '\n'+rows.join('\n')+'\n';
}
export function parseJob(html){
 const title=plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'');
 if(title.includes('표시 제한'))return '';
 const jobs=[];
 for(const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){
   try{
     const j=JSON.parse(m[1]);
     for(const x of [j].flat().flatMap(o=>o?.['@graph']||o)){
       if([x?.['@type']].flat().includes('JobPosting'))jobs.push(plain([x.hiringOrganization?.name,x.title,x.responsibilities,x.description,x.qualifications,x.skills,x.jobBenefits].filter(v=>typeof v==='string').join('\n')));
     }
   }catch{}
 }
 const body=html.replace(/^[\s\S]*?<body\b[^>]*>/i,'').replace(/<table\b[^>]*>(?:(?!<table\b|<\/table>)[\s\S])*<\/table>/gi,tableText);
 const visible=plain(body);
 if(!visible&&!jobs.length)return '';
 return [...new Set([title,visible,...jobs.filter(j=>!visible.includes(j))].filter(Boolean))].join('\n');
}
export async function extract(value,onPage){
 const signal=AbortSignal.timeout(14000);
 const {html,url}=await load(publicUrl(value),signal);
 onPage?.({html,url:url.href});
 const body=parseJob(html);
 if(body&&!/<iframe\b/i.test(html))return body;
 for(const m of html.matchAll(/<iframe\b[^>]*?\ssrc=["']([^"']+)["']/gi)){
   try{
     const sub=publicUrl(new URL(m[1].replaceAll('&amp;','&'),url));
     if(sub.origin!==url.origin||!/(job|recruit|detail|content|view)/i.test(sub.pathname))continue;
     return [body,parseJob((await load(sub,signal)).html)].filter(Boolean).join('\n');
   }catch{break}
 }
 return body;
}
