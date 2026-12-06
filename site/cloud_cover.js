import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const CLOUD_VERTEX_SHADER = `
varying vec2 vUv;

void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CLOUD_FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D uField;
uniform vec2 uTexel;
uniform float uOpacity;
uniform float uThreshold;
uniform float uSoftness;
uniform float uRelief;
uniform float uTime;

varying vec2 vUv;

float sampleField(vec2 uv) {
    return texture2D(uField, uv).r;
}

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    vec2 u = f * f * (3.0 - 2.0 * f);

    return mix(a, b, u.x)
         + (c - a) * u.y * (1.0 - u.x)
         + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
    }
    return v;
}

void main() {
    float c = sampleField(vUv);

    // Campo nuboso suavizado con textura interna
    float n1 = fbm(vUv * 12.0 + vec2(uTime * 0.01, 0.0));
    float n2 = fbm(vUv * 28.0 - vec2(0.0, uTime * 0.007));
    float textureMod = mix(0.92, 1.08, 0.5 * n1 + 0.5 * n2);

    float cloud = clamp(c * textureMod, 0.0, 1.0);

    // Umbral suave
    float alphaBase = smoothstep(uThreshold - uSoftness, uThreshold + uSoftness, cloud);

    // Gradiente local para falso relieve
    float cx1 = sampleField(vUv + vec2(uTexel.x, 0.0));
    float cx0 = sampleField(vUv - vec2(uTexel.x, 0.0));
    float cy1 = sampleField(vUv + vec2(0.0, uTexel.y));
    float cy0 = sampleField(vUv - vec2(0.0, uTexel.y));

    vec2 grad = vec2(cx1 - cx0, cy1 - cy0);

    // Normal falsa
    vec3 normal = normalize(vec3(-grad.x * uRelief, -grad.y * uRelief, 1.0));

    // Luz direccional suave
    vec3 lightDir = normalize(vec3(-0.45, 0.55, 0.7));
    float diffuse = clamp(dot(normal, lightDir), 0.0, 1.0);

    // Realce de bordes y volumen
    float edge = smoothstep(0.08, 0.55, cloud) - smoothstep(0.55, 0.95, cloud);
    float highlight = pow(diffuse, 1.5);
    float shadow = 1.0 - pow(diffuse, 0.85);

    // Color de nube: gris-blanco con volumen
    vec3 baseDark  = vec3(0.56, 0.60, 0.66);
    vec3 baseMid   = vec3(0.78, 0.82, 0.87);
    vec3 baseLight = vec3(0.97, 0.98, 1.00);

    vec3 color = mix(baseDark, baseMid, clamp(cloud * 1.15, 0.0, 1.0));
    color = mix(color, baseLight, 0.45 * highlight + 0.18 * edge);
    color *= mix(0.86, 1.06, diffuse);

    // Un poco de “cuerpo” sin exagerar
    color += 0.06 * edge;
    color -= 0.07 * shadow * (1.0 - cloud);

    float alpha = alphaBase * uOpacity;
    alpha *= smoothstep(0.02, 0.10, cloud);

    if (alpha < 0.01) discard;

    gl_FragColor = vec4(color, alpha);
}
`;

export class CloudCoverLayer {
    constructor(options = {}) {
        this.opacity = options.opacity ?? 0.82;
        this.threshold = options.threshold ?? 0.18;
        this.softness = options.softness ?? 0.10;
        this.relief = options.relief ?? 18.0;
        this.height = options.height ?? 2200.0; // leve separación visual
        this.mesh = null;
        this.material = null;
        this.texture = null;
        this.width = 0;
        this.heightPx = 0;
    }

    createTexture(data, width, height) {
        const tex = new THREE.DataTexture(
            data,
            width,
            height,
            THREE.RedFormat,
            THREE.FloatType
        );
        tex.needsUpdate = true;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        return tex;
    }

    buildNormalizedField(values) {
        const out = new Float32Array(values.length);
        for (let i = 0; i < values.length; i++) {
            const v = values[i];
            out[i] = Math.max(0, Math.min(1, v / 100.0));
        }
        return out;
    }

    setField(values, width, height) {
        const normalized = this.buildNormalizedField(values);

        if (this.texture) this.texture.dispose();
        this.texture = this.createTexture(normalized, width, height);

        this.width = width;
        this.heightPx = height;

        if (this.material) {
            this.material.uniforms.uField.value = this.texture;
            this.material.uniforms.uTexel.value.set(1 / width, 1 / height);
        }
    }

    addToScene(scene, domainWidth = 1.0, domainHeight = 1.0) {
        const geometry = new THREE.PlaneGeometry(domainWidth, domainHeight, 1, 1);

        this.material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            depthTest: true,
            vertexShader: CLOUD_VERTEX_SHADER,
            fragmentShader: CLOUD_FRAGMENT_SHADER,
            uniforms: {
                uField: { value: this.texture },
                uTexel: { value: new THREE.Vector2(1 / Math.max(this.width, 1), 1 / Math.max(this.heightPx, 1)) },
                uOpacity: { value: this.opacity },
                uThreshold: { value: this.threshold },
                uSoftness: { value: this.softness },
                uRelief: { value: this.relief },
                uTime: { value: 0.0 }
            }
        });

        this.mesh = new THREE.Mesh(geometry, this.material);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 25;

        scene.add(this.mesh);
    }

    setVisible(flag) {
        if (this.mesh) this.mesh.visible = flag;
    }

    setOpacity(value) {
        this.opacity = value;
        if (this.material) this.material.uniforms.uOpacity.value = value;
    }

    setThreshold(value) {
        this.threshold = value;
        if (this.material) this.material.uniforms.uThreshold.value = value;
    }

    setSoftness(value) {
        this.softness = value;
        if (this.material) this.material.uniforms.uSoftness.value = value;
    }

    setRelief(value) {
        this.relief = value;
        if (this.material) this.material.uniforms.uRelief.value = value;
    }

    update(timeSeconds) {
        if (this.material) {
            this.material.uniforms.uTime.value = timeSeconds;
        }
    }

    dispose() {
        if (this.mesh && this.mesh.parent) this.mesh.parent.remove(this.mesh);
        if (this.mesh) this.mesh.geometry.dispose();
        if (this.material) this.material.dispose();
        if (this.texture) this.texture.dispose();
    }
}