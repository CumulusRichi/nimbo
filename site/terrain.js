import * as THREE from 'three';

export function initTerrain($,scene,floor,W,H,get,progress=()=>{}){

    const ambient=new THREE.AmbientLight(0xffffff,1.25);
    scene.add(ambient);

    const sun=new THREE.DirectionalLight(0xfff4dc,2.0);
    sun.position.set(-80,100,-55);
    scene.add(sun);

    let terrainMesh=null;
    let terrainHeights=null;
    let terrainToken=0;
    let terrainScale=NaN;
    let requestedMode='010deg';

    function syncTerrainMode(mode){
        requestedMode=mode;
        $('terrain').value=mode;
        document.querySelectorAll('[data-terrain]').forEach(b=>{
            b.setAttribute('aria-pressed',String(b.dataset.terrain===mode));
        });
    }

    function clearTerrain(){
        if(terrainMesh){
            scene.remove(terrainMesh);
            terrainMesh.geometry.dispose();
            terrainMesh.material.dispose();
            terrainMesh=null;
            terrainHeights=null;
        }
        floor.visible=true;
    }

    function scaleTerrain(){
        if(!terrainMesh)return;

        const scale=Number($('height').value);
        if(scale===terrainScale)return;

        terrainScale=scale;

        const g=terrainMesh.geometry;
        const p=g.attributes.position;

        for(let i=0;i<p.count;i++)
            p.array[3*i+1]=terrainHeights[i]*scale/111000;

        p.needsUpdate=true;
        g.computeVertexNormals();
        g.computeBoundingSphere();
    }

    function buildTerrain(buffer,m,scale){
        return new Promise((resolve,reject)=>{
            const worker=new Worker(
                new URL('./terrain_worker.js?v=162',import.meta.url),
                {type:'module'}
            );

            worker.onerror=e=>{
                worker.terminate();
                reject(Error(e.message||'Error en Worker topográfico'));
            };

            worker.onmessage=({data})=>{
                if(data.error){
                    worker.terminate();
                    reject(Error(data.error));
                }else if(data.result){
                    worker.terminate();
                    resolve(data.result);
                }else{
                    progress(data.value,data.text);
                }
            };

            // Preserve the shared data cache.
            const copy=buffer.slice(0);

            worker.postMessage(
                {buffer:copy,m,W,H,scale},
                [copy]
            );
        });
    }

    async function updateTerrain(){
        const token=++terrainToken;
        const mode=$('terrain').value;
        syncTerrainMode(mode);

        clearTerrain();
        $('terrainStatus').textContent='';

        if(mode==='off')return;

        $('terrainStatus').textContent='Cargando relieve…';

        try{
            progress(15,'Descargando relieve');

            const base=`site/assets/terrain/${mode}/`;
            const m=await get(base+'meta.json',true);
            const b=await get(base+m.binary_file);

            if(token!==terrainToken)return;

            const [ny,nx]=m.shape;
            const g=m.grid;
            const expected=mode==='025deg'?.25:.1;

            if(
                m.format_version!==1||
                m.dtype!=='int16'||
                m.byte_order!=='little'||
                m.units!=='m'||
                g.west!==-144||
                g.east!==-6||
                g.south!==-70||
                g.north!==30||
                Math.abs(g.dx-expected)>1e-8||
                Math.abs(g.dy-expected)>1e-8||
                nx!==Math.round(W/expected)+1||
                ny!==Math.round(H/expected)+1||
                b.byteLength!==nx*ny*2
            )throw Error('Metadatos de terreno incompatibles');

            const scale=Number($('height').value);
            const r=await buildTerrain(b,m,scale);

            if(token!==terrainToken)return;

            progress(72,'Integrando relieve en la escena');

            const geom=new THREE.BufferGeometry();

            geom.parameters={
                width:W,
                height:H,
                widthSegments:r.widthSegments,
                heightSegments:r.heightSegments
            };

            geom.setAttribute('position',new THREE.BufferAttribute(r.position,3));
            geom.setAttribute('normal',new THREE.BufferAttribute(r.normal,3));
            geom.setAttribute('uv',new THREE.BufferAttribute(r.uv,2));
            geom.setAttribute('color',new THREE.BufferAttribute(r.colors,3));
            geom.setIndex(new THREE.BufferAttribute(r.index,1));

            geom.boundingSphere=new THREE.Sphere(
                new THREE.Vector3(...r.sphere.center),
                r.sphere.radius
            );

            terrainMesh=new THREE.Mesh(
                geom,
                new THREE.MeshLambertMaterial({
                    vertexColors:true,
                    side:THREE.FrontSide
                })
            );

            terrainMesh.userData.isTerrain=true; terrainHeights=r.heights;
            terrainScale=scale;

            scaleTerrain();
            scene.add(terrainMesh);
            floor.visible=false;

            $('terrainStatus').textContent=
                `${nx} × ${ny} · máx. ${m.maximum} m`;

        }catch(e){
            if(token===terrainToken){
                clearTerrain();
                $('terrainStatus').textContent=
                    'Relieve no disponible: '+e.message;
                syncTerrainMode('off');
            }
        }
    }

    $('terrain').onchange=updateTerrain;
    $('height').addEventListener('change',scaleTerrain);

    syncTerrainMode('010deg');
    window.addEventListener('pageshow',()=>{
        setTimeout(()=>syncTerrainMode(requestedMode),0);
    });
    return updateTerrain();
}
