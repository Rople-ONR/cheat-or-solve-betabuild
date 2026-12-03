/* AI-dependent scanning lasers, rendered with A-Frame's THREE instance. */
(() => {
  'use strict';
  const T=AFRAME.THREE,COURSE=window.Course;
  const SCAN_RANGE={x:.75,z:.85};
  const metal=color=>new T.MeshStandardMaterial({color,roughness:.45,metalness:.3});
  class HazardField {
    constructor(world){
      this.world=world;this.root=new T.Group();world.root.add(this.root);
      this.items=[];this.debris=[];this.impactTime=0;this.aiUses=0;
      this.fragmentGeometry=new T.BoxGeometry(.095,.035,.13);
      this.dark=metal('#30335c');this.shell=metal('#b8b4ed');
      this.lit=new T.MeshBasicMaterial({color:'#a787ff'});
      this.core=new T.MeshBasicMaterial({color:'#ff699e',transparent:true,opacity:.95,depthWrite:false});
      this.glow=new T.MeshBasicMaterial({color:'#bd5dff',transparent:true,opacity:.15,depthWrite:false});
      const stops=COURSE.gateStops.flatMap((level,stage)=>level.map(stop=>stage*COURSE.levelLength+stop));
      for(let section=1;section<=stops.length;section++){
        const start=stops[section-1]+COURSE.gateClearance,end=stops[section]??COURSE.climbStart;
        for(let order=0;order<section;order++)this.addScanner(section,start,end,order);
      }
      this.reset();
    }
    mesh(geometry,material,parent=this.root){const mesh=new T.Mesh(geometry,material);parent.add(mesh);return mesh;}
    box(w,h,d,material,x,y,z,parent){return this.world.box(w,h,d,material,x,y,z,true,parent);}
    addScanner(section,start,end,order){
      const distance=start+(end-start)*(order+1)/(section+1);
      const root=new T.Group();root.position.z=-distance;root.visible=false;this.root.add(root);
      for(const side of [-1,1]){
        this.box(.28,.16,.68,this.dark,side*3.23,.05,0,root);
        this.box(.095,2.95,.12,this.shell,side*3.23,1.55,0,root);
        this.box(.13,.16,.18,this.lit,side*3.23,2.8,.02,root);
      }
      this.box(6.5,.13,.2,this.dark,0,3.05,0,root);
      this.box(6.1,.025,.025,this.lit,0,2.97,.115,root);
      const projector=new T.Group();root.add(projector);
      this.box(.4,.24,.34,this.shell,0,2.88,0,projector);
      const lens=this.mesh(new T.SphereGeometry(.11,10,8),this.core,projector);lens.position.y=2.73;
      const beam=this.mesh(new T.CylinderGeometry(.045,.045,2.68,8),this.core,projector);beam.position.y=1.38;
      const glow=this.mesh(new T.CylinderGeometry(.3,.3,2.68,10),this.glow,projector);glow.position.y=1.38;
      this.box(.4,.025,SCAN_RANGE.z*2,this.core,0,.03,0,projector);
      const footprint=this.mesh(new T.PlaneGeometry(SCAN_RANGE.x*2,SCAN_RANGE.z*2),this.glow,projector);footprint.rotation.x=-Math.PI/2;footprint.position.y=.014;
      this.items.push({type:'scan',section,start,end,order,distance,root,projector,phase:section*1.37+order*2.1,damage:3,hit:false,unlocked:false,wake:0,scanX:0});
    }
    activateFrom(section,uses){
      this.aiUses=uses;
      for(const item of this.items)if(item.section>=section&&item.order<uses)item.unlocked=true;
    }
    reset(){
      this.aiUses=0;this.impactTime=0;this.root.visible=false;
      this.items.forEach(item=>{item.hit=false;item.unlocked=false;item.wake=0;item.root.visible=false;item.root.scale.setScalar(1);});
      this.debris.forEach(part=>this.removeDebris(part));this.debris=[];
      this.world.modelEl.object3D.visible=true;
    }
    isLive(item){return this.root.visible&&this.aiUses>0&&this.items.includes(item)&&item.unlocked&&item.root.visible&&item.wake>=1;}
    touches(item,player){return this.isLive(item)&&Math.abs(player.x-item.scanX)<SCAN_RANGE.x&&Math.abs(player.z+item.distance)<SCAN_RANGE.z&&player.y<2.8&&player.y+1.95>.04;}
    fragment(position,velocity,color,kind,life){
      const material=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}),mesh=this.mesh(this.fragmentGeometry,material);
      mesh.position.copy(position);const size=.65+Math.random()*.85;mesh.scale.setScalar(size);
      this.debris.push({mesh,materials:[material],velocity,age:0,life,kind,size});
    }
    removeDebris(part){this.root.remove(part.mesh);part.materials.forEach(material=>material.dispose());}
    spill(amount){
      this.impactTime=.35;
      for(let book=0;book<amount;book++)for(let piece=0;piece<9;piece++){
        const origin=this.world.player.position.clone().add(new T.Vector3((Math.random()-.5)*.35,1.25+book*.13,.4));
        this.fragment(origin,new T.Vector3((Math.random()-.5)*6,1.7+Math.random()*2,1+Math.random()*2),piece%3===0?'#fff7dc':'#52d928','book',.85);
      }
    }
    evaporate(amount){
      if(!amount)return;
      const origin=this.world.player.position.clone().add(new T.Vector3(0,1.15,.4));
      for(let i=0;i<Math.min(30,amount*2);i++){
        const point=origin.clone().add(new T.Vector3((Math.random()-.5)*.4,Math.random()*.45,(Math.random()-.5)*.25));
        this.fragment(point,new T.Vector3((Math.random()-.5)*1.5,1.4+Math.random()*1.3,(Math.random()-.5)*1.3),i%2?'#c49aff':'#fffaff','vapor',.65);
      }
    }
    update(dt,time,game){
      const fieldVisible=this.aiUses>0&&game&&!['loading','menu','climbing','ending','result'].includes(game.state);
      this.root.visible=Boolean(fieldVisible||this.debris.length);
      for(const item of this.items){
        const show=fieldVisible&&item.unlocked&&game.distance>=item.start&&game.distance<item.end;
        item.root.visible=Boolean(show);if(!show)continue;
        item.wake=Math.min(1,item.wake+dt/.5);item.root.scale.y=.15+.85*item.wake;
        const speed=.85+Math.min(this.aiUses-1,3)*.2;
        item.scanX=2.6*Math.sin(time*speed+item.phase);item.projector.position.x=item.scanX;
        if(['running','finalrun'].includes(game.state)&&!game.gatePassing&&!item.hit&&this.touches(item,this.world.player.position))game.hitObstacle(item);
      }
      for(let i=this.debris.length-1;i>=0;i--){
        const part=this.debris[i];part.age+=dt;const t=Math.min(1,part.age/part.life);
        part.velocity.y+=dt*(part.kind==='vapor'?.6:-7.5);part.mesh.position.addScaledVector(part.velocity,dt);
        part.mesh.rotation.x+=dt*5;part.mesh.rotation.z+=dt*3;
        part.materials[0].opacity=1-t;part.mesh.scale.setScalar(part.size*(1-.8*t));
        if(t>=1){this.removeDebris(part);this.debris.splice(i,1);}
      }
      this.impactTime=Math.max(0,this.impactTime-dt);
      if(game){const blinking=game.clock<game.invulnerableUntil&&['running','finalrun'].includes(game.state);this.world.modelEl.object3D.visible=!blinking||Math.floor(game.clock*12)%2===0;}
    }
  }
  window.HazardField=HazardField;
})();
