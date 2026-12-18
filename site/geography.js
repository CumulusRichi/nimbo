import * as THREE from 'three';

export function createGeography($,scene,camera,renderer,floor,get){

    let data=null;
    let loading=null;
    let points=null;
    const previousMatrix=new Float64Array(32).fill(NaN);
    let previousWidth=0;
    let previousHeight=0;
    let dirty=true;
    let widths=[];
    let surface=null;
    let lastHeight=null;
    const selected=new Set();

    const markerCanvas=document.createElement('canvas');
    markerCanvas.width=64;
    markerCanvas.height=64;

    const ctx=markerCanvas.getContext('2d');

    ctx.beginPath();
    ctx.arc(32,32,29,0,Math.PI*2);
    ctx.fillStyle='#000000';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(32,32,21,0,Math.PI*2);
    ctx.fillStyle='#ffffff';
    ctx.fill();

    const markerTexture=new THREE.CanvasTexture(markerCanvas);

    const projected=new THREE.Vector3();

    const overlay=document.createElement('canvas');

    Object.assign(overlay.style,{
        position:'absolute',
        inset:'0',
        width:'100%',
        height:'100%',
        pointerEvents:'none',
        zIndex:'1'
    });

    overlay.hidden=true;
    $('view').appendChild(overlay);

    const labelCtx=overlay.getContext('2d');

    function findTerrain(){
        return scene.children.find(o=>
            o.isMesh &&
            o!==floor &&
            o.geometry?.parameters?.widthSegments>100 &&
            o.geometry?.attributes?.color
        ) || floor;
    }

    function elevation(source,lon,lat){

        if(source===floor)return 0;

        const g=source.geometry;
        const nx=g.parameters.widthSegments+1;
        const ny=g.parameters.heightSegments+1;
        const p=g.attributes.position;

        const x=(lon+144)/138*(nx-1);
        const y=(30-lat)/100*(ny-1);

        const i=Math.max(0,Math.min(nx-2,Math.floor(x)));
        const j=Math.max(0,Math.min(ny-2,Math.floor(y)));

        const fx=x-i,fy=y-j;
        const k=j*nx+i;

        const a=p.getY(k);
        const b=p.getY(k+1);
        const c=p.getY(k+nx);
        const d=p.getY(k+nx+1);

        return fx+fy<=1
            ?a+(b-a)*fx+(c-a)*fy
            :d+(c-d)*(1-fx)+(b-d)*(1-fy);
    }

    function rebuild(){

        if(!data)return;

        surface=findTerrain();
        lastHeight=$('height').value;

        const positions=new Float32Array(data.length*3);

        for(let i=0;i<data.length;i++){

            const p=data[i];

            positions[3*i]=p.lon+75;
            positions[3*i+1]=elevation(surface,p.lon,p.lat)+.15;
            positions[3*i+2]=-20-p.lat;
        }

        if(points){
            scene.remove(points);
            points.geometry.dispose();
            points.material.dispose();
        }

        const geometry=new THREE.BufferGeometry();

        geometry.setAttribute(
            'position',
            new THREE.BufferAttribute(positions,3)
        );

        points=new THREE.Points(
            geometry,
            new THREE.PointsMaterial({
                color:0xffffff,
                map:markerTexture,
                transparent:true,
                alphaTest:0.15,
                size:6,
                sizeAttenuation:false,
                depthTest:true,
                depthWrite:false
            })
        );

        points.renderOrder=5;
        scene.add(points);
    }

    async function toggle(){

        if(!$('regionalCapitals').checked){

            overlay.hidden=true;
            if(points)points.visible=false;
            return;
        }

        try{

            if(!data){

                if(!loading){
                    loading=get(
                        'site/assets/geography/capitals.json',
                        true
                    ).finally(()=>{loading=null;});
                }

                const result=await loading;

                if(!data){

                    data=result.points;

                    labelCtx.font='500 10px system-ui,sans-serif';

                    widths=data.map(p=>
                        labelCtx.measureText(p.name).width+12
                    );

                    dirty=true;

                    rebuild();
                }
            }

            const visible=$('regionalCapitals').checked;

            overlay.hidden=!visible;
            if(points)points.visible=visible;

            dirty=true;

        }catch(e){

            $('regionalCapitals').checked=false;
            overlay.hidden=true;

            console.error('Referencias geográficas:',e);
        }
    }

    function update(now){

        if(!data||!$('regionalCapitals').checked)return;

        if(surface!==findTerrain()||
           lastHeight!==$('height').value){

            rebuild();
            dirty=true;
        }

        const width=renderer.domElement.clientWidth;
        const height=renderer.domElement.clientHeight;

        if(!width||!height)return;

        const a=camera.matrixWorldInverse.elements;
        const b=camera.projectionMatrix.elements;

        let changed=dirty;

        for(let i=0;i<16;i++){

            if(Math.abs(previousMatrix[i]-a[i])>1e-8 ||
               Math.abs(previousMatrix[i+16]-b[i])>1e-8){

                changed=true;
            }

            previousMatrix[i]=a[i];
            previousMatrix[i+16]=b[i];
        }

        if(width!==previousWidth||height!==previousHeight){

            const dpr=Math.min(window.devicePixelRatio||1,2);

            overlay.width=Math.round(width*dpr);
            overlay.height=Math.round(height*dpr);

            labelCtx.setTransform(dpr,0,0,dpr,0,0);

            previousWidth=width;
            previousHeight=height;

            changed=true;
        }

        if(!changed)return;

        dirty=false;

        labelCtx.clearRect(0,0,width,height);

        labelCtx.font='500 10px system-ui,sans-serif';
        labelCtx.textBaseline='middle';
        labelCtx.lineJoin='round';
        labelCtx.lineWidth=2.5;
        labelCtx.strokeStyle='#000000';
        labelCtx.fillStyle='#ffffff';

        const pos=points.geometry.attributes.position;

        const occupied=[];
        const visible=[];

        for(let i=0;i<data.length;i++){

            projected.fromBufferAttribute(pos,i).project(camera);

            if(projected.z < -1 || projected.z > 1 ||
               Math.abs(projected.x)>1 ||
               Math.abs(projected.y)>1)continue;

            visible.push({
                i,
                x:(projected.x+1)*width/2+7,
                y:(1-projected.y)*height/2
            });
        }

        // Prioridad a etiquetas previamente visibles.
        visible.sort((a,b)=>
            Number(selected.has(b.i))-Number(selected.has(a.i))
            || a.i-b.i
        );

        selected.clear();

        for(const p of visible){

            const box={
                x:p.x,
                y:p.y-7,
                right:p.x+widths[p.i],
                bottom:p.y+7
            };

            if(box.right>width||box.bottom>height)continue;

            const overlap=occupied.some(b=>
                box.x<b.right &&
                box.right>b.x &&
                box.y<b.bottom &&
                box.bottom>b.y
            );

            if(overlap)continue;

            occupied.push(box);
            selected.add(p.i);

            labelCtx.strokeText(data[p.i].name,p.x,p.y);
            labelCtx.fillText(data[p.i].name,p.x,p.y);
        }
    }

    $('regionalCapitals').checked=false;

    window.addEventListener('pageshow',e=>{
        if(e.persisted)return;
        $('regionalCapitals').checked=false;
        toggle();
    });

    $('regionalCapitals').addEventListener('change',toggle);

    return {update};
}
