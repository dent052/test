const hero = document.querySelector('#hero');
const pages = document.querySelectorAll('.page');
const buttons = document.querySelectorAll('[data-page]');
const sources = {home:'img/hero-a.png',works:'img/hero-b.png',new:'img/hero-c.png',about:'img/hero-d.png'};
let soundOn = false, audio;
function ping(){if(!soundOn)return; audio ||= new (window.AudioContext||window.webkitAudioContext)(); const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=660;g.gain.setValueAtTime(.025,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.15);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.15)}
function show(name){if(!sources[name])return;document.querySelector('#machine').dataset.page=name;pages.forEach(p=>{const on=p.dataset.section===name;p.hidden=!on;p.classList.toggle('active',on)});document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===name));SigMotion.swap(hero,sources[name]);history.replaceState(null,'','#'+name);ping()}
buttons.forEach(b=>b.addEventListener('click',e=>{e.preventDefault();show(b.dataset.page)}));
document.querySelector('#sound').addEventListener('click',e=>{soundOn=!soundOn;e.currentTarget.textContent='音 '+(soundOn?'ON':'OFF');e.currentTarget.setAttribute('aria-pressed',soundOn);ping()});
document.querySelector('#gear').addEventListener('click',e=>{const on=e.currentTarget.getAttribute('aria-pressed')==='true';e.currentTarget.setAttribute('aria-pressed',!on);e.currentTarget.textContent='歯車 '+(!on?'ON':'OFF');document.querySelector('.scene').classList.toggle('paused',on);ping()});
const dialog=document.querySelector('#dialog');document.querySelector('#contact').onclick=()=>{dialog.hidden=false;dialog.querySelector('.close').focus()};function closeDialog(){dialog.hidden=true;document.querySelector('#contact').focus()}dialog.querySelector('.close').onclick=closeDialog;dialog.addEventListener('click',e=>{if(e.target===dialog)closeDialog()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.hidden)closeDialog()});
if(sessionStorage.getItem('visited'))document.querySelector('.boot').remove();else sessionStorage.setItem('visited','1');if(location.hash)show(location.hash.slice(1));
