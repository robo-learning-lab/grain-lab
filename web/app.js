// Shared: light/dark toggle (same key as the guide) and the active top link.
{const t=localStorage.getItem('gl-theme');if(t)document.documentElement.dataset.theme=t}
addEventListener('DOMContentLoaded',()=>{
  const tg=document.getElementById('theme');
  const dk=()=>(document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark';
  const icon=()=>{tg.innerHTML=dk()?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>'};
  if(tg){tg.onclick=()=>{const t=dk()?'light':'dark';document.documentElement.dataset.theme=t;localStorage.setItem('gl-theme',t);icon()};icon()}
  const p=location.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
  document.querySelectorAll('.top a,footer nav a').forEach(a=>{if(a.getAttribute('href')===p)a.classList.add('on')});
});
