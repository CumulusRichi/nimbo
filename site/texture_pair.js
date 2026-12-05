export function replacePair(old,ka,kb,create){
 const find=k=>old&&old.ka===k?old.a:old&&old.kb===k?old.b:null;
 const a=find(ka)||create(ka),b=kb===ka?a:(find(kb)||create(kb));
 if(old)for(const tex of new Set([old.a,old.b]))if(tex!==a&&tex!==b)tex.dispose();
 return {a,b,ka,kb};
}
