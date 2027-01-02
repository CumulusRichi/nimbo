export function createThermalMapControls(panel, levels, onChange, onColorChange) {
  panel.innerHTML = `
 <h3>Niveles · hPa</h3>
 <div id="thermalLevels">
 ${levels.map((p) => `<label><input type="checkbox" class="thermalLevel" value="${p}" ${Number(p) === 850 ? "checked" : ""}>${p}</label>`).join("")}
 </div>

 <h3>Ajustes gráficos</h3>

<div class="compactControls"><label><span>Opacidad del fondo</span><input id="thermalMapOpacity" type="range" min="0" max="100" step="1" value="45"/><span><output id="thermalMapOpacityValue">45</output> %</span></label><label><span>Contraste cromático</span><input id="thermalColorGain" type="range" min="50" max="400" step="25" value="100"/><span><output id="thermalColorGainValue">100</output> %</span></label></div>
 <label>Intervalo de isotermas
 <select id="thermalContourInterval">
 <option value="1">1 °C</option>
 <option value="2">2 °C</option>
 <option value="5" selected>5 °C</option>
 <option value="10">10 °C</option>
 </select>
 </label>

 <label><input type="checkbox" id="thermalMapFill" checked> Color de fondo</label>
 <small>Temperatura reconstruida del volumen en la altura geopotencial del nivel.</small>`;

  for (const id of ["thermalColorGain", "thermalMapOpacity"]) {
    const input = panel.querySelector("#" + id);
    const output = panel.querySelector("#" + id + "Value");

    input.oninput = () => {
      output.value = input.value;
      if (id === "thermalColorGain") onColorChange();
    };
  }

  for (const box of panel.querySelectorAll(".thermalLevel")) {
    box.onchange = onChange;
  }
}
