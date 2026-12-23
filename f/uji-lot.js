function lihatLot(){return !(typeof OL!=='undefined'&&OL.sess)||['admin','gudang'].includes(OL.role)}
function lotOwner(){return !(typeof OL!=='undefined'&&OL.sess)||OL.role==='admin'}
function canLot(){return lihatLot()&&!(typeof OL!=='undefined'&&OL.readonly)}
const LOT_KB=['','Cek fisik dulu','Tahan, jangan dijual','Percepat jual','Retur ke pemasok','Musnahkan'];
function lotDays(exp){return Math.round((new Date(exp+'T00:00:00')-new Date(todayISO()+'T00:00:00'))/864e5)}
function lotAlloc(){
  const by={};(S.lot||[]).forEach(l=>{(by[l.sku]=by[l.sku]||[]).push(l)});const out=[];
  Object.keys(by).forEach(sku=>{
    const L=by[sku].slice().sort((a,b)=>a.exp<b.exp?-1:a.exp>b.exp?1:0),tot=L.reduce((a,l)=>a+l.qty,0),inv=D.inv[sku]?D.inv[sku].qty:0;
    let used=Math.max(0,tot-Math.max(0,inv));
    L.forEach(l=>{const take=Math.min(used,l.qty);used-=take;const rem=l.qty-take;if(rem>0)out.push({id:l.id,sku,lot:l.lot,exp:l.exp,prod:l.prod||'',kb:l.kb||'',foto:!!l.foto,qty:l.qty,rem})});
  });
  return out.sort((a,b)=>a.exp<b.exp?-1:a.exp>b.exp?1:0);
}
function lotStat(exp){const d=lotDays(exp);return d<0?['err','Kedaluwarsa',d]:d<=90?['warn','≤ 90 hari',d]:d<=180?['info','≤ 180 hari',d]:['ok','Aman',d]}
/* barang berstok yang mestinya bertanggal (bukan alat) tetapi belum dicatat, atau baru sebagian */
function lotBelum(){const n={};(S.lot||[]).forEach(l=>{n[l.sku]=(n[l.sku]||0)+l.qty});
  return S.sku.filter(s=>D.inv[s.sku]&&D.inv[s.sku].qty>0&&!/alat|mulsa|polybag|sprayer|jasa|hasil/i.test((s.kategori||'')+' '+s.nama)).map(s=>({sku:s.sku,nama:s.nama,stok:D.inv[s.sku].qty,cat:Math.min(n[s.sku]||0,D.inv[s.sku].qty)})).filter(x=>x.cat<x.stok).sort((a,b)=>a.nama.localeCompare(b.nama))}
function lotRingkas(){const A=lotAlloc(),h=(a,b)=>A.filter(x=>{const d=lotDays(x.exp);return d>=a&&d<=b});return {A,ex:h(-99999,-1),d90:h(0,90),d180:h(91,180),belum:lotBelum()}}
const lotNama=x=>{const s=skuOf(x.sku);return s?s.nama:x.sku};
function lotCard(){
  if(!lihatLot())return '';
  const R=lotRingkas();
  return `<div class="card" style="margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Kedaluwarsa & Batch</b><span class="small muted">🔒 Data internal · ${R.A.length} catatan · ${R.belum.length} barang berstok belum lengkap</span>${R.ex.length?badge('err',R.ex.length+' kedaluwarsa'):''}${R.d90.length?badge('warn',R.d90.length+' ≤ 90 hari'):''}${R.d180.length?badge('info',R.d180.length+' ≤ 180 hari'):''}<button class="btn sm" style="margin-left:auto" data-act="lot-kelola">Kelola</button></div>`;
}
const _stok0=PAGES.stok;
PAGES.stok=()=>{const p=_stok0();p.html=lotCard()+p.html;return p};
const _dashLot=PAGES.dashboard;
PAGES.dashboard=()=>{const p=_dashLot.apply(this,arguments);try{
  if(lotOwner()){const R=lotRingkas(),W=R.ex.concat(R.d90,R.d180);if(W.length)p.html=`<div class="card" style="margin-bottom:12px;border-left:4px solid ${R.ex.length?'#d92d20':'#f79009'}"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>Peringatan kedaluwarsa</b><span class="small muted">🔒 Hanya owner/admin</span><button class="btn sm" style="margin-left:auto" data-act="lot-kelola">Atur kebijakan</button></div>${W.slice(0,5).map(x=>{const st=lotStat(x.exp);return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">${badge(st[0],st[1])}<span>${esc(lotNama(x))}</span><span class="small muted">${fmtTgl(x.exp)} · ${st[2]<0?'lewat '+num(-st[2])+' hari':num(st[2])+' hari lagi'}${x.kb?' · '+esc(x.kb):' · belum ada kebijakan'}</span></div>`}).join('')}${W.length>5?`<div class="small muted" style="margin-top:8px">dan ${W.length-5} lainnya</div>`:''}</div>`+p.html}
}catch(e){}return p};
function lotBody(){
  const A=lotAlloc(),can=canLot(),B=lotBelum();
  return `${can?`${skuDatalist()}<div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div class="field" style="flex:2;min-width:200px"><label class="lbl" for="lt-sku">Produk (ketik nama atau SKU)</label><input class="in" id="lt-sku" list="skulist" placeholder="Ketik untuk mencari…"></div><div class="field"><label class="lbl" for="lt-exp">Kedaluwarsa</label><input class="in" id="lt-exp" type="date"></div><div class="field" style="min-width:90px"><label class="lbl" for="lt-qty">Jumlah</label><input class="in" id="lt-qty" type="number" min="1" placeholder="0"></div><div class="field" style="min-width:110px"><label class="lbl" for="lt-lot">No. batch (boleh kosong)</label><input class="in" id="lt-lot" placeholder="mis. A123"></div><div class="field"><label class="lbl" for="lt-prod">Produksi (boleh kosong)</label><input class="in" id="lt-prod" type="date"></div><button class="btn pri" data-act="lot-add">Tambah</button></div>`:'<div class="note">Peran ini hanya bisa melihat.</div>'}
  <div class="note" style="margin:10px 0">🔒 Data internal IMAGRITAMA: tidak tampil di website, katalog WhatsApp, Shopee, maupun jawaban asisten. Sisa dihitung otomatis: penjualan dianggap mengambil barang yang paling cepat kedaluwarsa lebih dulu. Bila di kemasan hanya tertulis bulan, isi tanggal terakhir bulan itu.</div>
  <div class="scroll" style="max-height:46vh"><table class="tbl"><thead><tr><th>Produk</th><th>Batch</th><th>Kedaluwarsa</th><th class="r">Sisa</th><th>Status</th><th>Kebijakan</th><th></th></tr></thead><tbody>${A.map(x=>{const st=lotStat(x.exp);return `<tr><td>${esc(lotNama(x))}<div class="small muted">${esc(x.sku)}${x.foto?' · dari foto kemasan, stok lain belum dicek':''}</div></td><td>${esc(x.lot||'-')}${x.prod?`<div class="small muted">produksi ${fmtTgl(x.prod)}</div>`:''}</td><td>${fmtTgl(x.exp)}</td><td class="r">${num(x.rem)}<span class="small muted"> / ${num(x.qty)}</span></td><td>${badge(st[0],st[1])}</td><td>${lotOwner()&&can?`<select class="in" data-chg="lot-kb" data-id="${esc(x.id)}" aria-label="Kebijakan">${LOT_KB.map(k=>`<option value="${esc(k)}"${k===x.kb?' selected':''}>${esc(k||'Belum ditentukan')}</option>`).join('')}</select>`:esc(x.kb||'-')}</td><td class="r">${can?`<button class="btn sm danger" data-act="lot-del" data-id="${esc(x.id)}" aria-label="Hapus catatan">✕</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="7" class="empty">Belum ada catatan dengan sisa stok.</td></tr>'}</tbody></table></div>
  <details style="margin-top:10px"><summary><b>${B.length} barang berstok belum dicatat lengkap</b></summary><div class="scroll" style="max-height:30vh"><table class="tbl"><thead><tr><th>Produk</th><th class="r">Stok</th><th class="r">Sudah dicatat</th></tr></thead><tbody>${B.map(x=>`<tr><td>${esc(x.nama)}<div class="small muted">${esc(x.sku)}</div></td><td class="r">${num(x.stok)}</td><td class="r">${num(x.cat)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function lotRefresh(){const b=document.getElementById('mbody');if(b&&b.querySelector('.tbl'))b.innerHTML=lotBody();refresh()}
ACT['lot-kelola']=()=>{if(!lihatLot())return toast('Data ini hanya untuk owner, admin, dan gudang',true);openModal('Kedaluwarsa & Batch',lotBody(),'<button class="btn pri" data-act="close">Selesai</button>','lg')};
ACT['lot-add']=()=>{
  if(!canLot())return toast('Peran ini tidak boleh mengubah catatan',true);
  const s=parseSku($('#lt-sku').value),lot=($('#lt-lot').value||'').trim(),qty=Math.floor(+$('#lt-qty').value),exp=$('#lt-exp').value,prod=$('#lt-prod').value||'';
  if(!s)return toast('Pilih produk dari daftar',true);if(!exp||isNaN(new Date(exp)))return toast('Isi tanggal kedaluwarsa',true);if(!(qty>0))return toast('Jumlah harus lebih dari 0',true);if(prod&&prod>exp)return toast('Tanggal produksi melewati kedaluwarsa',true);
  S.lot=S.lot||[];const sama=S.lot.find(l=>l.sku===s.sku&&l.exp===exp&&(l.lot||'')===lot);
  if(sama&&!sama.foto)return toast('Batch yang sama sudah tercatat. Hapus dulu bila jumlahnya berubah',true);
  if(sama){sama.qty=qty;delete sama.foto;if(prod)sama.prod=prod}else S.lot.push({id:uid(),sku:s.sku,lot,exp,prod,qty,tgl:todayISO()});
  AUD('Kedaluwarsa','Catatan '+s.sku+' × '+qty,s.sku);
  if(commit()===false)return;toast('Tersimpan');lotRefresh();
};
ACT['lot-del']=t=>{if(!canLot())return;const l=(S.lot||[]).find(x=>x.id===t.dataset.id);if(!l)return;S.lot=S.lot.filter(x=>x.id!==l.id);AUD('Kedaluwarsa','Hapus catatan '+l.sku,l.sku);if(commit()===false)return;toast('Catatan dihapus');lotRefresh()};
ACT['lot-kb']=t=>{if(!lotOwner()||!canLot())return;const l=(S.lot||[]).find(x=>x.id===t.dataset.id);if(!l||!LOT_KB.includes(t.value))return;l.kb=t.value;AUD('Kedaluwarsa','Kebijakan '+l.sku+': '+(t.value||'belum ditentukan'),l.sku);if(commit()===false)return;toast('Kebijakan tersimpan');lotRefresh()};
