import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';

export const MAX_IMAGE_BYTES=64*1024*1024;
export function inspectImage(bytes) {
  const b=Buffer.from(bytes); let width,height,mime,ext;
  if(b.length<24||b.length>MAX_IMAGE_BYTES) throw new Error('INVALID_IMAGE_SIZE');
  if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    let p=8,sawHeader=false,sawPixels=false,sawEnd=false;
    while(p+12<=b.length){
      const n=b.readUInt32BE(p),kind=b.toString('ascii',p+4,p+8);
      if(n>b.length-p-12)throw new Error('INVALID_IMAGE');
      if(!sawHeader){if(kind!=='IHDR'||n!==13)throw new Error('INVALID_IMAGE');sawHeader=true;}
      if(kind==='IDAT'&&n>0)sawPixels=true;
      if(kind==='IEND'){if(n!==0)throw new Error('INVALID_IMAGE');sawEnd=true;break;}
      p+=n+12;
    }
    if(!sawHeader||!sawPixels||!sawEnd)throw new Error('INVALID_IMAGE');
    width=b.readUInt32BE(16);height=b.readUInt32BE(20);mime='image/png';ext='png';
  } else if(b[0]===255&&b[1]===216) {
    if(b.lastIndexOf(Buffer.from([255,217]))<4||b.indexOf(Buffer.from([255,218]))<4)throw new Error('INVALID_IMAGE');
    let p=2;
    while(p+4<b.length){
      if(b[p++]!==255)continue;
      while(b[p]===255)p++;
      const marker=b[p++];
      if(marker===0xda||marker===0xd9)break;
      if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if(p+2>b.length)break;
      const len=b.readUInt16BE(p);
      if(len<2||p+len>b.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&len>=8){
        height=b.readUInt16BE(p+3);width=b.readUInt16BE(p+5);break;
      } p+=len;
    }mime='image/jpeg';ext='jpg';
  } else if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'){
    if(b.readUInt32LE(4)+8!==b.length)throw new Error('INVALID_IMAGE');
    let validPixels=false,scan=12;
    while(scan+8<=b.length){const n=b.readUInt32LE(scan+4),kind=b.toString('ascii',scan,scan+4);if(scan+8+n>b.length)throw new Error('INVALID_IMAGE');if(['VP8 ','VP8L','ANMF'].includes(kind)&&n>4)validPixels=true;scan+=8+n+(n&1);}
    if(!validPixels)throw new Error('INVALID_IMAGE');
    let p=12;
    while(p+8<=b.length){
      const kind=b.toString('ascii',p,p+4),len=b.readUInt32LE(p+4),s=p+8;
      if(s+len>b.length)break;
      if(kind==='VP8X'&&len>=10){width=1+b.readUIntLE(s+4,3);height=1+b.readUIntLE(s+7,3);break;}
      if(kind==='VP8 '&&len>=10&&b[s+3]===0x9d&&b[s+4]===0x01&&b[s+5]===0x2a){width=b.readUInt16LE(s+6)&0x3fff;height=b.readUInt16LE(s+8)&0x3fff;break;}
      if(kind==='VP8L'&&len>=5&&b[s]===0x2f){const bits=b.readUInt32LE(s+1);width=(bits&0x3fff)+1;height=((bits>>>14)&0x3fff)+1;break;}
      p=s+len+(len&1);
    }mime='image/webp';ext='webp';
  }
  if(!width||!height||width>16384||height>16384||width*height>80000000)throw new Error('UNSUPPORTED_IMAGE');
  return {width,height,mime,ext};
}

export async function atomicJson(filename,value){
  await mkdir(path.dirname(filename),{recursive:true});
  const temp=`${filename}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  await writeFile(temp,JSON.stringify(value,null,2),{mode:0o600});
  await rename(temp,filename);
}

export class AssetStore{
  constructor(directory,{validateImage}={}){this.directory=directory;this.assets=new Map();this.validateImage=validateImage;this.queue=Promise.resolve();}
  async initialize(){
    await mkdir(this.directory,{recursive:true});
    try{const saved=JSON.parse(await readFile(path.join(this.directory,'index.json'),'utf8'));
      for(const asset of saved)if(/^[a-f0-9]{64}$/.test(asset.id)&&['image/png','image/jpeg','image/webp'].includes(asset.mime))this.assets.set(asset.id,asset);
    }catch(error){if(error.code!=='ENOENT')throw error;}
  }
  file(id){if(!/^[a-f0-9]{64}$/.test(id)||!this.assets.has(id))throw new Error('ASSET_NOT_FOUND');return path.join(this.directory,id);}
  import(bytes,name='image'){
    const work=this.queue.then(()=>this.importSerialized(bytes,name));this.queue=work.catch(()=>{});return work;
  }
  async importSerialized(bytes,name='image'){
    const info=inspectImage(bytes),id=createHash('sha256').update(bytes).digest('hex');
    if(this.validateImage)await this.validateImage(bytes,info);
    const existing=this.assets.get(id);if(existing)return structuredClone(existing);
    const asset={id,name:path.basename(String(name)).slice(0,200)||'image',mime:info.mime,width:info.width,height:info.height,src:`/media/${id}`};
    await writeFile(path.join(this.directory,id),bytes,{mode:0o600});
    this.assets.set(id,asset);
    try{await atomicJson(path.join(this.directory,'index.json'),[...this.assets.values()]);}catch(error){this.assets.delete(id);throw error;}
    return structuredClone(asset);
  }
  verify(asset){
    const actual=this.assets.get(asset?.id);
    if(!actual||['src','mime','width','height'].some(key=>asset[key]!==actual[key]))throw new Error('ASSET_NOT_FOUND');
  }
  async verifyFile(asset){this.verify(asset);const bytes=await this.bytes(asset.id);if(createHash('sha256').update(bytes).digest('hex')!==asset.id)throw new Error('ASSET_HASH_MISMATCH');const info=inspectImage(bytes);if(info.width!==asset.width||info.height!==asset.height||info.mime!==asset.mime)throw new Error('INVALID_IMAGE');if(this.validateImage)await this.validateImage(bytes,info);}
  async bytes(id){return readFile(this.file(id));}
}

export function projectAssets(project){return [project.asset,...project.layers.map(layer=>layer.mask.raster)].filter(Boolean);}

export async function makeBundle(project,assets){
  const unique=[...new Map(projectAssets(project).map(asset=>[asset.id,asset])).values()];
  return {format:'zargota-battlemap-bundle',version:1,project,assets:await Promise.all(unique.map(async asset=>({id:asset.id,name:asset.name,data:(await assets.bytes(asset.id)).toString('base64')})))};
}
