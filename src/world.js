/* All rendering is owned by A-Frame; THREE is the copy included with A-Frame. */
(() => {
  'use strict';
  const T = AFRAME.THREE;
  const COURSE = window.Course;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
  const mat = (color, extra = {}) => new T.MeshStandardMaterial({color, roughness:.65, metalness:0, ...extra});

  function roundBox(w, h, d, r = .05) {
    r = Math.min(r, w/2.1, h/2.1, d/2.1);
    const s = new T.Shape(), x=-w/2+r, y=-h/2+r, ww=w-2*r, hh=h-2*r;
    s.moveTo(x,y-r); s.lineTo(x+ww,y-r); s.quadraticCurveTo(x+ww+r,y-r,x+ww+r,y);
    s.lineTo(x+ww+r,y+hh);s.quadraticCurveTo(x+ww+r,y+hh+r,x+ww,y+hh+r);
    s.lineTo(x,y+hh+r);s.quadraticCurveTo(x-r,y+hh+r,x-r,y+hh);
    s.lineTo(x-r,y);s.quadraticCurveTo(x-r,y-r,x,y-r);
    const g=new T.ExtrudeGeometry(s,{depth:d-2*r,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:2,steps:1,curveSegments:3});
    g.translate(0,0,-d/2+r); return g;
  }

  class RunnerWorld {
    constructor(scene) {
      this.scene=scene; this.root=document.querySelector('#world').object3D;
      this.player=document.querySelector('#player').object3D;
      this.modelEl=document.querySelector('#player-model');
      const cameraRig=document.querySelector('#camera');
      this.camera=cameraRig.getObject3D('camera');
      cameraRig.object3D.position.set(0,0,0);
      this.mode='menu'; this.tweens=[]; this.rows=[]; this.particles=[]; this.clouds=[];
      this.distance=0;this.x=0;this.targetX=0;this.time=0;this.bookMeshes=[];this.paperMeshes=[];this.aiPaperMesh=null;
      this.stack=new T.Group();this.stack.position.set(0,.815,.45);this.stack.scale.set(.55,.65,.55);this.player.add(this.stack);
      this.trayExtension=this.box(.46,.045,.38,mat('#ffce27'),0,.79,.34,true,this.player);
      this.bookCover=mat('#46d723',{roughness:.42}); this.bookPaper=mat('#fff9de');
      this.paperMaterial=mat('#fffefe');this.paperInk=mat('#aca2ed');
      this.bookCoverGeo=roundBox(.76,.028,.53,.012); this.bookPageGeo=roundBox(.70,.081,.47,.014);
      this.paperGeo=roundBox(.71,.035,.51,.01);
      this.buildSky();this.buildCity();this.buildTrack();this.buildGoal();this.buildPickups();this.buildAIGates();this.buildShadow();
      this.hazards=new window.HazardField(this);
      this.modelEl.addEventListener('model-loaded',()=>this.setupModel(),{once:true});
      this.modelEl.addEventListener('model-error',()=>document.dispatchEvent(new CustomEvent('runner-error')),{once:true});
      if(this.modelEl.getObject3D('mesh'))this.setupModel();
      this.setMenu();
    }
    mesh(geometry,material,x=0,y=0,z=0,parent=this.root) {
      const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;
    }
    box(w,h,d,color,x,y,z,rounded=false,parent=this.root) {
      const m=this.mesh(rounded?roundBox(w,h,d):new T.BoxGeometry(w,h,d),typeof color==='string'?mat(color):color,x,y,z,parent);
      m.receiveShadow=true; return m;
    }
    buildSky() {
      this.sky=this.mesh(new T.SphereGeometry(280,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color('#215ae8')},bottom:{value:new T.Color('#7dc6ff')}},vertexShader:'varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top;uniform vec3 bottom;varying vec3 vP;void main(){float h=clamp((normalize(vP).y+.12)*1.6,0.,1.);gl_FragColor=vec4(mix(bottom,top,pow(h,.7)),1.);}'}));
      const cm=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.13,depthWrite:false,fog:false});
      const sphere=new T.SphereGeometry(1,24,14);
      for(let i=0;i<Math.ceil((COURSE.climbStart+80)/17);i++){
        const g=new T.Group();g.position.set((i%2?1:-1)*(18+(i%4)*9),11+(i%5)*3,-i*17+20);
        for(let j=0;j<4;j++){const p=this.mesh(sphere,cm,j*1.9,Math.sin(j*2)*.45,0,g);p.scale.set(2.4,1.05+j*.1,1.3);}
        g.scale.setScalar(.9+(i%3)*.32);g.userData.origin=g.position.x;this.clouds.push(g);this.root.add(g);
      }
    }
    buildCity() {
      let seed=231;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
      const buildings=[],windows=[],ledges=[];
      const cityRows=Math.ceil((COURSE.climbStart+100)/11)+3;
      for(let side of [-1,1])for(let r=0;r<3;r++)for(let i=0;i<cityRows;i++){
        const w=3+rnd()*2.6,d=3.5+rnd()*3,h=10+rnd()*18;
        const x=side*(9+r*8+rnd()*3),z=20-i*11+rnd()*3,y=-17+h/2-r*2;
        buildings.push({x,y,z,w,h,d,c:Math.floor(rnd()*4)});
        ledges.push({x,y:y+h/2+.12,z,w:w+.3,h:.24,d:d+.3,c:0});
        if(i%4===0)ledges.push({x,y:y+h/2+1.0,z,w:.25,h:2,d:.25,c:0});
        const cols=Math.max(2,Math.floor(w/.9)),floors=Math.floor(h/1.3);
        for(let f=1;f<floors;f++)for(let col=0;col<cols;col++){
          if(rnd()<.12)continue;
          windows.push({x:x-w*.38+col*w*.76/(cols-1),y:y-h/2+f*1.3,z:z+d/2+.016,w:w/(cols*1.9),h:.82,d:.028});
          windows.push({x:x-side*(w/2+.016),y:y-h/2+f*1.3,z:z-d*.34+col*d*.68/(cols-1),w:.028,h:.82,d:d/(cols*1.9)});
        }
      }
      const dummy=new T.Object3D(),geo=new T.BoxGeometry(1,1,1),palette=['#78a8ed','#6195df','#84b5f2','#5082d1'];
      const inst=new T.InstancedMesh(geo,mat('#ffffff',{roughness:.9}),buildings.length);
      buildings.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);inst.setColorAt(i,new T.Color(palette[b.c]));});this.root.add(inst);
      for(const [items,color] of [[windows,'#afd5ff'],[ledges,'#6193dd']]){
        const m=new T.InstancedMesh(geo,mat(color,{roughness:.9}),items.length);
        items.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});this.root.add(m);
      }
    }
    buildTrack() {
      const length=COURSE.climbStart+9,center=(8-COURSE.climbStart-1)/2;
      this.box(6,.4,length,'#fff8ea',0,-.21,center);
      const rail=mat('#ffdb35',{roughness:.42});
      for(let side of [-1,1]){
        this.box(.16,.23,length,rail,side*3.02,.04,center,true);
        this.box(.26,.7,length,'#6e93ed',side*3.02,-.49,center);
      }
      this.checkpoints=[];
      for(let stage=0;stage<COURSE.levels;stage++)for(let gate=0;gate<COURSE.gatesPerLevel[stage];gate++){
        const z=-(COURSE.gateStops[stage][gate]+COURSE.gateOffset+stage*COURSE.levelLength), color=['#8c57ff','#52d037','#ffb827'][stage];
        const g=new T.Group();g.position.set(0,0,z);this.root.add(g);
        const arrow=new T.Group(),shape=new T.Shape();
        shape.moveTo(-.13,.7);shape.lineTo(.13,.7);shape.lineTo(.13,.26);shape.lineTo(.36,.26);shape.lineTo(0,-.13);shape.lineTo(-.36,.26);shape.lineTo(-.13,.26);shape.closePath();
        const arrowGeo=new T.ExtrudeGeometry(shape,{depth:.055,bevelEnabled:true,bevelThickness:.015,bevelSize:.015,bevelSegments:2,steps:1});
        const outline=this.mesh(arrowGeo,new T.MeshBasicMaterial({color:'#20244e'}),0,0,-.025,arrow);outline.scale.set(1.15,1.12,1);
        this.mesh(arrowGeo,new T.MeshBasicMaterial({color:'#ffdf38'}),0,0,.025,arrow);
        arrow.position.set(0,2.7,0);g.add(arrow);g.userData.arrow=arrow;g.userData.materials=[];
        this.checkpoints.push(g);
        this.box(5.65,.012,.22,color,0,.006,z-1.2);
      }
      const template=document.getElementById('desk-template');
      template.addEventListener('model-loaded',()=>this.setupDesks(),{once:true});
      if(template.getObject3D('mesh'))this.setupDesks();
      // Small inset road markers lead to the final cliff.
      for(let i=0;i<5;i++)this.box(.62,.014,.09,'#e9c84a',0,.01,-COURSE.climbStart+14-i*1.8);
    }
    setupDesks(){
      if(this.desksReady)return;
      const source=document.getElementById('desk-template').getObject3D('mesh');if(!source)return;
      const bounds=new T.Box3().setFromObject(source),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      const scale=.95/size.x;
      this.checkpoints.forEach(g=>{
        const desk=new T.Group(),body=source.clone(true);body.scale.setScalar(scale);body.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);desk.add(body);desk.rotation.y=Math.PI;
        desk.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();}});
        g.add(desk);g.userData.desk=desk;g.userData.arrow.position.y=size.y*scale+.55;
        g.traverse(o=>{if(o.isMesh)for(const material of (Array.isArray(o.material)?o.material:[o.material]))g.userData.materials.push({material,opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite});});
      });
      this.desksReady=true;
    }
    makeStudyPose(){
      this.mixer.stopAllAction();this.action=null;this.animateCharacter('Walking',false);this.action.setEffectiveWeight(1);this.mixer.update(0);
      const bones={};this.model.traverse(o=>{if(o.isBone)bones[o.name.replace(/^mixamorig:?/,'')]=o;});
      const original=new Map(Object.values(bones).map(b=>[b,b.quaternion.clone()]));
      const aim=(name,child,direction)=>{
        const bone=bones[name],tip=bones[child];if(!bone||!tip)return;
        this.model.updateMatrixWorld(true);
        const a=bone.getWorldPosition(new T.Vector3()),b=tip.getWorldPosition(new T.Vector3());
        const delta=new T.Quaternion().setFromUnitVectors(b.sub(a).normalize(),new T.Vector3(...direction).normalize());
        const world=bone.getWorldQuaternion(new T.Quaternion()).premultiply(delta);
        bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));
      };
      if(this.spine)this.spine.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.1));
      for(const side of ['Left','Right']){
        aim(side+'UpLeg',side+'Leg',[0,0,-1]);aim(side+'Leg',side+'Foot',[0,-1,0]);aim(side+'Foot',side+'ToeBase',[0,0,-1]);
        aim(side+'Arm',side+'ForeArm',[side==='Left'?-.15:.15,-.55,-1]);aim(side+'ForeArm',side+'Hand',[0,-.08,-1]);
      }
      this.studyPose=Object.values(bones).map(b=>({bone:b,from:original.get(b),to:b.quaternion.clone()}));
      this.studyPose.forEach(p=>p.bone.quaternion.copy(p.from));
    }
    beginStudy(stage,gate){
      if(!this.studyPose)this.makeStudyPose();
      this.animateCharacter('Walking',false);this.seated=true;this.seatBlend=0;this.mode='study';
      const station=this.checkpoints[COURSE.checkpointIndex(stage,gate)],from=this.player.position.clone();
      this.studyOrigin=new T.Vector3(0,0,-(stage*COURSE.levelLength+COURSE.gateStops[stage][gate]));
      const target=new T.Vector3(0,-.14,station.position.z+.16);
      this.tween(.4,t=>{this.seatBlend=t;this.player.position.lerpVectors(from,target,t);this.player.rotation.z=0;});
    }
    leaveStudy(stage,gate,complete){
      this.studyLeaving=true;
      const station=this.checkpoints[COURSE.checkpointIndex(stage,gate)],from=this.player.position.clone(),blend=this.seatBlend||0;
      station.userData.materials.forEach(({material})=>{material.transparent=true;material.depthWrite=false;material.needsUpdate=true;});
      this.tween(.55,t=>{
        this.seatBlend=blend*(1-t);this.player.position.lerpVectors(from,this.studyOrigin,t);
        station.scale.setScalar(1-.18*t);station.position.y=-.12*t;
        station.userData.materials.forEach(({material,opacity})=>{material.transparent=true;material.depthWrite=false;material.opacity=opacity*(1-t);});
      },()=>{station.visible=false;this.seated=false;this.studyLeaving=false;this.seatBlend=0;this.mode='follow';complete();});
    }
    buildGoal() {
      const goalZ=offset=>-COURSE.climbStart-offset;
      this.schoolEl=document.getElementById('school-model');
      this.schoolEl.addEventListener('model-loaded',()=>this.setupSchool(),{once:true});
      if(this.schoolEl.getObject3D('mesh'))this.setupSchool();
      this.stairs=new T.Group();this.ghostStairs=new T.Group();this.root.add(this.stairs,this.ghostStairs);
      this.box(9,7.2,19,'#7095ee',0,3.59,goalZ(27.2));
      this.box(9.3,.25,25,'#fff5e0',0,7.09,goalZ(30.2),true);
      for(let s of [-1,1])this.box(.18,.22,25,'#ffda38',s*4.55,7.29,goalZ(30.2),true);
      for(let row=0;row<2;row++)for(let i=0;i<12;i++)this.box(.75,.014,.55,(row+i)%2?'#fffdf6':'#283052',-4.125+i*.75,7.225,goalZ(20+row*.55));
      for(let s of [-1,1]){
        this.box(.15,3,.15,'#f6dc67',s*3.3,8.7,goalZ(22));
        const flag=this.box(1.05,.65,.055,'#fffdf2',s*3.3+.51,9.73,goalZ(22),true);
        flag.castShadow=true;
      }
      this.box(6,.2,32,'#fff7ea',0,7.09,goalZ(55));
      for(let s of [-1,1])this.box(.15,.2,32,'#ffdc39',s*3,7.23,goalZ(55),true);
      const gold=mat('#ffd237',{metalness:.3,roughness:.35});
      this.goalRing=this.mesh(new T.TorusGeometry(1.5,.16,12,48),gold,0,9,goalZ(28));
      this.goalRing.castShadow=true;
      for(let i=0;i<5;i++){
        const step=COURSE.requiredBooks*(i+.5)/5;
        const z=goalZ(step*COURSE.stepDepth),y=step*COURSE.stepHeight;
        const c=document.createElement('canvas');c.width=192;c.height=96;const ctx=c.getContext('2d');ctx.font='bold 63px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#4564bc';ctx.lineWidth=11;ctx.strokeText('×'+(i+1),96,68);ctx.fillStyle='white';ctx.fillText('×'+(i+1),96,68);
        const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true}));s.position.set(2.3,y+.5,z);s.scale.set(1.5,.75,1);this.root.add(s);
      }
    }
    setupSchool() {
      if(this.schoolReady)return;
      const model=this.schoolEl.getObject3D('mesh');if(!model)return;
      const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      const scale=Math.min(7.8/size.x,8.5/size.z,8/size.y);
      this.schoolEl.object3D.scale.setScalar(scale);
      this.schoolEl.object3D.position.set(-center.x*scale,7.215-bounds.min.y*scale,-COURSE.climbStart-36-center.z*scale);
      model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      this.schoolEl.setAttribute('visible',true);this.schoolReady=true;
    }
    buildPickups() {
      for(let stage=0;stage<COURSE.levels;stage++)for(let gate=0;gate<COURSE.gatesPerLevel[stage];gate++)for(let i=0;i<COURSE.gatePickups[stage][gate].length;i++)for(let lane=0;lane<COURSE.lanes.length;lane++){
        const baseDistance=stage*COURSE.levelLength+COURSE.gatePickups[stage][gate][i];
        const g=new T.Group();
        this.mesh(roundBox(.60,.10,.75,.025),this.paperMaterial,0,0,0,g);
        this.box(.40,.008,.045,this.paperInk,0,.059,-.13,false,g);
        this.box(.29,.008,.035,this.paperInk,-.055,.059,.015,false,g);
        this.box(.35,.008,.035,this.paperInk,-.025,.059,.14,false,g);
        this.root.add(g);
        this.rows.push({baseDistance,distance:baseDistance,stage,gate,slot:i,lane,mesh:g,collected:false,missed:false});
      }
      this.scatterPickups();
    }
    buildAIGates() {
      this.aiGates=[];
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#7544ed';ctx.fillRect(0,0,512,160);
      ctx.fillStyle='white';ctx.font='bold 92px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('AI ×3',256,83);
      const label=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas)});
      const glow=new T.MeshBasicMaterial({color:'#b99aff',transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide});
      for(let stage=0;stage<COURSE.levels;stage++)COURSE.aiGateStops.forEach((stop,index)=>{
        const distance=stage*COURSE.levelLength+stop,x=(index%2?1:-1)*1.55;
        const root=new T.Group();root.position.set(x,0,-distance);this.root.add(root);
        for(const side of [-1,1])this.box(.1,2.65,.15,'#b99aff',side*1.15,1.32,0,true,root);
        this.mesh(new T.PlaneGeometry(2.4,.75),label,0,2.65,.09,root);
        this.mesh(new T.PlaneGeometry(2.25,2.3),glow,0,1.15,0,root);
        this.box(2.3,.025,.65,'#a779ff',0,.015,0,false,root);
        this.aiGates.push({stage,distance,x,root,passed:false});
      });
    }
    passAIGate(gate) {
      gate.passed=true;
      this.burst(new T.Vector3(gate.x,1.3,-gate.distance),'#d4b9ff',20);
      this.tween(.3,t=>gate.root.scale.setScalar(1+t*.12),()=>gate.root.visible=false);
    }
    scatterPickups() {
      const depths=new Map();
      this.rows.forEach(row=>{
        if(!depths.has(row.baseDistance))depths.set(row.baseDistance,(Math.random()-.5)*.5);
        row.distance=row.baseDistance+depths.get(row.baseDistance);
        row.mesh.position.set(COURSE.lanes[row.lane]+(Math.random()-.5)*.25,.32,-row.distance);
        row.mesh.rotation.y=(Math.random()-.5)*1.2;
        row.mesh.visible=true;row.collected=false;row.missed=false;
      });
    }
    buildShadow() {
      const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');const g=ctx.createRadialGradient(64,64,5,64,64,64);g.addColorStop(0,'rgba(25,36,78,.33)');g.addColorStop(1,'rgba(25,36,78,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
      this.blob=this.mesh(new T.PlaneGeometry(2,1.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}),0,.012,0);this.blob.rotation.x=-Math.PI/2;
    }
    setupModel() {
      if(this.modelReady)return;
      const model=this.modelEl.getObject3D('mesh');if(!model)return;
      this.modelReady=true;this.model=model;model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=false;if(o.material){o.material.roughness=.8;o.material.metalness=0;o.material.normalMap=null;o.material.roughnessMap=null;o.material.metalnessMap=null;if(o.material.map){o.material.map.generateMipmaps=false;o.material.map.minFilter=T.LinearFilter;o.material.map.magFilter=T.LinearFilter;o.material.map.anisotropy=4;o.material.map.needsUpdate=true;}o.material.needsUpdate=true;}}});
      this.mixer=new T.AnimationMixer(model);this.actions={};
      // Bind to the same spine bone as the tray already present in the supplied GLB.
      // Object3D.attach preserves the calibrated position and size in the bind pose.
      model.updateMatrixWorld(true);
      model.traverse(o=>{if(o.isBone&&/Spine$/.test(o.name))this.spine=o;});
      if(this.spine){this.spine.attach(this.stack);this.spine.attach(this.trayExtension);}
      const clips=model.animations||[];
      clips.forEach(clip=>this.actions[clip.name]=this.mixer.clipAction(clip));
      model.traverse(o=>{if(o.isBone&&/Hips$/.test(o.name)){this.hips=o;this.hipsOrigin=o.position.clone();}});
      this.animateCharacter('Walking',false);
      document.dispatchEvent(new CustomEvent('runner-ready'));
    }
    animateCharacter(name,moving=true) {
      const a=this.actions?.[name];if(!a)return;
      if(this.action!==a){if(this.action)this.action.fadeOut(.15);a.reset().fadeIn(.15).play();this.action=a;}
      a.paused=!moving;if(!moving){a.time=.12;this.mixer.update(0);}
    }
    makeBook(large=false,ghost=false) {
      const g=new T.Group();
      const cover=ghost?new T.MeshBasicMaterial({color:'#d9eaff',transparent:true,opacity:.28,depthWrite:false,wireframe:true}):this.bookCover;
      const paper=ghost?new T.MeshBasicMaterial({color:'#c7dfff',transparent:true,opacity:.1,depthWrite:false}):this.bookPaper;
      this.mesh(this.bookCoverGeo,cover,0,-.049,0,g);this.mesh(this.bookCoverGeo,cover,0,.049,0,g);
      this.mesh(this.bookPageGeo,paper,.015,0,.012,g);
      if(large)g.scale.set(1.8,COURSE.stepHeight/.14,COURSE.stepDepth/.53);
      return g;
    }
    setResources(books,papers,animate=false,aiPapers=0) {
      while(this.bookMeshes.length>books)this.stack.remove(this.bookMeshes.pop());
      this.stackCapacity=Math.max(this.stackCapacity||0,books);
      const spacing=Math.min(.116,3.8/Math.max(1,this.stackCapacity));
      while(this.bookMeshes.length<books){const b=this.makeBook();this.stack.add(b);this.bookMeshes.push(b);if(animate){b.scale.setScalar(.1);this.tween(.22,t=>{const s=.1+.9*t;b.scale.set(s,s*(b.userData.stackY||1),s);});}}
      this.bookMeshes.forEach((b,i)=>{b.position.set(0,spacing/2+i*spacing,0);b.userData.stackY=spacing/.16;b.scale.y=b.userData.stackY;});
      while(this.paperMeshes.length>papers)this.stack.remove(this.paperMeshes.pop());
      while(this.paperMeshes.length<papers){const p=new T.Group();this.mesh(this.paperGeo,this.paperMaterial,0,0,0,p);this.box(.42,.003,.025,this.paperInk,0,.02,.08,false,p);this.stack.add(p);this.paperMeshes.push(p);if(animate){p.scale.setScalar(.2);this.tween(.2,t=>p.scale.setScalar(.2+.8*t));}}
      const sheetSpacing=Math.min(.039,2.8/Math.max(1,papers+aiPapers));
      this.paperMeshes.forEach((p,i)=>{p.position.set(0,.04+books*spacing+i*sheetSpacing,0);p.scale.y=sheetSpacing/.039;});
      if((this.aiPaperMesh?.count||0)!==aiPapers){
        if(this.aiPaperMesh){this.stack.remove(this.aiPaperMesh);this.aiPaperMesh.dispose();this.aiPaperMesh=null;}
        if(aiPapers){this.aiPaperMesh=new T.InstancedMesh(this.paperGeo,this.paperMaterial,aiPapers);this.stack.add(this.aiPaperMesh);}
      }
      if(this.aiPaperMesh){const dummy=new T.Object3D();dummy.scale.y=sheetSpacing/.039;for(let i=0;i<aiPapers;i++){dummy.position.set(0,.04+books*spacing+(papers+i)*sheetSpacing,0);dummy.updateMatrix();this.aiPaperMesh.setMatrixAt(i,dummy.matrix);}this.aiPaperMesh.instanceMatrix.needsUpdate=true;this.aiPaperMesh.computeBoundingSphere();}
    }
    collect(row) {
      if(row.collected)return false;
      row.collected=true;
      this.burst(row.mesh.position.clone(), '#fff6ae',9);
      row.mesh.visible=false;
      return true;
    }
    burst(position,color,count=12) {
      const g=new T.Group(),material=new T.MeshBasicMaterial({color,transparent:true}),geo=new T.BoxGeometry(.07,.07,.07);this.root.add(g);
      const list=[];for(let i=0;i<count;i++){const p=this.mesh(geo,material,position.x,position.y,position.z,g);list.push({mesh:p,v:new T.Vector3((Math.random()-.5)*2,1+Math.random()*2,(Math.random()-.5)*2)});}
      this.particles.push({group:g,list,life:0,material,geo});
    }
    tween(duration,update,complete=()=>{},easing=true) {this.tweens.push({duration,time:0,update,complete,easing});}
    setMenu() {
      this.blob.visible=true;
      this.seated=false;this.studyLeaving=false;this.seatBlend=0;
      this.mode='menu';this.distance=0;this.x=0;this.targetX=0;this.player.position.set(0,0,0);this.player.rotation.set(0,0,0);this.camera.position.set(4.4,3.1,-5.5);this.camera.lookAt(0,1,0);this.blob.position.set(0,.012,0);this.animateCharacter('Walking',false);
    }
    reset() {
      this.tweens.length=0;this.stairs.clear();
      this.aiGates.forEach(g=>{g.passed=false;g.root.visible=true;g.root.scale.setScalar(1);});
      this.hazards.reset();
      this.ghostStairs.children.forEach(g=>g.traverse(o=>{if(o.isMesh)o.material.dispose();}));this.ghostStairs.clear();
      this.scatterPickups();this.checkpoints.forEach(g=>{g.visible=true;g.scale.setScalar(1);g.position.y=0;g.userData.materials.forEach(({material,opacity,transparent,depthWrite})=>{material.opacity=opacity;material.transparent=transparent;material.depthWrite=depthWrite;material.needsUpdate=true;});});
      this.stackCapacity=0;this.setResources(0,0);this.setMenu();
    }
    startCamera(complete) {
      this.mode='transition';const origin=this.camera.position.clone(),r=Math.hypot(origin.x,origin.z),start=Math.atan2(origin.x,origin.z);
      this.tween(1.65,t=>{
        const theta=start*(1-t),radius=r+(8.8-r)*t;
        this.camera.position.set(Math.sin(theta)*radius,3.1+(5.4-3.1)*t,Math.cos(theta)*radius);
        this.camera.lookAt(0,1,-7*t);
      },()=>{this.mode='follow';complete();});
    }
    stepCamera(dt) {
      const p=this.player.position;
      if(this.mode==='follow'){
        const target=new T.Vector3(p.x*.18,p.y+5.4,p.z+8.8);this.camera.position.lerp(target,1-Math.exp(-dt*9));this.camera.lookAt(p.x*.12,p.y+.9,p.z-7);
      }else if(this.mode==='study'){
        const z=this.studyOrigin.z;
        this.camera.position.lerp(new T.Vector3(1.5,4.5,z+6.5),1-Math.exp(-dt*4));this.camera.lookAt(0,.9,z-12);
      }else if(this.mode==='climb'){
        const target=new T.Vector3(6.7,p.y+4.6,p.z+7.4);this.camera.position.lerp(target,1-Math.exp(-dt*2.8));this.camera.lookAt(0,p.y+1.3,p.z-1.1);
      }
    }
    move(dt,distance,moving) {
      this.distance=distance;this.x+=(this.targetX-this.x)*(1-Math.exp(-dt*13));
      this.player.position.set(this.x,0,-distance);
      this.player.rotation.z=clamp((this.targetX-this.x)*-.08,-.14,.14);
      if(moving)this.animateCharacter('Running',true);else this.animateCharacter('Walking',false);
      this.blob.position.set(this.x,.014,-distance);
    }
    beginClimb() {this.mode='climb';this.targetX=0;this.player.rotation.z=0;this.animateCharacter('Walking',false);}
    addStep(index,complete) {
      const p=this.player.position,from=p.clone(),to=new T.Vector3(0,(index+1)*COURSE.stepHeight,-COURSE.climbStart-(index+1)*COURSE.stepDepth);
      const book=this.makeBook(true),size=book.scale.clone();book.position.set(0,to.y-COURSE.stepHeight/2,to.z);this.stairs.add(book);book.scale.multiplyScalar(.12);
      this.tween(.18,t=>book.scale.copy(size).multiplyScalar(.12+.88*t));
      this.animateCharacter('Climb_Stairs',true);
      this.tween(.22,t=>{p.lerpVectors(from,to,t);p.y+=Math.sin(t*Math.PI)*.16;this.blob.position.set(p.x,p.y+.01,p.z);},()=>{this.animateCharacter('Walking',false);complete();});
    }
    finish(success,used,complete) {
      if(!success){this.collapseStairs(complete);return;}
      this.mode='result';this.animateCharacter(success?'Walking':'Head_Hold_in_Pain',success);
      const start=this.camera.position.clone(),p=this.player.position.clone();
      const target=success?new T.Vector3(6.4,12.5,-COURSE.climbStart-9.5):new T.Vector3(14,13,-COURSE.climbStart+24);
      this.tween(2.5,t=>{this.camera.position.lerpVectors(start,target,t);this.camera.lookAt(0,success?7.6:3.5,-COURSE.climbStart-(success?28:9));},complete);
      if(success){const end=new T.Vector3(0,7.2,-COURSE.climbStart-26);this.tween(3.5,t=>{this.player.position.lerpVectors(p,end,t);this.blob.position.set(0,7.23,this.player.position.z);});for(let i=0;i<6;i++)this.tween(.3+i*.2,()=>{},()=>this.burst(new T.Vector3((Math.random()-.5)*5,10,-COURSE.climbStart-22),'#ffe34f',22));}
    }
    collapseStairs(complete) {
      this.mode='falling';this.animateCharacter('Head_Hold_in_Pain',true);this.blob.visible=false;
      const from=this.player.position.clone(),cameraFrom=this.camera.position.clone();
      const cameraTo=new T.Vector3(5,from.y+4,from.z+8);
      const steps=[...this.stairs.children];
      steps.forEach((book,index)=>{
        const origin=book.position.clone(),scale=book.scale.clone();let shattered=false;
        const delay=(steps.length-1-index)*.006;
        this.tween(2.6,t=>{
          const seconds=Math.max(0,t*2.6-delay);
          if(!shattered&&seconds>.05){shattered=true;this.burst(origin,'#74df32',8);this.burst(origin,'#fff5d9',5);}
          book.position.set(origin.x+Math.sin(index*2.4)*seconds*1.8,origin.y-5*seconds*seconds,origin.z+Math.cos(index)*seconds);
          book.rotation.x=seconds*(index%2?2:-2);book.rotation.z=seconds*1.6;
          book.scale.copy(scale).multiplyScalar(Math.max(0,1-seconds*.75));
        },()=>this.stairs.remove(book),false);
      });
      this.tween(2.8,t=>{
        const seconds=Math.max(0,t*2.8-.3);
        this.player.position.set(from.x+seconds*.3,from.y-4.8*seconds*seconds,from.z-Math.min(2.4,seconds*2));
        this.player.rotation.z=Math.min(.7,seconds*.4);
        this.camera.position.lerpVectors(cameraFrom,cameraTo,Math.min(1,t*3));
        this.camera.lookAt(this.player.position.x,this.player.position.y+1,this.player.position.z);
      },complete,false);
    }
    update(dt) {
      this.time+=dt;
      if(this.mixer){this.mixer.update(dt);if(this.hips){this.hips.position.x=this.hipsOrigin.x;this.hips.position.z=this.hipsOrigin.z;}}
      if(this.seated&&this.studyPose)this.studyPose.forEach(p=>p.bone.quaternion.copy(p.from).slerp(p.to,this.seatBlend));
      if(this.seated)this.blob.position.set(this.player.position.x,.012,this.player.position.z);
      for(let i=this.tweens.length-1;i>=0;i--){const t=this.tweens[i];t.time+=dt;const v=Math.min(1,t.time/t.duration);t.update(t.easing?ease(v):v);if(v>=1){this.tweens.splice(i,1);t.complete();}}
      this.stepCamera(dt);
      this.hazards.update(dt,this.time,window.game);
      if(this.hazards.impactTime>0)this.camera.position.x+=Math.sin(this.time*65)*.07*this.hazards.impactTime/.35;
      if(this.mode==='menu'){this.player.position.y=Math.sin(this.time*2)*.025;this.camera.lookAt(0,1.0,0);}
      this.clouds.forEach((g,i)=>g.position.x=g.userData.origin+Math.sin(this.time*.04+i)*2.2);
      this.rows.forEach(r=>{if(!r.collected&&Math.abs(r.distance-this.distance)<55)r.mesh.position.y=.31+Math.sin(this.time*2.5+r.distance)*.06;});
      this.rows.forEach(r=>{if(r.missed&&this.distance-r.distance>10)r.mesh.visible=false;});
      this.sky.position.z=this.player.position.z;
      this.checkpoints.forEach((g,i)=>{const arrow=g.userData.arrow;if(arrow){arrow.position.y=2.45+Math.sin(this.time*3+i)*.18;arrow.quaternion.copy(this.camera.getWorldQuaternion(new T.Quaternion()));}});
      this.goalRing.rotation.y=Math.sin(this.time)*.1;
      for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.life+=dt;p.material.opacity=Math.max(0,1-p.life/.8);p.list.forEach(o=>{o.mesh.position.addScaledVector(o.v,dt);o.v.y-=dt*4;o.mesh.rotation.x+=dt*3;});if(p.life>.8){this.root.remove(p.group);p.material.dispose();p.geo.dispose();this.particles.splice(i,1);}}
      const sun=document.querySelector('#sun'),light=sun.getObject3D('light');if(light){sun.object3D.position.set(this.player.position.x-8,this.player.position.y+18,this.player.position.z+10);light.target.position.copy(this.player.position);light.target.updateMatrixWorld();}
    }
  }
  AFRAME.registerComponent('game-world',{
    init(){const boot=()=>{this.world=new RunnerWorld(this.el);window.runnerWorld=this.world;document.dispatchEvent(new CustomEvent('world-ready'));};if(this.el.hasLoaded)boot();else this.el.addEventListener('loaded',boot,{once:true});},
    tick(time,delta){if(!this.world)return;const dt=Math.min((delta||0)/1000,.05);if(window.game)window.game.update(dt);if(window.game?.state!=='paused')this.world.update(dt);}
  });
})();
