const fs=require('fs'),vm=require('vm'),assert=require('assert');
const vals=new Map([['REPORT_EMAIL','reader@example.com']]),mail=[],requests=[],triggers=[];
const fixed=new Date('2027-01-25T00:00:00Z');
class FixedDate extends Date{constructor(...a){super(...(a.length?a:[fixed]));}}
const props={getProperty:k=>vals.get(k),setProperty:(k,v)=>vals.set(k,v)};
const resp=d=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(d)});
const context={Date:FixedDate,console,PropertiesService:{getScriptProperties:()=>props},Utilities:{formatDate:()=> '2027-01',base64Encode:s=>Buffer.from(s).toString('base64')},MailApp:{sendEmail:(...a)=>mail.push(a)},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},ScriptApp:{getProjectTriggers:()=>triggers,newTrigger:name=>({timeBased(){return this},onMonthDay(n){assert.equal(n,25);return this},atHour(n){assert.equal(n,11);return this},inTimezone(){return this},create(){triggers.push({getHandlerFunction:()=>name})}})},UrlFetchApp:{fetch:(raw,options={})=>{const u=new URL(raw),q=u.searchParams,body=typeof options.payload==='string'?JSON.parse(options.payload):options.payload;requests.push([u.hostname,u.pathname,q,body]);let d;
switch(u.hostname){
case 'oauth2.googleapis.com':d={access_token:'fixture'};break;
case 'www.googleapis.com': if(u.pathname.endsWith('/sites'))d={siteEntry:[{siteUrl:'sc-creator-profile:twitter.com/example',permissionLevel:'siteFullUser'}]};else d={rows:[{keys:body.dimensions.length?['test '+body.dimensions[0]]:[],clicks:12,impressions:100,position:4}]};break;
case 'analyticsdata.googleapis.com':d={rows:[{dimensionValues:[{value:'google / organic'}],metricValues:[{value:'110'},{value:'50'},{value:'3'}]}]};break;
case 'discord.com':d={id:'123456789012345678',name:'Fixture',approximate_member_count:100,approximate_presence_count:20};break;
case 'open.tiktokapis.com':if(u.pathname.includes('oauth'))d={access_token:'fixture',refresh_token:'rotated'};else if(u.pathname.includes('user/info'))d={data:{user:{follower_count:50,likes_count:300}}};else d={data:{videos:[{id:'1',title:'Video A',create_time:Date.parse('2026-12-10')/1000,view_count:43,like_count:3,comment_count:1,share_count:2}],has_more:false}};break;
case 'id.twitch.tv':d=u.pathname.endsWith('validate')?{client_id:'fixture',user_id:'1234'}:{access_token:'fixture',refresh_token:'rotated'};break;
case 'api.twitch.tv':d={total:99,data:[{user_name:'DO_NOT_PRINT'}]};break;
case 'us1.api.mailchimp.com':d={reports:[{id:'a',campaign_title:'Mail A',send_time:'2026-12-10T00:00:00Z',emails_sent:100,opens:{open_rate:.5},clicks:{click_rate:.1,unique_subscriber_clicks:10}}],total_items:1};break;
case 'graph.facebook.com':d={data:[{campaign_id:'1',campaign_name:'Meta campaign',account_currency:'THB',impressions:'1000',inline_link_clicks:'50',spend:'100'}]};break;
case 'googleads.googleapis.com':d=body.query.includes('customer.currency_code')?{results:[{customer:{currencyCode:'USD'}}]}:{results:[{campaign:{id:'1',name:'Search campaign'},metrics:{impressions:'200',clicks:'20',costMicros:'10000000',conversions:2,conversionsValue:30}}]};break;
default:throw Error('unexpected host '+u.hostname);}
return resp(d);}}};
vm.createContext(context);vm.runInContext(fs.readFileSync('DiscoveryPlatforms.gs','utf8'),context);
const run=x=>vm.runInContext(x,context);
run('testDiscoveryReports()');run('installDiscoveryReports()');assert.equal(requests.length,0);assert.equal(triggers.length,0);
for(const [k,v] of Object.entries({DISCOVERY_GOOGLE_CLIENT_ID:'fixture',DISCOVERY_GOOGLE_CLIENT_SECRET:'fixture',DISCOVERY_GOOGLE_REFRESH_TOKEN:'fixture',GSC_PROPERTIES:'sc-creator-profile:twitter.com/example',GA4_PROPERTY_ID:'123',DISCORD_GUILD_ID:'123456789012345678',DISCORD_BOT_TOKEN:'fixture',TIKTOK_CLIENT_KEY:'fixture',TIKTOK_CLIENT_SECRET:'fixture',TIKTOK_REFRESH_TOKEN:'fixture',TWITCH_CLIENT_ID:'fixture',TWITCH_CLIENT_SECRET:'fixture',TWITCH_REFRESH_TOKEN:'fixture',TWITCH_BROADCASTER_ID:'1234',MAILCHIMP_API_KEY:'fixture-us1',META_ADS_ACCOUNT_ID:'123',META_ADS_ACCESS_TOKEN:'fixture',GOOGLE_ADS_CUSTOMER_ID:'1234567890',GOOGLE_ADS_CLIENT_ID:'fixture',GOOGLE_ADS_CLIENT_SECRET:'fixture',GOOGLE_ADS_REFRESH_TOKEN:'fixture'}))vals.set(k,v);
run('testDiscoveryReports()');assert.equal(mail.length,8);for(const m of mail)assert.doesNotMatch(m[1],/unavailable/);assert.match(mail[0][2],/test query.*12 clicks/);assert.match(mail[1][2],/google \/ organic \| 110/);assert.match(mail[2][2],/Video A \| views 43/);assert.match(mail[3][2],/Approximate members: 100/);assert.match(mail[4][2],/Current followers: 99/);assert.doesNotMatch(mail[4][2],/DO_NOT_PRINT/);assert.match(mail[5][2],/50.00% \| 10.00%/);assert.match(mail[6][2],/CPC THB 2.00/);assert.match(mail[7][2],/CPC USD 0.50/);assert.equal(vals.get('TIKTOK_REFRESH_TOKEN'),'rotated');
run('installDiscoveryReports()');run('installDiscoveryReports()');assert.equal(triggers.length,1);
run('sendMonthlyDiscoveryReports()');const count=requests.length;run('sendMonthlyDiscoveryReports()');assert.equal(requests.length,count);assert.equal(mail.length,16);
assert.equal(run('drPct_(0,0)'),'unavailable');assert.equal(run('drVal_(null)'),'unavailable');console.log('All discovery mock checks passed: 8 sources, no credentials no calls, schedules/day 25, deduplication, rates, rotated tokens, privacy.');
