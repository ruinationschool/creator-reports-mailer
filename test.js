'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const values=new Map([['REPORT_EMAIL','owner@example.invalid'],['REPORT_TIMEZONE','UTC'],['STEAM_FINANCIAL_API_KEY','fixture'],['FB_PAGE_ID','42'],['FB_PAGE_TOKEN','fixture'],['ITCH_API_KEY','fixture']]);
const mail=[],triggers=[],requests=[];
const now = new Date('2026-02-10T12:00:00Z');
const FakeDate=class extends Date {constructor(...a){super(...(a.length?a:[now]));} static now(){return now.getTime();}};
function format(d,tz,f){return new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit'}).format(d);}
const context={Date:FakeDate,console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>values.get(k)??null,setProperty:(k,v)=>values.set(k,v)})},Utilities:{formatDate:format,sleep:()=>{},newBlob:s=>({getBytes:()=>Buffer.from(s)})},MailApp:{sendEmail:(...m)=>mail.push(m)},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},ScriptApp:{getProjectTriggers:()=>triggers.map(t=>({getHandlerFunction:()=>t})),newTrigger:n=>({timeBased(){return this;},onMonthDay(){return this;},atHour(){return this;},inTimezone(){return this;},create(){triggers.push(n);}})},UrlFetchApp:{fetch:(u,opt)=>{const url=new URL(u);requests.push(url.hostname);let data;
 if(url.pathname.includes('GetChangedDates'))data={response:{result_highwatermark:9,dates:['2026/01/01']}};
 else if(url.pathname.includes('GetDetailedSales')){const more=url.searchParams.get('highwatermark_id')==='0';data={response:{max_id:more?'1':'1',app_info:[{appid:5,app_name:'Demo'}],results:more?[{line_item_type:'Package',package_sale_type:'Steam',primary_appid:5,net_sales_usd:10,net_units_sold:2,country_code:'US'}]:[]}};}
 else if(url.hostname==='graph.facebook.com'&&url.pathname.endsWith('/insights')){const {since,until,metric}=Object.fromEntries(url.searchParams);let values=[];for(let d=new Date(Date.parse(since)+86400000);d<=new Date(until);d=new Date(+d+86400000))values.push({end_time:d.toISOString(),value:metric==='page_media_view'?2:10});data={data:[{name:metric,values}]};}
 else if(url.hostname==='graph.facebook.com')data={id:'42',name:'Example Page',followers_count:20,fan_count:10};
 else if(url.pathname==='/profile')data={user:{url:'https://demo.itch.io'}};
 else if(url.pathname==='/profile/games')data={games:[{id:3,title:'Example',url:'https://demo.itch.io/demo',views_count:100,downloads_count:20,purchases_count:2,earnings:[{currency:'USD',amount:500,amount_formatted:'$5.00'}]},{id:4,title:'Not owned',url:'https://other.itch.io/x'}]};
 else if(url.hostname==='api.x.com'&&url.pathname.includes('/by/username/'))data={data:{id:'123',username:'demo',public_metrics:{followers_count:200}}};
 else if(url.hostname==='api.x.com'&&url.pathname.endsWith('/tweets')){const second=url.searchParams.has('pagination_token');data={data:[{id:second?'777':'888',created_at:'2026-01-12T00:00:00.000Z',public_metrics:{impression_count:second?3:7,like_count:1,retweet_count:0,reply_count:0,quote_count:0}}],meta:second?{}:{next_token:'p2'}};}
 else if(url.hostname==='graph.instagram.com'&&url.pathname.endsWith('/insights'))data={data:[{name:'views',total_value:{value:55}},{name:'reach',total_value:{value:20}}]};
 else if(url.hostname==='graph.instagram.com')data={id:'456',username:'demo',followers_count:20,media_count:5};
 else if(url.hostname==='www.deviantart.com'&&url.pathname==='/oauth2/token')data={access_token:'fixture'};
 else if(url.hostname==='www.deviantart.com')data={user:{username:'demo',stats:{watchers:30,pageviews:50}}};
 else if(url.hostname==='www.googleapis.com')data={items:[{id:'UCabcdefghijklmnopqrstuv',snippet:{title:'Demo'},statistics:{subscriberCount:'100',viewCount:'2000',videoCount:'5'}}]};
 else if(url.hostname==='public.api.bsky.app')data={handle:'demo.bsky.social',followersCount:12,followsCount:4,postsCount:5};
 else if(url.hostname==='api.gumroad.com'&&url.pathname.endsWith('/sales/summary'))data={success:true,currency:'usd',from:url.searchParams.get('from'),to:url.searchParams.get('to'),gross_cents:2400,refunded_cents:400,net_cents:2000,units:3,refunded_units:1,breakdown:[{label:'Demo',net_cents:2000}]};
 else if(url.hostname==='api.gumroad.com'&&url.pathname.endsWith('/payouts'))data=url.searchParams.has('page_key')?{success:true,payouts:[{id:'b',created_at:'2026-01-22T01:00:00Z',amount:'7.00',currency:'usd',status:'processing'}]}:{success:true,payouts:[{id:'a',created_at:'2026-01-15T01:00:00Z',processed_at:'2026-01-16T01:00:00Z',amount:'12.00',currency:'usd',status:'completed',bank_account_visual:'DO_NOT_PRINT'}],next_page_key:'p2'};
 else if(url.hostname==='oauth2.googleapis.com')data={access_token:'fixture'};
 else if(url.hostname==='youtubeanalytics.googleapis.com')data=url.searchParams.get('dimensions')==='country'?{columnHeaders:[{name:'country'},{name:'estimatedRevenue'}],rows:[['US',8],['TH',4],['JP',1.25]]}:{columnHeaders:[{name:'estimatedRevenue'},{name:'estimatedAdRevenue'}],rows:[[13.25,11.5]]};
 else throw Error('Unexpected fixture request');
 return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(data)};}}};
vm.createContext(context);vm.runInContext(fs.readFileSync('Code.gs','utf8'),context);
const run=s=>vm.runInContext(s,context);
assert.equal(run("monthRange_('2024-02').days"),29);
assert.equal(run("shiftMonth_('2026-01',-1)"),'2025-12');
assert.equal(run("steamSales_('2026-01','2026-01').months['2026-01'].net"),10);
run('testSteamReport()');assert.match(mail.at(-1)[2],/US: \$10.00/);
run('testFacebookReport()');assert.match(mail.at(-1)[2],/Views: 62/);
run('testItchReport()');assert.match(mail.at(-1)[2],/Known USD cumulative: \$5.00/);assert.ok(values.has('ITCH_BASELINE'));
assert.equal(run('itchCollect_().entries.length'),1);
run('installMonthlyReports()');run('installMonthlyReports()');assert.equal(triggers.length,3);
run('sendMonthlySteamReport()');const n=mail.length;run('sendMonthlySteamReport()');assert.equal(mail.length,n);
assert.ok(requests.every(x=>['partner.steam-api.com','graph.facebook.com','api.itch.io'].includes(x)));
const beforeX=requests.length;run('testXReport()');assert.equal(requests.length,beforeX);
values.set('X_BEARER_TOKEN','fixture');values.set('X_USERNAME','demo');run('testXReport()');assert.equal(requests.length,beforeX);
values.set('X_ENABLE_PAID_API','true');run('testXReport()');assert.match(mail.at(-1)[2],/impression_count: 10/);assert.match(mail.at(-1)[2],/Current followers: 200/);
run('installMonthlyReports()');run('installMonthlyReports()');assert.equal(triggers.length,4);run('sendMonthlyXReport()');const xCalls=requests.length;run('sendMonthlyXReport()');assert.equal(requests.length,xCalls);
console.log('X opt-in, pagination, totals and deduplication passed.');
console.log('All mock checks passed: month boundaries, Steam pagination and top country, Facebook totals, itch account filtering and baseline, trigger idempotence, send deduplication.');

vm.runInContext(fs.readFileSync('SocialPlatforms.gs','utf8'),context);
const beforeSocial=requests.length;run('testOptionalSocialReports()');run('installOptionalSocialReports()');assert.equal(requests.length,beforeSocial);assert.equal(triggers.length,4);
for(const [k,v] of Object.entries({IG_ACCOUNT_ID:'456',IG_ACCESS_TOKEN:'fixture',IG_LOGIN_MODE:'instagram',DA_CLIENT_ID:'100',DA_CLIENT_SECRET:'fixture',DA_USERNAME:'demo',YOUTUBE_API_KEY:'fixture',YOUTUBE_CHANNEL_ID:'UCabcdefghijklmnopqrstuv',BLUESKY_HANDLE:'demo.bsky.social'}))values.set(k,v);
const beforeMail=mail.length;run('testOptionalSocialReports()');assert.equal(mail.length,beforeMail+4);assert.match(mail[beforeMail][2],/views: 55/);assert.match(mail[beforeMail+1][2],/watchers: 30/);assert.match(mail[beforeMail+2][2],/Cumulative channel views: 2000/);assert.match(mail[beforeMail+3][2],/Current followers: 12/);
run('installOptionalSocialReports()');run('installOptionalSocialReports()');assert.equal(triggers.length,5);run('sendMonthlyOptionalSocialReports()');const afterSocial=requests.length;run('sendMonthlyOptionalSocialReports()');assert.equal(requests.length,afterSocial);
console.log('Optional social integrations: disabled defaults, Instagram, DeviantArt, YouTube, Bluesky, scheduling and dedupe passed.');

vm.runInContext(fs.readFileSync('RevenuePlatforms.gs','utf8'),context);
const noRev=requests.length;run('testOptionalRevenueReports()');run('installOptionalRevenueReports()');assert.equal(requests.length,noRev);assert.equal(triggers.length,5);
for(const [k,v] of Object.entries({GUMROAD_ACCESS_TOKEN:'fixture',YT_REVENUE_CLIENT_ID:'fixture',YT_REVENUE_CLIENT_SECRET:'fixture',YT_REVENUE_REFRESH_TOKEN:'fixture'}))values.set(k,v);
const revStart=mail.length;run('testOptionalRevenueReports()');assert.equal(mail.length,revStart+2);assert.match(mail[revStart][2],/Gross sales: USD 24.00/);assert.match(mail[revStart][2],/Completed payouts among these records: USD 12.00/);assert.doesNotMatch(mail[revStart][2],/DO_NOT_PRINT/);assert.match(mail[revStart+1][2],/Estimated total revenue: USD 13.25/);assert.match(mail[revStart+1][2],/US: USD 8.00/);assert.match(mail[revStart+1][2],/TH: USD 4.00/);
run('installOptionalRevenueReports()');run('installOptionalRevenueReports()');assert.equal(triggers.length,6);run('sendMonthlyOptionalRevenueReports()');const revRequests=requests.length;run('sendMonthlyOptionalRevenueReports()');assert.equal(requests.length,revRequests);
console.log('Optional Gumroad and YouTube revenue: disabled defaults, sales summary, payout pagination and privacy, revenue and deduplication passed.');
