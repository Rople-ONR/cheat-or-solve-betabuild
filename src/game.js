(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const QUIZ=window.Quiz;
  const COURSE=window.Course;

  class Game {
    constructor(){
      this.state='loading';this.stage=0;this.questionIndex=0;this.books=0;this.papers=0;this.distance=0;
      this.solved=Array(QUIZ.totalQuestions).fill(null);this.levelBooks=[0,0,0];this.questionSets=QUIZ.createRun();
      this.used=0;this.clock=0;this.jobs=[];this.gatePassing=false;this.climbBusy=false;this.lastStep=0;this.sound=true;this.keys={};this.drag=null;
      this.invulnerableUntil=0;this.booksLost=0;
      this.aiUses=0;this.aiPapers=0;this.pendingAI=false;this.gateRewards=Array(QUIZ.totalQuestions).fill(null);
      this.motionReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.music=$('background-music');this.music.volume=.3;this.musicStarted=false;
      try{this.sound=localStorage.getItem('cheat-or-solve-sound')!=='off';}catch{}
      this.updateSoundButton();this.bindEvents();
      document.addEventListener('world-ready',()=>this.connect());
      document.addEventListener('runner-ready',()=>this.ready());
      document.addEventListener('runner-error',()=>this.loadError());
      const asset=$('runner-asset');asset.addEventListener('progress',e=>{if(e.detail?.total)$('loading-fill').style.width=(20+e.detail.loaded/e.detail.total*65)+'%';});
      this.loadTimeout=setTimeout(()=>{if(this.state==='loading')this.loadError();},45000);
      $('loading-fill').style.width='25%';
      if(window.runnerWorld)this.connect();
    }
    connect(){this.world=window.runnerWorld;$('loading-fill').style.width='85%';if(this.world.modelReady)this.ready();}
    get currentQuestion(){return this.questionSets[this.stage]?.[this.questionIndex];}
    ready(){
      if(!this.world||!this.world.modelReady||this.state!=='loading')return;
      clearTimeout(this.loadTimeout);$('loading-fill').style.width='100%';
      this.state='menu';$('menu').hidden=false;
      $('loading').animate([{opacity:1},{opacity:0}],{duration:this.motionReduced?0:350,fill:'forwards'}).finished.then(()=>$('loading').hidden=true);
      this.announce('게임 준비 완료');
    }
    loadError(){if(this.state!=='loading')return;$('loading-label').textContent='게임을 불러오지 못했습니다';$('reload-button').hidden=false;}
    bindEvents(){
      $('reload-button').addEventListener('click',()=>location.reload());
      $('start-button').addEventListener('click',()=>this.start());
      $('pause-button').addEventListener('click',()=>this.pause());
      $('resume-button').addEventListener('click',()=>this.resume());
      $('restart-button').addEventListener('click',()=>this.start());
      $('home-button').addEventListener('click',()=>this.home());
      $('play-again-button').addEventListener('click',()=>this.start());
      $('result-home-button').addEventListener('click',()=>this.home());
      $('ai-button').addEventListener('click',()=>this.answer(null,true));
      $('sound-button').addEventListener('click',()=>{this.sound=!this.sound;this.updateSoundButton();if(this.sound){this.unlockAudio();this.tone(660,.1);}this.syncMusic();try{localStorage.setItem('cheat-or-solve-sound',this.sound?'on':'off');}catch{}});
      window.addEventListener('pointerup',()=>{this.drag=null;});
      window.addEventListener('pointercancel',()=>{this.drag=null;});
      $('game').addEventListener('pointerdown',e=>{
        if(e.target.closest('button')||!['running','finalrun'].includes(this.state))return;
        if(e.pointerType==='mouse')this.world.targetX=this.screenToLane(e.clientX);
        this.drag={x:e.clientX,target:this.world.targetX};
      });
      window.addEventListener('pointermove',e=>{if(!this.drag||!['running','finalrun'].includes(this.state))return;const sensitivity=6/Math.min(window.innerWidth,620);this.world.targetX=Math.max(-2.13,Math.min(2.13,this.drag.target+(e.clientX-this.drag.x)*sensitivity));});
      window.addEventListener('keydown',e=>{
        if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key)&&!e.target.closest('button'))e.preventDefault();
        this.keys[e.key.toLowerCase()]=true;
        if(e.key==='Escape'){if(this.state==='paused')this.resume();else this.pause();}
        if(this.state==='question'&&['1','2','3'].includes(e.key))this.answer(this.currentQuestion.options[Number(e.key)-1]);
        this.trapFocus(e);
      });
      window.addEventListener('keyup',e=>{delete this.keys[e.key.toLowerCase()];});
      window.addEventListener('blur',()=>{this.keys={};this.drag=null;if(['running','finalrun','question','climbing'].includes(this.state))this.pause();});
      document.addEventListener('visibilitychange',()=>{if(document.hidden&&['running','finalrun','question','climbing','resolving','ready'].includes(this.state))this.pause();this.syncMusic();});
      $('answer-options').addEventListener('click',e=>{const b=e.target.closest('[data-answer]');if(b)this.answer(Number(b.dataset.answer));});
    }
    screenToLane(x){return Math.max(-2.13,Math.min(2.13,(x/innerWidth-.5)*6));}
    reset(){
      this.music.pause();this.music.currentTime=0;
      this.invulnerableUntil=0;this.booksLost=0;
      this.aiUses=0;this.aiPapers=0;this.pendingAI=false;this.gateRewards=Array(QUIZ.totalQuestions).fill(null);
      $('damage-feedback').classList.remove('show');$('damage-vignette').classList.remove('show');
      this.jobs=[];this.clock=0;this.stage=0;this.questionIndex=0;this.books=0;this.papers=0;this.distance=0;this.used=0;
      this.solved=Array(QUIZ.totalQuestions).fill(null);this.levelBooks=[0,0,0];this.questionSets=QUIZ.createRun();
      this.climbBusy=false;this.gatePassing=false;this.keys={};this.drag=null;this.world.reset();this.world.ghostStairs.visible=true;
      for(const id of ['menu','hud','modal-layer','pause-panel','question-panel','climb-controls','result','banner'])$(id).hidden=true;
      $('run-progress').hidden=false;$('stage-progress').hidden=false;
      this.updateHUD();
    }
    start(){
      if(!this.world?.modelReady)return;
      this.unlockAudio();this.reset();this.state='transition';this.syncMusic();this.tone(523,.12);$('hud').hidden=false;this.pop($('hud'));
      this.world.startCamera(()=>{
        this.state='ready';this.showBanner('READY?',.85);
        this.after(.9,()=>{this.showBanner('GO!',.6);this.tone(784,.15);});
        this.after(1.5,()=>{this.state='running';this.world.animateCharacter('Running',true);});
      });
    }
    home(){this.reset();this.state='menu';this.syncMusic();$('menu').hidden=false;this.pop($('menu'));$('start-button').focus({preventScroll:true});}
    after(seconds,fn){this.jobs.push({at:this.clock+seconds,fn});}
    showBanner(text,duration=1.15){const id=(this.bannerId||0)+1;this.bannerId=id;$('banner').textContent=text;$('banner').hidden=false;this.pop($('banner'));this.after(duration,()=>{if(this.bannerId===id)$('banner').hidden=true;});this.announce(text);}
    pop(el){if(this.motionReduced)return;el.animate([{opacity:0,scale:'.82'},{opacity:1,scale:'1.04',offset:.75},{opacity:1,scale:'1'}],{duration:360,easing:'cubic-bezier(.2,.75,.3,1)'});}
    updateHUD(){
      $('book-count').textContent=this.books;$('book-counter').setAttribute('aria-label',`보유한 책 ${this.books}권`);
      $('book-meter').setAttribute('aria-valuenow',this.books);
      $('book-meter').setAttribute('aria-valuemax',Math.max(COURSE.requiredBooks,this.books+this.used));
      const cells=$('book-meter').children;
      for(let i=0;i<3;i++){
        const before=this.levelBooks.slice(0,i).reduce((sum,count)=>sum+count,0);
        const booksLeft=Math.max(0,Math.min(this.levelBooks[i],this.books-before));
        cells[i].style.setProperty('--fill',Math.min(100,booksLeft/(COURSE.requiredBooks/COURSE.levels)*100)+'%');cells[i].classList.remove('missing');
      }
      document.querySelectorAll('.stage-dot').forEach((el,i)=>{
        const offset=COURSE.checkpointIndex(i,0),results=this.solved.slice(offset,offset+QUIZ.questionsPerLevel[i]);
        el.className='stage-dot';if(i===this.stage)el.classList.add('current');
        if(results.every(result=>result!==null))el.classList.add(results.every(Boolean)?'done':'cheated');
      });
      $('stage-progress').setAttribute('aria-label',`${Math.min(this.stage+1,3)}구간 / 총 3구간`);
      $('height-value').textContent=(this.used*COURSE.stepHeight).toFixed(1);
      $('run-progress-fill').style.width=Math.min(100,this.distance/COURSE.climbStart*100)+'%';
    }
    changeBooks(amount){
      this.books=Math.max(0,this.books+amount);this.world.setResources(this.books,this.papers,true,this.aiPapers);this.updateHUD();
      if(!this.motionReduced)$('book-icon').animate([{transform:'scale(1)'},{transform:amount>0?'scale(1.5) rotate(-12deg)':'scale(.66) rotate(9deg)',offset:.35},{transform:'scale(1.13)',offset:.7},{transform:'scale(1)'}],{duration:450,easing:'ease-out'});
      this.pop($('book-count'));
    }
    pickup(row){
      if(!this.world.collect(row))return;
      this.papers++;this.world.setResources(this.books,this.papers,true,this.aiPapers);this.updateHUD();
      this.tone(700+Math.min(this.papers,24)*25,.045,.045);
      $('pickup-feedback').textContent='+1';$('pickup-feedback').style.color='#fffdf0';$('pickup-feedback').classList.remove('show');void $('pickup-feedback').offsetWidth;$('pickup-feedback').classList.add('show');
    }
    multiplyPapers(gate){
      if(this.state!=='running'||gate.passed)return;
      this.aiPapers+=2*(this.papers+this.aiPapers);
      this.world.passAIGate(gate);this.world.setResources(this.books,this.papers,true,this.aiPapers);
      this.world.burst(this.world.player.position.clone().add(new AFRAME.THREE.Vector3(0,1.8,.4)),'#ffffff',24);
      this.tone(880,.14);this.announce('AI 게이트 통과. 흰 답지가 늘어났습니다.');
    }
    hitObstacle(obstacle){
      if(!['running','finalrun'].includes(this.state)||this.gatePassing||!this.world.hazards.isLive(obstacle)||obstacle.hit||this.clock<this.invulnerableUntil)return false;
      obstacle.hit=true;this.invulnerableUntil=this.clock+1.25;
      const lost=Math.min(this.books,obstacle.damage);this.booksLost+=lost;
      if(lost>0){
        let remaining=lost;
        for(let i=this.levelBooks.length-1;i>=0&&remaining>0;i--){const taken=Math.min(this.levelBooks[i],remaining);this.levelBooks[i]-=taken;remaining-=taken;}
        this.changeBooks(-lost);this.world.hazards.spill(lost);
        $('damage-feedback').textContent=`-${lost}`;$('damage-feedback').classList.remove('show');void $('damage-feedback').offsetWidth;$('damage-feedback').classList.add('show');
        this.announce(`스캔 레이저에 닿아 책 ${lost}권을 잃었습니다.`);
      }else{this.world.hazards.impactTime=.35;this.announce('장애물 충돌');}
      $('damage-vignette').classList.remove('show');void $('damage-vignette').offsetWidth;$('damage-vignette').classList.add('show');
      this.tone(135,.18,.1);return true;
    }
    openQuestion(){
      this.state='question';this.world.animateCharacter('Walking',false);this.world.player.rotation.z=0;
      this.world.beginStudy(this.stage,this.questionIndex);
      const q=this.currentQuestion;$('question-panel').style.setProperty('--level',q.color);
      $('question-progress').textContent=`${this.questionIndex+1} / ${QUIZ.questionsPerLevel[this.stage]}`;
      $('question-progress').setAttribute('aria-label',`${this.stage+1}레벨 ${this.questionIndex+1}번째 게이트 / 총 ${QUIZ.questionsPerLevel[this.stage]}게이트`);
      $('question-frame').src='assets/image/'+q.frame;$('correct-badge').src='assets/image/'+q.badge;$('correct-badge').hidden=true;
      $('equation').innerHTML=q.displayExpression+' = <span>?</span>';$('answer-status').textContent='';
      $('answer-options').replaceChildren(...q.options.map(value=>{const b=document.createElement('button');b.className='answer-button';if(String(value).length>3)b.classList.add('long-answer');b.textContent=value;b.dataset.answer=value;b.setAttribute('aria-label',`${value} 선택`);return b;}));
      $('ai-action').hidden=false;$('ai-button').disabled=false;$('ai-button').innerHTML='<span class="ai-sparkle" aria-hidden="true">✦</span>AI로 넘기기';
      $('ai-caption').textContent=this.stage===0?'1초 만에 해결':'다음 게이트로';
      $('modal-layer').hidden=false;$('question-panel').hidden=false;$('pause-panel').hidden=true;
      this.pop($('question-panel'));
      $('banner').hidden=true;this.tone(523,.13);$('answer-options').firstChild.focus({preventScroll:true});this.announce(`${this.stage+1}레벨 ${this.questionIndex+1}번째 문제. ${q.spokenExpression}.`);
    }
    answer(value,ai=false){
      if(this.state!=='question')return;const q=this.currentQuestion;
      if(!ai&&value!==q.answer){
        const b=[...$('answer-options').children].find(el=>Number(el.dataset.answer)===value);
        if(b){b.classList.remove('wrong');void b.offsetWidth;b.classList.add('wrong');}
        $('answer-status').textContent='다시 생각해 보세요';this.tone(185,.14);this.announce('다시 생각해 보세요');return;
      }
      this.state='resolving';this.solved[COURSE.checkpointIndex(this.stage,this.questionIndex)]=!ai;
      [...$('answer-options').children].forEach(b=>{b.disabled=true;b.classList.toggle('selected',Number(b.dataset.answer)===q.answer);b.classList.toggle('dimmed',Number(b.dataset.answer)!==q.answer);});
      $('ai-button').disabled=true;
      if(ai){
        const papers=this.papers+this.aiPapers;this.papers=0;this.aiPapers=0;this.world.setResources(this.books,0);this.world.hazards.evaporate(papers);
        this.gateRewards[COURSE.checkpointIndex(this.stage,this.questionIndex)]=0;this.aiUses++;this.pendingAI=true;
        $('ai-button').textContent='AI가 해결하는 중';this.after(.65,()=>{$('equation').innerHTML=q.displayExpression+' = <span>'+q.answer+'</span>';$('answer-status').textContent='';$('ai-action').hidden=true;this.tone(440,.12);});
      }else{
        $('equation').innerHTML=q.displayExpression+' = <span>'+q.answer+'</span>';$('answer-status').textContent='정답!';$('correct-badge').hidden=false;$('ai-action').hidden=true;
        const reward=this.papers;this.gateRewards[COURSE.checkpointIndex(this.stage,this.questionIndex)]=reward;this.papers=0;this.levelBooks[this.stage]+=reward;this.changeBooks(reward);this.world.burst(this.world.player.position.clone().add(new AFRAME.THREE.Vector3(0,1.5,.3)),'#95f552',24);
        this.tone(659,.13);this.after(.13,()=>this.tone(784,.13));this.after(.26,()=>this.tone(1047,.2));this.announce(`정답. 책 ${reward}권 획득`);
      }
      this.after(ai?1.1:1.45,()=>{
        this.papers=0;this.world.setResources(this.books,0,false,this.aiPapers);
        $('modal-layer').hidden=true;$('question-panel').hidden=true;
        this.world.leaveStudy(this.stage,this.questionIndex,()=>{this.gatePassing=true;this.state='running';this.world.targetX=0;});
        $('pause-button').focus({preventScroll:true});
      });
    }
    completeGate(){
      const passed=COURSE.checkpointIndex(this.stage,this.questionIndex);
      this.world.checkpoints[COURSE.checkpointIndex(this.stage,this.questionIndex)].visible=false;
      this.gatePassing=false;this.questionIndex++;
      if(this.questionIndex===QUIZ.questionsPerLevel[this.stage]){
        this.stage++;this.questionIndex=0;
        if(this.stage<COURSE.levels)this.showBanner('LEVEL '+(this.stage+1),1.2);
        else{this.state='finalrun';this.showBanner('최종 도전',1.2);}
      }
      if(this.pendingAI){this.world.hazards.activateFrom(passed+1,this.aiUses);this.pendingAI=false;}
      this.updateHUD();
    }
    pause(){
      if(!['running','finalrun','question','climbing','ready','resolving'].includes(this.state))return;
      this.previousState=this.state;this.previousFocus=document.activeElement;this.state='paused';this.syncMusic();this.keys={};
      $('question-panel').hidden=true;$('modal-layer').hidden=false;$('pause-panel').hidden=false;$('resume-button').focus({preventScroll:true});
    }
    resume(){
      if(this.state!=='paused')return;this.unlockAudio();this.state=this.previousState;this.syncMusic();$('pause-panel').hidden=true;
      if(['question','resolving'].includes(this.state)&&!this.world.studyLeaving){$('question-panel').hidden=false;this.pop($('question-panel'));}
      else $('modal-layer').hidden=true;
      this.previousFocus?.focus({preventScroll:true});
    }
    startClimbing(){
      this.world.hazards.evaporate(this.aiPapers);this.aiPapers=0;this.world.setResources(this.books,0);
      this.state='climbing';this.distance=COURSE.climbStart;this.world.player.position.set(0,0,-COURSE.climbStart);this.world.x=0;this.world.beginClimb();
      this.climbBusy=false;this.lastStep=this.clock-.24;
      $('climb-controls').hidden=false;$('run-progress').hidden=true;this.pop($('climb-controls'));
      $('pause-button').focus({preventScroll:true});
      this.announce('최종 도전. 보유한 책으로 자동으로 계단을 쌓습니다.');
      if(this.books===0)this.after(1.5,()=>this.finish());
    }
    climb(){
      if(this.state!=='climbing'||this.climbBusy||this.books<=0||this.used>=COURSE.requiredBooks)return;
      this.climbBusy=true;this.lastStep=this.clock;this.changeBooks(-1);const index=this.used;this.used++;this.updateHUD();this.tone(400+this.used*17,.055,.06);
      this.world.addStep(index,()=>{this.climbBusy=false;if(this.books===0||this.used>=COURSE.requiredBooks){this.after(.5,()=>this.finish());}});
    }
    finish(){
      if(this.state!=='climbing')return;this.state='ending';$('climb-controls').hidden=true;$('pause-button').disabled=true;
      const success=this.used>=COURSE.requiredBooks;
      if(!success)[...$('book-meter').children].forEach((cell,i)=>{const offset=COURSE.checkpointIndex(i,0);if(this.solved.slice(offset,offset+QUIZ.questionsPerLevel[i]).includes(false))cell.classList.add('missing');});
      this.world.finish(success,this.used,()=>{
        this.state='result';$('hud').hidden=true;$('pause-button').disabled=false;$('result').hidden=false;
        $('result').classList.toggle('game-over',!success);$('result-title').textContent=success?'최종 높이':'GAME OVER';$('result-mark').textContent=success?'⚑':'×';
        $('result-height').textContent=(this.used*COURSE.stepHeight).toFixed(1);$('solved-count').textContent=this.solved.filter(Boolean).length+' / '+QUIZ.totalQuestions;$('used-count').textContent=this.used+'권';
        $('result-mark').style.color=success?'#ffe13f':'#ff718a';
        $('play-again-button').focus({preventScroll:true});this.announce(`최종 높이 ${(this.used*COURSE.stepHeight).toFixed(1)}미터. 직접 해결 ${this.solved.filter(Boolean).length}개. 사용한 책 ${this.used}권.`);
        if(success){this.tone(784,.2);this.after(.2,()=>this.tone(1047,.35));}
      });
    }
    update(dt){
      if(this.state==='paused'||this.state==='loading')return;this.clock+=dt;
      for(let i=this.jobs.length-1;i>=0;i--){if(this.jobs[i].at<=this.clock){const job=this.jobs.splice(i,1)[0];job.fn();}}
      if(['running','finalrun'].includes(this.state)){
        if(this.keys.arrowleft||this.keys.a)this.world.targetX=Math.max(-2.13,this.world.targetX-dt*4.7);
        if(this.keys.arrowright||this.keys.d)this.world.targetX=Math.min(2.13,this.world.targetX+dt*4.7);
        this.distance+=dt*COURSE.speed;
        if(this.state==='running'&&!this.gatePassing)for(const gate of this.world.aiGates){
          if(gate.stage===this.stage&&!gate.passed&&Math.abs(this.distance-gate.distance)<.7&&Math.abs(this.world.x-gate.x)<1.4)this.multiplyPapers(gate);
        }
        if(this.state==='running'){
          const stop=COURSE.gateStops[this.stage][this.questionIndex]+this.stage*COURSE.levelLength;
          if(this.gatePassing){
            if(this.distance>=stop+COURSE.gateClearance)this.completeGate();
          }else{
            this.world.rows.forEach(r=>{if(r.stage===this.stage&&r.gate===this.questionIndex&&!r.collected&&this.distance>r.distance+1.1)r.missed=true;});
            const next=this.world.rows.find(r=>r.stage===this.stage&&r.gate===this.questionIndex&&!r.collected&&!r.missed&&Math.abs(this.distance-r.distance)<=1.1&&Math.abs(this.world.x-r.mesh.position.x)<.72);
            if(next)this.pickup(next);
            if(this.distance>=stop){
              this.distance=stop;
              this.openQuestion();
            }
          }
        }else if(this.distance>=COURSE.climbStart)this.startClimbing();
        if(['running','finalrun'].includes(this.state))this.world.move(dt,this.distance,true);else if(this.state==='question')this.world.move(dt,this.distance,false);
        this.updateHUD();
      }
      if(this.state==='climbing'&&!this.climbBusy&&this.clock-this.lastStep>.23)this.climb();
    }
    trapFocus(e){
      if(e.key!=='Tab'||!['paused','question','resolving'].includes(this.state))return;
      const panel=this.state==='paused'?$('pause-panel'):$('question-panel');
      const buttons=[...panel.querySelectorAll('button:not(:disabled)')].filter(b=>b.offsetParent!==null);if(!buttons.length)return;
      const first=buttons[0],last=buttons[buttons.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
    announce(text){$('live-status').textContent=text;}
    syncMusic(){
      if(this.sound&&this.musicStarted&&!document.hidden&&!['loading','paused'].includes(this.state)){
        if(this.music.paused)this.music.play().catch(()=>{});
      }else this.music.pause();
    }
    unlockAudio(){if(!this.sound)return;this.musicStarted=true;try{this.audio??=new (window.AudioContext||window.webkitAudioContext)();if(this.audio.state==='suspended')this.audio.resume();}catch{}}
    tone(frequency,duration=.1,volume=.075){if(!this.sound||!this.audio)return;try{const osc=this.audio.createOscillator(),gain=this.audio.createGain();osc.type='sine';osc.frequency.setValueAtTime(frequency,this.audio.currentTime);gain.gain.setValueAtTime(volume,this.audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,this.audio.currentTime+duration);osc.connect(gain);gain.connect(this.audio.destination);osc.start();osc.stop(this.audio.currentTime+duration);}catch{}}
    updateSoundButton(){$('sound-button').setAttribute('aria-pressed',String(this.sound));$('sound-button').setAttribute('aria-label',this.sound?'소리 끄기':'소리 켜기');}
  }
  window.game=new Game();
})();
