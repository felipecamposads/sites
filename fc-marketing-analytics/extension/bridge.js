document.addEventListener('fc-schedule',async event=>{
  if(!navigator.userActivation.isActive)return;
  try{
    const ok=await chrome.runtime.sendMessage(JSON.parse(event.detail));
    if(ok)document.dispatchEvent(new Event('fc-saved'));
  }catch{}
});
