/* eslint-disable @typescript-eslint/no-require-imports -- Isolated Stripe REST/repository fixtures. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const resolve=Module._resolveFilename,load=Module._load;
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.resolve('src',name.slice(2)):name,...args);};
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const {createSeedDatabase}=require('../src/lib/seed.ts');
let database=createSeedDatabase();
const booking=database.bookings[0];booking.total=200;booking.paid=0;booking.status='pending';
database.payments=[];database.invoices=[{...database.invoices[0],bookingId:booking.id,total:200,paid:0,status:'sent'}];
Module._load=function(name,parent,...args){if(name==='server-only')return {};if(name==='../repository'&&/[\\/]payments[\\/]stripe\.ts$/.test(parent.filename))return {mutateWorkspace:async(_tenant,change)=>{database=await change(database);}};return load.call(this,name,parent,...args);};
process.env.STRIPE_CURRENCY='eur';process.env.STRIPE_SECRET_KEY='sk_test_fixture_not_a_real_key';
const stripe=require('../src/lib/server/payments/stripe.ts');
let captured;
global.fetch=async(url,init)=>{assert.equal(url,'https://api.stripe.com/v1/checkout/sessions');captured=init.body;return {ok:true,json:async()=>({id:'cs_test_demo',url:'https://checkout.example.test/session'})};};
async function main(){
 assert.equal(stripe.toMinorUnits(100.125,'tnd'),100125);assert.equal(stripe.toMinorUnits(100.125,'eur'),10013);
 const created=await stripe.createCheckoutSession({tenantId:'fixture',bookingId:booking.id,amount:100.125,origin:'http://localhost:3000'});
 assert.equal(created.currency,'eur');assert.equal(created.amount,100.125);
 assert.equal(captured.get('line_items[0][price_data][currency]'),'eur');assert.equal(captured.get('line_items[0][price_data][unit_amount]'),'10013');assert.equal(captured.get('metadata[voyaproAmountTnd]'),'100.125');
 const session={id:created.id,url:created.url,status:'complete',payment_status:'paid',amount_total:10013,currency:'eur',metadata:{tenantId:'fixture',bookingId:booking.id,voyaproAmountTnd:'100.125',voyaproCurrency:'TND'}};
 assert.equal(stripe.checkoutAppAmount(session),100.125);
 const first=await stripe.recordCheckoutSession(session,'evt_fixture');assert(first.ok);assert.equal(first.payment.amount,100.125);assert.equal(database.bookings[0].paid,100.125);assert.equal(database.invoices[0].paid,100.125);
 const second=await stripe.recordCheckoutSession(session,'evt_fixture_retry');assert(second.ok&&second.duplicate);assert.equal(database.payments.length,1);
 assert.equal(stripe.checkoutAppAmount({...session,amount_total:100,metadata:{tenantId:'fixture',bookingId:booking.id}}),1,'Legacy EUR demo sessions still reconcile numerically into TND');
 assert.throws(()=>stripe.checkoutAppAmount({...session,amount_total:123}),/does not match/);
 assert.deepEqual(await stripe.recordCheckoutSession({...session,payment_status:'unpaid'},'evt_unpaid'),{ok:false,reason:'not_paid'});
 console.log('PASS: configured EUR checkout, TND ledger metadata, millime preservation, browser/webhook agreement, duplicate protection and legacy demo reconciliation; no network or real payments');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
