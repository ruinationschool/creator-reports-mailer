/**
 * Creator Reports Mailer — public, self-hosted Apps Script template.
 * Set your own Script Properties. Never share a configured project.
 * Only reads official APIs; sends reports to REPORT_EMAIL.
 */
const CRM = Object.freeze({
  steam:'https://partner.steam-api.com/IPartnerFinancialsService/',
  facebook:'https://graph.facebook.com/v27.0/',
  itch:'https://api.itch.io/', pt:'America/Los_Angeles'
});
function props_(){return PropertiesService.getScriptProperties();}
function prop_(k){return String(props_().getProperty(k)||'').trim();}
function cfg_(){
  const email=prop_('REPORT_EMAIL'),tz=prop_('REPORT_TIMEZONE')||'UTC';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Set REPORT_EMAIL to your own email.');
  Utilities.formatDate(new Date(),tz,'yyyy-MM');
  const enabled={steam:!!prop_('STEAM_FINANCIAL_API_KEY'),facebook:!!prop_('FB_PAGE_TOKEN'),itch:!!prop_('ITCH_API_KEY'),x:xEnabled_()};
  if(enabled.facebook&&!/^\d+$/.test(prop_('FB_PAGE_ID')))throw Error('Set numeric FB_PAGE_ID.');
  if(!Object.values(enabled).some(Boolean))throw Error('Configure at least one platform key.');
  return {email,tz,enabled};
}
function shiftMonth_(m,n){const [y,x]=m.split('-').map(Number);return new Date(Date.UTC(y,x-1+n,1)).toISOString().slice(0,7);}
function month_(tz){return Utilities.formatDate(new Date(),tz,'yyyy-MM');}
function monthRange_(m){const since=m+'-01',until=shiftMonth_(m,1)+'-01';return {m,since,until,days:Math.round((Date.parse(until)-Date.parse(since))/86400000)};}
function number_(v,label){if(v===null||v===undefined||v===''||!Number.isFinite(Number(v)))throw Error('Invalid '+label);return Number(v);}
function count_(v){return typeof v==='number'&&Number.isFinite(v)?v:null;}
function currency_(v){return '$'+Number(v).toFixed(2);}
function label_(x){return String(x??'').replace(/[\r\n\t]/g,' ').slice(0,160);}
function array_(a,label){if(a===null||a===undefined)return [];if(!Array.isArray(a))throw Error('Unexpected '+label);return a;}
function request_(base,path,params,token){
  const url=base+path+(params?'?'+Object.entries(params).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&'):'');
  for(let n=0;n<3;n++){
    let res;try{res=UrlFetchApp.fetch(url,{headers:token?{Authorization:'Bearer '+token}:{},muteHttpExceptions:true,followRedirects:false,validateHttpsCertificates:true});}catch(_){throw Error('API connection failed: check network and manifest allowlist');}
    const status=res.getResponseCode();let data;
    try{data=JSON.parse(res.getContentText());}catch(_){throw Error('API response is not JSON (HTTP '+status+')');}
    if((status===429||status>=500)&&n<2){Utilities.sleep((n+1)*1200);continue;}
    return {status,data};
  }
  throw Error('API unavailable');
}
function steamApi_(method,params){
  const key=prop_('STEAM_FINANCIAL_API_KEY');
  const {status,data}=request_(CRM.steam,method+'/v001/',Object.assign({key,include_view_grants:'false'},params),null);
  if(status!==200||!data.response||typeof data.response!=='object')throw Error('Steam '+method+' HTTP '+status);
  return data.response;
}
function steamChanged_(){
  const response=steamApi_('GetChangedDatesForPartner',{highwatermark:'0'});
  if(response.result_highwatermark===undefined||!Array.isArray(response.dates)||!response.dates.length)
    throw Error('Steam returned no reporting dates; verify Financial API key or confirm account has sales.');
  return [...new Set(response.dates.map(d=>String(d).replace(/\//g,'-')))].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
}
function steamSales_(start,end){
  const dates=steamChanged_().filter(d=>d.slice(0,7)>=start&&d.slice(0,7)<=end);
  const months={},names={};
  for(let m=start;m<=end;m=shiftMonth_(m,1))months[m]={net:0,units:0,apps:{},countries:{}};
  const began=Date.now();
  for(const date of dates){
    let watermark='0',done=false;
    for(let p=0;p<250;p++){
      if(Date.now()-began>240000)throw Error('Steam query exceeded time limit; shorten requested reporting interval.');
      const r=steamApi_('GetDetailedSales',{date,highwatermark_id:watermark});
      const rows=array_(r.results,'sales results');
      for(const a of array_(r.app_info,'app info'))if(a.appid&&a.app_name)names[String(a.appid)]=label_(a.app_name);
      const next=String(r.max_id);
      if(!/^\d+$/.test(next)||next.length<watermark.length||(next.length===watermark.length&&next<watermark))throw Error('Invalid Steam pagination watermark');
      if(next===watermark){if(rows.length)throw Error('Repeated Steam watermark');done=true;break;}
      const m=months[date.slice(0,7)];
      for(const row of rows){
        const pkg=row.line_item_type==='Package'&&row.package_sale_type==='Steam',micro=row.line_item_type==='MicroTxn';
        if(!pkg&&!micro)continue;
        const app=String((micro?row.appid:row.primary_appid)||'unknown'),net=number_(row.net_sales_usd,'net_sales_usd'),units=pkg?number_(row.net_units_sold,'net_units_sold'):0;
        const a=m.apps[app]||(m.apps[app]={net:0,units:0});a.net+=net;a.units+=units;m.net+=net;m.units+=units;
        const c=String(row.country_code||'unknown').toUpperCase();m.countries[c]=(m.countries[c]||0)+net;
      }
      watermark=next;
    }
    if(!done)throw Error('Steam pagination limit exceeded.');
  }
  return {months,names};
}
function steamReport_(){
  const m=shiftMonth_(month_(CRM.pt),-1),manual=prop_('STEAM_CARRYOVER_START_MONTH');
  if(manual&&(!/^\d{4}-(0[1-9]|1[0-2])$/.test(manual)||manual>m||manual<shiftMonth_(m,-11)))throw Error('STEAM_CARRYOVER_START_MONTH must be within the last 12 reporting months.');
  const pct=prop_('STEAM_REVENUE_SHARE_PCT')===''?70:number_(prop_('STEAM_REVENUE_SHARE_PCT'),'share');
  if(pct<0||pct>100)throw Error('Share percent must be 0–100.');
  const data=steamSales_(manual||m,m),d=data.months[m],lines=['Steam | '+m+' (Pacific time)','Net sales after refunds/tax, before platform share: '+currency_(d.net),'Net Steam packages: '+d.units,'Developer share estimate ('+pct+'%): '+currency_(d.net*pct/100),'','Sales by app / package owner:'];
  for(const [id,a] of Object.entries(d.apps).sort((a,b)=>b[1].net-a[1].net))lines.push((data.names[id]||'App '+id)+': '+currency_(a.net)+' | '+a.units+' packages');
  lines.push('','Top 3 countries by net sales:');
  for(const [c,n] of Object.entries(d.countries).filter(([c])=>/^[A-Z]{2}$/.test(c)).sort((a,b)=>b[1]-a[1]).slice(0,3))lines.push(c+': '+currency_(n));
  if(manual){const approx=Object.values(data.months).reduce((s,x)=>s+x.net,0)*pct/100;lines.push('','Estimated unpaid share since '+manual+': '+currency_(approx),'Estimated shortfall to $100: '+currency_(Math.max(0,100-approx)));}
  else lines.push('','Accrued unpaid total and threshold shortfall not available from sales alone. Set STEAM_CARRYOVER_START_MONTH only if you know the first unpaid month.');
  lines.push('','Estimate only. Check the official monthly statement, withholding, adjustments and actual bank receipt separately.','https://partner.steampowered.com/');
  return {month:m,body:lines.join('\n')};
}
function fbRequest_(path,params,token){
  const r=request_(CRM.facebook,path,params,token);
  return r;
}
function fbGet_(path,params,ctx){
  let r=fbRequest_(path,params,ctx.token);
  if(r.data.error?.code===190&&/Page Access Token/i.test(r.data.error?.message||'')&&!ctx.exchanged&&path.endsWith('/insights')){
    const exchange=fbRequest_(ctx.id,{fields:'access_token'},ctx.token);
    if(exchange.status!==200||!exchange.data.access_token)throw Error('Could not obtain Page token for selected Page.');
    ctx.token=exchange.data.access_token;ctx.exchanged=true;r=fbRequest_(path,params,ctx.token);
  }
  if(r.status!==200||r.data.error)throw Error('Facebook API HTTP '+r.status+' code '+(r.data.error?.code??'unknown')+' subcode '+(r.data.error?.error_subcode??'none'));
  return r.data;
}
function fbViews_(p,ctx){
  const r=fbGet_(ctx.id+'/insights',{metric:'page_media_view',period:'day',since:p.since,until:p.until},ctx);
  const vals=r.data?.find(x=>x.name==='page_media_view')?.values;
  if(!Array.isArray(vals))throw Error('No Facebook views data');
  const days=new Map();for(const x of vals){const end=String(x.end_time||'').slice(0,10);if(end>p.since&&end<=p.until&&count_(x.value)!==null)days.set(end,x.value);}
  if(days.size!==p.days)throw Error('Incomplete Facebook views: '+days.size+'/'+p.days+' days');
  return [...days.values()].reduce((a,b)=>a+b,0);
}
function facebookReport_(){
  const ctx={id:prop_('FB_PAGE_ID'),token:prop_('FB_PAGE_TOKEN'),exchanged:false};
  const m=shiftMonth_(month_('America/Los_Angeles'),-1),p=monthRange_(m);
  const page=fbGet_(ctx.id,{fields:'id,name,username,followers_count,fan_count'},ctx);
  if(String(page.id)!==ctx.id)throw Error('Facebook page mismatch');
  const views=fbViews_(p,ctx);let prev='unavailable',unique='unavailable';
  try{const n=fbViews_(monthRange_(shiftMonth_(m,-1)),ctx);prev=n+' views'+(n>0?' ('+((views-n)/n*100).toFixed(1)+'%)':'');}catch(_){}
  try{const since=new Date(Date.parse(p.until)-86400000).toISOString().slice(0,10);
    const r=fbGet_(ctx.id+'/insights',{metric:'page_total_media_view_unique',period:'days_28',since,until:p.until},ctx);
    const row=r.data?.find(x=>x.name==='page_total_media_view_unique')?.values?.find(x=>String(x.end_time).slice(0,10)===p.until);if(count_(row?.value)!==null)unique=row.value+' people';
  }catch(_){}
  return {month:m,body:[label_(page.name)+' | '+m,'Views: '+views,'Prior month: '+prev,'Unique viewers (last 28 days of month): '+unique,'Current followers: '+(count_(page.followers_count)??'unavailable'),'Current page likes: '+(count_(page.fan_count)??'unavailable'),'','Views are not unique people. 28-day unique audience is not full calendar-month unique reach. Access tokens can expire.','https://www.facebook.com/'+ctx.id].join('\n')};
}
function itchApi_(path){
  const {status,data}=request_(CRM.itch,path,null,prop_('ITCH_API_KEY'));
  if(status!==200||data.errors?.length)throw Error('itch.io API HTTP '+status);
  return data;
}
function itchCollect_(){
  const profile=itchApi_('profile').user;if(!profile?.url)throw Error('itch.io profile missing.');
  const host=String(profile.url).replace(/^https?:\/\//i,'').split('/')[0].toLowerCase();
  const games=itchApi_('profile/games').games;if(!Array.isArray(games))throw Error('itch.io game list missing.');
  const selected=games.filter(g=>String(g.url||'').replace(/^https?:\/\//i,'').split('/')[0].toLowerCase()===host);
  if(!selected.length)throw Error('No projects matched own storefront; custom-domain or collaborator projects not included.');
  const at=new Date().toISOString(),snapshot={at,month:month_(cfg_().tz),g:{}};
  const entries=selected.map(g=>{
    const earn=Array.isArray(g.earnings)?g.earnings:null;
    const usd=earn===null||earn.some(x=>x.currency==='USD'&&count_(x.amount)===null)?null:earn.filter(x=>x.currency==='USD').reduce((sum,x)=>sum+x.amount,0);
    const row=[count_(g.views_count),count_(g.downloads_count),count_(g.purchases_count),usd];snapshot.g[String(g.id)]=row;
    return {id:String(g.id),title:label_(g.title||'Untitled'),row,earn};
  });
  return {snapshot,entries,excluded:games.length-selected.length};
}
function diff_(a,b){return count_(a)===null||count_(b)===null?null:a-b;}
function fmt_(n){return n===null||n===undefined?'unavailable':String(n);}
function fmtUsd_(n){return n===null||n===undefined?'unavailable':currency_(n/100);}
function itchReport_(current,old){
  const s=current.snapshot,lines=['itch.io | '+s.month,'Snapshot: '+s.at,'Projects: '+current.entries.length,old?'Change since '+old.at+' (snapshot interval, not a statement)':'First snapshot: cumulative totals only. Next monthly snapshot provides change.',''];
  const usdKnown=current.entries.filter(e=>e.row[3]!==null);
  lines.push('Known USD cumulative: '+(usdKnown.length?fmtUsd_(usdKnown.reduce((a,e)=>a+e.row[3],0)):'unavailable')+' ('+usdKnown.length+'/'+current.entries.length+' projects with earnings data)','');
  for(const e of current.entries){
    const [v,d,p,u]=e.row,prev=old?.g?.[e.id];
    lines.push(e.title,'  Views '+fmt_(v)+' | downloads '+fmt_(d)+' | purchases '+fmt_(p),'  Earnings: '+(e.earn===null?'unavailable':e.earn.map(x=>label_(x.currency)+' '+label_(x.amount_formatted||'unavailable')).join(', ')||'no earnings entries'));
    if(old)lines.push(prev?'  Change: views '+fmt_(diff_(v,prev[0]))+' | downloads '+fmt_(diff_(d,prev[1]))+' | purchases '+fmt_(diff_(p,prev[2]))+' | USD '+fmtUsd_(diff_(u,prev[3])):'  No prior baseline');
    lines.push('');
  }
  if(current.excluded)lines.push('Excluded '+current.excluded+' projects outside the account storefront.');
  lines.push('API earnings are cumulative, not confirmed net payouts. Non-USD currencies are displayed separately; no currency conversion.','https://itch.io/dashboard/payouts');return {month:s.month,body:lines.join('\n')};
}
function oldItch_(){const s=prop_('ITCH_BASELINE');return s?JSON.parse(s):null;}
function storeItch_(snapshot){const raw=JSON.stringify(snapshot);if(Utilities.newBlob(raw).getBytes().length>8500)throw Error('Snapshot exceeds property limit; split project set.');props_().setProperty('ITCH_BASELINE',raw);}
function sendReport_(platform,test){
  const cfg=cfg_();if(!cfg.enabled[platform])return;
  const lock=LockService.getScriptLock();if(!lock.tryLock(30000))throw Error('Report already running; retry later.');
  try{
    let r,baseline;
    if(platform==='steam')r=steamReport_();
    else if(platform==='facebook')r=facebookReport_();
    else if(platform==='x'){const m=shiftMonth_(month_('UTC'),-1);if(!test&&prop_('CRM_LAST_X')===m)return;r=xReport_();}
    else {const current=itchCollect_(),old=oldItch_();baseline=current.snapshot;if(!test&&old?.month===baseline.month)return;r=itchReport_(current,old);}
    const last='CRM_LAST_'+platform.toUpperCase();
    if(!test&&prop_(last)===r.month)return;
    MailApp.sendEmail(cfg.email,(test?'[TEST LIVE] ':'')+platform.toUpperCase()+' | Creator Reports '+r.month,r.body);
    if(baseline&&(!test||!oldItch_()))storeItch_(baseline);
    if(!test)props_().setProperty(last,r.month);
  }finally{lock.releaseLock();}
}
function testSteamReport(){sendReport_('steam',true);}
function testFacebookReport(){sendReport_('facebook',true);}
function testItchReport(){sendReport_('itch',true);}
function sendMonthlySteamReport(){sendReport_('steam',false);}
function sendMonthlyFacebookReport(){sendReport_('facebook',false);}
function sendMonthlyItchReport(){sendReport_('itch',false);}
function installMonthlyReports(){
  const cfg=cfg_();
  // Validate read calls before scheduling, never install duplicate triggers.
  if(cfg.enabled.steam)steamChanged_();
  if(cfg.enabled.facebook)facebookReport_();
  if(cfg.enabled.itch){const current=itchCollect_();if(!oldItch_())storeItch_(current.snapshot);}
  const plan=[['steam','sendMonthlySteamReport',25],['facebook','sendMonthlyFacebookReport',25],['itch','sendMonthlyItchReport',25],['x','sendMonthlyXReport',25]];
  const existing=ScriptApp.getProjectTriggers();
  for(const [key,handler,day] of plan){if(cfg.enabled[key]&&!existing.some(t=>t.getHandlerFunction()===handler))ScriptApp.newTrigger(handler).timeBased().onMonthDay(day).atHour(11).inTimezone(cfg.tz).create();}
  console.log('Monthly report triggers ready (configured sources only).');
}

/** Optional X API v2, read-only. No requests without an explicitly enabled token. */
function xEnabled_(){return prop_('X_ENABLE_PAID_API').toLowerCase()==='true' && !!prop_('X_BEARER_TOKEN');}
function xReport_(){
  const username=prop_('X_USERNAME').replace(/^@/,'');
  if(!/^[A-Za-z0-9_]{1,15}$/.test(username))throw Error('Set X_USERNAME to your own X handle.');
  const m=shiftMonth_(month_('UTC'),-1),range=monthRange_(m),token=prop_('X_BEARER_TOKEN');
  const get=(path,params)=>{
    const {status,data}=request_('https://api.x.com/2/',path,params,token);
    if(status!==200||data.errors?.length)throw Error('X API HTTP '+status+'; check access, credits and token.');
    return data;
  };
  const user=get('users/by/username/'+username,{'user.fields':'public_metrics'}).data;
  if(!/^\d+$/.test(String(user?.id))||String(user.username).toLowerCase()!==username.toLowerCase())throw Error('X user mismatch.');
  const posts=new Map(),seen=new Set();let cursor=null,truncated=false;
  for(let page=0;page<5;page++){
    const params={start_time:range.since+'T00:00:00Z',end_time:range.until+'T00:00:00Z',max_results:'100',exclude:'retweets','tweet.fields':'created_at,public_metrics'};
    if(cursor)params.pagination_token=cursor;
    const r=get('users/'+user.id+'/tweets',params);
    for(const post of array_(r.data,'X posts'))if(/^\d+$/.test(String(post.id))&&post.created_at>=params.start_time&&post.created_at<params.end_time)posts.set(post.id,post);
    cursor=r.meta?.next_token;
    if(!cursor)break;
    if(seen.has(cursor))throw Error('Repeated X pagination token.');
    seen.add(cursor);
    if(page===4)truncated=true;
  }
  const rows=[...posts.values()],metrics=['impression_count','like_count','retweet_count','reply_count','quote_count'];
  const total=k=>rows.some(p=>count_(p.public_metrics?.[k])===null)?'unavailable':rows.reduce((s,p)=>s+p.public_metrics[k],0);
  const ranked=rows.filter(p=>count_(p.public_metrics?.impression_count)!==null).sort((a,b)=>b.public_metrics.impression_count-a.public_metrics.impression_count).slice(0,3);
  return {month:m,body:['X | @'+user.username+' | '+m+' (UTC)','Current followers: '+fmt_(count_(user.public_metrics?.followers_count)),'Posts retrieved (including replies, excluding reposts): '+rows.length+(truncated?' (partial: 500-post cap)':''),'Cumulative metrics at time of retrieval, for posts published in this month:',...metrics.map(k=>k+': '+total(k)),'','Top 3 posts by cumulative impressions:',...ranked.map(p=>p.public_metrics.impression_count+' impressions — https://x.com/'+user.username+'/status/'+p.id),'','These are not total account impressions during the month, unique viewers, or link clicks. X bills API reads; review your Developer Console credit limits.'].join('\n')};
}
function testXReport(){sendReport_('x',true);}
function sendMonthlyXReport(){sendReport_('x',false);}
