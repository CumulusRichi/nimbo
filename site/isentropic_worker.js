// Reconstrucción experimental sobre niveles de altura ya publicados.
const NX = 277,
  NY = 201,
  N = NX * NY,
  NZ = 45,
  DZ = 500;
const P = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100, 50];
const LP = P.map(Math.log),
  L0 = Math.log(1000),
  K = 0.286,
  BAD = -32768;
const finite = Number.isFinite;
const mix = (a, b, f) => a + (b - a) * f;

export function solveSurface(temperature, humidity, buffer, theta) {
  const wind = new Int16Array(buffer);
  if (
    temperature.length !== N * NZ ||
    humidity.length !== N * NZ ||
    wind.length !== N * 4 * P.length ||
    !finite(theta)
  )
    throw Error("Campos isentrópicos incompatibles");

  const h = new Float32Array(N).fill(NaN);
  const p = new Float32Array(N).fill(NaN);
  const rh = new Float32Array(N).fill(NaN);
  const speed = new Float32Array(N).fill(NaN);
  const flow = new Int16Array(N * 3).fill(BAD);

  for (let i = 0; i < N; i++) {
    let prev = -2,
      prevTheta = 0,
      prevLogP = 0,
      prevU = 0,
      prevV = 0;
    for (let k = 0; k < P.length - 1; k++) {
      const a = k * 4 * N + i,
        b = a + 4 * N;
      const ha = wind[a + 2 * N],
        hb = wind[b + 2 * N];
      const ua = wind[a],
        ub = wind[b],
        va = wind[a + N],
        vb = wind[b + N];
      if (
        ha === BAD ||
        hb === BAD ||
        ua === BAD ||
        ub === BAD ||
        va === BAD ||
        vb === BAD ||
        hb <= ha
      ) {
        prev = -2;
        continue;
      }
      const start = Math.max(0, Math.ceil(ha / DZ)),
        end = Math.min(NZ - 1, Math.floor(hb / DZ));
      for (let j = start; j <= end; j++) {
        if (j <= prev) continue;
        const t = temperature[j * N + i];
        if (t === BAD) {
          prev = -2;
          continue;
        }
        const f = (j * DZ - ha) / (hb - ha);
        const lp = mix(LP[k], LP[k + 1], f);
        const th = (t * 0.1 + 273.15) * Math.exp(K * (L0 - lp));
        const u = mix(ua, ub, f),
          v = mix(va, vb, f);

        // Rama estable más baja; no unir puntos separados por huecos.
        if (j === prev + 1 && prevTheta <= theta && th >= theta && th > prevTheta) {
          const w = (theta - prevTheta) / (th - prevTheta);
          const height = (prev + w) * DZ;
          const uu = mix(prevU, u, w),
            vv = mix(prevV, v, w);
          h[i] = height;
          p[i] = Math.exp(mix(prevLogP, lp, w));
          speed[i] = Math.hypot(uu, vv) * 0.1;
          const r0 = humidity[prev * N + i],
            r1 = humidity[j * N + i];
          if (r0 !== BAD && r1 !== BAD) rh[i] = mix(r0, r1, w) * 0.1;
          flow[i] = Math.round(uu);
          flow[N + i] = Math.round(vv);
          flow[2 * N + i] = Math.round(height + 35); // desplazamiento gráfico
          break;
        }
        prev = j;
        prevTheta = th;
        prevLogP = lp;
        prevU = u;
        prevV = v;
      }
      if (finite(h[i])) break;
    }
  }
  return { h, p, rh, speed, flow };
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data: { id, temperature, humidity, wind, thetas } }) => {
    try {
      const result = thetas.map((theta) => solveSurface(temperature, humidity, wind, theta));
      self.postMessage(
        { id, result },
        result.flatMap((s) => Object.values(s).map((a) => a.buffer)),
      );
    } catch (e) {
      self.postMessage({ id, error: e.message });
    }
  };
}
