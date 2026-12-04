(function(w){
 'use strict';
 // Lossless dictionaries of repeated subtrees and property names; storage stays atomic.
 function pack(value){
  const entries=[],known=new Map(),keys=[],keyIds=new Map();
  function field(name){if(!keyIds.has(name)){keyIds.set(name,keys.length);keys.push(name);}return keyIds.get(name);}
  function visit(v){
   if(v===null||typeof v!=='object'&&(typeof v!=='string'||v.length<100))return v;
   const key=JSON.stringify(v);if(known.has(key))return ['r',known.get(key)];
   const item=typeof v==='string'?['s',v]:Array.isArray(v)?['a',v.map(visit)]:['o',Object.keys(v).map(k=>[field(k),visit(v[k])])];
   const id=entries.length;entries.push(item);known.set(key,id);return ['r',id];
  }
  const root=visit(value);return JSON.stringify({zgStoryPacked:2,keys,entries,root});
 }
 function unpack(value){
  if(value?.zgStoryPacked===3){const inner=JSON.parse(expand(value));if(inner?.zgStoryPacked!==2)throw Error('Invalid compressed story envelope');return unpack(inner);}
  if(!value||![1,2].includes(value.zgStoryPacked))return value;
  if(!Array.isArray(value.entries))throw Error('Invalid story dictionary');
  const indexed=value.zgStoryPacked===2,keys=value.keys;
  if(indexed&&(!Array.isArray(keys)||Array.from(keys).some(k=>typeof k!=='string')||new Set(keys).size!==keys.length))throw Error('Invalid story keys');
  function read(v,limit){
   if(!Array.isArray(v)){if(v!==null&&typeof v==='object')throw Error('Invalid story value');return v;}
   const id=v[1];if(v.length!==2||v[0]!=='r'||!Number.isInteger(id)||id<0||id>=limit)throw Error('Invalid story reference');
   const item=value.entries[id];if(!Array.isArray(item)||item.length!==2)throw Error('Invalid story entry');
   if(item[0]==='s'){if(typeof item[1]!=='string')throw Error('Invalid story string');return item[1];}
   if(!Array.isArray(item[1]))throw Error('Invalid story entry');
   if(item[0]==='a')return item[1].map(x=>read(x,id));
   if(item[0]!=='o')throw Error('Invalid story entry');
   const result={};for(const pair of item[1]){
    if(!Array.isArray(pair)||pair.length!==2)throw Error('Invalid story field');
    const [k,x]=pair;if(indexed?(!Number.isInteger(k)||k<0||k>=keys.length):typeof k!=='string')throw Error('Invalid story key');
    const name=indexed?keys[k]:k;if(Object.prototype.hasOwnProperty.call(result,name))throw Error('Duplicate story key');
    Object.defineProperty(result,name,{value:read(x,id),enumerable:true,writable:true,configurable:true});
   }return result;
  }
  return read(value.root,value.entries.length);
 }
 // Last-resort lossless LZW envelope. Codes are safe, non-surrogate UTF-16
 // characters; the old v1/v2 readers remain available for existing saves.
 const CODE_OFFSET=256,CODE_LIMIT=54000,MAX_TEXT=64*1024*1024;
 function checksum(text){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return h>>>0;}
 function compact(value){
  const text=pack(value),alphabet=[...new Set(text.split(''))].join('');
  if(alphabet.length>=CODE_LIMIT)throw Error('Story alphabet too large');
  const reset=alphabet.length,base=()=>new Map(alphabet.split('').map((c,i)=>[c,i]));
  let dictionary=base(),next=reset+1,word='',out=[];
  const emit=code=>out.push(String.fromCharCode(code+CODE_OFFSET));
  for(let i=0;i<text.length;i++){const c=text[i],joined=word+c;if(dictionary.has(joined)){word=joined;continue;}
   emit(dictionary.get(word));if(next<CODE_LIMIT)dictionary.set(joined,next++);else{emit(reset);dictionary=base();next=reset+1;}word=c;
  }
  if(word)emit(dictionary.get(word));
  return JSON.stringify({zgStoryPacked:3,alphabet,data:out.join(''),length:text.length,checksum:checksum(text)});
 }
 function expand(value){
  const {alphabet,data,length}=value;
  if(typeof alphabet!=='string'||!alphabet.length||alphabet.length>=CODE_LIMIT||new Set(alphabet.split('')).size!==alphabet.length||typeof data!=='string'||!Number.isInteger(length)||length<1||length>MAX_TEXT)throw Error('Invalid compressed story');
  const reset=alphabet.length;let dictionary=alphabet.split(''),next=reset+1,previous='',out=[],size=0;
  for(let i=0;i<data.length;i++){
   const code=data.charCodeAt(i)-CODE_OFFSET;
   if(code===reset){dictionary=alphabet.split('');next=reset+1;previous='';continue;}
   const word=code>=0&&code<next?dictionary[code]:code===next&&previous?previous+previous[0]:null;
   if(typeof word!=='string'||!word.length||(size+=word.length)>length)throw Error('Invalid compressed story code');
   out.push(word);if(previous&&next<CODE_LIMIT)dictionary[next++]=previous+word[0];previous=word;
  }
  const text=out.join('');if(size!==length||checksum(text)!==value.checksum)throw Error('Damaged compressed story');return text;
 }
 w.ZargotaStoryStorageCodec={pack,unpack,compact};
})(window);
