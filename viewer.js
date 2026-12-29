/* Black Christmas · автономная 3D-витрина. Никаких CDN, трекеров или обращений к жеребьёвке. */
(() => {
  'use strict';
  const specs={
    mascot:['Полярный курьер','SN-09',.36,.19],present:['Подарок','Атлас и тиснение',.48,.36],
    ornament:['Ёлочный шар','Витая филигрань',.46,.21],snowflake:['Снежинка','Ювелирная огранка',.46,1.10],
    tree:['Мини-ёлка','Зимняя миниатюра',.42,.25],bell:['Колокольчик','Праздничный звон',.44,.22]
  };
  const presets=[
    ['Студия',[-.56,.72,.56],.13,.97,.45],
    ['Полночь',[.72,.38,-.55],.15,.84,.83],
    ['Мягкий свет',[-.1,.55,.84],.24,.81,.30]
  ];
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), norm=(q)=>{const k=Math.hypot(...q)||1;return q.map(x=>x/k);};
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function basis(y,p){let sy=Math.sin(y),cy=Math.cos(y),sp=Math.sin(p),cp=Math.cos(p);return [[cy,0,-sy],[-sy*sp,cp,-cy*sp],[sy*cp,sp,cy*cp]];}
  function lightBasis(dir){return basis(Math.atan2(dir[0],dir[2]),Math.asin(clamp(dir[1],-1,1)));}
  function parse(buf) {
    if(!(buf instanceof ArrayBuffer)||buf.byteLength<32) throw Error('Неполные данные модели');
    const dv=new DataView(buf),g=i=>dv.getUint32(i*4,true);
    if(g(0)!==0x344d4342||g(5)!==4)throw Error('Неизвестный формат модели');
    let vc=g(1),ic=g(2),lc=g(3),li=g(4);
    if(!vc||!ic||ic%3||!lc||!li||li%3||vc>2e6||ic>6e6||lc>2e5||li>6e5||32+vc*16+ic*4+lc*16+li*4!==buf.byteLength)throw Error('Некорректная геометрия');
    let vo=32,io=vo+vc*16,lo=io+ic*4,lio=lo+lc*16;
    const full={v:new Uint8Array(buf,vo,vc*16),i:new Uint32Array(buf,io,ic),count:vc},
      low={v:new Uint8Array(buf,lo,lc*16),i:new Uint32Array(buf,lio,li),count:lc};
    for(const s of [full,low])for(let q=0;q<s.i.length;q++)if(s.i[q]>=s.count)throw Error('Индекс вне модели');
    let floor=1;for(let i=0;i<vc;i++)floor=Math.min(floor,dv.getInt16(vo+i*16+2,true)/32767);
    return {full,low,tris:ic/3,floor:floor-.012};
  }
  async function loadModel(id,signal) {
    const inline=typeof window!=='undefined'&&window.SANTA_EMBEDDED_MODELS?.[id];
    if(inline){const s=atob(inline),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return parse(b.buffer);}
    let r=await fetch('assets/3d/'+id+'.bcm',{signal});if(!r.ok)throw Error('Модель не загружена ('+r.status+')');return parse(await r.arrayBuffer());
  }
  // Common WebGL 1.0 / 2.0 shader source; minified only by the hosting packager, not required.
  const shVert=`
    attribute vec3 aPos,aNormal,aColor;attribute float aMet,aRough;
    uniform vec3 uRight,uUp,uEye;uniform vec2 uScale;
    varying vec3 vP,vN,vCol;varying float vMet,vRough;
    void main(){vP=aPos;vN=aNormal;vCol=aColor;vMet=aMet;vRough=aRough;
      gl_Position=vec4(dot(aPos,uRight)*uScale.x,dot(aPos,uUp)*uScale.y,-dot(aPos,uEye)*.43,1.);
    }`;
  const shFrag=`
    precision highp float;varying vec3 vP,vN,vCol;varying float vMet,vRough;
    uniform vec3 uEye,uLight,uLR,uLU;uniform float uAmbient,uKey,uRim,uShadow,uFloor;uniform sampler2D uMap;
    float shadow(vec3 p,vec3 n){
      if(uShadow<.5)return 1.;vec2 xy=vec2(dot(p,uLR),dot(p,uLU))*.44+.5;
      if(xy.x<.006||xy.y<.006||xy.x>.994||xy.y>.994)return 1.;
      float z=.5-dot(p,uLight)*.215-.0012-.0018*(1.-max(dot(n,uLight),0.));float lit=0.;
      for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 s=texture2D(uMap,xy+vec2(float(x),float(y))*.0019).rg;lit+=step(z,s.r+s.g/255.);}
      return .29+.71*lit/9.;
    }
    void main(){
      vec3 n=normalize(vN),V=uEye,L=uLight;
      if(uFloor>.5)n=vec3(0.,1.,0.);
      float hemi=n.y*.5+.5,ndl=max(0.,dot(n,L)),vis=shadow(vP,n);
      vec3 base=pow(max(vCol,vec3(.001)),vec3(2.2));float metal=vMet,rough=clamp(vRough,.09,.96);
      vec3 fill=normalize(vec3(.58,.26,.88));vec3 rim=normalize(vec3(.33,.56,-.76));
      vec3 diffuse=base*((uAmbient*(.58+.75*hemi)+uKey*1.35*ndl*vis)*vec3(1.,.98,1.)+.26*max(dot(n,fill),0.)*vec3(.88,.86,1.)+uRim*.55*max(dot(n,rim),0.)*vec3(.88,.86,1.))*(1.-.52*metal);
      vec3 r=reflect(-V,n);float a=pow(max(dot(r,L),0.),mix(135.,5.,rough))*2.2*vis+pow(max(dot(r,fill),0.),mix(78.,5.,rough))*.48+pow(max(dot(r,rim),0.),mix(110.,6.,rough))*uRim*1.8;
      float fres=pow(1.-clamp(dot(n,V),0.,1.),4.);vec3 F=mix(vec3(.08),base,metal);
      vec3 c=diffuse+(F*.86+.12*fres)*(a+.14*(.3+.7*hemi))*(1.15-.44*rough)+uRim*.12*pow(fres,1.5)*vec3(.80,.72,1.);
      if(uFloor>.5){float rr=length(vP.xz);c=vec3(.023,.021,.029)*(.63+.44*vis);c+=vec3(.026,.023,.032)*(step(1.075,rr)-step(1.09,rr));}
      c=c/(1.+.21*c);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);
    }`;
  const depV=`attribute vec3 aPos;uniform vec3 uLR,uLU,uLight;void main(){gl_Position=vec4(dot(aPos,uLR)*.88,dot(aPos,uLU)*.88,-dot(aPos,uLight)*.43,1.);}`;
  const depF=`precision highp float;void main(){float z=gl_FragCoord.z;vec2 e=fract(z*vec2(1.,255.));e.x-=e.y/255.;gl_FragColor=vec4(e,0.,1.);}`;
  function shaderSource(src,isVert,v2){
    if(!v2)return src;
    src=src.replace(/\battribute\b/g,'in').replace(/\bvarying\b/g,isVert?'out':'in').replace(/texture2D\(/g,'texture(');
    if(!isVert)src=src.replace('precision highp float;','precision highp float;out vec4 outPixel;').replaceAll('gl_FragColor','outPixel');
    return '#version 300 es\n'+src;
  }
  function gpu(canvas){
    const attrs={alpha:true,antialias:true,depth:true,stencil:false,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'};
    let gl=canvas.getContext('webgl2',attrs),v2=!!gl;if(!gl)gl=canvas.getContext('webgl',attrs);
    if(!gl||(!v2&&!gl.getExtension('OES_element_index_uint')))throw Error('Нет подходящего графического ускорителя');
    const compile=(type,src)=>{let s=gl.createShader(type);gl.shaderSource(s,shaderSource(src,type===gl.VERTEX_SHADER,v2));gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
    function program(vs,fs){const p=gl.createProgram(),v=compile(gl.VERTEX_SHADER,vs),f=compile(gl.FRAGMENT_SHADER,fs);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
    const main=program(shVert,shFrag),dp=program(depV,depF);
    const locs=p=>Object.fromEntries(['uRight','uUp','uEye','uScale','uLight','uLR','uLU','uAmbient','uKey','uRim','uShadow','uFloor','uMap'].map(k=>[k,gl.getUniformLocation(p,k)]));
    const u=locs(main),d=locs(dp),attrsM=['aPos','aNormal','aColor','aMet','aRough'].map(k=>gl.getAttribLocation(main,k)),attrD=gl.getAttribLocation(dp,'aPos');
    const vault=gl.createBuffer(),indices=gl.createBuffer(),floorBuf=gl.createBuffer(),map=gl.createTexture(),fb=gl.createFramebuffer(),depth=gl.createRenderbuffer();
    const res=Math.min(768,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    gl.bindTexture(gl.TEXTURE_2D,map);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,res,res,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,map,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,res,res);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    const hasShadow=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
    let num=0,savedLight=-1,floorN=0;
    function model(m){gl.bindBuffer(gl.ARRAY_BUFFER,vault);gl.bufferData(gl.ARRAY_BUFFER,m.full.v,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.full.i,gl.STATIC_DRAW);num=m.full.i.length;savedLight=-1;
      const coords=[0,m.floor,0];for(let i=0;i<=96;i++){const a=i/96*2*Math.PI;coords.push(1.11*Math.cos(a),m.floor,1.11*Math.sin(a));}
      floorN=coords.length/3;gl.bindBuffer(gl.ARRAY_BUFFER,floorBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(coords),gl.STATIC_DRAW);}
    const set3=(loc,x)=>gl.uniform3fv(loc,x);
    function render(conf,w,h){
      const b=basis(conf.yaw,conf.pitch),l=presets[conf.light],L=norm(l[1]),lb=lightBasis(L);
      if(hasShadow&&savedLight!==conf.light){gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,res,res);gl.clearColor(1,1,1,1);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(dp);set3(d.uLight,L);set3(d.uLR,lb[0]);set3(d.uLU,lb[1]);for(const a of attrsM)gl.disableVertexAttribArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,vault);gl.enableVertexAttribArray(attrD);gl.vertexAttribPointer(attrD,3,gl.SHORT,true,16,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.drawElements(gl.TRIANGLES,num,gl.UNSIGNED_INT,0);gl.disableVertexAttribArray(attrD);gl.bindFramebuffer(gl.FRAMEBUFFER,null);savedLight=conf.light;}
      gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(main);
      const scale=conf.zoom*.91*Math.min(w,h);gl.uniform2f(u.uScale,scale/w,scale/h);
      set3(u.uRight,b[0]);set3(u.uUp,b[1]);set3(u.uEye,b[2]);set3(u.uLight,L);set3(u.uLR,lb[0]);set3(u.uLU,lb[1]);gl.uniform1f(u.uAmbient,l[2]);gl.uniform1f(u.uKey,l[3]);gl.uniform1f(u.uRim,l[4]);gl.uniform1f(u.uShadow,hasShadow?1:0);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,map);gl.uniform1i(u.uMap,0);
      if(conf.pitch>0.045){for(const a of attrsM)gl.disableVertexAttribArray(a);gl.enableVertexAttribArray(attrsM[0]);gl.bindBuffer(gl.ARRAY_BUFFER,floorBuf);gl.vertexAttribPointer(attrsM[0],3,gl.FLOAT,false,0,0);gl.vertexAttrib3f(attrsM[1],0,1,0);gl.vertexAttrib3f(attrsM[2],.2,.2,.2);gl.vertexAttrib1f(attrsM[3],0);gl.vertexAttrib1f(attrsM[4],1);gl.uniform1f(u.uFloor,1);gl.drawArrays(gl.TRIANGLE_FAN,0,floorN);}
      gl.uniform1f(u.uFloor,0);gl.bindBuffer(gl.ARRAY_BUFFER,vault);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
      [[3,gl.SHORT,0],[3,gl.BYTE,6],[3,gl.UNSIGNED_BYTE,9],[1,gl.UNSIGNED_BYTE,12],[1,gl.UNSIGNED_BYTE,13]].forEach(([size,type,off],i)=>{gl.enableVertexAttribArray(attrsM[i]);gl.vertexAttribPointer(attrsM[i],size,type,true,16,off);});gl.drawElements(gl.TRIANGLES,num,gl.UNSIGNED_INT,0);
    }
    return {model,render,kind:v2?'WebGL 2':'WebGL',limit:1.75,free(){gl.bindBuffer(gl.ARRAY_BUFFER,vault);gl.bufferData(gl.ARRAY_BUFFER,0,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,0,gl.STATIC_DRAW);num=0;}};
  }
  // Reduced geometric LOD with a z-buffer; even without a GPU this is real 3D, not a tilted poster.
  function cpu(canvas){
    const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)throw Error('Нет холста 2D');
    let p,n,col,mat,faces,xy,lit,img,zbuf,lower=0,num=0,lastShadow=-1,occlusion;
    // CPU key-light depth atlas: generated only when model or light changes.
    // Receivers are evaluated per vertex (Gouraud), avoiding expensive per-pixel shadow taps on phones.
    function bakeOcclusion(light,L){
      if(lastShadow===light&&occlusion)return;lastShadow=light;const size=160,atlas=new Float32Array(size*size);atlas.fill(-10);
      const axes=lightBasis(L),lr=axes[0],lu=axes[1],v=new Float32Array(num*3),sc=.48*(size-1);
      for(let i=0;i<v.length;i+=3){const x=p[i],y=p[i+1],z=p[i+2];
        v[i]=(size-1)*.5+(x*lr[0]+y*lr[1]+z*lr[2])*sc;v[i+1]=(size-1)*.5+(x*lu[0]+y*lu[1]+z*lu[2])*sc;v[i+2]=x*L[0]+y*L[1]+z*L[2];}
      for(let t=0;t<faces.length;t+=3){
        const a=3*faces[t],b=3*faces[t+1],c=3*faces[t+2],ax=v[a],ay=v[a+1],bx=v[b],by=v[b+1],cx=v[c],cy=v[c+1],
          ux=by-cy,uy=cx-bx,vx=cy-ay,vy=ax-cx,den=ux*(ax-cx)+uy*(ay-cy);if(Math.abs(den)<.02)continue;
        const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(size-1,Math.floor(Math.max(ax,bx,cx))),y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(size-1,Math.floor(Math.max(ay,by,cy)));
        for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let q=((x-cx)*ux+(y-cy)*uy)/den,r=((x-cx)*vx+(y-cy)*vy)/den;if(q<0||r<0||q+r>1)continue;const z=v[c+2]+q*(v[a+2]-v[c+2])+r*(v[b+2]-v[c+2]);const k=y*size+x;if(z>atlas[k])atlas[k]=z;}
      }
      occlusion=new Float32Array(num);for(let i=0,k=0;i<num;i++,k+=3){const x=clamp(Math.round(v[k]),1,size-2),y=clamp(Math.round(v[k+1]),1,size-2),d=v[k+2]+.021;
        let sum=0;for(let j=-1;j<2;j++)for(let h=-1;h<2;h++)sum+=atlas[(y+j)*size+x+h]<=d?1:0;occlusion[i]=.32+.68*sum/9;}
    }
    function model(m){let d=m.low,count=d.count;lastShadow=-1;occlusion=null;num=count;p=new Float32Array(count*3);n=new Float32Array(count*3);col=new Float32Array(count*3);mat=new Float32Array(count*2);faces=d.i;xy=new Float32Array(count*3);lit=new Uint8ClampedArray(count*3);
      let dv=new DataView(d.v.buffer,d.v.byteOffset,d.v.byteLength);for(let i=0;i<count;i++){const o=i*16,k=i*3;for(let j=0;j<3;j++){p[k+j]=dv.getInt16(o+2*j,true)/32767;n[k+j]=dv.getInt8(o+6+j)/127;col[k+j]=Math.pow(dv.getUint8(o+9+j)/255,2.2);}mat[i*2]=dv.getUint8(o+12)/255;mat[i*2+1]=dv.getUint8(o+13)/255;}lower=m.floor;}
    function render(conf,w,h){
      if(!img||img.width!==w||img.height!==h){img=ctx.createImageData(w,h);zbuf=new Float32Array(w*h);}
      const data=img.data;data.fill(0);zbuf.fill(-1e9);const b=basis(conf.yaw,conf.pitch),[R,U,V]=b,F=norm([.58,.26,.88]),edge=norm([.33,.56,-.76]),l=presets[conf.light],L=norm(l[1]);
      const scale=conf.zoom*.455*Math.min(w,h);bakeOcclusion(conf.light,L);
      for(let i=0;i<num;i++){let k=i*3,x=p[k],y=p[k+1],z=p[k+2],nx=n[k],ny=n[k+1],nz=n[k+2];
        xy[k]=w*.5+(x*R[0]+y*R[1]+z*R[2])*scale;xy[k+1]=h*.5-(x*U[0]+y*U[1]+z*U[2])*scale;xy[k+2]=x*V[0]+y*V[1]+z*V[2];
        const nzv=Math.max(0,nx*V[0]+ny*V[1]+nz*V[2]),rx=2*nzv*nx-V[0],ry=2*nzv*ny-V[1],rz=2*nzv*nz-V[2],m=mat[i*2],rough=mat[i*2+1];
        const prod=q=>Math.max(0,nx*q[0]+ny*q[1]+nz*q[2]);const spec=(q,e)=>Math.pow(Math.max(0,rx*q[0]+ry*q[1]+rz*q[2]),e);
        let lighting=(l[2]*(.7+.3*ny)+l[3]*1.3*prod(L)*occlusion[i]+.24*prod(F)+l[4]*.55*prod(edge))*(1-.5*m);
        let hl=2.15*spec(L,132-125*rough)*occlusion[i]+.45*spec(F,70-64*rough)+l[4]*1.75*spec(edge,105-99*rough)+.08;
        let fr=(1-nzv)**4;for(let j=0;j<3;j++){const c=col[k+j],v=c*lighting+((.075*(1-m)+c*m)*.86+fr*.1)*hl+l[4]*.06*fr;lit[k+j]=255*Math.pow(clamp(v/(1+.21*v),0,1),1/2.2);}
      }
      // A low matte plinth under the object, also drawn geometrically. Rasterize model with depth testing.
      if(conf.pitch>0.045){const cy=h*.5-lower*U[1]*scale,rx=1.10*scale,ry=Math.max(1,Math.sin(conf.pitch)*rx);
        for(let y=Math.max(0,Math.floor(cy-ry));y<Math.min(h,cy+ry);y++){let ey=(y-cy)/ry,ex=rx*Math.sqrt(Math.max(0,1-ey*ey));for(let x=Math.max(0,Math.ceil(w*.5-ex)),end=Math.min(w,Math.ceil(w*.5+ex));x<end;x++){let k=(y*w+x)*4;data[k]=36;data[k+1]=34;data[k+2]=42;data[k+3]=255;}}}
      for(let t=0;t<faces.length;t+=3){
        const a=faces[t]*3,b=faces[t+1]*3,c=faces[t+2]*3,ax=xy[a],ay=xy[a+1],bx=xy[b],by=xy[b+1],cx=xy[c],cy=xy[c+1];
        const uX=by-cy,uY=cx-bx,vX=cy-ay,vY=ax-cx,den=uX*(ax-cx)+uY*(ay-cy);if(Math.abs(den)<.016)continue;
        let minX=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),maxX=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5)),minY=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),maxY=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));if(minX>maxX||minY>maxY)continue;
        let dx=minX+.5-cx,dzA=xy[a+2]-xy[c+2],dzB=xy[b+2]-xy[c+2],zC=xy[c+2];const inv=1/den,du=uX*inv,dv=vX*inv;
        const aR=lit[a]-lit[c],aG=lit[a+1]-lit[c+1],aB=lit[a+2]-lit[c+2],bR=lit[b]-lit[c],bG=lit[b+1]-lit[c+1],bB=lit[b+2]-lit[c+2];
        for(let y=minY;y<=maxY;y++){let dy=y+.5-cy,u=(uX*dx+uY*dy)*inv,v=(vX*dx+vY*dy)*inv,ii=y*w+minX;
          for(let x=minX;x<=maxX;x++,ii++,u+=du,v+=dv){if(u<-.00001||v<-.00001||u+v>1.00001)continue;const z=zC+u*dzA+v*dzB;if(z<=zbuf[ii])continue;zbuf[ii]=z;let o=ii*4;data[o]=lit[c]+u*aR+v*bR;data[o+1]=lit[c+1]+u*aG+v*bG;data[o+2]=lit[c+2]+u*aB+v*bB;data[o+3]=255;}
        }
      }
      ctx.putImageData(img,0,0);
    }
    return {model,render,kind:'3D без WebGL',limit:.85,free(){num=0;p=n=col=mat=faces=xy=lit=img=zbuf=occlusion=null;}};
  }
  // Allow deterministic tests without DOM, dependencies or live game state.
  if(typeof module!=='undefined'&&module.exports){module.exports={parse,cpu,gpu,basis,shaders:{shVert,shFrag,depV,depF},shaderSource};}
  if(typeof document==='undefined')return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),icons={
    close:'<path d="m6 6 12 12M18 6 6 18"/>',left:'<path d="m14.5 5-7 7 7 7"/>',right:'<path d="m9.5 5 7 7-7 7"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',reset:'<path d="M4.5 9.5a8 8 0 1 1 .7 7.3M4.5 4.5v5h5"/>',
    orbit:'<ellipse cx="12" cy="12" rx="10" ry="5.5" transform="rotate(-27 12 12)"/><circle cx="12" cy="12" r="2"/>',
    light:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3m-2.2-10.2-2.2 2.2M6.4 17.6l-2.2 2.2m0-15.6 2.2 2.2m11.2 11.2 2.2 2.2"/>'
  };
  const svg=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>';
  const labels={minus:'Отдалить',plus:'Приблизить',reset:'Исходный ракурс',left:'Повернуть влево',right:'Повернуть вправо',close:'Закрыть просмотр'};
  const btn=k=>'<button type="button" class="sv-tool" data-sv="'+k+'" aria-label="'+labels[k]+'" title="'+labels[k]+'">'+svg(k)+'</button>';
  let root,stage,surface,poster,status,modelName,tally,rotation,lightLabel,engine,model,origin,requestN=0,controller,active=false,id='',raf=0,previousT=0,dirty=false,paused=false,dragging=false,observer;
  let cfg={yaw:0,pitch:0,zoom:1,light:0};const pointers=new Map();
  function install(){
    if(root)return;
    root=document.createElement('dialog');root.className='sv-dialog';root.setAttribute('aria-labelledby','sv-name');root.innerHTML=`
      <div class="sv-shell"><header class="sv-head"><div class="sv-identity"><p class="sv-over">Мастерская Санты <span> / </span> 3D</p><h2 id="sv-name"></h2></div>${btn('close')}</header>
      <div class="sv-stage" tabindex="0" role="group" aria-label="Объёмная модель. Стрелками можно поворачивать, клавишами плюс и минус менять масштаб.">
        <canvas aria-hidden="true"></canvas><img class="sv-poster" alt="" hidden><span class="sv-meta"></span><span class="sv-stamp">BLACK CHRISTMAS</span>
      </div><div class="sv-readout" role="status" aria-live="polite"></div>
      <div class="sv-tools" aria-label="Настройки модели">
        <div class="sv-cluster">${btn('left')}${btn('right')}<i></i>${btn('minus')}${btn('plus')}${btn('reset')}</div>
        <div class="sv-modes"><button class="sv-pill" type="button" data-sv="auto" aria-pressed="false">${svg('orbit')}<span>Вращение</span></button><button class="sv-pill" type="button" data-sv="illum" aria-label="Сменить освещение">${svg('light')}<span></span></button></div>
      </div><p class="sv-tip">Потяните, чтобы повернуть. Колесо или щипок меняют масштаб.</p></div>`;
    document.body.append(root);stage=root.querySelector('.sv-stage');surface=stage.querySelector('canvas');poster=stage.querySelector('img');status=root.querySelector('.sv-readout');
    modelName=root.querySelector('h2');tally=root.querySelector('.sv-meta');rotation=root.querySelector('[data-sv=auto]');lightLabel=root.querySelector('[data-sv=illum] span');
    root.addEventListener('cancel',e=>{e.preventDefault();close();});root.addEventListener('close',()=>{if(active&&!root.open)close();});
    root.addEventListener('click',e=>{if(e.target===root){close();return;}const op=e.target.closest('[data-sv]')?.dataset.sv;if(!op)return;
      if(op==='close'){close();return;}if(!model)return;
      if(op==='minus'||op==='plus')zoom(cfg.zoom*(op==='plus'?1.17:1/1.17));
      if(op==='left'||op==='right'){cfg.yaw+=op==='right'?.32:-.32;setAuto(false);}
      if(op==='reset'){defaults(id);setAuto(false);}
      if(op==='auto')setAuto(paused);if(op==='illum'){cfg.light=(cfg.light+1)%presets.length;lightLabel.textContent=presets[cfg.light][0];}update();
    });
    root.addEventListener('keydown',e=>{if(!active)return;
      if(e.key==='Escape'){e.preventDefault();close();return;}
      if(e.key==='Tab'){const f=[...root.querySelectorAll('button:not(:disabled),[tabindex="0"]')],first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}return;}
      if(!model)return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){cfg.yaw+=e.key==='ArrowLeft'?-.13:.13;setAuto(false);}
      else if(e.key==='ArrowUp'||e.key==='ArrowDown'){cfg.pitch=clamp(cfg.pitch+(e.key==='ArrowUp'?.12:-.12),-1.42,1.42);setAuto(false);}
      else if(e.key==='+'||e.key==='=')zoom(cfg.zoom*1.14);else if(e.key==='-')zoom(cfg.zoom/1.14);
      else if(e.key==='Home'){defaults(id);setAuto(false);}else if(e.code==='Space'&&e.target===stage)setAuto(paused);else return;e.preventDefault();update();
    });
    const pos=e=>[e.clientX,e.clientY],dist=ps=>Math.hypot(ps[0][0]-ps[1][0],ps[0][1]-ps[1][1]);
    stage.addEventListener('pointerdown',e=>{if(!model||e.button!==0)return;e.preventDefault();stage.focus({preventScroll:true});try{stage.setPointerCapture(e.pointerId);}catch{}pointers.set(e.pointerId,pos(e));dragging=true;stage.classList.add('sv-drag');setAuto(false);});
    stage.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!model)return;
      const prev=pointers.get(e.pointerId),before=[...pointers.values()];pointers.set(e.pointerId,pos(e));const after=[...pointers.values()];
      if(after.length===1){const f=3.1/Math.max(230,stage.clientHeight);cfg.yaw-= (e.clientX-prev[0])*f;cfg.pitch=clamp(cfg.pitch+(e.clientY-prev[1])*f,-1.42,1.42);}
      else if(after.length===2)zoom(cfg.zoom*dist(after)/Math.max(3,dist(before)));update();});
    const release=e=>{pointers.delete(e.pointerId);if(!pointers.size){dragging=false;stage.classList.remove('sv-drag');}};for(const ev of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(ev,release);
    stage.addEventListener('wheel',e=>{if(!model)return;e.preventDefault();const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?200:1);zoom(cfg.zoom*Math.exp(clamp(-dy*.0016,-.45,.45)));update();},{passive:false});
    if(typeof ResizeObserver==='function'){observer=new ResizeObserver(()=>{if(active)update();});observer.observe(stage);}else window.addEventListener('resize',()=>{if(active)update();});
    const quiet=()=>{if(reduced.matches&&active){setAuto(false);update();}};if(reduced.addEventListener)reduced.addEventListener('change',quiet);else reduced.addListener?.(quiet);
    document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;previousT=0;}else if(active)update();});
    document.addEventListener('change',ev=>{if(active&&ev.target.id==='motion-toggle'&&!ev.target.checked){setAuto(false);update();}});
    window.addEventListener('pagehide',()=>{if(active)close();});
  }
  function defaults(k){cfg={yaw:specs[k][2],pitch:specs[k][3],zoom:1.04,light:0};lightLabel.textContent=presets[0][0];}
  function zoom(v){cfg.zoom=clamp(v,.6,2.6);}
  function setAuto(enabled){paused=!enabled;rotation.setAttribute('aria-pressed',String(enabled));rotation.title=enabled?'Остановить вращение':'Включить вращение';}
  function replaceCanvas(){const c=document.createElement('canvas');c.setAttribute('aria-hidden','true');surface.replaceWith(c);surface=c;}
  function softFallback(){replaceCanvas();engine=cpu(surface);if(model)engine.model(model);}
  function describeMode(){
    const fmt=n=>new Intl.NumberFormat('ru-RU').format(n),sw=engine.kind==='3D без WebGL';
    tally.textContent=(sw?'Исходник: ':'')+fmt(model.tris)+' треуг.';
    status.textContent=sw?'Облегчённый 3D-режим · '+fmt(model.low.i.length/3)+' треуг. · без WebGL':specs[id][1]+' · интерактивная 3D-модель';
  }
  function chooseRenderer(){
    if(engine)return;
    try{engine=gpu(surface);surface.addEventListener('webglcontextlost',e=>{e.preventDefault();try{softFallback();if(active&&model){describeMode();update();}}catch{showPoster('3D временно недоступно. Показан студийный рендер.');}},{once:true});}
    catch{softFallback();}
  }
  function showPoster(msg){model=null;surface.hidden=true;poster.hidden=false;status.textContent=msg;tally.textContent='Студийный рендер';root.querySelectorAll('.sv-tools button').forEach(b=>b.disabled=true);}
  function update(){dirty=true;if(!raf&&active&&model&&!document.hidden)raf=requestAnimationFrame(frame);}
  function frame(t){raf=0;if(!active||!model||document.hidden)return;let spin=!paused&&!dragging;const sw=engine.kind==='3D без WebGL';
    if(sw&&!dirty&&previousT&&t-previousT<43){if(spin)raf=requestAnimationFrame(frame);return;}
    const dt=previousT?Math.min(.10,(t-previousT)/1000):0;previousT=t;if(spin)cfg.yaw+=dt*.21;
    const rect=stage.getBoundingClientRect();const dpr=Math.min(window.devicePixelRatio||1,engine.limit,sw?530/Math.max(1,rect.width,rect.height):1350/Math.max(1,rect.width,rect.height));
    const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
    try{engine.render(cfg,w,h);}catch{if(!sw){try{softFallback();describeMode();update();return;}catch{}}showPoster('Показан студийный рендер.');return;}
    dirty=false;if(spin)raf=requestAnimationFrame(frame);
  }
  let oldOverflow='';
  async function open(k,from){if(!specs[k])return;install();if(active)close();id=k;origin=from;const seq=++requestN;
    active=true;oldOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';model=null;previousT=0;defaults(k);setAuto(!reduced.matches&&document.querySelector('#motion-toggle')?.checked!==false);
    const im=from.querySelector('img')||document.querySelector('[data-model="'+k+'"] img');poster.src=window.SANTA_EMBEDDED_IMAGES?.[k]||im?.currentSrc||im?.src||('assets/santa-'+k+'.webp');poster.hidden=false;surface.hidden=true;
    tally.textContent='Студийный рендер';status.textContent='Загружаем геометрию…';modelName.textContent=specs[k][0];root.querySelectorAll('.sv-tools button').forEach(b=>b.disabled=true);
    if(typeof root.showModal==='function')root.showModal();else{root.setAttribute('open','');root.classList.add('sv-legacy');root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');}root.querySelector('[data-sv=close]').focus({preventScroll:true});
    controller=new AbortController();try{const m=await loadModel(k,controller.signal);if(!active||seq!==requestN)return;chooseRenderer();engine.model(m);model=m;surface.hidden=false;poster.hidden=true;
      describeMode();
      root.querySelectorAll('.sv-tools button').forEach(b=>b.disabled=false);update();
    }catch(e){if(!active||seq!==requestN||e.name==='AbortError')return;showPoster('Не удалось открыть 3D. Показан студийный рендер.');}
  }
  function close(){if(!active)return;active=false;++requestN;controller?.abort();model=null;pointers.clear();dragging=false;stage.classList.remove('sv-drag');cancelAnimationFrame(raf);raf=0;previousT=0;engine?.free();
    if(root.open&&typeof root.close==='function')root.close();else root.removeAttribute('open');document.documentElement.style.overflow=oldOverflow;
    if(origin?.isConnected)origin.focus({preventScroll:true});origin=null;
  }
  document.addEventListener('click',e=>{const el=e.target.closest?.('[data-model]');if(!el||active||!Object.prototype.hasOwnProperty.call(specs,el.dataset.model))return;e.preventDefault();open(el.dataset.model,el);});
})();
