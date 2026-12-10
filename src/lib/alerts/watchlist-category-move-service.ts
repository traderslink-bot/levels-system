import { watchlistPostUploadFiles, type WatchlistPostAttachments } from "./watchlist-post-attachments.js";
import { applyDiscordOwnerText } from "./watchlist-discord-owner-text.js";
import { CategoryMoveStore } from "./watchlist-category-move-store.js";
import { advanceCategoryMove, newCategoryMove, type MoveReceipt } from "./watchlist-category-move-state.js";
import { categoryMoveCopy, categoryMoveLabel, sourceCategoryReceipts } from "./watchlist-category-move-receipts.js";
import { appendDiscordMentions, currentDiscordAudience } from "./watchlist-discord-mentions.js";
import { buildWatchlistDiscordLinkMessage } from "./watchlist-discord-link-message.js";
import { DiscordConfirmedRejection } from "./discord-confirmed-rejection.js";
import { DiscordPreparationFailure } from "./discord-preparation-failure.js";
import { queueCategoryMoveRemovals } from "./watchlist-discord-removal.js";
import type { ReviewState } from "../ai/traderslink-ai-read-review-store.js";

type Entry={active:boolean;activatedAt?:number;watchlistGroup?:string;publicationReview?:{cycleId?:string}};
type Ports={additionalReceipts?:(symbol:string,cycleId:string,group:string)=>MoveReceipt[];entry:(symbol:string)=>Entry|undefined;review:(symbol:string)=>ReviewState|null;place:(symbol:string,group:string)=>Promise<unknown>;
 send:(input:{symbol:string;watchlistGroup:string;content:string;deliveryKey:string;attachments?:ReturnType<typeof watchlistPostUploadFiles>;audience:{everyone:boolean;roles:string[]}})=>Promise<MoveReceipt>;
 verify:(input:{symbol:string;watchlistGroup:string;content:string;deliveryKey:string},messageId:string,at:number)=>Promise<MoveReceipt>};
const locks=new Map<string,Promise<unknown>>();
export class CategoryMoveService{
 constructor(private readonly ports:Ports,private readonly store=new CategoryMoveStore()){}
 private sameActivation(symbol:string,entry:Entry,move:{cycleId:string;to:string;activationAt?:number}){
  if(move.activationAt!==undefined&&entry.activatedAt!==move.activationAt)return false;
  if(!entry.publicationReview?.cycleId||entry.publicationReview.cycleId===move.cycleId)return true;
  return move.to==='private'&&entry.watchlistGroup==='private'&&move.activationAt!==undefined&&this.ports.review(symbol)?.events.some(event=>event.body.kind==='begin'&&event.actor==='runtime:private:'+move.cycleId)===true;
 }
 analysisNote(symbol:string,cycleId:string,after:number){const move=this.store.read(symbol).at(-1),entry=this.ports.entry(symbol);return entry?.active&&move&&move.cycleId===cycleId&&(entry.watchlistGroup??'main')===move.to&&move.from!==move.to&&move.placement==='complete'&&move.createdAt>after?`Now on ${categoryMoveLabel(move.to)}.`:'';}
 removalReceipts(symbol:string,cycleId:string|undefined){return this.store.read(symbol).filter(move=>move.cycleId===cycleId).flatMap(move=>[...move.cleanup.filter(job=>job.state!=='deleted').map(job=>job.receipt),...(move.destinationReceipt?[move.destinationReceipt]:[])]);}
 async recordLateReceipt(symbol:string,cycleId:string,group:string,receipt:MoveReceipt){
  const previous=locks.get(symbol)??Promise.resolve();
  const operation=previous.catch(()=>{}).then(async()=>{
   const entry=this.ports.entry(symbol);
   const move=this.store.read(symbol).at(-1);
   if(!entry?.active||(entry.publicationReview?.cycleId!==cycleId&&!(move?.cycleId===cycleId&&move.to==='private'&&move.deleteSource&&this.sameActivation(symbol,entry,move)))){queueCategoryMoveRemovals(symbol,[receipt]);return;}
   if(!move||move.cycleId!==cycleId||(!move.notify&&!move.deleteSource)||!move.published||move.from!==group||move.from===move.to||entry.watchlistGroup!==move.to)return;
   if(!move.cleanup.some(job=>job.receipt.channelId===receipt.channelId&&job.receipt.messageId===receipt.messageId)){
    move.cleanup.push({receipt,state:'pending'});this.store.save(move);
   }
   if(move.destination==='confirmed'||move.destination==='skipped')await this.run({symbol,id:move.id,to:move.to,notify:move.notify,deleteSource:move.deleteSource,freeChat:move.freeChat,actor:move.actor});
  });locks.set(symbol,operation);
  try{await operation;}finally{if(locks.get(symbol)===operation)locks.delete(symbol);}
 }
 status(symbol:string){const entry=this.ports.entry(symbol),moves=this.store.read(symbol);return moves.map(move=>({id:move.id,symbol:move.symbol,cycleId:move.cycleId,to:move.to,createdAt:move.createdAt,placement:move.placement,destination:move.destination,notification:move.notification,notice:move.notice,
  current:Boolean(entry?.active&&moves.at(-1)?.id===move.id&&this.sameActivation(symbol,entry,move)&&(entry.watchlistGroup??'main')===move.to),
  retryAt:move.retryAt,cleanupFailed:move.cleanup.some(job=>job.state==='failed'),notify:move.notify,published:move.published,deleteSource:move.deleteSource===true,freeChat:move.freeChat===true,approvalRevision:move.approvalRevision}));}
 async execute(input:{symbol:string;id:string;to:string;notify:boolean;deleteSource?:boolean;freeChat?:boolean;actor:string;messageId?:string;discordText?:string;attachments?:WatchlistPostAttachments;retryOnly?:boolean}){
  const symbol=input.symbol.trim().toUpperCase();
  if(input.to==='private')input={...input,notify:false,freeChat:false};
  const previous=locks.get(symbol)??Promise.resolve();
  const operation=previous.catch(()=>{}).then(()=>this.run({...input,symbol,retryOnly:input.retryOnly===true}));locks.set(symbol,operation);
  try{return await operation;}finally{if(locks.get(symbol)===operation)locks.delete(symbol);}
 }
 private async run(input:{symbol:string;id:string;to:string;notify:boolean;deleteSource?:boolean;freeChat?:boolean;actor:string;messageId?:string;discordText?:string;attachments?:WatchlistPostAttachments;retryOnly?:boolean}){
  if(input.to!=='private')categoryMoveCopy(input.symbol,input.to); // Validate before changing placement.
  let move=this.store.get(input.symbol,input.id);
  const entry=this.ports.entry(input.symbol);
  if(!entry?.active)throw Error('Ticker is no longer active.');
  if(move&&(move.to!==input.to||move.notify!==input.notify||move.actor!==input.actor))throw Error('Move request identity changed.');
  if(move&&(Boolean(move.deleteSource)!==Boolean(input.deleteSource)||Boolean(move.freeChat)!==Boolean(input.freeChat)))throw Error('Move choices changed.');
  if(input.retryOnly&&(!move||!this.status(input.symbol).some(status=>status.id===input.id&&status.current&&status.placement==='complete'&&(
    (status.published&&status.notify&&status.destination==='failed'&&!(Number(status.retryAt)>Date.now()))||
    (status.deleteSource&&status.cleanupFailed&&['confirmed','skipped'].includes(status.destination))
  ))))throw Error('This move has no retryable delivery.');
  // A lost response can cause the placement button to submit the same ID
  // again. Return the completed receipt without retrying any side effect.
  if(input.retryOnly===false&&move?.placement==='complete'&&!input.messageId)return move;
  if(!move){
   const review=this.ports.review(input.symbol);
   const acknowledged=new Set((review?.events??[]).filter(event=>event.body.kind==='delivery'&&event.body.channel==='website'&&event.body.status==='acknowledged').map(event=>event.body.kind==='delivery'?event.body.approvalRevision:-1));
   const approval=review?.events.filter(event=>event.body.kind==='approve'&&acknowledged.has(event.revision)).at(-1);
   const from=entry.watchlistGroup??'main',copy=input.to==='private'?{title:'',body:''}:categoryMoveCopy(input.symbol,input.to),audience=currentDiscordAudience();
   const linked=buildWatchlistDiscordLinkMessage(input.symbol);
   const content=applyDiscordOwnerText(appendDiscordMentions(copy.title+'\n'+copy.body+linked.slice(linked.indexOf('\n\n')),audience),input.discordText);
   const oldMoves=this.store.read(input.symbol).filter(item=>item.cycleId===entry.publicationReview?.cycleId&&item.to===from&&item.destinationReceipt).map(item=>item.destinationReceipt!);
   move={...newCategoryMove({id:input.id,symbol:input.symbol,cycleId:entry.publicationReview?.cycleId??input.id,from,to:input.to,content,attachments:input.to!=="private"?input.attachments:undefined,createdAt:Date.now(),activationAt:entry.activatedAt,notify:input.notify,deleteSource:input.deleteSource===true,freeChat:input.notify&&input.freeChat===true,published:Boolean(approval)},[...sourceCategoryReceipts(review,from),...oldMoves,...(this.ports.additionalReceipts?.(input.symbol,entry.publicationReview?.cycleId??input.id,from)??[])]),actor:input.actor,audience,approvalRevision:approval?.revision??null};
   this.store.save(move);
  }
  const fixed=move;
  const current=()=>{const value=this.ports.entry(input.symbol),last=this.store.read(input.symbol).at(-1);return Boolean(value?.active&&last?.id===fixed.id&&this.sameActivation(input.symbol,value,fixed)&&((value.watchlistGroup??'main')===fixed.from||(value.watchlistGroup??'main')===fixed.to));};
  if(input.messageId&&current()&&['sending','uncertain'].includes(move.destination)){
   const receipt=await this.ports.verify({symbol:move.symbol,watchlistGroup:move.to,content:move.content,deliveryKey:'category-move:'+move.id},input.messageId,move.createdAt);
   move={...move,destination:'confirmed',destinationReceipt:receipt};this.store.save(move);
  }
  const result=await advanceCategoryMove(move,{
   current,save:state=>this.store.save({...fixed,...state}),place:async()=>{await this.ports.place(fixed.symbol,fixed.to);},
   send:()=>this.ports.send({symbol:fixed.symbol,watchlistGroup:fixed.to,content:fixed.content,deliveryKey:'category-move:'+fixed.id,audience:fixed.audience,attachments:watchlistPostUploadFiles(fixed.symbol,fixed.attachments)}),
   // This durable marker is consumed by the Platform's independent member outbox.
   notify:async()=>{},remove:deleteCategoryMoveMessage,
   definitelyNotSent:error=>error instanceof DiscordPreparationFailure||error instanceof DiscordConfirmedRejection,
   retryAfter:error=>error instanceof DiscordConfirmedRejection?error.rateLimit?.retryAt:undefined,
  });
  const latest=this.ports.entry(input.symbol);
  if(result.destinationReceipt&&(!latest?.active||latest.publicationReview?.cycleId!==fixed.cycleId))queueCategoryMoveRemovals(input.symbol,[result.destinationReceipt]);
  return result;
 }
}
async function deleteCategoryMoveMessage(receipt:MoveReceipt){
 if(!/^\d{17,20}$/.test(receipt.channelId)||!/^\d{17,20}$/.test(receipt.messageId))throw Error('Invalid saved receipt.');
 const token=process.env.DISCORD_BOT_TOKEN?.trim();if(!token)throw Error('Discord bot connection unavailable.');
 const response=await fetch(`https://discord.com/api/v10/channels/${receipt.channelId}/messages/${receipt.messageId}`,{method:'DELETE',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bot ${token}`}});
 if(response.status===404){const body=await response.json() as {code?:number};if(body.code===10008)return;}
 if(!response.ok)throw Error('Discord deletion was not confirmed.');
}
