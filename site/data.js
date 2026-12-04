// Separate metadata and bounded binary LRU; deduplicate pending requests.
const metadata=new Map(),cache=new Map(),pending=new Map();let bytes=0;
const LIMIT=48*1024*1024;
export async function get(url,json=false){
 if(json&&metadata.has(url))return metadata.get(url);
 if(!json&&cache.has(url)){const b=cache.get(url);cache.delete(url);cache.set(url,b);return b;}
 if(pending.has(url))return pending.get(url);
 const p=(async()=>{const r=await fetch(url);if(!r.ok)throw Error(`${r.status}: ${url}`);if(json){const m=await r.json();metadata.set(url,m);return m;}let b=await r.arrayBuffer();const h=new Uint8Array(b,0,Math.min(2,b.byteLength));if(h[0]===31&&h[1]===139)b=await new Response(new Response(b).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(b.byteLength<=LIMIT){cache.set(url,b);bytes+=b.byteLength;while(bytes>LIMIT){const k=cache.keys().next().value;bytes-=cache.get(k).byteLength;cache.delete(k);}}return b;})();pending.set(url,p);try{return await p;}finally{pending.delete(url);}
}

export function scalarLoader(get,field,shape){
 const cache=new Map();
 async function load(model,t){const base=`site/assets/${model}/${field}/`,m=await get(base+'meta.json?v=90',true);if(m.shape.join()!==shape.join()||m.scale!==.1||m.missing!==-32768||m.encoding!=='delta-row-u16-gzip'||t<0||t>=m.times.length)throw Error('Metadatos '+field+' incompatibles');async function read(k){const key=base+k;if(!cache.has(key)){const p=get(base+String(k).padStart(3,'0')+'.bin.gz?v=90').then(buf=>{const n=shape.reduce((a,b)=>a*b),nx=shape.at(-1);if(buf.byteLength!==n*2)throw Error('Longitud '+field+' incorrecta');const d=new DataView(buf),out=new Int16Array(n);for(let i=0;i<n;i+=nx){let q=0;for(let j=0;j<nx;j++){q=(q+d.getUint16((i+j)*2,true))&65535;out[i+j]=q;}}return out;});cache.set(key,p);p.catch(()=>cache.delete(key));while(cache.size>(shape.length===3&&shape[0]>2?3:4))cache.delete(cache.keys().next().value);}return cache.get(key);}const next=Math.min(t+1,m.times.length-1);const [a,b]=await Promise.all([read(t),read(next)]);return {m,a,b};}
 return load;
}
