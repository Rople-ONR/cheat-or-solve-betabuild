(() => {
  'use strict';
  const gatesPerLevel=Object.freeze([2,2,1]);
  const gateStops=Object.freeze([Object.freeze([55,111]),Object.freeze([55,111]),Object.freeze([111])]);
  const gatePickups=Object.freeze(gateStops.map(stops=>Object.freeze(stops.map((stop,index)=>{
    const start=(index?stops[index-1]:0)+6,end=stop-4.5,count=24/stops.length;
    return Object.freeze(Array.from({length:count},(_,i)=>start+(end-start)*i/(count-1)));
  }))));
  window.Course = Object.freeze({
    levels:3,
    levelLength:120,
    lanes:Object.freeze([-1.7,0,1.7]),
    aiGateStops:Object.freeze([30,87]),
    requiredBooks:72,
    stepHeight:7.2/72,
    stepDepth:17.4/72,
    gatesPerLevel,gateStops,gatePickups,
    checkpointIndex:(stage,gate)=>gatesPerLevel.slice(0,stage).reduce((sum,n)=>sum+n,0)+gate,
    gateOffset:1.5,
    gateClearance:2.5,
    climbStart:374,
    speed:5.8
  });
})();
