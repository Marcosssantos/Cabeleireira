/* script.js — versão revisada para o seu HTML
   - Esconde admin até login
   - Todos os botões com event listeners corretos
   - Promoções visíveis ao cliente e editáveis no admin
   - Confirmação WhatsApp (cliente + salão)
   - Export CSV, feedback, histórico
   - Senha admin: Leia123
*/

/* ---------- CONFIG ---------- */
const ADMIN_PASSWORD = "Leia123";
const SALON_PHONE = "55XXXXXXXXXXX"; // opcional: substitua pelo número do salão (DDI + número, sem sinais)

/* ---------- STORAGE KEYS ---------- */
const KEY_AG = "vander_agend_v4";
const KEY_FB = "vander_feedback_v4";
const KEY_PROMO = "vander_promo_v4";

/* ---------- HELPERS ---------- */
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));
const uid = () => Math.random().toString(36).slice(2,9);
const esc = s => String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function normalizePhoneForWa(raw){
    if(!raw) return '';
    let digits = String(raw).replace(/\D/g,'');
    digits = digits.replace(/^0+/,'');
    if(digits.startsWith('55')) return digits;
    if(digits.length === 10 || digits.length === 11) return '55' + digits;
    if(digits.length <= 9) return '55' + digits;
    return digits;
}
function waLink(phoneNormalized, message){
    return `https://wa.me/${phoneNormalized}?text=${encodeURIComponent(message)}`;
}

/* ---------- App state ---------- */
let agendamentos = JSON.parse(localStorage.getItem(KEY_AG) || "[]");
let feedbacks = JSON.parse(localStorage.getItem(KEY_FB) || "[]");
let promo = localStorage.getItem(KEY_PROMO) || "";

/* ---------- Elements (assigned after DOM ready) ---------- */
let adminWrapper, openAdminLoginBtn, modalBackdrop, modalLoginBtn, modalClose, adminSenha, modalMsg;
let agForm, nomeIn, telIn, dataIn, horaIn, servicoIn, durIn, obsIn, autoOpenWa, mensagemAgendamento;
let listaAgendamentos, textoDiaAtual, semAgendamentosMsg, clientPromotions;
let feedbackForm, fbNome, fbNota, fbTexto, feedbackList;
let salvarPromoBtn, novaPromocao, promoText;
let exportCsvBtn, openLoginSmall, miniLista, historicoList;

/* ---------- Init ---------- */
document.addEventListener('DOMContentLoaded', () => {
    // assign elements
    adminWrapper = $('#adminWrapper');
    openAdminLoginBtn = $('#openAdminLoginBtn');
    modalBackdrop = $('#modalBackdrop');
    modalLoginBtn = $('#modalLoginBtn');
    modalClose = $('#modalClose');
    adminSenha = $('#adminSenha');
    modalMsg = $('#modalMsg');

    agForm = $('#agendamentoForm');
    nomeIn = $('#nome'); telIn = $('#telefone'); dataIn = $('#data'); horaIn = $('#hora');
    servicoIn = $('#servico'); durIn = $('#duracao'); obsIn = $('#observacoes'); autoOpenWa = $('#autoOpenWa');
    mensagemAgendamento = $('#mensagemAgendamento');

    listaAgendamentos = $('#listaAgendamentos');
    textoDiaAtual = $('#textoDiaAtual'); semAgendamentosMsg = $('#semAgendamentosMsg');
    clientPromotions = $('#clientPromotions');

    feedbackForm = $('#feedbackForm'); fbNome = $('#fbNome'); fbNota = $('#fbNota'); fbTexto = $('#fbTexto');
    feedbackList = $('#feedbackList');

    salvarPromoBtn = $('#salvarPromo'); novaPromocao = $('#novaPromocao'); promoText = $('#promoText');

    exportCsvBtn = $('#exportCsv'); openLoginSmall = $('#openLoginSmall'); miniLista = $('#miniLista');
    historicoList = $('#historicoList');

    // set today's date
    if(dataIn) dataIn.value = new Date().toISOString().slice(0,10);

    bindEvents();
    renderAll();
});

/* ---------- Bind events ---------- */
function bindEvents(){
    if(agForm) agForm.addEventListener('submit', onSubmitAgendamento);
    if(feedbackForm) feedbackForm.addEventListener('submit', onSubmitFeedback);
    if(openAdminLoginBtn) openAdminLoginBtn.addEventListener('click', showModal);
    if(openLoginSmall) openLoginSmall.addEventListener('click', logoutAdmin); // acts as logout when admin visible
    if(modalLoginBtn) modalLoginBtn.addEventListener('click', onAdminLogin);
    if(modalClose) modalClose.addEventListener('click', hideModal);
    if(salvarPromoBtn) salvarPromoBtn.addEventListener('click', onSalvarPromo);
    if(exportCsvBtn) exportCsvBtn.addEventListener('click', onExportCsv);
    if(dataIn) dataIn.addEventListener('change', () => renderListForDate(dataIn.value));
    if($('#waOpenBtn')) $('#waOpenBtn').addEventListener('click', onOpenWa);
    if($('#waCopyBtn')) $('#waCopyBtn').addEventListener('click', onCopyWa);
    if($('#waCloseBtn')) $('#waCloseBtn').addEventListener('click', hideWaModal);

    // tabs in admin (delegated)
    $$('.tab').forEach(t => t.addEventListener('click', onAdminTabClick));
}

/* ---------- Renderers ---------- */
function renderAll(){
    renderClientPromotions();
    renderListForDate(dataIn ? dataIn.value : new Date().toISOString().slice(0,10));
    renderFeedbackList();
    renderMiniList(); // admin mini (hidden until login)
    renderHistorico();
    renderAdminPromoText();
    // show/hide admin wrapper depending on session flag
    const authed = sessionStorage.getItem('vander_admin_auth') === '1';
    if(adminWrapper) adminWrapper.style.display = authed ? 'block' : 'none';
}

function renderClientPromotions(){
    if(!clientPromotions) return;
    const p = localStorage.getItem(KEY_PROMO) || promo || '';
    if(!p) {
        clientPromotions.innerHTML = `<div class="empty-state">Sem promoções no momento.</div>`;
        return;
    }
    clientPromotions.innerHTML = `<div class="promo-item"><div class="promo-text">${esc(p)}</div></div>`;
}

function renderAdminPromoText(){
    if(promoText) promoText.textContent = promo || 'Nenhuma promoção cadastrada.';
}

function renderListForDate(dateISO){
    if(!listaAgendamentos) return;
    const list = agendamentos.filter(a=>a.data === dateISO).sort((a,b)=> a.hora.localeCompare(b.hora));
    listaAgendamentos.innerHTML = '';
    if(list.length === 0){ if(semAgendamentosMsg) semAgendamentosMsg.style.display = 'block'; }
    else {
        if(semAgendamentosMsg) semAgendamentosMsg.style.display = 'none';
        list.forEach(item => {
            const li = document.createElement('div');
            li.className = 'list-item';
            li.innerHTML = `
                <div>
                    <div class="list-item-header">${esc(item.nome)}</div>
                    <div class="list-item-sub">${esc(item.servico)} — ${item.hora}</div>
                </div>
                <div>
                    <div class="list-item-sub">${esc(item.telefone || '—')}</div>
                    <div class="list-item-sub">${item.obs ? esc(item.obs) : ''}</div>
                </div>
                <div class="list-item-actions">
                    <div class="badge">${item.dur}m</div>
                </div>
            `;
            listaAgendamentos.appendChild(li);
        });
    }
    if(textoDiaAtual) textoDiaAtual.textContent = `${formatDateReadable(dateISO)} — ${list.length} agendamento(s)`;
}

function renderFeedbackList(){
    if(!feedbackList) return;
    feedbackList.innerHTML = '';
    if(feedbacks.length === 0){
        feedbackList.innerHTML = `<div class="empty-state">Sem feedbacks ainda.</div>`;
        return;
    }
    feedbacks.slice().reverse().forEach(f=>{
        const el = document.createElement('div');
        el.className = 'feedback-item';
        el.innerHTML = `<div class="feedback-name">${esc(f.nome || 'Anônimo')}</div><div class="feedback-rating">Nota: ${f.nota}</div><div style="margin-top:6px">${esc(f.text)}</div>`;
        feedbackList.appendChild(el);
    });
}

function renderMiniList(){
    if(!miniLista) return;
    const upcoming = agendamentos.slice().filter(a => new Date(a.data + 'T' + a.hora) >= new Date()).sort((a,b)=> (a.data===b.data? a.hora.localeCompare(b.hora) : a.data.localeCompare(b.data))).slice(0,6);
    miniLista.innerHTML = '';
    if(upcoming.length === 0){ miniLista.innerHTML = `<div class="empty-state">Sem agendamentos futuros.</div>`; return; }
    const authed = sessionStorage.getItem('vander_admin_auth') === '1';
    upcoming.forEach(a=>{
        const it = document.createElement('div');
        it.className = 'list-item';
        // if admin: show edit/cancel buttons; if client: simple view (this is admin area so buttons expected only when authed)
        it.innerHTML = `<div><div class="list-item-header">${esc(a.nome)}</div><div class="list-item-sub">${a.data} • ${a.hora}</div></div><div class="list-item-sub">${esc(a.servico)}</div><div class="list-item-actions"><div class="badge">${a.dur}m</div>`;
        if(authed){
            it.innerHTML += `<div style="display:flex;gap:6px;margin-left:8px"><button class="btn btn-ghost btn-sm" data-action="editar" data-id="${a.id}">Editar</button><button class="btn btn-danger btn-sm" data-action="cancelar" data-id="${a.id}">Cancelar</button></div>`;
        }
        it.innerHTML += `</div>`;
        miniLista.appendChild(it);
    });

    // attach handlers for admin actions (delegation)
    if(authed){
        miniLista.querySelectorAll('button[data-action]').forEach(btn => btn.addEventListener('click', onAdminMiniAction));
    }
}

function renderHistorico(){
    if(!historicoList) return;
    const past = agendamentos.slice().filter(a=> new Date(a.data + 'T' + a.hora) < new Date()).sort((a,b)=> b.data.localeCompare(a.data));
    historicoList.innerHTML = '';
    if(past.length === 0){ historicoList.innerHTML = `<div class="empty-state">Nenhum histórico.</div>`; return; }
    past.slice(0,30).forEach(p => {
        const el = document.createElement('div');
        el.className = 'list-item';
        el.innerHTML = `<div><div class="list-item-header">${esc(p.nome)}</div><div class="list-item-sub">${p.data} • ${p.hora}</div></div><div class="list-item-sub">${esc(p.servico)}</div><div class="list-item-actions"><div class="badge">${p.dur}m</div></div>`;
        historicoList.appendChild(el);
    });
}

/* ---------- Date formatting ---------- */
function formatDateReadable(dateISO){
    if(!dateISO) return '';
    const dt = new Date(dateISO + 'T00:00:00');
    return dt.toLocaleDateString('pt-BR', { day:'2-digit', month:'long', year:'numeric' });
}

/* ---------- Conflict detection ---------- */
function hasConflict(dateISO, hora, dur, idToIgnore=null){
    if(!hora) return false;
    const [h,m] = hora.split(':').map(Number);
    const start = h*60 + m;
    const end = start + Number(dur);
    return agendamentos.some(i=>{
        if(i.data !== dateISO) return false;
        if(idToIgnore && i.id === idToIgnore) return false;
        const [ih,im] = i.hora.split(':').map(Number);
        const istart = ih*60 + im;
        const iend = istart + Number(i.dur);
        return (start < iend && end > istart);
    });
}

/* ---------- Handlers ---------- */
function onSubmitAgendamento(e){
    e.preventDefault();
    const nome = nomeIn.value.trim();
    const telefone = telIn.value.trim();
    const data = dataIn.value;
    const hora = horaIn.value;
    const servico = servicoIn.value;
    const dur = durIn.value || 60;
    const obs = obsIn.value.trim();
    const autoOpen = autoOpenWa.checked;

    if(!nome || !telefone || !data || !hora || !servico){
        showMessage('Preencha todos os campos obrigatórios.', 'error');
        return;
    }
    if(hasConflict(data, hora, dur)){
        showMessage('Conflito de horário detectado. Escolha outro horário.', 'error');
        return;
    }

    const item = { id: uid(), nome, telefone, data, hora, dur, servico, obs, createdAt: new Date().toISOString(), status: 'Agendado' };
    agendamentos.push(item);
    localStorage.setItem(KEY_AG, JSON.stringify(agendamentos));

    showMessage('Agendamento salvo com sucesso.', 'success');
    renderListForDate(dataIn.value);
    renderMiniList();

    // Prepare WA
    const message = buildWhatsAppMessage(item);
    const clientPhone = normalizePhoneForWa(telefone);
    const salonPhone = SALON_PHONE ? normalizePhoneForWa(SALON_PHONE) : '';

    showWaModal(clientPhone, salonPhone, message, autoOpen);

    agForm.reset();
    dataIn.value = new Date().toISOString().slice(0,10);
}

function onSubmitFeedback(e){
    e.preventDefault();
    const nome = fbNome.value.trim();
    const nota = fbNota.value;
    const text = fbTexto.value.trim();
    if(!text){ showMessage('Escreva um comentário.', 'error'); return; }
    const item = { id: uid(), nome, nota, text, createdAt: new Date().toISOString() };
    feedbacks.push(item);
    localStorage.setItem(KEY_FB, JSON.stringify(feedbacks));
    renderFeedbackList();
    fbNome.value=''; fbTexto.value=''; fbNota.value='5';
    showMessage('Obrigado pelo feedback!', 'success');
}

/* ---------- Admin modal ---------- */
function showModal(){
    if(!modalBackdrop) return;
    modalBackdrop.style.display = 'flex';
    modalBackdrop.classList.add('show');
    adminSenha.value = '';
    modalMsg.style.display = 'none';
    adminSenha.focus();
}
function hideModal(){
    if(!modalBackdrop) return;
    modalBackdrop.style.display = 'none';
    modalBackdrop.classList.remove('show');
    modalMsg.style.display = 'none';
}
function onAdminLogin(){
    const v = adminSenha.value.trim();
    if(v === ADMIN_PASSWORD){
        sessionStorage.setItem('vander_admin_auth', '1');
        hideModal();
        // reveal admin wrapper
        if(adminWrapper) adminWrapper.style.display = 'block';
        renderAll();
        alert('Acesso administrativo concedido.');
    } else {
        modalMsg.style.display = 'block';
        modalMsg.className = 'message message-error';
        modalMsg.textContent = 'Senha incorreta';
        adminSenha.focus();
    }
}
function logoutAdmin(){
    sessionStorage.removeItem('vander_admin_auth');
    if(adminWrapper) adminWrapper.style.display = 'none';
    renderAll();
    alert('Logout efetuado.');
}

/* ---------- Admin tabs ---------- */
function onAdminTabClick(e){
    const t = e.currentTarget;
    $$('.tab').forEach(x=>x.classList.remove('active'));
    t.classList.add('active');
    const panel = t.dataset.panel;
    ['clientes','feedbacks','historico','promocoes'].forEach(id=>{
        const el = document.getElementById(id);
        if(!el) return;
        if(id === panel) el.classList.add('active'); else el.classList.remove('active');
    });
}

/* ---------- Admin mini actions ---------- */
function onAdminMiniAction(e){
    const btn = e.currentTarget;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    if(action === 'editar') openAdminEdit(id);
    if(action === 'cancelar') {
        if(!confirm('Deseja cancelar este agendamento?')) return;
        agendamentos = agendamentos.filter(a=>a.id !== id);
        localStorage.setItem(KEY_AG, JSON.stringify(agendamentos));
        renderMiniList();
        renderListForDate(dataIn.value);
        showMessage('Agendamento cancelado.', 'success');
    }
}

function openAdminEdit(id){
    const item = agendamentos.find(a=>a.id === id);
    if(!item) { alert('Agendamento não encontrado.'); return; }
    // prompt-based (quick) editor; can be replaced by modal later
    const nome = prompt('Nome', item.nome);
    if(nome === null) return;
    const tel = prompt('Telefone', item.telefone || '');
    if(tel === null) return;
    const data = prompt('Data (YYYY-MM-DD)', item.data);
    if(data === null) return;
    const hora = prompt('Hora (HH:MM)', item.hora);
    if(hora === null) return;
    const serv = prompt('Serviço', item.servico);
    if(serv === null) return;
    const dur = prompt('Duração (min)', item.dur);
    if(dur === null) return;
    const obs = prompt('Observações', item.obs || '');
    if(obs === null) return;

    if(hasConflict(data, hora, dur, id)){
        alert('Conflito detectado com outro agendamento. Operação abortada.');
        return;
    }

    item.nome = nome; item.telefone = tel; item.data = data; item.hora = hora; item.servico = serv; item.dur = dur; item.obs = obs;
    localStorage.setItem(KEY_AG, JSON.stringify(agendamentos));
    renderMiniList();
    renderListForDate(dataIn.value);
    showMessage('Agendamento atualizado.', 'success');
}

/* ---------- Promoções admin ---------- */
function onSalvarPromo(){
    const txt = novaPromocao.value.trim();
    if(!txt){ alert('Digite uma promoção.'); return; }
    promo = txt;
    localStorage.setItem(KEY_PROMO, promo);
    renderAdminPromoText();
    renderClientPromotions();
    novaPromocao.value = '';
    showMessage('Promoção salva.', 'success');
}

/* ---------- WhatsApp modal ---------- */
function buildWhatsAppMessage(item){
    const lines = [];
    lines.push(`Olá ${item.nome}, tudo bem? 👋`);
    lines.push(`Seu agendamento foi confirmado:`);
    lines.push(`• Serviço: ${item.servico}`);
    lines.push(`• Data: ${formatDateReadable(item.data)}`);
    lines.push(`• Horário: ${item.hora} (${item.dur} minutos)`);
    if(item.obs) lines.push(`• Observações: ${item.obs}`);
    lines.push('');
    lines.push('Aguardamos você! 💇‍♀️');
    lines.push('Vanderleia — Salão');
    return lines.join('\n');
}

function showWaModal(clientPhone, salonPhone, message, autoOpen=false){
    const wb = $('#waBackdrop');
    if(!wb) return;
    wb.style.display = 'flex'; wb.classList.add('show');
    if($('#waMessage')) $('#waMessage').value = message;
    wb.dataset.client = clientPhone || '';
    wb.dataset.salon = salonPhone || '';
    if(autoOpen){
        if(clientPhone) window.open(waLink(clientPhone, message), '_blank');
        if(salonPhone) setTimeout(()=> window.open(waLink(salonPhone, `Novo agendamento:\n\n${message}`), '_blank'), 420);
    }
}

function hideWaModal(){
    const wb = $('#waBackdrop');
    if(!wb) return;
    wb.style.display = 'none'; wb.classList.remove('show');
    wb.dataset.client = ''; wb.dataset.salon = '';
}

async function onCopyWa(){
    const m = $('#waMessage');
    if(!m) return;
    try { await navigator.clipboard.writeText(m.value); alert('Mensagem copiada.'); } catch(e){ alert('Não foi possível copiar. Faça manualmente.'); }
}
function onOpenWa(){
    const wb = $('#waBackdrop');
    if(!wb) return;
    const client = wb.dataset.client || '';
    const salon = wb.dataset.salon || '';
    const msg = $('#waMessage') ? $('#waMessage').value : '';
    if(client) window.open(waLink(client, msg), '_blank'); else window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    if(salon) setTimeout(()=> window.open(waLink(salon, `Novo agendamento recebido:\n\n${msg}`), '_blank'), 380);
}

/* ---------- Export CSV ---------- */
function onExportCsv(){
    if(agendamentos.length === 0){ alert('Nenhum agendamento para exportar.'); return; }
    const header = ['ID','Nome','Telefone','Data','Hora','Duração','Serviço','Observações','Status','CriadoEm'];
    const rows = agendamentos.map(a=>[a.id,a.nome||'',a.telefone||'',a.data,a.hora,a.dur,a.servico,a.obs||'',a.status,a.createdAt]);
    const csv = [header.join(','), ...rows.map(r => r.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'agendamentos_vanderleia.csv'; a.click(); URL.revokeObjectURL(url);
}

/* ---------- Utility: show message ---------- */
function showMessage(text, type='success'){
    if(!mensagemAgendamento) return;
    mensagemAgendamento.style.display = 'inline-flex';
    mensagemAgendamento.textContent = text;
    mensagemAgendamento.className = 'message ' + (type === 'success' ? 'message-success' : 'message-error');
    setTimeout(()=> { mensagemAgendamento.style.display = 'none'; }, 3800);
}

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e => {
    if(e.key === 'Escape'){ hideModal(); hideWaModal(); }
});

/* ---------- initial seed if empty ---------- */
(function seed(){
    if(agendamentos.length === 0){
        const today = new Date().toISOString().slice(0,10);
        agendamentos.push({ id: uid(), nome: "Hora do Culto", telefone: "5511999999999", data: today, hora: "18:30", dur: 120, servico: "Marque outro horario", obs: "Mande uma msg", createdAt: new Date().toISOString(), status: 'Agendado' });
        localStorage.setItem(KEY_AG, JSON.stringify(agendamentos));
    }
    if(feedbacks.length === 0){
        feedbacks.push({ id: uid(), nome: "Ana", nota: 5, text: "Ótimo atendimento!", createdAt: new Date().toISOString() });
        localStorage.setItem(KEY_FB, JSON.stringify(feedbacks));
    }
})();


