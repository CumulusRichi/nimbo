const $=id=>document.getElementById(id);
$('togglePanel').onclick=()=>{const hidden=$('panel').classList.toggle('collapsed');$('togglePanel').setAttribute('aria-expanded',String(!hidden));};
for(const b of document.querySelectorAll('[data-model]'))b.onclick=()=>{for(const x of document.querySelectorAll('[data-model]'))x.setAttribute('aria-pressed',String(x===b));$('model').value=b.dataset.model;$('model').dispatchEvent(new Event('change'));};
for(const id of ['windMin','windMax','verticalMotion'])$(id).addEventListener('input',()=>{if(+$('windMin').value>+$('windMax').value){if(id==='windMin')$('windMax').value=$('windMin').value;else $('windMin').value=$('windMax').value;}for(const k of ['windMin','windMax','verticalMotion'])$(k+'Value').value=$(k).value;});
$('windMode').addEventListener('change',()=>{$('badge').textContent=$('windMode').value==='3d'?'Circulación U, V, omega · experimental':'Flujo horizontal · alturas geopotenciales';});
import('./wind.js?v=5').catch(e=>{$('error').textContent=e.message;console.error(e);});
