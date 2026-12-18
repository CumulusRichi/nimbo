import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

const palette=[
    [-1,0x183b53],
    [0,0x183b53],
    [1,0x426750],
    [300,0x557a50],
    [1000,0x8c8658],
    [2000,0xa38e69],
    [3500,0xa8a39a],
    [5000,0xd9d8d1],
    [6500,0xffffff]
].map(([h,c])=>[h,new THREE.Color(c)]);

function terrainColor(h,c){
    for(let i=1;i<palette.length;i++){
        const [z,b]=palette[i];
        if(h<=z){
            const [a,k]=palette[i-1];
            return c.copy(k).lerp(b,Math.max(0,Math.min(1,(h-a)/(z-a))));
        }
    }
    return c.copy(palette.at(-1)[1]);
}

self.onmessage=({data})=>{
    try{
        const {buffer,m,W,H,scale}=data;
        const [ny,nx]=m.shape;
        const progress=(value,text)=>self.postMessage({value,text});

        progress(25,'Construyendo malla topográfica');

        const geom=new THREE.PlaneGeometry(W,H,nx-1,ny-1);
        geom.rotateX(-Math.PI/2);

        const pos=geom.attributes.position;
        const heights=new Float32Array(nx*ny);
        const colors=new Float32Array(nx*ny*3);
        const view=new DataView(buffer);
        const c=new THREE.Color();

        for(let y=0;y<ny;y++){
            for(let x=0;x<nx;x++){
                const i=y*nx+x;
                const q=view.getInt16(((ny-1-y)*nx+x)*2,true);

                if(q===m.missing_value)
                    throw Error('Terreno contiene NoData');

                const h=q*m.scale_factor+m.add_offset;
                heights[i]=h;
                pos.array[3*i+1]=h*scale/111000;

                terrainColor(h,c);
                colors[3*i]=c.r;
                colors[3*i+1]=c.g;
                colors[3*i+2]=c.b;
            }

            if(y%100===0)
                progress(35+Math.round(20*y/ny),'Preparando alturas y colores');
        }

        progress(58,'Calculando normales del relieve');
        geom.computeVertexNormals();

        progress(68,'Finalizando geometría');
        geom.computeBoundingSphere();

        const result={
            position:pos.array,
            normal:geom.attributes.normal.array,
            uv:geom.attributes.uv.array,
            index:geom.index.array,
            colors,
            heights,
            widthSegments:nx-1,
            heightSegments:ny-1,
            sphere:{
                center:geom.boundingSphere.center.toArray(),
                radius:geom.boundingSphere.radius
            }
        };

        self.postMessage({result},[
            result.position.buffer,
            result.normal.buffer,
            result.uv.buffer,
            result.index.buffer,
            result.colors.buffer,
            result.heights.buffer
        ]);

    }catch(e){
        self.postMessage({error:e.message});
    }
};
