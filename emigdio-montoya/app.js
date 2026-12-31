'use strict';
const players=[...document.querySelectorAll('.player')];
const fmt=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'0:00';
players.forEach(player=>{
  const media=player.querySelector('audio'), ui=player.querySelector('.player-ui'), button=player.querySelector('.play'), seek=player.querySelector('input'), time=player.querySelector('.time'), status=player.querySelector('.player-status');
  if(!media||!ui||!button||!seek||!time)return;
  const label=button.getAttribute('aria-label').replace(/^Escuchar /,'');
  ui.hidden=false;media.hidden=true;
  function sync(){
    const duration=Number.isFinite(media.duration)&&media.duration>0?media.duration:Number(seek.max);
    seek.max=duration;seek.value=Math.min(media.currentTime,duration);
    const playing=!media.paused&&!media.ended;
    button.dataset.playing=String(playing);
    button.setAttribute('aria-label',(playing?'Pausar ':'Escuchar ')+label);
    time.textContent=media.currentTime>0?fmt(media.currentTime)+' / '+fmt(duration):player.dataset.time;
    seek.setAttribute('aria-valuetext',fmt(media.currentTime)+' de '+fmt(duration));
  }
  button.addEventListener('click',async()=>{
    status.textContent='';
    try{if(media.paused){players.forEach(other=>{const m=other.querySelector('audio');if(m!==media)m.pause()});if(media.ended)media.currentTime=0;await media.play()}else media.pause();}
    catch{status.textContent='No se pudo reproducir el audio. Intenta de nuevo o lee la transcripción.'}
    sync()
  });
  seek.addEventListener('input',()=>{if(Number.isFinite(media.duration))media.currentTime=Number(seek.value);else{media.preload='metadata';const wanted=Number(seek.value);media.addEventListener('loadedmetadata',()=>{media.currentTime=Math.min(wanted,media.duration)},{once:true})}});
  ['play','pause','timeupdate','loadedmetadata','ended','durationchange'].forEach(ev=>media.addEventListener(ev,sync));
  media.addEventListener('error',()=>{status.textContent='Audio temporalmente no disponible. Lee la transcripción.'});
  sync();
});
const copy=document.getElementById('copy-cv'), msg=document.getElementById('copy-status');
function copyText(){
  const lines=['EMIGDIO MONTOYA PÉREZ','Consultor en transformación organizacional e inteligencia directiva','25 años de experiencia en consultoría.','Director de Montecristo AInsights.','Contacto: team@montecristoainsights.com | +52 33 3255 9365','',document.querySelector('.hero-intro').textContent,'','EXPERIENCIA PROFESIONAL'];
  document.querySelectorAll('.experience-grid .case,.more-grid article,.public-list article').forEach(el=>{lines.push([...el.querySelectorAll('h3,h4,p, .case-metric')].map(n=>n.textContent.trim().replace(/\s+/g,' ')).join('\n'),'')});
  lines.push('ESPECIALIDADES');document.querySelectorAll('.speciality-grid article').forEach(el=>lines.push(el.innerText,''));
  lines.push('INTELIGENCIA EMPRESARIAL Y ALTA DIRECCIÓN');document.querySelectorAll('.recent-project').forEach(el=>lines.push(el.innerText,''));lines.push('Trayectoria: Ciudad de México, Estado de México, Querétaro, Guanajuato, Jalisco, Colima y Michoacán.','','FORMACIÓN');document.querySelectorAll('.credential-list article').forEach(el=>lines.push(el.innerText,''));
  const text=lines.join('\n').trim();
  return text;
}
if(copy&&msg){copy.hidden=false;copy.addEventListener('click',async()=>{let ok=false;try{await navigator.clipboard.writeText(copyText());ok=true}catch{const field=document.createElement('textarea');field.value=copyText();field.setAttribute('readonly','');Object.assign(field.style,{position:'fixed',opacity:'0',top:'0'});document.body.append(field);field.select();try{ok=document.execCommand('copy')}catch{}field.remove()}msg.textContent=ok?'Currículum copiado.':'No se pudo copiar automáticamente. Selecciona el texto de la página.';})}
