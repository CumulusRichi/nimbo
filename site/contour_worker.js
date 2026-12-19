import {contours} from './contour_core.js?v=115';
self.onmessage=({data:{id,nx,ny,a,b,blend,interval}})=>{try{
 const start=performance.now(),n=nx*ny,v=new Float32Array(n),h=new Float32Array(n);
 for(let i=0;i<n;i++){const x=a[i],z=a[n+i],y=b[i],w=b[n+i];if((blend<1&&(x===-32768||z===-32768))||(blend>0&&(y===-32768||w===-32768))){v[i]=h[i]=NaN;continue;}v[i]=.1*(x*(1-blend)+y*blend);h[i]=z*(1-blend)+w*blend;}
 // Small visual-only smoothing, never fill a missing cell or cross a mask.
 const s=v.slice();for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;if([v[k],v[k-1],v[k+1],v[k-nx],v[k+nx]].every(Number.isFinite))s[k]=.8*v[k]+.05*(v[k-1]+v[k+1]+v[k-nx]+v[k+nx]);}
 const r=contours(nx,ny,s,h,interval,1,()=>[1,1,1]);
 const positions=new Float32Array(r.positions),values=new Float32Array(r.values);self.postMessage({id,positions,values,labels:r.labels,ms:performance.now()-start},[positions.buffer,values.buffer]);
}catch(e){self.postMessage({id,error:String(e)});}};
