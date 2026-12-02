#!/usr/bin/env python3
"""Losslessly repack strictly binary white zone masks in one explicitly named scene."""
import base64,copy,hashlib,io,json,sys
from pathlib import Path
from PIL import Image

def compact(envelope,scene_id):
 result=copy.deepcopy(envelope);report=[]
 scene=next(s['scene'] for s in result['episode']['scenes'] if s['id']==scene_id)
 for zone in scene.get('story',{}).get('zones',[]):
  bitmap=zone.get('areaBitmap')
  if not bitmap or bitmap.get('format')!='png':continue
  raw=base64.b64decode(bitmap['data']);im=Image.open(io.BytesIO(raw)).convert('RGBA');colors=im.getcolors(3)
  if not colors or any(c not in [(255,255,255,0),(255,255,255,255)] for _,c in colors):continue
  small=im.getchannel('A').point(lambda v:v//255).convert('P');small.putpalette([255,255,255,255,255,255]+[0]*762)
  buf=io.BytesIO();small.save(buf,format='PNG',optimize=True,bits=1,transparency=0);packed=buf.getvalue()
  if len(packed)>=len(raw):continue
  restored=Image.open(io.BytesIO(packed)).convert('RGBA')
  assert restored.size==im.size and restored.tobytes()==im.tobytes(),zone['id']
  bitmap['data']=base64.b64encode(packed).decode()
  report.append(dict(scene=scene_id,zone=zone['id'],bytesBefore=len(raw),bytesAfter=len(packed),rgbaSha256=hashlib.sha256(im.tobytes()).hexdigest(),pixelsUnchanged=True))
 if result['episode']['activeSceneId']==scene_id:result['episode']['scene']=copy.deepcopy(scene)
 return result,report
if __name__=='__main__':
 source,dest,scene_id,report_file=sys.argv[1:]
 result,report=compact(json.loads(Path(source).read_text()),scene_id)
 Path(dest).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
 Path(report_file).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 print('Repacked',len(report),'masks; saved',sum(r['bytesBefore']-r['bytesAfter'] for r in report),'bytes; all RGBA pixels unchanged')
