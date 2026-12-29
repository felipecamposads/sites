const labels={boleto:'Conferir boletos',saldo:'Revisar a autonomia estimada do saldo',ritmo:'Conferir o ritmo de investimento'};
async function check(){
  const {dates=[],last={}}=await chrome.storage.local.get(['dates','last']);
  const now=new Date(),timeZone='America/Sao_Paulo';
  const today=now.toLocaleDateString('sv-SE',{timeZone});
  if(+now.toLocaleTimeString('sv-SE',{timeZone,hour:'2-digit'})<8)return;
  const week=new Date(today).getUTCDay();
  const due=dates.filter(x=>x.weekday===week||x.date===today);
  for(const reason of new Set(due.map(x=>x.reason))){
    if(last[reason]===today)continue;
    await chrome.notifications.create(reason,{type:'basic',title:'FC Analytics',iconUrl:'icon.png',message:labels[reason]+'. Abra o Financeiro e atualize os dados.'});
    last[reason]=today;
    await chrome.storage.local.set({last});
  }
}
async function schedule(){
  await chrome.alarms.create('fc',{periodInMinutes:30});
  await check();
}
chrome.runtime.onStartup.addListener(schedule);
chrome.runtime.onInstalled.addListener(schedule);
chrome.alarms.onAlarm.addListener(check);
chrome.runtime.onMessage.addListener((input,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||!sender.tab||!Array.isArray(input)||input.length>1000)return;
  const dates=[];
  for(const {reason,date,weekday} of input){
    if(!Object.hasOwn(labels,reason)||typeof reason!=='string')return;
    if(reason==='boleto'&&Number.isInteger(weekday)&&weekday>=0&&weekday<=6)dates.push({reason,weekday});
    else if(typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date))dates.push({reason,date});
    else return;
  }
  chrome.storage.local.set({dates}).then(schedule).then(()=>respond(true)).catch(()=>respond(false));
  return true;
});
