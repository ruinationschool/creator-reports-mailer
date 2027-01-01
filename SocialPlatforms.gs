/** Optional social integrations. All disabled unless their own settings are supplied.
 * Instagram, DeviantArt, YouTube, Bluesky. No unofficial APIs or scraping.
 */
function socialProp_(key){return String(PropertiesService.getScriptProperties().getProperty(key)||'').trim();}
function socialEnabled_(){
  return {instagram:!!socialProp_('IG_ACCESS_TOKEN')&&!!socialProp_('IG_ACCOUNT_ID'),
    deviantart:!!socialProp_('DA_CLIENT_ID')&&!!socialProp_('DA_CLIENT_SECRET')&&!!socialProp_('DA_USERNAME'),
    youtube:!!socialProp_('YOUTUBE_API_KEY')&&!!socialProp_('YOUTUBE_CHANNEL_ID'),
    bluesky:!!socialProp_('BLUESKY_HANDLE')};
}
function socialFetch_(url,params,options){
  const q=Object.entries(params||{}).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
  let r;try{r=UrlFetchApp.fetch(url+(q?'?'+q:''),Object.assign({muteHttpExceptions:true,followRedirects:false,validateHttpsCertificates:true},options||{}));}
  catch(_){throw Error('Connection failed; check API access and manifest.');}
  if(r.getResponseCode()!==200)throw Error('HTTP '+r.getResponseCode()+'; check API credentials/permissions.');
  let data;try{data=JSON.parse(r.getContentText());}catch(_){throw Error('Unexpected non-JSON response.');}
  if(!data||data.error||data.errors?.length)throw Error('API returned an error. Check credentials and permissions.');return data;
}
function socialNum_(v){return (typeof v==='number'&&Number.isFinite(v))|| (typeof v==='string'&&/^\d+$/.test(v))?String(v):'unavailable';}
function socialName_(v){return String(v||'').replace(/[\r\n]/g,' ').slice(0,100);}
function socialPreviousMonth_(){const m=Utilities.formatDate(new Date(),'UTC','yyyy-MM'),[y,n]=m.split('-').map(Number);return {label:new Date(Date.UTC(y,n-2,1)).toISOString().slice(0,7),since:Date.UTC(y,n-2,1)/1000,until:Date.UTC(y,n-1,1)/1000-1};}
function socialInstagram_(){
  const id=socialProp_('IG_ACCOUNT_ID');if(!/^\d+$/.test(id))throw Error('IG_ACCOUNT_ID must be numeric.');
  const host=socialProp_('IG_LOGIN_MODE')==='instagram'?'https://graph.instagram.com/v27.0/':'https://graph.facebook.com/v27.0/';
  const opt={headers:{Authorization:'Bearer '+socialProp_('IG_ACCESS_TOKEN')}};
  const profile=socialFetch_(host+id,{fields:'id,username,followers_count,media_count'},opt);
  if(String(profile.id)!==id)throw Error('Instagram account mismatch.');
  const range=socialPreviousMonth_(),metrics=['views','reach','profile_views','total_interactions'];
  const data=socialFetch_(host+id+'/insights',{metric:metrics.join(','),period:'day',metric_type:'total_value',since:range.since,until:range.until},opt);
  const rows=Array.isArray(data.data)?data.data:[];
  return ['Instagram @'+socialName_(profile.username)+' | '+range.label+' (UTC)','Current followers: '+socialNum_(profile.followers_count),'Current media count: '+socialNum_(profile.media_count),...metrics.map(k=>k+': '+socialNum_(rows.find(x=>x.name===k)?.total_value?.value)),'Missing metrics are unavailable, not zero. Professional accounts only.'].join('\n');
}
function socialDeviantArt_(){
  const username=socialProp_('DA_USERNAME');if(!/^[A-Za-z0-9_-]{1,50}$/.test(username))throw Error('Invalid DA_USERNAME.');
  const agent={'User-Agent':'CreatorReportsMailer/0.2','Accept-Encoding':'gzip'};
  const token=socialFetch_('https://www.deviantart.com/oauth2/token',null,{method:'post',payload:{grant_type:'client_credentials',client_id:socialProp_('DA_CLIENT_ID'),client_secret:socialProp_('DA_CLIENT_SECRET')},headers:agent});
  if(!token.access_token)throw Error('DeviantArt access token unavailable.');
  const data=socialFetch_('https://www.deviantart.com/api/v1/oauth2/user/profile/'+encodeURIComponent(username),{expand:'user.stats'},{headers:Object.assign({},agent,{Authorization:'Bearer '+token.access_token})});
  if(String(data.user?.username||data.username||'').toLowerCase()!==username.toLowerCase())throw Error('DeviantArt account mismatch.');
  const stats=data.user?.stats||data.stats||{};
  return ['DeviantArt @'+username,'Snapshot of public profile statistics:',...['watchers','watching','pageviews','deviations','comments','favorites'].map(k=>k+': '+socialNum_(stats[k])),'Counts are cumulative, not monthly traffic or private creator income.'].join('\n');
}
function socialYouTube_(){
  const id=socialProp_('YOUTUBE_CHANNEL_ID');if(!/^UC[A-Za-z0-9_-]{22}$/.test(id))throw Error('Use a YouTube channel ID beginning with UC.');
  const data=socialFetch_('https://www.googleapis.com/youtube/v3/channels',{part:'snippet,statistics',id},{headers:{'X-Goog-Api-Key':socialProp_('YOUTUBE_API_KEY')}});
  const c=data.items?.find(x=>x.id===id);if(!c)throw Error('YouTube channel not found.');
  const s=c.statistics||{};
  return ['YouTube '+socialName_(c.snippet?.title),'Current subscriber count (rounded): '+(s.hiddenSubscriberCount?'hidden':socialNum_(s.subscriberCount)),'Cumulative channel views: '+socialNum_(s.viewCount),'Public videos: '+socialNum_(s.videoCount),'Snapshot only; YouTube Analytics OAuth is required for exact monthly views or revenue.'].join('\n');
}
function socialBluesky_(){
  const handle=socialProp_('BLUESKY_HANDLE').replace(/^@/,'');if(!/^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(handle))throw Error('Use a valid Bluesky handle.');
  const d=socialFetch_('https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile',{actor:handle});
  if(String(d.handle).toLowerCase()!==handle.toLowerCase())throw Error('Bluesky account mismatch.');
  return ['Bluesky @'+handle,'Current followers: '+socialNum_(d.followersCount),'Current following: '+socialNum_(d.followsCount),'Cumulative posts: '+socialNum_(d.postsCount),'Public profile snapshot, no impressions or private analytics.'].join('\n');
}
function socialRun_(test){
  const enabled=socialEnabled_(),sources={instagram:socialInstagram_,deviantart:socialDeviantArt_,youtube:socialYouTube_,bluesky:socialBluesky_};
  if(!Object.values(enabled).some(Boolean)){console.log('Optional social reports skipped: no credentials/handle configured.');return;}
  const email=socialProp_('REPORT_EMAIL')||(typeof RECIPIENT!=='undefined'?RECIPIENT:'');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Set REPORT_EMAIL.');
  const month=socialPreviousMonth_().label,p=PropertiesService.getScriptProperties(),lock=LockService.getScriptLock();
  if(!lock.tryLock(30000))throw Error('Report already running.');
  try{
    for(const [key,fetcher] of Object.entries(sources)){
      if(!enabled[key])continue;
      const last='CRM_SOCIAL_LAST_'+key.toUpperCase();if(!test&&p.getProperty(last)===month)continue;
      try{const body=fetcher();MailApp.sendEmail(email,(test?'[TEST LIVE] ':'')+key.toUpperCase()+' | Creator Reports '+month,body);if(!test)p.setProperty(last,month);}
      catch(e){console.log(key+' failed; see account configuration and API status.');MailApp.sendEmail(email,key.toUpperCase()+' | Creator report unavailable '+month,'Check API credentials and permissions. No figures have been substituted for unavailable data.');}
    }
  }finally{lock.releaseLock();}
}
function testOptionalSocialReports(){socialRun_(true);}
function sendMonthlyOptionalSocialReports(){socialRun_(false);}
function installOptionalSocialReports(){
  if(!Object.values(socialEnabled_()).some(Boolean)){console.log('No optional platforms enabled; no trigger created.');return;}
  const tz=socialProp_('REPORT_TIMEZONE')||(typeof TZ!=='undefined'?TZ:'UTC');
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='sendMonthlyOptionalSocialReports'))ScriptApp.newTrigger('sendMonthlyOptionalSocialReports').timeBased().onMonthDay(25).atHour(11).inTimezone(tz).create();
}
