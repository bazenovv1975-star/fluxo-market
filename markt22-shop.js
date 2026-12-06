/* MARKT — server-backed fixed-price virtual catalogue. */
(() => {
  'use strict';
  const market=document.getElementById('market');
  const header=market?.querySelector('.head');
  if(!header || typeof showSheet!=='function' || typeof cloudRaw!=='function' || document.getElementById('marktShopButton')) return;
  const button=document.createElement('button');
  button.id='marktShopButton';
  button.type='button';
  button.className='secondary';
  button.textContent='Магазин';
  header.append(button);
  const supported=()=>location.origin==='https://markt-server.bazenovv1975.workers.dev';
  const node=(tag,value,cls)=>{
    const element=document.createElement(tag);
    if(value!==undefined) element.textContent=String(value);
    if(cls) element.className=cls;
    return element;
  };
  async function request(path,raw,data){
    if(!supported() || !raw || cloudRaw()!==raw) throw new Error('launch');
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const headers={'X-Markt-Init':raw};
      if(data!==undefined) headers['Content-Type']='application/json';
      const res=await fetch(path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data),credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});
      const result=await res.json();
      if(cloudRaw()!==raw) throw new Error('launch');
      if(!res.ok) throw new Error(String(res.status));
      return result;
    }finally{clearTimeout(timeout)}
  }
  let serial=0;
  async function openShop(){
    const generation=++serial, raw=cloudRaw();
    showSheet('Магазин','<div id="marktShopContent" aria-live="polite"><p>Загрузка магазина…</p></div>');
    const root=document.getElementById('marktShopContent');
    const current=()=>generation===serial&&root.isConnected&&cloudRaw()===raw;
    const note=t=>root.replaceChildren(node('p',t));
    if(!supported()||!raw){note('Открой MARKT через бота FluxoGram для доступа к магазину.');return}
    try{
      const [catalog,history,wallet]=await Promise.all([
        request('/api/shop/catalog',raw),
        request('/api/shop/purchases',raw),
        request('/api/wallet',raw)
      ]);
      if(!current())return;
      if(!Array.isArray(catalog.products)||!Array.isArray(history.purchases)||!Number.isSafeInteger(wallet.balance)||wallet.balance<0) throw new Error('invalid');
      const owned=new Set(history.purchases.map(p=>String(p.product_id)));
      let busy=false;
      root.replaceChildren(node('h3','Баланс: '+wallet.balance.toLocaleString('ru-RU')+' баллов'),node('p','Виртуальные предметы MARKT по фиксированной цене. Не являются подарками FluxoGram.','muted'));
      const status=node('p','');
      status.setAttribute('role','status');
      root.append(status);
      if(!catalog.products.length)root.append(node('p','Доступных товаров пока нет.'));
      const controls=[];
      for(const p of catalog.products){
        if(typeof p.product_id!=='string'||typeof p.title!=='string'||!Number.isSafeInteger(p.price)||p.price<=0)continue;
        const row=node('div',undefined,'sheetrow');
        const info=node('div');
        info.style.flex='1';
        info.append(node('h3',p.title),node('p',p.price.toLocaleString('ru-RU')+' баллов'));
        const buy=node('button',owned.has(p.product_id)?'Куплено':wallet.balance<p.price?'Недостаточно баллов':'Купить','secondary');
        buy.type='button';
        buy.disabled=owned.has(p.product_id)||wallet.balance<p.price;
        controls.push(buy);
        buy.onclick=()=>{
          if(busy||!current())return;
          if(buy.dataset.confirm!=='1'){
            for(const b of controls){if(b.dataset.confirm==='1'){delete b.dataset.confirm;b.textContent='Купить'}}
            buy.dataset.confirm='1';
            buy.textContent='Подтвердить';
            status.textContent='Подтверди покупку: '+p.title+' за '+p.price+' баллов.';
            return;
          }
          busy=true;
          for(const b of controls)b.disabled=true;
          status.textContent='Проверка покупки…';
          (async()=>{
            try{
              const result=await request('/api/shop/buy',raw,{product_id:p.product_id});
              if(!current())return;
              if(!result.purchase||String(result.purchase.product_id)!==p.product_id)throw new Error('invalid');
              await openShop();
              if(cloudRaw()===raw){window.dispatchEvent(new Event('focus'));if(typeof toast==='function')toast('Покупка сохранена')}
            }catch{
              if(!current())return;
              await openShop();
              if(cloudRaw()===raw&&typeof toast==='function')toast('Проверь историю покупок. Операция могла не завершиться.');
            }
          })();
        };
        row.append(info,buy);
        root.append(row);
      }
      root.append(node('h3','История покупок'));
      if(!history.purchases.length)root.append(node('p','Покупок пока нет.','muted'));
      for(const p of history.purchases){
        const title=catalog.products.find(x=>String(x.product_id)===String(p.product_id))?.title||'Предмет #'+String(p.product_id);
        root.append(node('p',title+' · '+String(p.price)+' баллов'));
      }
    }catch{
      if(current())note('Не удалось загрузить магазин. Открой приложение заново.');
    }
  }
  button.addEventListener('click',openShop);
})();
