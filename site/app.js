const $=id=>document.getElementById(id);
$('togglePanel').onclick=()=>{const hidden=$('panel').classList.toggle('collapsed');$('togglePanel').setAttribute('aria-expanded',String(!hidden));};
for(const b of document.querySelectorAll('[data-model]'))b.onclick=()=>{for(const x of document.querySelectorAll('[data-model]'))x.setAttribute('aria-pressed',String(x===b));$('model').value=b.dataset.model;$('model').dispatchEvent(new Event('change'));};
for(const [attr,id] of [['mode','windMode'],['terrain','terrain']]){
  const buttons=document.querySelectorAll(`[data-${attr}]`);
  for(const b of buttons)b.onclick=()=>{
    if($(id).value===b.dataset[attr])return;
    for(const x of buttons)x.setAttribute('aria-pressed',String(x===b));
    $(id).value=b.dataset[attr];$(id).dispatchEvent(new Event('change'));
  };
}
$('windMin').addEventListener('input',()=>{$('windMinValue').value=$('windMin').value;});
$('windMode').addEventListener('change',()=>{$('badge').textContent=$('windMode').value==='3d'?'Circulación U, V, omega · experimental':'Flujo horizontal · alturas geopotenciales';});
import('./wind.js?v=100').catch(e=>{$('error').textContent=e.message;console.error(e);});
