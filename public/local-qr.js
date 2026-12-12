// QR version 6-L, byte mode, fixed mask 0. Sized for a CleanLoop bin link.
const N=41,DATA=136,ECC=18,FORMAT=0x77c4;
function mul(a,b){
 let p=0;
 for(;b;b>>>=1){if(b&1)p^=a;a=(a<<1)^((a&128)?0x11d:0);}
 return p;
}
function ecc(data){
 let g=[1],x=1;
 for(let i=0;i<ECC;i++){const q=new Uint8Array(g.length+1);for(let j=0;j<g.length;j++){q[j]^=g[j];q[j+1]^=mul(g[j],x);}g=[...q];x=mul(x,2);}
 const w=new Uint8Array(data.length+ECC);w.set(data);
 for(let i=0;i<data.length;i++){const c=w[i];for(let j=0;j<g.length;j++)w[i+j]^=mul(g[j],c);}
 return w.slice(data.length);
}
export function qrMatrix(text){
 const source=new TextEncoder().encode(text);
 if(source.length>134)throw Error('This link is too long for a bin label.');
 const b=[];const append=(v,n)=>{for(let i=n-1;i>=0;i--)b.push((v>>>i)&1);};
 append(4,4);append(source.length,8);
 for(const n of source)append(n,8);
 append(0,Math.min(4,DATA*8-b.length));while(b.length%8)b.push(0);
 const bytes=[];for(let i=0;i<b.length;i+=8)bytes.push(b.slice(i,i+8).reduce((x,y)=>x*2+y,0));
 for(let i=0;bytes.length<DATA;i++)bytes.push(i%2?0x11:0xec);
 const parts=[bytes.slice(0,68),bytes.slice(68)], parity=parts.map(ecc),stream=[];
 for(let i=0;i<68;i++)stream.push(parts[0][i],parts[1][i]);
 for(let i=0;i<ECC;i++)stream.push(parity[0][i],parity[1][i]);
 const m=Array.from({length:N},()=>Array(N).fill(null));
 const put=(x,y,v)=>{if(x>=0&&y>=0&&x<N&&y<N)m[y][x]=v;};
 for(let i=0;i<N;i++){put(6,i,i%2===0);put(i,6,i%2===0);}
 for(const [x,y] of [[3,3],[N-4,3],[3,N-4]]){
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
   const d=Math.max(Math.abs(dx),Math.abs(dy));put(x+dx,y+dy,d!==2&&d!==4);
  }
 }
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)put(34+dx,34+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 const bit=i=>((FORMAT>>>i)&1)!==0;
 for(let i=0;i<=5;i++)put(8,i,bit(i));
 put(8,7,bit(6));put(8,8,bit(7));put(7,8,bit(8));
 for(let i=9;i<15;i++)put(14-i,8,bit(i));
 for(let i=0;i<8;i++)put(N-1-i,8,bit(i));
 for(let i=8;i<15;i++)put(8,N-15+i,bit(i));
 put(8,N-8,true);
 let i=0;
 for(let r=N-1;r>=1;r-=2){
  if(r===6)r=5;
  for(let v=0;v<N;v++)for(let d=0;d<2;d++){
   const x=r-d,y=((r+1)&2)===0?N-1-v:v;
   if(m[y][x]!==null)continue;
   const k=i<stream.length*8?((stream[i>>>3]>>>(7-(i&7)))&1):0;
   put(x,y,Boolean(k^((x+y)%2===0?1:0)));i++;
  }
 }
 return m;
}
export function qrSvg(text){
 const modules=qrMatrix(text),p=[];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(modules[y][x])p.push('M'+(x+4)+' '+(y+4)+'h1v1h-1z');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 49 49" width="294" height="294" role="img" aria-label="QR code for this public bin" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h49v49H0z"/><path fill="#000" d="'+p.join('')+'"/></svg>';
}
