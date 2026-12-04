// Small keyed reconciler: rendering must not replace a held slider, a focused
// button or a scrolling inspector. Artwork canvases are mounted separately.
function key(node) {
  if(node.nodeType!==1)return null;
  for(const name of ['id','data-control','data-action','data-material','data-profile','data-shore-side','data-select-layer','data-toggle-layer','data-remove-layer','data-tool','data-panel','data-mode','data-view','data-locale','data-output']) {
    if(node.hasAttribute(name))return `${node.tagName}:${name}:${node.getAttribute(name)}`;
  }
  return null;
}
function compatible(a,b) {
  return a.nodeType===b.nodeType && (a.nodeType!==1 || (a.tagName===b.tagName && key(a)===key(b)));
}
function sync(target,source) {
  if(target.nodeType!==1){if(target.nodeValue!==source.nodeValue)target.nodeValue=source.nodeValue;return;}
  const editingNumber=target===document.activeElement&&target.tagName==='INPUT'&&['number','text'].includes(target.type);
  const enteredValue=editingNumber?target.value:null;
  for(const attr of [...target.attributes])if(!source.hasAttribute(attr.name))target.removeAttribute(attr.name);
  for(const attr of source.attributes)if(target.getAttribute(attr.name)!==attr.value)target.setAttribute(attr.name,attr.value);
  reconcile(target,source);
  if(target.tagName==='INPUT') {
    if(target.type==='checkbox'||target.type==='radio')target.checked=source.checked;
    else if(editingNumber)target.value=enteredValue;
    else if(target.value!==source.value)target.value=source.value;
  }
  if(target.tagName==='OPTION')target.selected=source.selected;
}
function reconcile(target,source) {
  let cursor=target.firstChild;
  for(const incoming of [...source.childNodes]) {
    let match=cursor;
    if(!match||!compatible(match,incoming)) {
      match=key(incoming)?[...target.childNodes].find(node=>compatible(node,incoming)):null;
      if(match)target.insertBefore(match,cursor);
      else {match=incoming.cloneNode(true);target.insertBefore(match,cursor);}
    }
    sync(match,incoming);cursor=match.nextSibling;
  }
  while(cursor){const next=cursor.nextSibling;cursor.remove();cursor=next;}
}
export function patchHTML(target,html) {
  const template=document.createElement('template');template.innerHTML=html;
  reconcile(target,template.content);
}
export function patchElement(target,html) {
  const template=document.createElement('template');template.innerHTML=html;
  sync(target,template.content.firstElementChild);
}
