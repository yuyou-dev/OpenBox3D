import { compileAssets } from '../../src/creative/workflow.js';
import { preparePlan } from '../agent-plans.mjs';
const post = (agent, route, body) => agent.request(route, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
export async function creativeOperation(agent, input) {
  const { operation, runId, ...body } = input;
  const route='/api/creative/runs';
  if(operation==='start') return post(agent,route,body);
  if(operation==='get') return agent.request(route+'/'+encodeURIComponent(runId));
  if(operation==='compose') {
    const {run}=await agent.request(route+'/'+encodeURIComponent(runId));
    const plan=await preparePlan(agent,{ action:'edit',id:run.projectId,revision:run.revision,bindingId:run.bindingId,
      creative:{runId,conceptId:run.approvedConceptId},
      layers:[...compileAssets(run, { nativeLayers: body.layers || [] }),...(body.layers||[])],updates:body.updates||[],remove:body.remove||[] });
    return {...plan,runId,conceptId:run.approvedConceptId};
  }
  return post(agent,route+'/'+encodeURIComponent(runId)+'/'+operation,body);
}
