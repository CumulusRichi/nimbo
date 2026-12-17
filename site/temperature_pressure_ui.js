export function createThermalMapControls(group,compact,mode,block,heightBlock,onChange){

 const levels=[1000,925,850,700,600,500,400,250,100];

 const panel=document.createElement('div');
 panel.hidden=true;

 panel.innerHTML=`
 <h3>Niveles · hPa</h3>

 <div id="thermalLevels">
 ${levels.map(p=>`
 <label>
 <input type="checkbox" class="thermalLevel"
 value="${p}" ${p===850?'checked':''}>
 ${p}
 </label>`).join('')}
 </div>

 
 <label style="margin-top:10px">
  Contraste cromático
  <output id="thermalColorGainValue">100</output> %
  <input id="thermalColorGain" type="range"
   min="50" max="400" step="25" value="100">
 </label>

 <div id="thermalColorInfo" hidden>
  <small>Rango cromático por nivel:</small>
  ${levels.map(p=>`
   <small id="thermalColorRange${p}"
    style="display:block" hidden></small>
  `).join('')}
 </div>

 <label style="margin-top:10px">
 <span>Intervalo de isotermas</span>
 <select id="thermalContourInterval">
 <option value="1">1 °C</option>
 <option value="2">2 °C</option>
 <option value="5" selected>5 °C</option>
 <option value="10">10 °C</option>
 </select>
 </label>

 <label>
 <input type="checkbox" id="thermalMapFill" checked>
 Color de fondo
 </label>`;

 group.insertBefore(panel,compact);

 const gain=panel.querySelector('#thermalColorGain');
 const gainValue=panel.querySelector('#thermalColorGainValue');
 const colorInfo=panel.querySelector('#thermalColorInfo');

 gain.oninput=()=>{
  gainValue.value=gain.value;
  colorInfo.hidden=true;

  panel.dispatchEvent(
   new Event('thermalcolor',{bubbles:true})
  );
 };


 for(const box of panel.querySelectorAll('.thermalLevel')){
  box.onchange=()=>{
   if(!box.checked){
    panel.querySelector(
     '#thermalColorRange'+box.value
    ).hidden=true;
   }
   onChange();
  };
 }

 const densityLabel=document.getElementById('thermalDensity')
  .closest('label').querySelector('span');

 function sync(){
  const map=mode.value==='map';

  panel.hidden=!map;
  heightBlock.hidden=map;

  if(map)block.hidden=true;

  densityLabel.textContent=map?'Opacidad del fondo':'Solidez visual';
 }

 mode.addEventListener('change',()=>{
  sync();
  onChange();
 });

 sync();
}
