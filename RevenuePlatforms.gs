/** Optional financial API integrations: Gumroad and YouTube Analytics.
 * No requests without user-supplied credentials. No customer or payout destination data is stored or sent.
 */
function revProp_(k){return String(PropertiesService.getScriptProperties().getProperty(k)||'').trim();}
function revEnabled_(){return {gumroad:!!revProp_('GUMROAD_ACCESS_TOKEN'),youtubeRevenue:!!revProp_('YT_REVENUE_CLIENT_ID')&&!!revProp_('YT_REVENUE_CLIENT_SECRET')&&!!revProp_('YT_REVENUE_REFRESH_TOKEN')};}
function revRange_(tz){
  const [y,m]=Utilities.formatDate(new Date(),tz,'yyyy-MM').split('-').map(Number);
  const end=new Date(Date.UTC(y,m-1,1)),start=new Date(Date.UTC(y,m-2,1));
  const iso=d=>d.toISOString().slice(0,10);
  return {month:iso(start).slice(0,7),start:iso(start),last:iso(new Date(+end-86400000)),end:iso(end)};
}
function revFetch_(url,params,options){
  const qs=Object.entries(params||{}).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
  let r;try{r=UrlFetchApp.fetch(url+(qs?'?'+qs:''),Object.assign({muteHttpExceptions:true,followRedirects:false,validateHttpsCertificates:true},options||{}));}
  catch(_){throw Error('API connection failed.');}
  if(r.getResponseCode()!==200)throw Error('API HTTP '+r.getResponseCode());
  let data;try{data=JSON.parse(r.getContentText());}catch(_){throw Error('Unexpected API response.');}
  if(!data||data.error||data.success===false)throw Error('API access error.');return data;
}
function revCents_(n){return typeof n==='number'&&Number.isSafeInteger(n)?'USD '+(n/100).toFixed(2):'unavailable';}
function revCount_(n){return typeof n==='number'&&Number.isSafeInteger(n)?String(n):'unavailable';}
function revLabel_(x){return String(x||'').replace(/[\r\n\t]/g,' ').slice(0,120);}
function revGumroad_(){
  const r=revRange_(revProp_('REPORT_TIMEZONE')||'UTC'),base='https://api.gumroad.com/v2/',opt={headers:{Authorization:'Bearer '+revProp_('GUMROAD_ACCESS_TOKEN')}};
  const lines=['Gumroad | '+r.month,'Sales dates follow the seller dashboard timezone. Payout records use UTC creation dates.'];
  let available=false;
  try{
    const s=revFetch_(base+'sales/summary',{from:r.start,to:r.last,group_by:'product'},opt);
    if(s.from!==r.start||s.to!==r.last||String(s.currency).toLowerCase()!=='usd'||!Number.isSafeInteger(s.gross_cents)||!Number.isSafeInteger(s.net_cents))throw Error('Unverified sales period or schema.');
    available=true;lines.push('Gross sales: '+revCents_(s.gross_cents),'Refunds: '+revCents_(s.refunded_cents),'Sales after refunds (before payout deductions): '+revCents_(s.net_cents),'Sale records: '+revCount_(s.units),'Refunded records: '+revCount_(s.refunded_units),'','Product breakdown:');
    for(const v of Array.isArray(s.breakdown)?s.breakdown:[])lines.push(revLabel_(v.label||v.key)+': '+revCents_(v.net_cents)+' after refunds');
  }catch(e){lines.push('Sales summary unavailable. Verify view_sales access and endpoint availability.');}
  try{
    const seen=new Set(),ids=new Set(),payouts=[];let key;
    for(let i=0;i<100;i++){
      const q={after:r.start,before:r.end,include_upcoming:'false'};if(key)q.page_key=key;
      const d=revFetch_(base+'payouts',q,opt);if(!Array.isArray(d.payouts))throw Error('Invalid payout list.');
      for(const v of d.payouts){if(!v.id||ids.has(v.id))continue;ids.add(v.id);if(!/^\d{4}-\d{2}-\d{2}/.test(v.created_at||''))throw Error('Missing payout date.');if(v.created_at.slice(0,10)>=r.start&&v.created_at.slice(0,10)<r.end)payouts.push(v);}
      key=d.next_page_key;if(!key)break;if(seen.has(key)||i===99)throw Error('Payout list incomplete.');seen.add(key);
    }
    lines.push('','Payouts created in month (Gumroad status as of retrieval):');
    const totals={},fmt=v=>typeof v.amount==='string'&&/^-?\d+(\.\d{1,2})?$/.test(v.amount)&&/^[A-Za-z]{3}$/.test(v.currency)?v.currency.toUpperCase()+' '+v.amount:'unavailable';
    for(const v of payouts){const amount=fmt(v);lines.push(v.created_at.slice(0,10)+' | '+revLabel_(v.status)+' | '+amount+(v.processed_at?' | processed '+String(v.processed_at).slice(0,10):''));if(v.status==='completed'&&amount!=='unavailable'){const cur=v.currency.toUpperCase();totals[cur]=(totals[cur]||0)+Math.round(Number(v.amount)*100);}}
    if(!payouts.length)lines.push('No payout records for this period.');
    lines.push('Completed payouts among these records: '+(Object.keys(totals).length?Object.entries(totals).map(([k,v])=>k+' '+(v/100).toFixed(2)).join(', '):'none confirmed'));
    available=true;
  }catch(e){lines.push('Payouts unavailable. Verify view_payouts permission.');}
  if(!available)throw Error('Neither sales nor payouts could be verified.');
  lines.push('','Completed is platform status, not independent bank confirmation; sales after refunds are not net cash received. Payout dates and sales periods can differ.','https://gumroad.com/payouts');return {month:r.month,body:lines.join('\n')};
}
function revYouTube_(){
  const r=revRange_('America/Los_Angeles'),cur=(revProp_('YT_REVENUE_CURRENCY')||'USD').toUpperCase();
  if(!/^[A-Z]{3}$/.test(cur))throw Error('Invalid YT_REVENUE_CURRENCY.');
  const token=revFetch_('https://oauth2.googleapis.com/token',null,{method:'post',payload:{client_id:revProp_('YT_REVENUE_CLIENT_ID'),client_secret:revProp_('YT_REVENUE_CLIENT_SECRET'),refresh_token:revProp_('YT_REVENUE_REFRESH_TOKEN'),grant_type:'refresh_token'}});
  if(!token.access_token)throw Error('YouTube OAuth token unavailable.');
  const id=revProp_('YT_REVENUE_CHANNEL_ID')||'MINE';if(id!=='MINE'&&!/^UC[A-Za-z0-9_-]{22}$/.test(id))throw Error('Invalid YouTube channel ID.');
  const d=revFetch_('https://youtubeanalytics.googleapis.com/v2/reports',{ids:'channel=='+id,startDate:r.start,endDate:r.last,metrics:'estimatedRevenue,estimatedAdRevenue',currency:cur},{headers:{Authorization:'Bearer '+token.access_token}});
  const names=d.columnHeaders?.map(h=>h.name)||[],row=d.rows?.[0];
  const amount=k=>{const n=row?.[names.indexOf(k)];return typeof n==='number'&&Number.isFinite(n)?cur+' '+n.toFixed(2):'unavailable';};
  const countryLines=[];
  try{
    const amounts=new Map(),raw=[];let done=false;
    for(let page=0;page<5;page++){
      const c=revFetch_('https://youtubeanalytics.googleapis.com/v2/reports',{ids:'channel=='+id,startDate:r.start,endDate:r.last,dimensions:'country',metrics:'estimatedRevenue',currency:cur,sort:'-estimatedRevenue',maxResults:200,startIndex:1+page*200},{headers:{Authorization:'Bearer '+token.access_token}});
      const h=c.columnHeaders?.map(x=>x.name)||[],ci=h.indexOf('country'),ri=h.indexOf('estimatedRevenue');
      if(ci<0||ri<0)throw Error('Missing country or revenue columns.');
      if(c.rows!==undefined&&!Array.isArray(c.rows))throw Error('Unexpected country rows.');
      for(const row of c.rows||[]){const k=String(row[ci]||'').toUpperCase(),n=row[ri];if(!Number.isFinite(n))throw Error('Invalid country revenue.');if(amounts.has(k))throw Error('Duplicate country response.');amounts.set(k,n);raw.push([k,n]);}
      if((c.rows||[]).length<200){done=true;break;}
    }
    if(!done)throw Error('Country breakdown incomplete.');
    const ranked=raw.filter(([k,n])=>/^[A-Z]{2}$/.test(k)&&k!=='ZZ'&&n>0).sort((a,b)=>b[1]-a[1]);
    countryLines.push('Top 3 identifiable countries by estimated revenue (reported rows):',...(ranked.length?ranked.slice(0,3).map(([k,n])=>k+': '+cur+' '+n.toFixed(2)):['No positive identifiable country revenue returned.']));
    countryLines.push('All returned country revenue (including unknown/withheld codes if returned): '+(raw.length?raw.map(([k,n])=>revLabel_(k||'unknown')+' '+cur+' '+n.toFixed(2)).join('; '):'unavailable'),'Country totals can be suppressed or incomplete and may not equal overall estimated revenue; no geography inferred.');
  }catch(_){countryLines.push('Country revenue unavailable.');}
  return {month:r.month,body:['YouTube Analytics | '+r.month+' (Pacific time)','Estimated total revenue: '+amount('estimatedRevenue'),'Estimated ad revenue: '+amount('estimatedAdRevenue'),'',
...countryLines,'','Amounts may be revised and recent data can lag. No rows means unavailable, not proof of zero revenue. Not AdSense payout or bank receipt.','https://studio.youtube.com/'].join('\n')};
}
function revRun_(test){
  const enabled=revEnabled_(),fetchers={gumroad:revGumroad_,youtubeRevenue:revYouTube_};
  if(!Object.values(enabled).some(Boolean)){console.log('Revenue modules skipped: no credentials.');return;}
  const email=revProp_('REPORT_EMAIL')||(typeof RECIPIENT!=='undefined'?RECIPIENT:'');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Set REPORT_EMAIL.');
  const lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw Error('Another report is running.');
  const p=PropertiesService.getScriptProperties();
  try{
    for(const [k,f] of Object.entries(fetchers)){
      if(!enabled[k])continue;
      const month=revRange_(k==='youtubeRevenue'?'America/Los_Angeles':revProp_('REPORT_TIMEZONE')||'UTC').month;
      const key='CRM_REVENUE_LAST_'+k.toUpperCase();if(!test&&p.getProperty(key)===month)continue;
      try{const result=f();MailApp.sendEmail(email,(test?'[TEST LIVE] ':'')+k+' | Creator Reports '+result.month,result.body);if(!test)p.setProperty(key,month);}
      catch(_){MailApp.sendEmail(email,k+' | report unavailable '+month,'Check your read-only API access, credentials and permissions. No revenue is estimated when data cannot be verified.');}
    }
  }finally{lock.releaseLock();}
}
function testOptionalRevenueReports(){revRun_(true);}
function sendMonthlyOptionalRevenueReports(){revRun_(false);}
function installOptionalRevenueReports(){if(!Object.values(revEnabled_()).some(Boolean)){console.log('No credentials: no revenue trigger created.');return;}const tz=revProp_('REPORT_TIMEZONE')||(typeof TZ!=='undefined'?TZ:'UTC');if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='sendMonthlyOptionalRevenueReports'))ScriptApp.newTrigger('sendMonthlyOptionalRevenueReports').timeBased().onMonthDay(25).atHour(11).inTimezone(tz).create();}
