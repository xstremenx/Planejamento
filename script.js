try{const m=localStorage.getItem('meu-rumo-modo');if(m==='claro'||m==='escuro')document.documentElement.dataset.modo=m}catch(e){}
(()=>{
const $=id=>document.getElementById(id);
const view=$('view');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const today=()=>iso(new Date());
const monday=(off=0)=>{const d=new Date();return addDays(d,-((d.getDay()+6)%7)+off*7)};
const fmt=(s,o={day:'2-digit',month:'2-digit'})=>parse(s).toLocaleDateString('pt-BR',o);
const uid=()=>'i'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const isoWeek=d=>{const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));t.setUTCDate(t.getUTCDate()+4-(t.getUTCDay()||7));const y=t.getUTCFullYear();return{year:y,week:Math.ceil(((t-Date.UTC(y,0,1))/864e5+1)/7)}};

/* ---------- armazenamento ---------- */
const items=new Map(), pending=new Map(), writing=new Set();
let col=null, ready=false, downloads=null;
const KEY='meu-rumo-v1';
const all=k=>[...items.values()].filter(i=>i.k===k);
const get=id=>items.get(id);
function saveLocal(){try{localStorage.setItem(KEY,JSON.stringify([...items.values()]))}catch(e){toast('Não consegui salvar neste aparelho.')}}
async function flush(id){
  if(writing.has(id))return; writing.add(id);
  while(pending.has(id)){
    const v=pending.get(id);
    try{ v?await col.doc(id).set(v):await col.doc(id).delete() }
    catch(e){toast(e&&e.code==='quota_exceeded'?'Espaço cheio. Apague itens antigos.':'Não foi possível salvar. Tente de novo.')}
    if(pending.get(id)===v)pending.delete(id);
  }
  writing.delete(id);
}
function write(id,v){
  if(!ready){toast('Aguarde a sincronização terminar.');return false}
  v?items.set(id,v):items.delete(id);
  if(col){pending.set(id,v);flush(id)}else saveLocal();
  return true;
}
const put=o=>{const ok=write(o.id,o);render();return ok};
const del=id=>{write(id,null);render()};

async function boot(){
  let db=null,user=null,me=null;
  try{
    if(window.claude?.use){
      [db,user,downloads]=await Promise.all([claude.use('db'),claude.use('user'),claude.use('downloads')]);
      me=user?await user.id():null;
    }
  }catch(e){}
  if(db&&me){
    col=db.collection('data/users/'+me);
    const slow=setTimeout(()=>setSync('Sem acesso aos dados ainda','err'),10000);
    col.onSnapshot(s=>{
      items.clear();
      s.docs.forEach(d=>items.set(d.id,{...d.data(),id:d.id}));
      pending.forEach((v,id)=>v?items.set(id,v):items.delete(id));
      if(!s.metadata.fromCache){ready=true;clearTimeout(slow);setSync('Sincronizado','ok')}
      render();
    },()=>{clearTimeout(slow);setSync('Sem conexão com os dados','err');toast('Recarregue a página para tentar de novo.')});
  }else{
    try{JSON.parse(localStorage.getItem(KEY)||'[]').forEach(i=>items.set(i.id,i))}catch(e){}
    ready=true;setSync('Salvo só neste aparelho','wait');render();
  }
}
function setSync(text,state){const el=$('sync');el.textContent=text;el.title=text;el.dataset.state=state}

/* ---------- tema ---------- */
function setMode(m){
  if(m==='auto')delete document.documentElement.dataset.modo;else document.documentElement.dataset.modo=m;
  try{localStorage.setItem('meu-rumo-modo',m)}catch(e){}
  render();
}

/* ---------- estado da tela ---------- */
const VIEWS={hoje:['Hoje','M12 3v2M12 19v2M3 12h2M19 12h2M6 6l1.5 1.5M16.5 16.5L18 18M6 18l1.5-1.5M16.5 7.5L18 6M12 8a4 4 0 100 8 4 4 0 000-8z'],
semana:['Semana','M4 6h16v14H4zM4 10h16M9 3v5M15 3v5'],
tarefas:['Tarefas','M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2'],
metas:['Metas','M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 12h.01'],
habitos:['Hábitos','M20 12a8 8 0 11-3-6.2M20 4v4h-4M8 12l3 3 5-6'],
trabalho:['Trabalho','M4 8h16v12H4zM9 8V5h6v3M4 13h16'],
config:['Configurações','M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z']};
const st={week:0,sweek:0,month:0,work:'',newTab:false,open:null,past:false,review:false,proj:'',armed:null,exportText:''};
const current=()=>{const h=location.hash.slice(1);return VIEWS[h]?h:'hoje'};

/* ---------- peças ---------- */
const delBtn=id=>`<button class="quiet ${st.armed===id?'danger':''}" data-act="del" data-id="${id}" aria-label="Apagar">${st.armed===id?'Apagar?':'✕'}</button>`;
const empty=t=>`<p class="muted" style="margin:0">${t}</p>`;
const due=d=>{if(!d)return'';const t=today();return`<span class="tag ${d<t?'late':''}">${d===t?'hoje':fmt(d)}</span>`};
const taskRow=(t,extra='')=>`<div class="row"><input type="checkbox" id="c-${t.id}" data-act="toggle" data-id="${t.id}" ${t.done?'checked':''} aria-label="Concluir"><span class="grow ${t.done?'done':''}">${esc(t.title)}${due(t.due)}${t.proj?`<span class="tag">${esc(t.proj)}</span>`:''}${t.tag?`<span class="tag">#${esc(t.tag)}</span>`:''}</span>${extra}${delBtn(t.id)}</div>`;
const dayItems=date=>[...all('event').filter(e=>e.date===date).map(e=>({...e,start:e.time})),...all('block').filter(b=>b.date===date)].sort((a,b)=>(a.start||'').localeCompare(b.start||''));
const agendaRow=e=>`<div class="row"><b style="min-width:3.2em;font-variant-numeric:tabular-nums">${esc(e.start||'—')}</b><span class="grow">${esc(e.title)}${e.end?` <span class="muted">até ${esc(e.end)}</span>`:''}${workTag(e)?`<span class="tag">${esc(workTag(e))}</span>`:''}</span>${delBtn(e.id)}</div>`;
function streak(h){let d=new Date(),n=0;if(!h.log?.[iso(d)])d=addDays(d,-1);while(h.log?.[iso(d)]){n++;d=addDays(d,-1)}return n}
function progress(g,seen=new Set()){
  if(seen.has(g.id))return 0;seen.add(g.id);
  const parts=[...all('goal').filter(c=>c.parent===g.id).map(c=>progress(c,seen)),...all('task').filter(t=>t.goal===g.id).map(t=>t.done?100:0)];
  return parts.length?Math.round(parts.reduce((a,b)=>a+b,0)/parts.length):(Number(g.pct)||0);
}
const linked=g=>all('goal').some(c=>c.parent===g.id)||all('task').some(t=>t.goal===g.id);
const LEVEL={ano:'Ano',tri:'Trimestre',sem:'Semana'};
const goalOptions=()=>'<option value="">Sem meta</option>'+all('goal').map(g=>`<option value="${g.id}">${LEVEL[g.level]||''}: ${esc(g.title)}</option>`).join('');

/* ---------- trabalho ---------- */
const works=()=>cfg().works||[];
const whenOf=x=>String((x.k==='event'||x.k==='block'?x.date:x.due)||'');
const timeOf=x=>String(x.time||x.start||'');
const stepsOf=x=>Array.isArray(x.steps)?x.steps:[];
const inWork=(x,w)=>!w||x.work===w;
const workTag=x=>works().find(w=>w.id===x.work)?.name||'';
const workOptions=sel=>'<option value="">Sem aba</option>'+works().map(w=>`<option value="${esc(w.id)}" ${sel===w.id?'selected':''}>${esc(w.name)}</option>`).join('');
const KIND={event:'Ação ou reunião',block:'Horário reservado',deadline:'Prazo de entrega',task:'Tarefa'};
function actCard(x){
  const s=stepsOf(x),n=s.filter(p=>p.done).length,open=st.open===x.id,tag=workTag(x);
  return`<article class="act"><div class="row"><input type="checkbox" id="c-${x.id}" data-act="toggle" data-id="${x.id}" ${x.done?'checked':''} aria-label="Concluída"><div class="grow"><b class="${x.done?'done':''}">${esc(x.title)}</b><div class="muted">${whenOf(x)<today()?esc(fmt(whenOf(x)))+' · ':''}${timeOf(x)?esc(timeOf(x))+' · ':''}${KIND[x.k]||''}${tag?`<span class="tag">${esc(tag)}</span>`:''}</div></div>${delBtn(x.id)}</div>
  ${s.length?`<div class="bar" aria-hidden="true"><i style="width:${Math.round(n/s.length*100)}%"></i></div>`:''}
  <button class="passos" data-act="open" data-id="${x.id}" aria-expanded="${open}">${open?'Fechar':'Passo a passo'}${s.length?` (${n}/${s.length})`:''}</button>
  ${open?`<div class="painel"><ol class="steps">${s.map((p,i)=>`<li class="row"><input type="checkbox" id="sk-${x.id}-${i}" data-act="stepdone" data-id="${x.id}" data-i="${i}" ${p.done?'checked':''} aria-label="Passo ${i+1} feito"><b>${i+1}</b><textarea class="passo grow" rows="2" id="st-${x.id}-${i}" data-field="steptext" data-id="${x.id}" data-i="${i}" aria-label="Passo ${i+1}">${esc(p.t)}</textarea><span class="ops">${i?`<button class="quiet" data-act="stepup" data-id="${x.id}" data-i="${i}" aria-label="Subir passo ${i+1}">↑</button>`:''}<button class="quiet ${st.armed===x.id+':'+i?'danger':''}" data-act="stepdel" data-id="${x.id}" data-i="${i}" aria-label="Apagar passo ${i+1}">${st.armed===x.id+':'+i?'Apagar?':'✕'}</button></span></li>`).join('')}</ol>
   <form class="add" data-form="step" data-id="${x.id}"><input class="grow" id="ns-${x.id}" data-draft required placeholder="${s.length?'Próximo passo':'Primeiro passo'}" aria-label="Novo passo"><button class="primary">Adicionar passo</button></form>
   <textarea id="ob-${x.id}" data-field="obs" data-id="${x.id}" aria-label="Anotações desta ação" placeholder="Anotações: o que aconteceu, o que falta, materiais">${esc(x.obs)}</textarea>
   ${works().length?`<label class="row">Aba <select id="wk-${x.id}" data-field="work" data-id="${x.id}">${workOptions(x.work)}</select></label>`:''}</div>`:''}</article>`;
}

/* ---------- telas ---------- */
const pomo={end:0,left:0,mode:'foco'};
try{Object.assign(pomo,JSON.parse(localStorage.getItem('meu-rumo-pomo')||'{}'))}catch(e){}
const savePomo=()=>{try{localStorage.setItem('meu-rumo-pomo',JSON.stringify(pomo))}catch(e){}};
function renderPomo(){
  const on=!!(pomo.end||pomo.left||pomo.mode==='pausa'),t=clock(pomoLeft()),mode=pomo.mode==='foco'?'Hora de focar':'Pausa';
  $('ptime').textContent=t;$('ptime').hidden=!on;
  $('pbtn').classList.toggle('on',on);$('pbtn').closest('.top').classList.toggle('rodando',on);
  $('pbtn').setAttribute('aria-label',on?`Foco (Pomodoro): ${t}, ${mode}`:'Foco (Pomodoro)');
  $('pomo').textContent=t;$('pmode').textContent=mode;$('pgo').textContent=pomo.end?'Pausar':'Começar';
  for(const[id,k]of[['cf','focus'],['cp','pause']]){const el=$(id);if(document.activeElement!==el)el.value=cfg()[k]}
}
function showPomo(open){$('ppanel').hidden=!open;$('pbtn').setAttribute('aria-expanded',open)}
const cfg=()=>get('cfg')||{id:'cfg',k:'cfg',focus:25,pause:5};
const pomoLeft=()=>pomo.end?Math.max(0,Math.round((pomo.end-Date.now())/1000)):(pomo.left||cfg()[pomo.mode==='foco'?'focus':'pause']*60);
const clock=s=>pad(Math.floor(s/60))+':'+pad(s%60);

const screens={
hoje(){
  const t=today(),now=new Date(),w=isoWeek(now),total=isoWeek(new Date(w.year,11,28)).week;
  const day=get('day-'+t)||{prios:[]};
  const tasks=all('task').filter(x=>!x.done&&x.due&&x.due<=t).sort((a,b)=>a.due.localeCompare(b.due));
  const ag=dayItems(t),habits=all('habit');
  const prios=(day.prios||[]).filter(p=>p?.text),feitos=prios.filter(p=>p.done).length+habits.filter(h=>h.log?.[t]).length,meta=prios.length+habits.length,pct=meta?Math.round(feitos/meta*100):0;
  const ola=now.getHours()<12?'Bom dia':now.getHours()<18?'Boa tarde':'Boa noite';
  return`<section class="capa"><div><span class="ola">${ola}</span><h1>${esc(now.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,c=>c.toUpperCase()))}</h1></div>
  <div class="anel" style="--p:${pct}" role="img" aria-label="${feitos} de ${meta} prioridades e hábitos feitos hoje"><span><b>${pct}%</b>do dia</span></div>
  <div class="year" aria-hidden="true">${Array.from({length:total},(_,i)=>`<i class="${i+1<w.week?'':i+1===w.week?'now':'next'}"></i>`).join('')}</div>
  <span class="sem">Semana ${w.week} de ${total} de ${w.year}</span></section>
  <div class="grid iguais">
  <section class="card"><h2>3 prioridades</h2>${[0,1,2].map(i=>{const p=day.prios?.[i]||{};return`<div class="row prio"><b>${i+1}</b><input type="text" id="p-${t}-${i}" data-field="prio" data-i="${i}" data-date="${t}" value="${esc(p.text)}" placeholder="O que não pode ficar para depois" aria-label="Prioridade ${i+1}"><input type="checkbox" id="pc-${i}" data-act="prio" data-i="${i}" ${p.done?'checked':''} aria-label="Prioridade ${i+1} feita"></div>`}).join('')}</section>
  <section class="card"><h2>Compromissos</h2><div class="list">${ag.map(agendaRow).join('')||empty('Nada marcado para hoje.')}</div>
   <form class="add" data-form="event"><input type="time" id="ev-time" data-draft aria-label="Hora"><input class="grow" id="ev-title" data-draft required placeholder="Novo compromisso" aria-label="Compromisso"><button>Adicionar</button></form></section>
  <section class="card"><h2>Hábitos de hoje</h2><div class="chips">${habits.map(h=>`<button class="chip" data-act="habit" data-id="${h.id}" data-date="${t}" aria-pressed="${!!h.log?.[t]}">${esc(h.name)}</button>`).join('')||empty('Crie seu primeiro hábito na tela <a href="#habitos">Hábitos</a>.')}</div></section>
  <section class="card"><h2>Vence hoje ou atrasou</h2><div class="list">${tasks.map(x=>taskRow(x)).join('')||empty('Sem pendências com prazo.')}</div></section>
  </div>`;
},
semana(){
  const start=monday(st.week),days=[...Array(7)].map((_,i)=>iso(addDays(start,i))),t=today();
  const rk='review-'+days[0],rv=get(rk)||{steps:[],notes:''};
  const inbox=all('task').filter(x=>!x.done&&!x.quad).length;
  const from=iso(addDays(start,-7));
  const doneN=all('task').filter(x=>x.done&&x.doneAt>=from&&x.doneAt<=days[6]).length;
  const steps=[`Esvaziar a caixa de entrada: <a href="#tarefas">${inbox} item(ns)</a>`,`Olhar a semana que passou: ${doneN} tarefa(s) concluída(s) desde ${fmt(from)}`,`Atualizar o progresso das <a href="#metas">metas</a>`,'Planejar os blocos da próxima semana'];
  return`<div class="head hero"><h1>Semana de ${fmt(days[0])} a ${fmt(days[6])}</h1><div class="row"><button data-act="week" data-d="-1" aria-label="Semana anterior">‹</button><button data-act="week" data-d="0">Atual</button><button data-act="week" data-d="1" aria-label="Próxima semana">›</button><button class="primary" data-act="review">Revisão semanal</button></div></div>
  ${st.review?`<section class="card" style="margin-bottom:16px"><h2>Revisão semanal</h2>${steps.map((s,i)=>`<div class="row"><input type="checkbox" id="rv-${i}" data-act="step" data-key="${rk}" data-i="${i}" ${rv.steps?.[i]?'checked':''}><label class="grow" for="rv-${i}">${s}</label></div>`).join('')}<textarea id="${rk}" data-field="review" data-key="${rk}" aria-label="Anotações da revisão" placeholder="O que funcionou? O que muda na próxima semana?">${esc(rv.notes)}</textarea></section>`:''}
  <section class="card" style="margin-bottom:16px"><h2>Reservar um horário</h2><form class="add" data-form="block">
   <select id="bl-day" data-draft aria-label="Dia">${days.map(d=>`<option value="${d}" ${d===t?'selected':''}>${fmt(d,{weekday:'short',day:'2-digit',month:'2-digit'})}</option>`).join('')}</select>
   <label class="row">de <input type="time" id="bl-start" data-draft required></label><label class="row">até <input type="time" id="bl-end" data-draft></label>
   <input class="grow" id="bl-title" data-draft required placeholder="Ex.: preparar a apresentação" aria-label="Atividade"><button class="primary">Reservar</button></form></section>
  <div class="week">${days.map(d=>`<div class="day ${d===t?'today':''}"><h3>${esc(fmt(d,{weekday:'long'}))} <span class="muted">${fmt(d)}</span></h3>${dayItems(d).map(e=>`<div class="block row"><span class="grow"><b>${esc(e.start||'')}${e.end?'–'+esc(e.end):''}</b> ${esc(e.title)}</span>${delBtn(e.id)}</div>`).join('')||'<p class="muted">Livre</p>'}</div>`).join('')}</div>`;
},
tarefas(){
  const every=all('task'),projs=[...new Set(every.map(t=>t.proj).filter(Boolean))].sort();
  if(st.proj&&!projs.includes(st.proj))st.proj='';
  const open=every.filter(t=>!t.done&&(!st.proj||t.proj===st.proj)).sort((a,b)=>(a.due||'9').localeCompare(b.due||'9'));
  const Q=[[1,'Fazer agora','Importante e urgente'],[2,'Agendar','Importante, sem urgência'],[3,'Delegar','Urgente, pouco importante'],[4,'Eliminar','Nem urgente nem importante']];
  const mover=t=>`<select data-field="quad" data-id="${t.id}" id="m-${t.id}" aria-label="Mover" style="max-width:8em"><option value="0">Entrada</option>${Q.map(q=>`<option value="${q[0]}" ${t.quad===q[0]?'selected':''}>${q[1]}</option>`).join('')}</select>`;
  const inbox=open.filter(t=>!t.quad),done=every.filter(t=>t.done).sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||'')).slice(0,30);
  return`<h1 class="hero">Tarefas</h1>
  <section class="card" style="margin-bottom:16px"><form class="add" data-form="task">
   <input class="grow" id="tk-title" data-draft required placeholder="Nova tarefa" aria-label="Tarefa">
   <select id="tk-quad" data-draft aria-label="Prioridade"><option value="0">Caixa de entrada</option>${Q.map(q=>`<option value="${q[0]}">${q[1]}</option>`).join('')}</select>
   <label class="row">Prazo <input type="date" id="tk-due" data-draft></label>
   <input id="tk-proj" data-draft list="projs" placeholder="Projeto" aria-label="Projeto"><datalist id="projs">${projs.map(p=>`<option value="${esc(p)}">`).join('')}</datalist>
   <input id="tk-tag" data-draft placeholder="Etiqueta" aria-label="Etiqueta">
   <select id="tk-goal" data-draft aria-label="Meta">${goalOptions()}</select><button class="primary">Adicionar</button></form></section>
  ${projs.length?`<div class="chips hero"><button class="chip" data-act="proj" data-p="" aria-pressed="${!st.proj}">Todos</button>${projs.map(p=>`<button class="chip" data-act="proj" data-p="${esc(p)}" aria-pressed="${st.proj===p}">${esc(p)}</button>`).join('')}</div>`:''}
  <section class="card" style="margin-bottom:16px"><h2>Caixa de entrada (${inbox.length})</h2><div class="list">${inbox.map(t=>taskRow(t,mover(t))).join('')||empty('Entrada vazia. Tudo organizado.')}</div></section>
  <div class="grid iguais">${Q.map(q=>`<section class="quad q${q[0]}"><h2>${q[1]}</h2><p class="muted" style="margin:0 0 8px">${q[2]}</p><div class="list">${open.filter(t=>t.quad===q[0]).map(t=>taskRow(t,mover(t))).join('')||empty('Vazio')}</div></section>`).join('')}</div>
  ${done.length?`<section class="card" style="margin-top:16px"><h2>Concluídas recentes</h2><div class="list">${done.map(t=>taskRow(t)).join('')}</div></section>`:''}`;
},
metas(){
  const goals=all('goal'),ids=new Set(goals.map(g=>g.id)),now=new Date(),y=now.getFullYear()+(now.getMonth()===11?1:0);
  const node=(g,seen=new Set())=>{if(seen.has(g.id))return'';seen.add(g.id);const p=progress(g);return`<div class="list"><div class="row"><span class="tag">${LEVEL[g.level]||''}${g.level==='ano'&&g.year?' '+esc(g.year):''}</span><span class="grow"><b>${esc(g.title)}</b></span><span>${p}%</span>${delBtn(g.id)}</div><div class="bar"><i style="width:${Math.min(100,p)}%"></i></div>${linked(g)?'':`<input type="range" id="r-${g.id}" data-field="pct" data-id="${g.id}" min="0" max="100" step="5" value="${p}" aria-label="Progresso">`}<div class="child list">${goals.filter(c=>c.parent===g.id).map(c=>node(c,seen)).join('')}</div></div>`};
  const roots=goals.filter(g=>!g.parent||!ids.has(g.parent));
  return`<h1 class="hero">Metas</h1>
  <section class="card" style="margin-bottom:16px"><form class="add" data-form="goal">
   <input class="grow" id="gl-title" data-draft required placeholder="Nova meta" aria-label="Meta">
   <select id="gl-level" data-draft aria-label="Prazo"><option value="ano">Do ano</option><option value="tri">Do trimestre</option><option value="sem">Da semana</option></select>
   <label class="row">Ano <input type="number" id="gl-year" data-draft value="${y}" style="width:6em"></label>
   <select id="gl-parent" data-draft aria-label="Faz parte de">${goalOptions().replace('Sem meta','Não faz parte de outra')}</select><button class="primary">Criar meta</button></form>
   <p class="muted" style="margin:0">Metas com etapas ou tarefas ligadas calculam o progresso sozinhas. Nas outras, arraste a barra.</p></section>
  <div class="grid">${roots.map(g=>`<section class="card">${node(g)}</section>`).join('')||`<section class="card wide">${empty('Comece por uma meta do ano. Depois divida em trimestre e semana.')}</section>`}</div>`;
},
habitos(){
  const base=new Date(),m=new Date(base.getFullYear(),base.getMonth()+st.month,1),len=new Date(m.getFullYear(),m.getMonth()+1,0).getDate(),t=today();
  return`<div class="head hero"><h1>Hábitos</h1><div class="row"><button data-act="month" data-d="-1" aria-label="Mês anterior">‹</button><b>${esc(m.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}))}</b><button data-act="month" data-d="1" aria-label="Próximo mês">›</button></div></div>
  <section class="card" style="margin-bottom:16px"><form class="add" data-form="habit"><input class="grow" id="hb-name" data-draft required placeholder="Ex.: ler 10 páginas" aria-label="Hábito"><button class="primary">Criar hábito</button></form></section>
  <div class="grid">${all('habit').map(h=>`<section class="card"><div class="head"><h2>${esc(h.name)}</h2>${delBtn(h.id)}</div><span class="muted">${streak(h)} dia(s) seguidos</span><div class="month">${'DSTQQSS'.split('').map(c=>`<span>${c}</span>`).join('')}${'<span></span>'.repeat(m.getDay())}${Array.from({length:len},(_,i)=>{const d=iso(new Date(m.getFullYear(),m.getMonth(),i+1));return`<button data-act="habit" data-id="${h.id}" data-date="${d}" class="${d===t?'today':''}" aria-pressed="${!!h.log?.[d]}" aria-label="${fmt(d)}" ${d>t?'disabled':''}>${i+1}</button>`}).join('')}</div></section>`).join('')||`<section class="card wide">${empty('Nenhum hábito ainda. Comece com um só, bem pequeno.')}</section>`}</div>`;
},
trabalho(){
  const t=today(),ws=works();
  if(st.work&&!ws.some(w=>w.id===st.work))st.work='';
  const items=[...all('event'),...all('block'),...all('deadline'),...all('task')].filter(x=>whenOf(x)&&inWork(x,st.work)).sort((a,b)=>(whenOf(a)+timeOf(a)).localeCompare(whenOf(b)+timeOf(b)));
  const late=items.filter(x=>!x.done&&whenOf(x)<t&&(x.k==='deadline'||x.k==='task'));
  const next=items.filter(x=>!x.done&&whenOf(x)>=t);
  const past=items.filter(x=>!late.includes(x)&&!next.includes(x)).reverse().slice(0,30);
  const dayName=d=>d===t?'Hoje':fmt(d,{weekday:'long',day:'2-digit',month:'2-digit'}).replace(/^./,c=>c.toUpperCase());
  const groups=[...new Set(next.map(whenOf))].map(d=>`<h3>${esc(dayName(d))}</h3>${next.filter(x=>whenOf(x)===d).map(actCard).join('')}`).join('');
  const start=monday(st.sweek),wk=iso(start),key=`plan-${st.work||'geral'}-${wk}`,p=get(key)||{text:''},name=ws.find(w=>w.id===st.work)?.name||'Geral';
  const others=st.work?[]:ws.map(w=>({...w,text:get(`plan-${w.id}-${wk}`)?.text})).filter(w=>w.text);
  return`<h1 class="hero">Trabalho</h1>
  <div class="chips" style="margin-bottom:12px" role="group" aria-label="Abas"><button class="chip" data-act="work" data-w="" aria-pressed="${!st.work}">Tudo</button>${ws.map(w=>`<button class="chip" data-act="work" data-w="${esc(w.id)}" aria-pressed="${st.work===w.id}">${esc(w.name)}</button>`).join('')}<button class="chip nova" data-act="newtab" aria-expanded="${st.newTab}">+ Nova aba</button></div>
  ${st.newTab?`<form class="add hero" data-form="work"><input class="grow" id="nw-name" data-draft required maxlength="40" placeholder="Nome da aba (projeto, cliente, setor)" aria-label="Nome da nova aba"><button class="primary">Adicionar</button></form>`:''}
  ${st.work?`<div class="hero"><button class="quiet ${st.armed==='work'?'danger':''}" data-act="workdel">${st.armed==='work'?'Confirmar remoção?':'Remover esta aba'}</button></div>`:''}
  <section class="card" style="margin-bottom:16px"><h2>Planejar uma ação</h2><form class="add" data-form="action">
   <input class="grow" id="ac-title" data-draft required placeholder="O que vai ser feito" aria-label="Ação">
   <select id="ac-kind" name="kind" data-draft aria-label="Tipo"><option value="event">Ação ou reunião</option><option value="deadline">Prazo de entrega</option></select>
   ${ws.length?`<select id="ac-work-${esc(st.work||'all')}" name="work" data-draft aria-label="Aba">${workOptions(st.work)}</select>`:''}
   <input type="date" id="ac-date" data-draft required value="${t}" aria-label="Data"><input type="time" id="ac-time" data-draft aria-label="Hora"><button class="primary">Agendar</button></form></section>
  <section class="card" style="margin-bottom:16px"><h2>Agendado</h2>
   ${late.length?`<h3 class="late">Atrasado</h3>${late.map(actCard).join('')}`:''}
   ${groups||(late.length?'':empty('Nada agendado. O que você marcar em Hoje, Semana ou Tarefas com prazo também aparece aqui.'))}
   ${past.length?`<button class="quiet" data-act="past" aria-expanded="${st.past}">${st.past?'Ocultar':'Ver'} anteriores e concluídos (${past.length})</button>${st.past?past.map(actCard).join(''):''}`:''}</section>
  <section class="card"><h2>Anotações da semana · ${esc(name)}</h2>
   <div class="row"><button data-act="sweek" data-d="-1" aria-label="Semana anterior">‹</button><b>${fmt(wk)} a ${fmt(iso(addDays(start,6)))}</b><button data-act="sweek" data-d="1" aria-label="Próxima semana">›</button></div>
   <textarea id="${esc(key)}" data-field="plan" data-key="${esc(key)}" aria-label="Anotações da semana" placeholder="Objetivos, atividades, materiais e pendências da semana">${esc(p.text)}</textarea>
   <div class="row"><input type="checkbox" id="pl-ok" data-act="planok" data-key="${esc(key)}" ${p.done?'checked':''}><label for="pl-ok">Planejamento pronto</label></div>
   ${others.map(w=>`<div class="act"><button class="passos" data-act="work" data-w="${esc(w.id)}">${esc(w.name)} ›</button><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(w.text)}</div></div>`).join('')}</section>`;
},
config(){
  const cur=document.documentElement.dataset.modo||'auto';
  const temas=[['claro','Claro','M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5'],['escuro','Escuro','M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z'],['auto','Automático','M4 5h16v11H4zM9 20h6M12 16v4']];
  return`<h1 class="hero">Configurações</h1><div class="grid">
  <section class="card wide"><h2>Aparência</h2><div class="chips" role="group" aria-label="Tema">${temas.map(([m,n,path])=>`<button class="chip" data-act="modo" data-m="${m}" aria-pressed="${cur===m}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${n}</button>`).join('')}</div>${empty('Automático segue o tema do aparelho. A escolha vale para este aparelho.')}</section>
  <section class="card"><h2>Exportar</h2>${empty('Baixe uma cópia de tudo o que você registrou.')}<div><button class="primary" data-act="export">Exportar backup</button></div>${st.exportText?`<textarea readonly aria-label="Backup em texto">${esc(st.exportText)}</textarea>${empty('Copie o texto e guarde em um arquivo .json.')}`:''}</section>
  <section class="card"><h2>Importar</h2>${empty('Os itens do arquivo são somados aos atuais. Itens iguais são substituídos.')}<input type="file" id="imp" accept=".json,application/json" data-field="import" aria-label="Arquivo de backup"></section></div>`;
}};

/* ---------- desenho ---------- */
/* não redesenha no meio de um toque, para o clique não se perder */
let pointer=false,dirty=false,pointerT;
const release=()=>{clearTimeout(pointerT);pointerT=setTimeout(()=>{pointer=false;if(dirty){dirty=false;render()}},0)};
addEventListener('pointerdown',()=>{pointer=true;clearTimeout(pointerT);pointerT=setTimeout(release,1500)},true);
addEventListener('pointerup',release,true);
addEventListener('pointercancel',release,true);
function render(){
  renderPomo();
  if(pointer){dirty=true;return}
  const v=current();
  const icon=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  $('nav').innerHTML=Object.entries(VIEWS).filter(([k])=>k!=='config').map(([k,[n,d]])=>`<a href="#${k}" ${k===v?'aria-current="page"':''}>${icon(d)}<span>${n}</span></a>`).join('');
  $('gear').innerHTML=icon(VIEWS.config[1])+`<span>${VIEWS.config[0]}</span>`;
  v==='config'?$('gear').setAttribute('aria-current','page'):$('gear').removeAttribute('aria-current');
  if(!ready&&!items.size){view.innerHTML=empty('Carregando seus dados…');return}
  const a=document.activeElement,fid=a&&view.contains(a)?a.id:'',typed=fid&&a.matches('textarea,input:not([type=checkbox]):not([type=file]),select')?a.value:null;
  const drafts=[...view.querySelectorAll('[data-draft]')].map(e=>[e.id,e.value]);
  let sel=null;try{if(fid&&a.selectionStart!=null)sel=[a.selectionStart,a.selectionEnd]}catch(e){}
  const note=v==='hoje'&&[...items.values()].some(i=>i.ex)?`<div class="note"><span>Há itens de <b>exemplo</b> na tela.</span><button data-act="undemo">Apagar exemplos</button></div>`:'';
  view.innerHTML=note+screens[v]();
  drafts.forEach(([id,val])=>{const e=$(id);if(e&&val!=='')e.value=val});
  if(fid){const e=$(fid);if(e){if(typed!==null&&e.value!==typed)e.value=typed;e.focus({preventScroll:true});if(sel)try{e.setSelectionRange(sel[0],sel[1])}catch(err){}}}
}
let toastT;
function toast(m){$('toast').textContent=m;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,3500)}

/* ---------- ações ---------- */
document.addEventListener('click',async e=>{
  if(!$('ppanel').hidden&&!e.target.closest('#ppanel,#pbtn'))showPomo(false);
  const b=e.target.closest('[data-act]');
  if(!b){if(st.armed){st.armed=null;render()}return}
  const{act,id,i,date,key,d}=b.dataset;
  if(!['del','stepdel','workdel'].includes(act))st.armed=null;
  if(act==='modo')setMode(b.dataset.m);
  else if(act==='open'){st.open=st.open===id?null:id;render()}
  else if(act==='past'){st.past=!st.past;render()}
  else if(act==='work'){st.work=b.dataset.w;render()}
  else if(act==='newtab'){st.newTab=!st.newTab;render();if(st.newTab)setTimeout(()=>$('nw-name')?.focus(),30)}
  else if(act==='workdel'){if(st.armed==='work'){st.armed=null;const gone=st.work;st.work='';put({...cfg(),works:works().filter(w=>w.id!==gone)})}else{st.armed='work';render()}}
  else if(act==='stepdone'||act==='stepup'||act==='stepdel'){
    const x=get(id);if(!x)return;const s=stepsOf(x).map(p=>({...p})),n=+i;if(!s[n])return;
    if(act==='stepdone')s[n].done=b.checked;
    else if(act==='stepup'){if(n>0)[s[n-1],s[n]]=[s[n],s[n-1]]}
    else if(st.armed!==id+':'+n){st.armed=id+':'+n;return render()}
    else{st.armed=null;s.splice(n,1)}
    put({...x,steps:s});
  }
  else if(act==='del'){if(st.armed===id){st.armed=null;del(id)}else{st.armed=id;render()}}
  else if(act==='toggle'){const x=get(id);if(x)put({...x,done:b.checked,doneAt:b.checked?today():''})}
  else if(act==='prio'){const t=today(),x=get('day-'+t)||{id:'day-'+t,k:'day',prios:[]},p=[0,1,2].map(n=>({...x.prios?.[n]}));p[i].done=b.checked;put({...x,prios:p,ex:false})}
  else if(act==='habit'){const h=get(id);if(!h)return;const log={...h.log};log[date]?delete log[date]:log[date]=1;put({...h,log})}
  else if(act==='week'){st.week=+d?st.week+ +d:0;render()}
  else if(act==='sweek'){st.sweek+=+d;render()}
  else if(act==='month'){st.month+=+d;render()}
  else if(act==='review'){st.review=!st.review;render()}
  else if(act==='step'){const x=get(key)||{id:key,k:'review',steps:[],notes:''},s=[0,1,2,3].map(n=>!!x.steps?.[n]);s[i]=b.checked;put({...x,steps:s})}
  else if(act==='planok'){const x=get(key)||{id:key,k:'plan',text:''};put({...x,done:b.checked})}
  else if(act==='proj'){st.proj=b.dataset.p;render()}
  else if(act==='pomopanel')showPomo($('ppanel').hidden);
  else if(act==='pomo'){if(pomo.end){pomo.left=pomoLeft();pomo.end=0}else pomo.end=Date.now()+pomoLeft()*1000;savePomo();renderPomo()}
  else if(act==='pomo-reset'){pomo.end=0;pomo.left=0;pomo.mode='foco';savePomo();renderPomo()}
  else if(act==='undemo'){[...items.values()].filter(x=>x.ex).forEach(x=>write(x.id,null));render()}
  else if(act==='export'){
    const text=JSON.stringify({app:'meu-rumo',items:[...items.values()]},null,1);
    if(downloads){try{await downloads.save({filename:`meu-rumo-backup-${today()}.json`,data:text});toast('Backup salvo.')}catch(err){if(err?.code!=='declined'){st.exportText=text;render()}}}
    else if(!window.claude){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=`meu-rumo-backup-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Backup salvo.')}
    else{st.exportText=text;render()}
  }
});
function saveField(el){
  const{field,id,key,i,date}=el.dataset,val=el.value;
  const keep=o=>write(o.id,o);
  if(field==='prio'){const x=get('day-'+date)||{id:'day-'+date,k:'day',prios:[]},p=[0,1,2].map(n=>({...x.prios?.[n]}));if((p[i].text||'')===val)return;p[i].text=val;put({...x,prios:p,ex:false})}
  else if(field==='plan'){const x=get(key)||{id:key,k:'plan',text:''};if(x.text!==val)keep({...x,text:val})}
  else if(field==='review'){const x=get(key)||{id:key,k:'review',steps:[],notes:''};if(x.notes!==val)keep({...x,notes:val})}
  else if(field==='obs'){const x=get(id);if(x&&(x.obs||'')!==val)keep({...x,ex:false,obs:val})}
  else if(field==='steptext'){const x=get(id);if(!x)return;const s=stepsOf(x).map(p=>({...p}));if(s[i]&&s[i].t!==val){s[i].t=val;keep({...x,ex:false,steps:s})}}
}
const timers=new Map();
const TEXT=['prio','plan','review','obs','steptext'];
view.addEventListener('input',e=>{const el=e.target;if(!TEXT.includes(el.dataset.field))return;clearTimeout(timers.get(el.id));timers.set(el.id,setTimeout(()=>saveField(el),900))});
view.addEventListener('change',async e=>{
  const el=e.target,{field,id}=el.dataset;if(!field)return;
  if(TEXT.includes(field)){clearTimeout(timers.get(el.id));saveField(el)}
  else if(field==='work'){const x=get(id);if(x)put({...x,work:el.value})}
  else if(field==='quad'){const x=get(id);if(x)put({...x,quad:+el.value||0})}
  else if(field==='pct'){const x=get(id);if(x)put({...x,pct:+el.value})}
  else if(field==='import'&&el.files[0]){
    if(!ready)return toast('Aguarde a sincronização terminar.');
    try{
      const data=JSON.parse(await el.files[0].text());
      const list=data.items.filter(x=>x&&typeof x.k==='string'&&/^[\w.-]{1,80}$/.test(x.id)&&!/^\.+$/.test(x.id)&&(x.k!=='deadline'||typeof x.due==='string'));
      list.forEach(x=>write(x.id,x));el.value='';render();toast(list.length+' itens importados.');
    }catch(err){toast('Arquivo inválido. Use um backup do Meu Rumo.')}
  }
});
view.addEventListener('submit',e=>{
  e.preventDefault();
  const f=e.target,kind=f.dataset.form,v=n=>($(n)?.value||'').trim(),base={id:uid()};
  let o;
  if(kind==='event')o={...base,k:'event',title:v('ev-title'),time:v('ev-time'),date:today()};
  if(kind==='block')o={...base,k:'block',title:v('bl-title'),date:v('bl-day'),start:v('bl-start'),end:v('bl-end')};
  if(kind==='task')o={...base,k:'task',title:v('tk-title'),quad:+v('tk-quad'),due:v('tk-due'),proj:v('tk-proj'),tag:v('tk-tag'),goal:v('tk-goal')};
  if(kind==='goal')o={...base,k:'goal',title:v('gl-title'),level:v('gl-level'),year:+v('gl-year'),parent:v('gl-parent'),pct:0};
  if(kind==='habit')o={...base,k:'habit',name:v('hb-name'),log:{}};
  if(kind==='action'){const type=f.elements.kind.value,when=v('ac-date');o={...base,k:type,title:v('ac-title'),work:f.elements.work?.value||'',time:v('ac-time'),[type==='deadline'?'due':'date']:when};if(!when)return}
  if(kind==='step'){
    const x=get(f.dataset.id),input=f.querySelector('input'),text=input.value.trim();if(!x||!text)return;
    if(!ready)return toast('Aguarde a sincronização terminar.');
    input.value='';put({...x,ex:false,steps:[...stepsOf(x),{t:text,done:false}]});return;
  }
  if(kind==='work'){
    const name=v('nw-name');if(!name)return;
    if(!ready)return toast('Aguarde a sincronização terminar.');
    const id=uid();$('nw-name').value='';st.work=id;st.newTab=false;put({...cfg(),works:[...works(),{id,name}]});return;
  }
  if(!o||!(o.title||o.name))return;
  if(!ready)return toast('Aguarde a sincronização terminar.');
  f.querySelectorAll('[data-draft]').forEach(x=>{if(x.matches('input:not([type=number])'))x.value=''});
  if(kind==='action'){st.open=o.id;if(st.work&&o.work!==st.work)st.work=''}
  put(o);
});
$('capture').addEventListener('submit',e=>{
  e.preventDefault();const title=$('cap').value.trim();if(!title)return;
  if(put({id:uid(),k:'task',title,quad:0})){$('cap').value='';toast('Anotado na caixa de entrada.')}
});
setInterval(()=>{
  if(!pomo.end)return;
  if(pomoLeft()>0){renderPomo();return}
  toast(pomo.mode==='foco'?'Foco concluído. Faça uma pausa.':'Pausa encerrada. Volte ao foco.');
  pomo.mode=pomo.mode==='foco'?'pausa':'foco';pomo.end=0;pomo.left=0;savePomo();renderPomo();
},500);
$('ppanel').addEventListener('change',e=>{
  const{field}=e.target.dataset;if(!field)return;
  const n=Math.min(120,Math.max(1,Math.round(+e.target.value)||1));
  if(!pomo.end){pomo.left=0;savePomo()}
  put({...cfg(),[field]:n});
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ppanel').hidden){showPomo(false);$('pbtn').focus()}});
let entraT;
addEventListener('hashchange',()=>{st.armed=null;showPomo(false);view.innerHTML='';render();scrollTo(0,0);view.classList.add('entra');clearTimeout(entraT);entraT=setTimeout(()=>view.classList.remove('entra'),450)});
render();boot();
})();
