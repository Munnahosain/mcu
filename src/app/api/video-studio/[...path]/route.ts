import { NextResponse } from 'next/server';
import { getAuthenticatedUserId } from '@/server/auth/request-auth';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { resolveUserApiKey } from '@/server/services/vision-service';
import { GET as getKeys, POST as saveKey, DELETE as deleteKey } from '@/app/api/settings/keys/route';
import { geminiCodeAdapter, openRouterFreeAdapter } from '@/video-generator/server/providers/code_engines';
import { analyzeUploadedAsset } from '@/video-generator/server/assetAnalyzer';
import { generateSceneCode } from '@/video-generator/server/sceneCodeGenerator';
import { buildSafeFallbackParams, selectEffectTemplate, generateEffectParams, verifyKeyframesWithVisionQA } from '@/video-generator/server/proceduralGenerator';
import { runPromptAssistant } from '@/video-generator/server/aiPromptAssistant';
import { generateAdobeStockMetadata } from '@/video-generator/server/metadataGenerator';
import type { ProviderSlug, ProviderSummary, VideoRecord } from '@/video-generator/src/types/studio';

export const runtime = 'nodejs';
export const maxDuration = 60;

const providerNames: Record<string, string> = { gemini_code: 'Google Gemini', openrouter_free: 'OpenRouter' };
const defaults: Record<string, string> = { gemini_code: 'gemini-3.5-flash-lite', openrouter_free: 'meta-llama/llama-3.3-70b-instruct:free' };
const memory = new Map<string, { userId: string; job: Record<string, unknown> }>();
const preferences = new Map<string, { defaultProviderSlug?: string; autoFailover?: boolean; provider?: Record<string, Record<string, unknown>> }>();

function routePath(req: Request) { return new URL(req.url).pathname.replace(/^\/api\/video-studio\/?/, '').split('/').filter(Boolean).map(decodeURIComponent); }
async function jsonBody(req: Request) { return await req.json().catch(() => ({})) as Record<string, any>; }
function errorResponse(error: unknown, status = 400) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Video Studio request failed.' }, { status }); }
async function keyCatalog(req: Request) { const response = await getKeys(req); if (!response.ok) throw new Error('Could not read the saved API keys.'); return await response.json() as { keys: Array<{id:string;provider:string;model?:string;lastFour:string;disabled?:boolean}> }; }
function keyProvider(slug: string) { return providerNames[slug] || ''; }
async function getProviderKey(userId: string, slug: string) {
  const provider = keyProvider(slug);
  if (!provider) throw new Error('This provider is not available in MCUSTOCK.');
  const entry = await resolveUserApiKey(userId, provider);
  if (slug === 'gemini_code' && !entry?.apiKey && process.env.GEMINI_API_KEY) return { apiKey: process.env.GEMINI_API_KEY, model: defaults.gemini_code };
  if (!entry?.apiKey) throw new Error(`Add a ${provider} API key in MCUSTOCK Settings before generating.`);
  return { apiKey: entry.apiKey, model: entry.model || defaults[slug] };
}
async function getCreditBalance(req: Request) {
  const user = await requireAuthenticatedUser(req);
  const credits = (user as { credits?: { monthly?: number; bonus?: number } }).credits;
  return Number(credits?.monthly || 0) + Number(credits?.bonus || 0);
}
function catalog(keys: Awaited<ReturnType<typeof keyCatalog>>['keys'], userId: string): ProviderSummary[] {
  const prefs = preferences.get(userId);
  return (['gemini_code','openrouter_free'] as const).map((slug, index) => {
    const name = providerNames[slug]; const slots = keys.filter((key) => key.provider === name);
    const adapter = slug === 'gemini_code' ? geminiCodeAdapter : openRouterFreeAdapter;
    const custom = prefs?.provider?.[slug] || {};
    const defaultModel = String(custom.defaultModel || slots.find((k) => k.model)?.model || defaults[slug]);
    const has = slug === 'gemini_code' && Boolean(process.env.GEMINI_API_KEY) || slots.length > 0;
    return { slug, name: slug === 'gemini_code' ? 'Google Gemini (MCUSTOCK key)' : 'OpenRouter Free (MCUSTOCK key)', description: adapter.description,
      docsUrl: adapter.docsUrl, authScheme: adapter.authScheme, apiStatus: adapter.apiStatus, apiStatusNote: 'Uses the API key saved in MCUSTOCK Settings.', enabled: has && custom.enabled !== false, isDefault: (prefs?.defaultProviderSlug || 'gemini_code') === slug,
      hasApiKey: has, keyHint: slots[0]?.lastFour ? `•••• ${slots[0].lastFour}` : null, keyNeedsReentry: false,
      keySlots: slots.map((k) => ({ id:k.id,label:k.model || name,keyHint:`•••• ${k.lastFour}`,active:!k.disabled,cooldownUntil:null,usageCount:0,lastError:null })),
      baseUrl: slug === 'openrouter_free' ? 'https://openrouter.ai/api/v1' : '', defaultModel, rateLimitPerMin:20, usageCount:0,errorCount:0,lastTestedAt:null,lastTestResult:null,lastError:null,
      models: slug === 'gemini_code' ? [{...adapter.models[0], id:defaultModel}] : adapter.models, isCodeEngine:true, usesBuiltInEnvKey:slug==='gemini_code' };
  });
}

export async function GET(req: Request) {
  try {
    const userId = await getAuthenticatedUserId(req); if (!userId) return errorResponse(new Error('Please sign in to use Video Studio.'),401);
    const p=routePath(req);
    if (p[0]==='providers') return NextResponse.json({providers:catalog((await keyCatalog(req)).keys,userId),defaultProviderSlug:preferences.get(userId)?.defaultProviderSlug||'gemini_code',autoFailover:preferences.get(userId)?.autoFailover??true});
    if (p[0]==='jobs') return NextResponse.json({jobs:[...memory.values()].filter(x=>x.userId===userId).map(x=>x.job)});
    if (p[0]==='auth' && p[1]==='status') {
      const user=await requireAuthenticatedUser(req); const credits=await getCreditBalance(req);
      return NextResponse.json({persistentVaultKey:true,user:{id:String(user._id??user.id),email:user.email,name:user.name,role:user.role==='admin'?'admin':'creator',planId:'free',credits,status:'active',createdAt:new Date().toISOString()}});
    }
    return errorResponse(new Error('Video Studio resource not found.'),404);
  } catch(e) { return errorResponse(e,401); }
}

export async function POST(req: Request) {
  try {
    const userId=await getAuthenticatedUserId(req); if(!userId) return errorResponse(new Error('Please sign in to use Video Studio.'),401);
    const p=routePath(req); const body=await jsonBody(req);
    if(p[0]==='providers' && p[1] && p[2]==='key') {
      const provider=keyProvider(p[1]); if(!provider) return errorResponse(new Error('Unsupported provider.'));
      const response=await saveKey(new Request(req.url,{method:'POST',headers:req.headers,body:JSON.stringify({provider,key:body.apiKey,model:body.model||defaults[p[1]]})}));
      if(!response.ok) return response; return NextResponse.json({providers:catalog((await keyCatalog(req)).keys,userId)});
    }
    if(p[0]==='assets' && p[1]==='analyze') return NextResponse.json(await analyzeUploadedAsset(body as any));
    if(p[0]==='procedural' && p[1]==='plan') {
      const slug=body.providerSlug as ProviderSlug; const key=await getProviderKey(userId,slug); const baseUrl=slug==='openrouter_free'?'https://openrouter.ai/api/v1':'';
      const common={providerSlug:slug,modelId:String(body.modelId||key.model),apiKey:key.apiKey,baseUrl};
      if(body.codeMode) {
        const base=buildSafeFallbackParams({prompt:body.prompt,durationSec:Number(body.settings?.durationSec)||8,assetSummary:body.assetSummary,loop:Boolean(body.settings?.loop)});
        let params:any={...base,effect:'free_form'};
        try { const sceneCode=await generateSceneCode({...common,prompt:body.prompt,negativePrompt:body.negativePrompt||'',settings:body.settings,assetSummary:body.assetSummary,palette:base.palette}); params={...params,sceneCode,planSource:'ai-code',planNote:undefined}; }
        catch(e) { params={...base,planNote:'The AI could not write animation code ('+(e instanceof Error?e.message:'error').slice(0,120)+'), so a local look built from your prompt was used.'}; }
        const id=crypto.randomUUID(); const now=new Date().toISOString(); const job:Record<string,unknown>={id,batchId:null,userId,mode:'text_to_video',providerSlug:slug,modelId:common.modelId,prompt:body.prompt,negativePrompt:body.negativePrompt||'',settings:body.settings,status:'processing',providerJobId:null,providerStatusRaw:null,providerProgress:null,attempts:1,maxAttempts:1,error:null,creditsCharged:0,videoId:null,createdAt:now,updatedAt:now,completedAt:null}; memory.set(id,{userId,job});
        return NextResponse.json({jobId:id,effect:params.effect,rationale:'AI-written animation code',params,modelUsed:common.modelId,providerUsed:slug,job,remainingCredits:await getCreditBalance(req)});
      }
      const selection=await selectEffectTemplate({...common,prompt:body.prompt,assetSummary:body.assetSummary,requestedEffect:body.requestedEffect});
      const params=await generateEffectParams({...common,prompt:body.prompt,negativePrompt:body.negativePrompt||'',settings:body.settings, effect:selection.effect,assetSummary:body.assetSummary});
      const id=crypto.randomUUID(); const now=new Date().toISOString(); const job:Record<string,unknown>={id,batchId:null,userId,mode:'text_to_video',providerSlug:slug,modelId:common.modelId,prompt:body.prompt,negativePrompt:body.negativePrompt||'',settings:body.settings,status:'processing',providerJobId:null,providerStatusRaw:null,providerProgress:null,attempts:1,maxAttempts:1,error:null,creditsCharged:0,videoId:null,createdAt:now,updatedAt:now,completedAt:null}; memory.set(id,{userId,job});
      return NextResponse.json({jobId:id,effect:selection.effect,rationale:selection.rationale,params,modelUsed:common.modelId,providerUsed:slug,job,remainingCredits:await getCreditBalance(req)});
    }
    if(p[0]==='procedural' && p[1]==='code') {
      const slug=body.providerSlug as ProviderSlug; const key=await getProviderKey(userId,slug);
      const sceneCode=await generateSceneCode({providerSlug:slug,modelId:String(body.modelId||key.model),apiKey:key.apiKey,baseUrl:slug==='openrouter_free'?'https://openrouter.ai/api/v1':'',prompt:String(body.prompt||''),negativePrompt:String(body.negativePrompt||''),settings:body.settings,assetSummary:body.assetSummary||null,palette:body.palette,previousCode:typeof body.previousCode==='string'?body.previousCode:undefined,error:typeof body.error==='string'?body.error:undefined});
      return NextResponse.json({sceneCode});
    }
    if(p[0]==='procedural' && p[1]==='verify') {
      const slug=body.providerSlug as ProviderSlug; const key=await getProviderKey(userId,slug); const google=await resolveUserApiKey(userId,'Google Gemini');
      return NextResponse.json(await verifyKeyframesWithVisionQA({
        providerSlug:slug,
        modelId:String(body.modelId),
        apiKey:key.apiKey,
        geminiApiKey:google?.apiKey||process.env.GEMINI_API_KEY||null,
        baseUrl:slug==='openrouter_free'?'https://openrouter.ai/api/v1':'',
        prompt:String(body.prompt||''),
        keyframePngDataUris:Array.isArray(body.keyframePngDataUris)?body.keyframePngDataUris:[],
        referencePngDataUri:typeof body.referencePngDataUri==='string'?body.referencePngDataUri:undefined,
        currentParams:body.currentParams,
        hasAsset:Boolean(body.hasAsset),
        iteration:Number(body.iteration)||1,
      }));
    }
    if(p[0]==='procedural' && p[1]==='finalize') {
      const record=memory.get(body.jobId); if(!record||record.userId!==userId) return errorResponse(new Error('Generation job expired.'),404);
      const job=record.job; const now=new Date().toISOString(); const video:VideoRecord={id:crypto.randomUUID(),userId,jobId:String(job.id),title:String(job.prompt).slice(0,70)||'Generated video',folder:'',providerSlug:job.providerSlug as ProviderSlug,modelId:String(job.modelId),mode:job.mode as any,prompt:String(job.prompt),negativePrompt:String(job.negativePrompt),settings:job.settings as any,mimeType:typeof body.mimeType==='string'?body.mimeType:'video/webm',sizeBytes:Math.max(0,Number(body.videoSizeBytes)||Math.floor(String(body.videoBase64||'').length*0.75)),durationSec:Number((job.settings as any).durationSec),aspectRatio:(job.settings as any).aspectRatio,resolution:(job.settings as any).resolution,createdAt:now};
      job.status='completed';job.completedAt=now;job.updatedAt=now;job.videoId=video.id;return NextResponse.json({video,job});
    }
    if(p[0]==='assistant' && p[1]==='prompt') { const key=await getProviderKey(userId,'gemini_code'); return NextResponse.json(await runPromptAssistant({...body,apiKey:key.apiKey} as any)); }
    if(p[0]==='videos' && p[1] && p[2]==='metadata' && p[3]==='generate') { const key=await resolveUserApiKey(userId,'Google Gemini'); const video=body.video as VideoRecord; if(!video||video.userId!==userId) return errorResponse(new Error('Video not found.'),404); const stockMetadata=await generateAdobeStockMetadata(video,{geminiApiKey:key?.apiKey||process.env.GEMINI_API_KEY||null});return NextResponse.json({video:{...video,stockMetadata}}); }
    if(p[0]==='providers' && p[1] && p[2]==='keys' && p[4]==='test') { const slug=p[1], k=await getProviderKey(userId,slug); const adapter=slug==='gemini_code'?geminiCodeAdapter:openRouterFreeAdapter; const test=await adapter.testConnection(k.apiKey,slug==='openrouter_free'?'https://openrouter.ai/api/v1':'');return NextResponse.json({...test,providers:catalog((await keyCatalog(req)).keys,userId)}); }
    return errorResponse(new Error('Video Studio action not found.'),404);
  } catch(e) { return errorResponse(e); }
}

export async function DELETE(req: Request) {
  try { const userId=await getAuthenticatedUserId(req);if(!userId)return errorResponse(new Error('Please sign in.'),401);const p=routePath(req);if(p[0]==='providers'&&p[1]&&p[2]==='keys'&&p[3]){const response=await deleteKey(new Request(req.url,{method:'DELETE',headers:req.headers,body:JSON.stringify({id:p[3]})}));if(!response.ok)return response;return NextResponse.json({providers:catalog((await keyCatalog(req)).keys,userId)});}return errorResponse(new Error('Video not found.'),404);}catch(e){return errorResponse(e);}
}

export async function PATCH(req: Request) {
  try { const userId=await getAuthenticatedUserId(req);if(!userId)return errorResponse(new Error('Please sign in.'),401);const p=routePath(req);const body=await jsonBody(req);const state=preferences.get(userId)||{};
    if(p[0]==='providers'&&p[1]==='failover') state.autoFailover=Boolean(body.autoFailover);
    else if(p[0]==='providers'&&p[1]&&p[2]==='config') { const slug=p[1];if(!keyProvider(slug))return errorResponse(new Error('Unsupported provider.'));state.provider={...state.provider,[slug]:{...state.provider?.[slug],...body}};if(body.isDefault===true)state.defaultProviderSlug=slug; }
    else return errorResponse(new Error('Video Studio setting not found.'),404);
    preferences.set(userId,state);return NextResponse.json({providers:catalog((await keyCatalog(req)).keys,userId),defaultProviderSlug:state.defaultProviderSlug||'gemini_code',autoFailover:state.autoFailover??true});
  } catch(e) { return errorResponse(e,401); }
}
