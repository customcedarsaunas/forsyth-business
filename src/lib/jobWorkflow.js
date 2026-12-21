// Local job control; existing records are preserved and new dates are optional.
export const JOB_STAGES=[
 ['inquiry','Inquiry'],['quoted','Estimate sent'],['approved','Approved'],
 ['scheduled','Scheduled'],['active','In progress'],['blocked','Blocked'],
 ['awaiting_payment','Awaiting payment'],['closed','Closed'],['declined','Declined']
];
export const jobStageLabel=value=>JOB_STAGES.find(([key])=>key===value)?.[1]||value||'In progress';
const closed=new Set(['closed','declined','completed','cancelled','canceled','archived']);
export const isOpenJob=job=>!job.archived&&!closed.has(job.status);
export const validJobDate=value=>value===''||(/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value);
export function validateJobProgress(original,fields){
 const status=fields.status;
 if(!JOB_STAGES.some(([key])=>key===status)&&status!==original.status)throw Error('Choose a job stage.');
 const nextAction=String(fields.nextAction??'').trim(),nextActionDate=String(fields.nextActionDate??'').trim(),scheduledDate=String(fields.scheduledDate??'').trim();
 if(nextAction.length>500)throw Error('Keep the next action under 500 characters.');
 if(!validJobDate(nextActionDate)||!validJobDate(scheduledDate))throw Error('Enter dates as YYYY-MM-DD.');
 if(nextActionDate&&!nextAction)throw Error('Add a next action for the follow-up date.');
 if(status==='blocked'&&!nextAction)throw Error('Add the action needed to unblock this job.');
 return {status,nextAction,nextActionDate,scheduledDate};
}
export function updateJobProgress(state,jobId,fields){
 if(!state.jobs.some(j=>j.id===jobId))throw Error('This job is no longer available.');
 return {...state,jobs:state.jobs.map(j=>j.id===jobId?{...j,...validateJobProgress(j,fields)}:j)};
}
export function upcomingJobActions(state){
 return state.jobs.filter(isOpenJob).slice().sort((a,b)=>{
  const dateA=a.nextActionDate||'9999-99-99',dateB=b.nextActionDate||'9999-99-99';
  return dateA.localeCompare(dateB)||Number(b.status==='blocked')-Number(a.status==='blocked')||Number(!a.nextAction)-Number(!b.nextAction)||String(a.name).localeCompare(String(b.name));
 });
}
