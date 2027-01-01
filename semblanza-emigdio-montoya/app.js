'use strict';
const players=[...document.querySelectorAll('.player')];
const fmt=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'0:00';
players.forEach(player=>{
 const media=player.querySelector('audio'), ui=player.querySelector('.player-ui'), button=player.querySelector('.play'), seek=player.querySelector('input'), time=player.querySelector('.time'), status=player.querySelector('.player-status');
 if(!media||!ui||!button||!seek||!time||!status)return;
 const label=button.getAttribute('aria-label').replace(/^Escuchar /,'');
 ui.hidden=false;media.hidden=true;
 let requestedSeek=null;
 function sync(){
  const duration=Number.isFinite(media.duration)&&media.duration>0?media.duration:Number(seek.max);
  seek.max=duration;seek.value=requestedSeek!==null?Math.min(requestedSeek,duration):Math.min(media.currentTime,duration);
  const playing=!media.paused&&!media.ended;
  button.dataset.playing=String(playing);button.setAttribute('aria-label',(playing?'Pausar ':'Escuchar ')+label);
  time.textContent=media.currentTime>0?fmt(media.currentTime)+' / '+fmt(duration):player.dataset.time;
  seek.setAttribute('aria-valuetext',fmt(Number(seek.value))+' de '+fmt(duration));
 }
 button.addEventListener('click',async()=>{
  status.textContent='';
  try {
   if(media.paused){players.forEach(other=>{const a=other.querySelector('audio');if(a&&a!==media)a.pause()});if(media.ended)media.currentTime=0;await media.play()}
   else media.pause();
  }catch{status.textContent='No se pudo reproducir el audio. Intenta de nuevo o lee la transcripción.'}
  sync();
 });
 seek.addEventListener('input',()=>{const target=Number(seek.value);if(Number.isFinite(media.duration))media.currentTime=Math.min(target,media.duration);else{requestedSeek=target;media.preload='metadata';media.load()}});
 media.addEventListener('loadedmetadata',()=>{if(requestedSeek!==null){media.currentTime=Math.min(requestedSeek,media.duration);requestedSeek=null}sync()});
 media.addEventListener('play',()=>{players.forEach(other=>{const a=other.querySelector('audio');if(a&&a!==media)a.pause()});sync()});
 ['pause','timeupdate','ended','durationchange'].forEach(ev=>media.addEventListener(ev,sync));
 media.addEventListener('error',()=>{status.textContent='Audio temporalmente no disponible. Puedes leer la transcripción.'});
 sync();
});
