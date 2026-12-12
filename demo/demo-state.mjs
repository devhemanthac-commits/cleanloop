export const startDemo=()=>({phase:'empty',sample:false});
export function demoStep(state,action){
 if(action==='sample'&&state.phase==='empty')return {...state,sample:true};
 if(action==='submit'&&state.phase==='empty'&&state.sample)return {phase:'queued',sample:true};
 if(action==='verify'&&state.phase==='queued')return {phase:'verified',sample:true};
 if(action==='complete'&&state.phase==='verified')return {phase:'completed',sample:true};
 return state;
}
export const onDemoMap=state=>['verified','completed'].includes(state.phase);
