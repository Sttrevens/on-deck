export const PAD_CODES=Object.freeze(Object.fromEntries([...'ABCDEFGHI'].map((p,i)=>[p,['KeyQ','KeyW','KeyE','KeyA','KeyS','KeyD','KeyZ','KeyX','KeyC'][i]])));
export const PAD_LABELS=Object.freeze(Object.fromEntries(Object.entries(PAD_CODES).map(([p,c])=>[p,c.slice(3)])));
const codePads=Object.fromEntries(Object.entries(PAD_CODES).map(([p,c])=>[c,p]));
export function mapCode(code) {
  if(codePads[code]) return {kind:'pad',pad:codePads[code]};
  if(code==='ArrowLeft'||code==='ArrowRight') return {kind:'arrow',direction:code==='ArrowLeft'?-1:1};
  return null;
}
export function resolveBinding(input,bindings) {
  const b=bindings[input?.pad];
  if(!b||(input.phase==='release'&&b.trigger!=='hold')) return null;
  return {action:b.action,pad:input.pad,phase:input.phase,clockSec:input.clockSec};
}
export function createInput() {
  const held=new Set();
  return {held,clear(){held.clear();},accept(raw){
    const physical=mapCode(raw.code);
    if(!physical||raw.metaKey||raw.ctrlKey||raw.altKey||raw.repeat) return null;
    if(raw.phase==='press') {if(held.has(raw.code)) return null;held.add(raw.code);}
    else if(raw.phase==='release') {if(!held.delete(raw.code)) return null;}
    else return null;
    return {...physical,...raw};
  }};
}
