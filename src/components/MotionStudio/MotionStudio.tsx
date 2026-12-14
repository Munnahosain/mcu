'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard, Code2, Download, Eye, EyeOff, FolderOpen, History, Layers3, LoaderCircle, Pause, Play, Save, Settings2, Sparkles, Trash2, Upload, WandSparkles, ZoomIn, ZoomOut,
} from '@/components/ui/icon-compat';
import { AI_DEFAULT_MODELS, AI_PROVIDERS } from '@/lib/ai-models';
import { ensureAccessToken } from '@/lib/auth';
import { itemId, payForDownload } from '@/lib/feature-credits';
import { getActiveProvider, getProviderModels } from '@/lib/ai-settings';
import { idbGetCollection, idbSyncCollection } from '@/lib/safeStorage';
import { SHA256 } from '@noble/hashes/sha2';
import { uploadFileToS3 } from '@/lib/storage/s3-client';
import { stageSize } from './stage';
import { KeyTrack } from './KeyTrack';
import { injectMotionKit, stripMotionKit } from './motionKit';
import { CustomizePanel } from './CustomizePanel';
import { annotateScene, readKeys, readScene, readSpeed, setKeys } from './sceneCustomize';
import { analyseFrames } from './sceneQuality';
import { BUILT_IN_TEMPLATES } from './builtInTemplates';
import { CodeWriter, readGenerationEstimate, recordGenerationTime } from './GenerationProgress';
import { ASSET_MOTIONS, ASSET_POSITIONS, describeAsset, extractPalette, inlineAssets, placeAsset, readAssetPlacement, safeAssetName, sceneUsesAsset, type AssetMotion, type AssetPlacement, type AssetPosition } from './sceneAssets';

type MotionAsset = { name: string; data: string };
type MotionReference = { name: string; data: string };
type StockMetadata = { title: string; description: string; keywords: string[]; category: string };
type MotionProjectManifest = { version: 1; source: { html: string }; duration: number; fps: number; canvas: { width: number; height: number }; aspectRatio?: string; assets: string[]; dependencies: string[]; loop: { enabled: boolean; durationSeconds: number }; motionParameters: { seed: number }; rendering: { frameSeek: string; preview: string; outputResolution: string; deterministic: boolean } };
type MotionQualityReport = { width: number; height: number; expectedWidth: number; expectedHeight: number; measuredDuration: number; expectedDuration: number; fps: number; codec: string; bitrateKbps: number; bytes: number; blackSamples: number; nearDuplicateSamples: number; brightnessJumps: number; analyzedSamples: number; audioIncluded: boolean; loopSimilarity: number; perceptualHashes: string[]; potentialMatch?: { name: string; similarity: number } };
type MotionRenderJob = { id: string; name: string; html: string; assets: MotionAsset[]; duration: number; fps: number; resolution: string; format: 'mp4' | 'mov' | 'webm'; crf?: number; encoderPreset?: string; posterFrameTime?: number; aspectRatio?: string; customAspectWidth?: number; customAspectHeight?: number; backgroundVideo: File | null; music: File | null; state: 'queued' | 'rendering' | 'done' | 'failed' | 'cancelled'; prompt?: string; provider?: string; model?: string; seed?: number; generatedAt?: number; referenceAssets?: string[]; progress?: number; uploadProgress?: number; cloudFileKey?: string; cloudUrl?: string; error?: string; analysisWarning?: string; output?: Blob; outputName?: string; quality?: MotionQualityReport; originality?: { prompt: string; source: string; provider: string; model: string; generatedAt: number; seed: number; outputHash: string; exportSettings: { width: number; height: number; fps: number; duration: number; format: string }; referenceAssets: string[] }; completedAt?: number };
type MotionTemplate = { id: string; name: string; html: string; prompt: string; updatedAt: number };
type StudioProject = { version: 1; prompt: string; html: string; manifest?: MotionProjectManifest; seed?: number; generatedAt?: number; duration: number; fps: number; resolution: string; format: string; crf?: number; encoderPreset?: string; posterFrameTime?: number; assets: MotionAsset[]; references?: MotionReference[]; stockMetadata?: StockMetadata; history?: string[]; backgroundVideo?: { name: string; data: string }; music?: { name: string; data: string }; brand: { enabled: boolean; primary: string; secondary: string; font: string } };
type MotionSavedProject = { id: string; name: string; updatedAt: number; project: StudioProject };
type SceneLayer = { id: string; label: string; kind: string; visible: boolean };
type MotionProvider = keyof typeof AI_PROVIDERS;

const RECENT_KEY = 'mcu-motion-recent';
function readRecentDirections(): { styles: string[]; palettes: string[] } {
  try {
    const value = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '{}') as { styles?: string[]; palettes?: string[] };
    return { styles: Array.isArray(value.styles) ? value.styles : [], palettes: Array.isArray(value.palettes) ? value.palettes : [] };
  } catch { return { styles: [], palettes: [] }; }
}
function rememberDirection(direction: { style?: string; palette?: string }) {
  try {
    const recent = readRecentDirections();
    const push = (list: string[], id?: string) => (id ? [id, ...list.filter((item) => item !== id)].slice(0, 8) : list);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify({ styles: push(recent.styles, direction.style), palettes: push(recent.palettes, direction.palette) }));
  } catch { /* storage unavailable */ }
}

const promptTemplates = [
  { category: 'Type', name: 'Neon title', prompt: 'Create a 5-second neon title animation that says OPEN SOURCE, using a precise glitch reveal, a glowing line sweep, and a restrained dark set.' },
  { category: 'Type', name: 'Lower third', prompt: 'Create a clean lower-third name tag with editable Your Name and Your Role text. Slide it in from the left over a transparent background.' },
  { category: 'Type', name: 'Kinetic subtitle', prompt: 'Create a karaoke subtitle animation that reveals one word at a time with a bright mint highlight and transparent background.' },
  { category: 'Brand', name: 'Logo reveal', prompt: 'Create an elegant logo reveal using the uploaded logo asset. Build the reveal from a light sweep and a few restrained particles on a dark background.' },
  { category: 'Brand', name: 'Brand ident', prompt: 'Create a minimal brand ident with an outlined geometric symbol that assembles from independently moving pieces, then settles into a clean lockup.' },
  { category: 'UI', name: 'Subscribe CTA', prompt: 'Create a polished subscribe button animation with a gentle bell ring, subtle pointer click, and a transparent background.' },
  { category: 'UI', name: 'App promo', prompt: 'Create a cinematic mobile app promo: three interface screens unfold in depth, move through a precise camera pan, and resolve to a clean hero screen.' },
  { category: 'Data', name: 'Counter', prompt: 'Create a premium number counter from 0 to 10,000 with the label Subscribers, separated digits, and a clean graph that draws behind it.' },
  { category: 'Data', name: 'Data pulse', prompt: 'Create an abstract data flow animation with branching paths that light sequentially, a few flowing nodes, and a calm high-contrast palette.' },
  { category: 'Abstract', name: 'Liquid motion', prompt: 'Create an abstract fluid animation from interlocking organic shapes that expand and contract in an offset, loopable rhythm.' },
  { category: 'Abstract', name: 'Gradient flow', prompt: 'Create a calm gradient background with sweeping light bands that cross in layered parallax and return to their initial arrangement.' },
  { category: 'Abstract', name: 'Organic waves', prompt: 'Create flowing ribbon waves that bend and weave across a wide frame, with several layers moving at distinct speeds.' },
  { category: 'Abstract', name: 'Fluid shapes', prompt: 'Create soft-edged fluid forms that merge, split, and reform into a new balanced composition.' },
  { category: 'Abstract', name: 'Abstract pattern', prompt: 'Create an elegant abstract pattern from geometric marks whose wave-like offsets travel across the frame.' },
  { category: 'Technology', name: 'Digital network', prompt: 'Create a digital network map with connected nodes that send light pulses along separate branches.' },
  { category: 'Technology', name: 'Futuristic HUD', prompt: 'Create a fictional heads-up display with a circular scanning ring, readable data ticks, and independently animated indicators.' },
  { category: 'Technology', name: 'Circuit grid', prompt: 'Create a circuit board pattern where energy travels around corners, branches into a new path, and softly fades.' },
  { category: 'Particles', name: 'Glowing particles', prompt: 'Create gently glowing particles that drift at different depths and form a loose moving network.' },
  { category: 'Particles', name: 'Energy field', prompt: 'Create an abstract energy field with sparks attracted toward a rotating center, leaving short trails.' },
  { category: 'Geometric', name: 'Rotating forms', prompt: 'Create outlined geometric forms that rotate around staggered axes and cast clean graphic shadows.' },
  { category: 'Geometric', name: 'Morphing shapes', prompt: 'Create shapes that morph through matched vertices and a smoothly changing camera scale.' },
  { category: '3D', name: 'Camera orbit', prompt: 'Create an abstract dimensional sculpture from faceted forms and execute a slow, controlled camera orbit around it.' },
  { category: 'Light', name: 'Light trails', prompt: 'Create long-exposure light trails that weave past each other at varying depths and resolve into a balanced still frame.' },
  { category: 'Background', name: 'Seamless motion', prompt: 'Create a commercial-ready abstract background whose motion returns to the exact position, scale, and opacity at the loop boundary.' },
  { category: 'Background', name: 'Minimal backdrop', prompt: 'Create a restrained commercial background with one central soft shape, two secondary forms, and subtle texture.' },
];
const resolutions = [
  { id: '720p', label: '720p', width: 1280, height: 720 },
  { id: '1080p', label: '1080p', width: 1920, height: 1080 },
  { id: '1440p', label: '1440p', width: 2560, height: 1440 },
  { id: '2k', label: '2K', width: 2560, height: 1440 },
  { id: '4k', label: '4K', width: 3840, height: 2160 },
];

function resolveOutputSize(resolution: string, ratio: string, customWidth: number, customHeight: number): { width: number; height: number } {
  const base = resolutions.find((item) => item.id === resolution) || resolutions[1];
  if (ratio === '16:9') return { width: base.width, height: base.height };
  if (ratio === '9:16') return { width: base.height, height: base.width };
  if (ratio === '1:1') return { width: base.height, height: base.height };
  if (ratio === '4:5') return { width: base.height, height: Math.round(base.height * 1.25) };
  const width = Math.max(64, customWidth);
  const height = Math.max(64, customHeight);
  return width >= height
    ? { width: base.width, height: Math.max(1, Math.round(base.width * height / width)) }
    : { width: Math.max(1, Math.round(base.width * width / height)), height: base.width };
}

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

async function prepareReferenceFrame(file: File): Promise<MotionReference> {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image.`);
  if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name} is larger than the 25 MB reference limit.`);
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Reference frame could not be prepared in this browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.72, 0.62]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= 1_100_000) return { name: file.name, data };
    }
    throw new Error(`${file.name} could not be compressed small enough. Try a smaller image.`);
  } finally {
    bitmap.close();
  }
}

function addPreviewBridge(html: string) {
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'self' https://cdnjs.cloudflare.com; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; media-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">`;
  const bridge = `<script src="/motion-studio/html-to-image.js"></script><script>(function(){function seek(time){var meta=document.querySelector('meta[name="mcu-speed"]'),speed=meta&&Number(meta.content)||1;document.querySelectorAll('[data-mcu-appear]').forEach(function(el){el.toggleAttribute('data-mcu-wait',time<Number(el.getAttribute('data-mcu-appear')))});document.getAnimations().forEach(function(animation){var el=animation.effect&&animation.effect.target,owner=el&&el.closest&&el.closest('[data-mcu-appear]'),from=owner?Number(owner.getAttribute('data-mcu-appear')):0;animation.pause();animation.currentTime=Math.max(0,time-from)*speed*1000});if(typeof window.seek==='function')window.seek(time*speed);applyKeys(time)}function applyKeys(time){document.querySelectorAll('[data-mcu-keys]').forEach(function(el){var k;try{k=JSON.parse(el.getAttribute('data-mcu-keys'))}catch(e){return}if(!k||!k.length)return;var s={};try{s=JSON.parse(el.getAttribute('data-mcu-style')||'{}')}catch(e){}var i=0;while(i<k.length&&k[i].t<=time)i++;var a=k[Math.max(0,i-1)],b=k[Math.min(k.length-1,i)];var f=a===b||b.t===a.t?0:(time-a.t)/(b.t-a.t);f=Math.max(0,Math.min(1,f));f=f*f*(3-2*f);var op=k.some(function(x){return x.opacity!=null});function v(n,d){var x=a[n]==null?d:a[n],y=b[n]==null?d:b[n];return x+(y-x)*f}if(el.closest&&el.closest('svg')&&el.tagName.toLowerCase()!=='svg'){el.style.setProperty('transform-box','fill-box','important');el.style.setProperty('transform-origin','center','important')}el.style.setProperty('translate',((s.x||0)+v('x',0))+'vw '+((s.y||0)+v('y',0))+'vh','important');el.style.setProperty('scale',String((s.scale==null?1:s.scale)*v('scale',1)),'important');el.style.setProperty('rotate',v('rotate',0)+'deg','important');if(op){var al=(s.opacity==null?1:s.opacity)*v('opacity',1);el.style.setProperty('mask-image','linear-gradient(rgba(0,0,0,'+al+'),rgba(0,0,0,'+al+'))','important')}})}function focusLayer(id){document.querySelectorAll('[data-mcu-focus]').forEach(function(el){el.removeAttribute('data-mcu-focus');el.style.outline=el.getAttribute('data-mcu-outline')||''});var el=id&&document.querySelector('[data-mcu-id="'+Number(id)+'"]');if(el){el.setAttribute('data-mcu-focus','');el.setAttribute('data-mcu-outline',el.style.outline);el.style.outline='3px dashed #19c37d'}}function paintCanvas(){var root=document.documentElement,body=document.body,rs=getComputedStyle(root),bs=getComputedStyle(body),a=root.getAttribute('style'),b=body.getAttribute('style');if(rs.backgroundImage==='none'&&rs.backgroundColor==='rgba(0, 0, 0, 0)'){['backgroundColor','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat'].map(function(key){return[key,bs[key]]}).forEach(function(pair){root.style[pair[0]]=pair[1]});root.style.minHeight='100%';body.style.background='none'}root.style.display='flow-root';return function(){if(a===null)root.removeAttribute('style');else root.setAttribute('style',a);if(b===null)body.removeAttribute('style');else body.setAttribute('style',b)}}function freeze(){var saved=new Map();document.getAnimations().forEach(function(animation){var el=animation.effect&&animation.effect.target;if(!el||!el.style||animation.effect.pseudoElement)return;if(!saved.has(el))saved.set(el,el.getAttribute('style'));try{animation.commitStyles()}catch(error){}});saved.forEach(function(value,el){el.style.animation='none'});return function(){saved.forEach(function(value,el){if(value===null)el.removeAttribute('style');else el.setAttribute('style',value)})}}function report(message){parent.postMessage({type:'mcu-motion-preview-error',error:message},'*')}addEventListener('error',function(event){report(event.message||'Animation script failed')});addEventListener('unhandledrejection',function(event){report(String(event.reason&&event.reason.message||event.reason||'Animation promise failed'))});addEventListener('securitypolicyviolation',function(event){report('Blocked '+event.violatedDirective+' resource '+event.blockedURI)});var originalError=console.error;console.error=function(){report(Array.prototype.map.call(arguments,String).join(' ').slice(0,500));originalError.apply(console,arguments)};addEventListener('message',async function(event){if(event.source!==parent)return;var data=event.data;if(!data)return;if(data.type==='mcu-motion-focus'){focusLayer(data.id);return}if(data.type==='mcu-motion-seek'){try{seek(data.time);parent.postMessage({type:'mcu-motion-seeked',time:data.time},'*')}catch(error){report(String(error&&error.message||error))}return}if(data.type!=='mcu-motion-capture')return;try{window.__motionScale=data.scale;focusLayer(null);seek(data.time);await new Promise(function(resolve){requestAnimationFrame(function(){requestAnimationFrame(resolve)})});if(!window.htmlToImage)throw new Error('Frame renderer did not load');var unfreeze=freeze(),unpaint=paintCanvas();try{var canvas=await window.htmlToImage.toCanvas(document.documentElement,{width:data.width,height:data.height,pixelRatio:data.scale,skipAutoScale:true})}finally{unpaint();unfreeze()}var bitmap=await createImageBitmap(canvas);parent.postMessage({type:'mcu-motion-frame',id:data.id,image:bitmap},'*',[bitmap])}catch(error){parent.postMessage({type:'mcu-motion-frame-error',id:data.id,error:String(error&&error.message||error)},'*')}})})();</script>`;
  const layerBridge = `<script>(function(){function report(){var index=0;var layers=Array.from(document.body.querySelectorAll('*')).filter(function(el){if(el.matches('script,style,link,meta,defs,symbol'))return false;return Array.from(el.childNodes).some(function(node){return node.nodeType===3&&node.textContent.trim()})||/^(IMG|VIDEO|SVG|G|PATH|RECT|CIRCLE|ELLIPSE|LINE|POLYLINE|POLYGON|TEXT|USE|FOREIGNOBJECT)$/i.test(el.tagName)}).slice(0,80).map(function(el){var id=String(index++);el.setAttribute('data-mcu-motion-layer',id);var label=(el.id||el.getAttribute('alt')||el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,64);var style=getComputedStyle(el);return{id:id,label:label||el.tagName.toLowerCase(),kind:el.tagName.toLowerCase(),visible:style.display!=='none'&&style.visibility!=='hidden'&&el.getAttribute('data-mcu-motion-hidden')!=='true'}});parent.postMessage({type:'mcu-motion-layers',layers:layers},'*')}addEventListener('message',function(event){if(event.source===parent&&event.data&&event.data.type==='mcu-motion-inspect')report()});document.addEventListener('wheel',function(event){event.preventDefault();parent.postMessage({type:'mcu-motion-preview-zoom',delta:event.deltaY},'*')},{passive:false});setTimeout(report,400)})();</script>`;
  const secured = /<head[^>]*>/i.test(html) ? html.replace(/<head([^>]*)>/i, `<head$1>${policy}`) : `${policy}${html}`;
  return /<\/body\s*>/i.test(secured) ? secured.replace(/<\/body\s*>/i, `${bridge}${layerBridge}</body>`) : `${secured}${bridge}${layerBridge}`;
}

function editableSceneElements(root: ParentNode) {
  return Array.from(root.querySelectorAll<HTMLElement>('*')).filter((element) => {
    if (element.matches('script,style,link,meta,defs,symbol')) return false;
    return Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim())) || /^(IMG|VIDEO|SVG|G|PATH|RECT|CIRCLE|ELLIPSE|LINE|POLYLINE|POLYGON|TEXT|USE|FOREIGNOBJECT)$/i.test(element.tagName);
  }).slice(0, 80);
}

function updateSceneLayer(source: string, layerId: string, action: 'toggle' | 'remove', visible: boolean) {
  const document = new DOMParser().parseFromString(source, 'text/html');
  const target = editableSceneElements(document)[Number(layerId)];
  if (!target) return source;
  if (action === 'remove') target.remove();
  else if (visible) target.setAttribute('data-mcu-motion-hidden', 'true');
  else target.removeAttribute('data-mcu-motion-hidden');
  if (action === 'toggle' && !document.head.querySelector('style[data-mcu-motion-layer-overrides]')) {
    const style = document.createElement('style');
    style.setAttribute('data-mcu-motion-layer-overrides', '');
    style.textContent = '[data-mcu-motion-hidden="true"]{display:none!important}';
    document.head.append(style);
  }
  const doctype = source.trimStart().toLowerCase().startsWith('<!doctype') ? '<!DOCTYPE html>\n' : '';
  return doctype + document.documentElement.outerHTML;
}

async function bitmapToPng(bitmap: ImageBitmap, size: { width: number; height: number }) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('The frame could not be saved.')), 'image/png'));
}

function downloadMotionFile(data: Blob, filename: string, mimeType = data.type) {
  const url = URL.createObjectURL(new Blob([data], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** One credit per scene, however it leaves the studio (video, HTML or source). */
function payForMotion(scene: string) {
  return payForDownload('motion_generation', [itemId('motion', scene)]);
}

function extractMotionDocument(text: string) {
  const cleaned = text.trim().replace(/^\s*```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
  const start = cleaned.search(/<!doctype\s+html|<html\b/i);
  const end = cleaned.toLowerCase().lastIndexOf('</html>');
  return start >= 0 && end >= start ? cleaned.slice(start, end + 7).trim() : cleaned;
}

function readCodeTab(source: string, tab: 'HTML' | 'CSS' | 'JavaScript') {
  if (tab === 'HTML') return source;
  const tag = tab === 'CSS' ? 'style' : 'script';
  const match = source.match(new RegExp(`<${tag}(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match?.[1] ?? '';
}

function writeCodeTab(source: string, tab: 'HTML' | 'CSS' | 'JavaScript', value: string) {
  if (tab === 'HTML') return value;
  if (!/<html\b/i.test(source)) source = '<!doctype html><html><head><meta charset="utf-8"><style></style></head><body><main></main><script></script></body></html>';
  const tag = tab === 'CSS' ? 'style' : 'script';
  const expression = new RegExp(`(<${tag}(?![^>]*\\bsrc=)[^>]*>)[\\s\\S]*?(<\\/${tag}>)`, 'i');
  if (expression.test(source)) return source.replace(expression, `$1${value.replace(/\$/g, '$$$$')}$2`);
  const injection = `<${tag}>${value}</${tag}>`;
  return /<\/head>/i.test(source) && tag === 'style'
    ? source.replace(/<\/head>/i, `${injection}</head>`)
    : source.replace(/<\/body>/i, `${injection}</body>`);
}

function escapeCodeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightCode(source: string, tab: 'HTML' | 'CSS' | 'JavaScript') {
  const tokenPattern = tab === 'HTML'
    ? /(<!--[\s\S]*?-->|<!doctype\b[^>]*>|<\/?[a-z][^>]*>)/gi
    : /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|`(?:\\.|[^`])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[0-9a-fA-F]{3,8}\b|\b(?:const|let|var|function|return|if|else|for|while|new|class|async|await|true|false|null|undefined|this|window|document)\b|\b\d+(?:\.\d+)?\b)/g;
  return source.split(tokenPattern).map((token, index) => {
    if (!token) return '';
    const safe = escapeCodeHtml(token);
    if (tab === 'HTML') return token.startsWith('<!--') ? `<span class="code-comment">${safe}</span>` : token.startsWith('<!') ? `<span class="code-keyword">${safe}</span>` : `<span class="code-tag">${safe}</span>`;
    let kind = 'code-plain';
    if (/^(\/\*|\/\/)/.test(token)) kind = 'code-comment';
    else if (/^["'`]/.test(token) || /^#/.test(token)) kind = 'code-string';
    else if (/^(const|let|var|function|return|if|else|for|while|new|class|async|await|true|false|null|undefined|this|window|document)$/.test(token)) kind = 'code-keyword';
    else if (/^\d/.test(token)) kind = 'code-number';
    return `<span class="${kind}" data-token="${index}">${safe}</span>`;
  }).join('');
}

async function inspectRenderedVideo(blob: Blob, duration: number, fps: number, expectedWidth: number, expectedHeight: number, audioIncluded: boolean) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.preload = 'auto'; video.muted = true; video.src = url;
  const revoke = () => URL.revokeObjectURL(url);
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Encoded video metadata could not be read.')), 20_000);
      video.onloadeddata = () => { window.clearTimeout(timer); resolve(); };
      video.onerror = () => { window.clearTimeout(timer); reject(new Error('The encoded output could not be decoded for quality checks.')); };
      video.load();
    });
    const positions = Array.from(new Set([0, Math.min(0.1, duration / 10), duration * 0.25, duration * 0.5, duration * 0.75, Math.max(0, duration - 0.1), Math.max(0, duration - 1 / fps)].map((time) => Math.min(Math.max(0, time), Math.max(0, video.duration - 1 / fps)))));
    const canvas = document.createElement('canvas'); canvas.width = 9; canvas.height = 8;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Quality analyzer could not allocate a frame sample.');
    const frames: Array<{ hash: string; brightness: number }> = [];
    for (const time of positions) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('A video frame could not be inspected.')), 8_000);
        const onSeeked = () => { window.clearTimeout(timer); resolve(); };
        if (Math.abs(video.currentTime - time) < 0.001) { window.clearTimeout(timer); resolve(); return; }
        video.addEventListener('seeked', onSeeked, { once: true });
        video.currentTime = time;
      });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const gray: number[] = [];
      let brightness = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        const value = Math.round(pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114);
        gray.push(value); brightness += value;
      }
      let hash = '';
      for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) hash += gray[y * 9 + x] > gray[y * 9 + x + 1] ? '1' : '0';
      frames.push({ hash, brightness: brightness / gray.length });
    }
    const distance = (left: string, right: string) => Array.from(left).reduce((sum, bit, index) => sum + (bit === right[index] ? 0 : 1), 0);
    const blackSamples = frames.filter((frame) => frame.brightness < 3).length;
    let nearDuplicateSamples = 0;
    let brightnessJumps = 0;
    for (let index = 1; index < frames.length; index += 1) if (distance(frames[index - 1].hash, frames[index].hash) <= 1) nearDuplicateSamples += 1;
    for (let index = 1; index < frames.length; index += 1) if (Math.abs(frames[index - 1].brightness - frames[index].brightness) >= 70) brightnessJumps += 1;
    const loopSimilarity = frames.length > 1 ? Math.round((1 - distance(frames[0].hash, frames.at(-1)!.hash) / 64) * 100) : 0;
    return { width: video.videoWidth, height: video.videoHeight, expectedWidth, expectedHeight, measuredDuration: video.duration, expectedDuration: duration, fps, codec: blob.type || 'unknown', bitrateKbps: Math.round(blob.size * 8 / Math.max(0.001, video.duration) / 1000), bytes: blob.size, blackSamples, nearDuplicateSamples, brightnessJumps, analyzedSamples: frames.length, audioIncluded, loopSimilarity, perceptualHashes: [frames[1]?.hash || frames[0]?.hash || '', frames[Math.floor(frames.length / 2)]?.hash || '', frames.at(-2)?.hash || frames.at(-1)?.hash || ''] } satisfies Omit<MotionQualityReport, 'potentialMatch'>;
  } finally {
    video.pause(); video.removeAttribute('src'); video.load(); revoke();
  }
}

async function hashBlobSha256(blob: Blob) {
  const digest = new SHA256();
  const chunkSize = 4 * 1024 * 1024;
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    digest.update(new Uint8Array(await blob.slice(offset, offset + chunkSize).arrayBuffer()));
  }
  return Array.from(digest.digest(), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function downloadJson(value: unknown, filename: string) {
  downloadMotionFile(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), filename, 'application/json');
}

function csvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function MotionStudio() {
  const [mode, setMode] = useState<'prompt' | 'templates'>('prompt');
  const [moreOpen, setMoreOpen] = useState(false);
  const [sceneKind, setSceneKind] = useState<'scene' | 'abstract'>('scene');
  const [provider, setProvider] = useState<MotionProvider>('Groq');
  const [model, setModel] = useState(AI_DEFAULT_MODELS.Groq);
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(5);
  const [fps, setFps] = useState(30);
  const [resolution, setResolution] = useState('1080p');
  const [format, setFormat] = useState<'mp4' | 'mov' | 'webm'>('mp4');
  const [html, setHtml] = useState('');
  const [manifest, setManifest] = useState<MotionProjectManifest | null>(null);
  const [randomSeed, setRandomSeed] = useState(0);
  const [templates, setTemplates] = useState<MotionTemplate[]>([]);
  const [templateFilter, setTemplateFilter] = useState('All');
  const [crf, setCrf] = useState(18);
  const [encoderPreset, setEncoderPreset] = useState('medium');
  const [posterFrameTime, setPosterFrameTime] = useState(0);
  const [generatedAt, setGeneratedAt] = useState<number | null>(null);
  const [assets, setAssets] = useState<MotionAsset[]>([]);
  const [referenceFrames, setReferenceFrames] = useState<MotionReference[]>([]);
  const [stockMetadata, setStockMetadata] = useState<StockMetadata | null>(null);
  const [stockPlatform, setStockPlatform] = useState('Adobe Stock');
  const [renderQueue, setRenderQueue] = useState<MotionRenderJob[]>([]);
  const [queueRunning, setQueueRunning] = useState(false);
  const [uploadingJobId, setUploadingJobId] = useState<string | null>(null);
  const [queueReady, setQueueReady] = useState(false);
  const [savedProjects, setSavedProjects] = useState<MotionSavedProject[]>([]);
  const [projectLibraryReady, setProjectLibraryReady] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [renderFrameSource, setRenderFrameSource] = useState<{ key: string; html: string; width: number; height: number } | null>(null);
  const [backgroundVideo, setBackgroundVideo] = useState<File | null>(null);
  const [music, setMusic] = useState<File | null>(null);
  const [brandEnabled, setBrandEnabled] = useState(false);
  const [brandPrimary, setBrandPrimary] = useState('#16c784');
  const [brandSecondary, setBrandSecondary] = useState('#4f8cff');
  const [brandFont, setBrandFont] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<'generate' | 'render' | 'metadata' | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Ready for a new motion scene');
  const [previewError, setPreviewError] = useState('');
  const previewErrorRef = useRef('');
  useEffect(() => { previewErrorRef.current = previewError; }, [previewError]);
  const [aiExplanation, setAiExplanation] = useState('');
  const [projectName, setProjectName] = useState('Untitled motion');
  const [modelLabel, setModelLabel] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [sceneLayers, setSceneLayers] = useState<SceneLayer[]>([]);
  const [showLayers, setShowLayers] = useState(false);
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [customAspectWidth, setCustomAspectWidth] = useState(1280);
  const [customAspectHeight, setCustomAspectHeight] = useState(720);
  const [previewQuality, setPreviewQuality] = useState('standard');
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewBounds, setPreviewBounds] = useState({ width: 0, height: 0 });
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [loopPreview, setLoopPreview] = useState(true);
  const [showCodeEditor, setShowCodeEditor] = useState(false);
  const [codeTab, setCodeTab] = useState<'HTML' | 'CSS' | 'JavaScript'>('HTML');
  const [renderCancelled, setRenderCancelled] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [timelineHeight, setTimelineHeight] = useState(168);
  const [codeHistory, setCodeHistory] = useState<string[]>([]);
  const [editCurrent, setEditCurrent] = useState(false);
  const [revealCode, setRevealCode] = useState<string | null>(null);
  const [generation, setGeneration] = useState({ estimate: 45, title: '' });
  const [historyCursor, setHistoryCursor] = useState(-1);
  const renderCancelledRef = useRef(false);
  const previousQueueRef = useRef<MotionRenderJob[]>([]);
  const previousProjectsRef = useRef<MotionSavedProject[]>([]);
  const previousTemplatesRef = useRef<MotionTemplate[]>([]);
  const previewRef = useRef<HTMLIFrameElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const codeHighlightRef = useRef<HTMLPreElement>(null);
  const codeLineNumbersRef = useRef<HTMLDivElement>(null);
  const renderPreviewRef = useRef<HTMLIFrameElement>(null);
  const renderFrameReady = useRef<{ resolve: () => void; reject: (error: Error) => void; timeout: number } | null>(null);
  const loadRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const htmlTemplateRef = useRef<HTMLInputElement>(null);
  const referenceRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const playClock = useRef<number | null>(null);
  const lastTick = useRef(0);

  const outputSize = resolveOutputSize(resolution, aspectRatio, customAspectWidth, customAspectHeight);
  const stage = stageSize(outputSize.width, outputSize.height);
  const previewDocument = useMemo(() => html ? addPreviewBridge(inlineAssets(annotateScene(injectMotionKit(html)), assets)) : '', [html, assets]);
  const focusedLayer = useRef<string | null>(null);
  const [keyLayerId, setKeyLayerId] = useState<string | null>(null);
  const focusLayer = useCallback((id: string | null) => {
    focusedLayer.current = id;
    setKeyLayerId(id);
    previewRef.current?.contentWindow?.postMessage({ type: 'mcu-motion-focus', id }, '*');
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Wait until the studio has painted, then load the saved library without competing with the first frames.
    const timer = window.setTimeout(() => void (async () => {
      const storedTemplates = await idbGetCollection<MotionTemplate>('mcustock-motion-templates');
      const storedQueue = await idbGetCollection<MotionRenderJob>('mcustock-motion-render-queue');
      const storedProjects = await idbGetCollection<MotionSavedProject>('mcustock-motion-projects');
      if (cancelled) return;
      const queue = storedQueue.map((job) => job.state === 'rendering'
        ? { ...job, state: 'failed' as const, error: 'Render was interrupted when the workspace closed.' }
        : job);
      previousQueueRef.current = queue;
      previousProjectsRef.current = storedProjects;
      previousTemplatesRef.current = storedTemplates;
      setRenderQueue(queue);
      setSavedProjects(storedProjects);
      setTemplates(storedTemplates);
      setQueueReady(true);
      setProjectLibraryReady(true);
    })(), 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (!projectLibraryReady) return;
    void idbSyncCollection('mcustock-motion-templates', templates, previousTemplatesRef.current).then((stored) => {
      if (stored) previousTemplatesRef.current = templates;
      else setStatus('Template library could not be saved to local storage.');
    });
  }, [projectLibraryReady, templates]);

  useEffect(() => {
    if (!queueReady) return;
    void idbSyncCollection('mcustock-motion-render-queue', renderQueue, previousQueueRef.current).then((stored) => {
      if (!stored) setStatus('Render queue is active, but browser storage could not persist its latest state.');
    });
    previousQueueRef.current = renderQueue;
  }, [queueReady, renderQueue]);

  useEffect(() => {
    if (!projectLibraryReady) return;
    void idbSyncCollection('mcustock-motion-projects', savedProjects, previousProjectsRef.current).then((stored) => {
      if (!stored) setStatus('Project changes could not be saved to browser storage. Export a project JSON backup.');
    });
    previousProjectsRef.current = savedProjects;
  }, [projectLibraryReady, savedProjects]);

  const syncAiSettings = useCallback(() => {
    const active = getActiveProvider() as MotionProvider;
    const nextProvider = AI_PROVIDERS[active] ? active : 'Groq';
    setProvider(nextProvider);
    setModel(getProviderModels()[nextProvider] || AI_DEFAULT_MODELS[nextProvider]);
  }, []);

  useEffect(() => {
    syncAiSettings();
    window.addEventListener('mcustock-ai-settings-changed', syncAiSettings);
    window.addEventListener('storage', syncAiSettings);
    return () => {
      window.removeEventListener('mcustock-ai-settings-changed', syncAiSettings);
      window.removeEventListener('storage', syncAiSettings);
    };
  }, [syncAiSettings]);

  useEffect(() => {
    if (!previewRef.current || !html) return;
    previewRef.current.contentWindow?.postMessage({ type: 'mcu-motion-seek', time: currentTime }, '*');
  }, [currentTime, html]);

  useEffect(() => {
    const element = previewWrapRef.current;
    if (!element) return;
    const updateBounds = () => {
      const ratio = aspectRatio === 'Custom' ? customAspectWidth / customAspectHeight : Number(aspectRatio.split(':')[0]) / Number(aspectRatio.split(':')[1]);
      if (!Number.isFinite(ratio) || ratio <= 0) return;
      const width = Math.floor(Math.min(element.clientWidth, element.clientHeight * ratio));
      const height = Math.floor(width / ratio);
      setPreviewBounds((current) => current.width === width && current.height === height ? current : { width, height });
    };
    const observer = new ResizeObserver(updateBounds);
    observer.observe(element);
    updateBounds();
    return () => observer.disconnect();
  }, [aspectRatio, customAspectWidth, customAspectHeight]);

  useEffect(() => {
    const onPreviewMessage = (event: MessageEvent) => {
      if (event.source === previewRef.current?.contentWindow) {
        if (event.data?.type === 'mcu-motion-preview-error') {
          setPreviewError(String(event.data.error || 'Animation could not be rendered').slice(0, 500));
          setPlaying(false);
          setStatus(`Preview error: ${String(event.data.error || 'Animation could not be rendered').slice(0, 180)}`);
        } else if (event.data?.type === 'mcu-motion-layers') {
          setSceneLayers(Array.isArray(event.data.layers) ? event.data.layers : []);
        } else if (event.data?.type === 'mcu-motion-layers') {
          setSceneLayers(Array.isArray(event.data.layers) ? event.data.layers : []);
        } else if (event.data?.type === 'mcu-motion-preview-zoom') {
          setPreviewZoom((value) => Math.max(0.5, Math.min(2.5, Number((value + (event.data.delta < 0 ? 0.1 : -0.1)).toFixed(2)))));
        }
      }
      if (event.source === renderPreviewRef.current?.contentWindow && event.data?.type === 'mcu-motion-preview-error') {
        setStatus(`Render error: ${String(event.data.error || 'Animation could not be rendered').slice(0, 180)}`);
      }
    };
    window.addEventListener('message', onPreviewMessage);
    return () => window.removeEventListener('message', onPreviewMessage);
  }, []);

  useEffect(() => {
    if (!playing) {
      if (playClock.current !== null) cancelAnimationFrame(playClock.current);
      playClock.current = null;
      return;
    }
    lastTick.current = performance.now();
    const tick = (now: number) => {
      const delta = (now - lastTick.current) / 1000;
      lastTick.current = now;
      setCurrentTime((value) => {
        const next = value + delta * playbackSpeed;
        if (next >= duration) {
          if (loopPreview) return next % duration;
          setPlaying(false);
          return duration;
        }
        return next;
      });
      playClock.current = requestAnimationFrame(tick);
    };
    playClock.current = requestAnimationFrame(tick);
    return () => { if (playClock.current !== null) cancelAnimationFrame(playClock.current); };
  }, [playing, duration, loopPreview, playbackSpeed]);

  const addAssets = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      const incoming = await Promise.all(Array.from(files).filter((file) => file.type.startsWith('image/')).map(async (file) => ({ name: file.name, data: await fileToDataUrl(file) })));
      const taken = assets.map((asset) => asset.name);
      const named = incoming.slice(0, Math.max(0, 10 - assets.length)).map((asset) => {
        const name = safeAssetName(asset.name, taken);
        taken.push(name);
        return { ...asset, name };
      });
      setAssets((current) => [...current, ...named].slice(0, 10));
      setStatus(`${named.length} image asset${named.length === 1 ? '' : 's'} added · generate, or use “Add to scene”`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not add those assets.');
    }
  };

  const addReferenceFrames = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    const available = Math.max(0, 4 - referenceFrames.length);
    if (!available) { setStatus('A maximum of 4 reference frames can be used.'); return; }
    const selected = Array.from(files).slice(0, available);
    try {
      const prepared = await Promise.all(selected.map(prepareReferenceFrame));
      setReferenceFrames((current) => [...current, ...prepared].slice(0, 4));
      setStatus(`${prepared.length} reference frame${prepared.length === 1 ? '' : 's'} ready for the AI.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Reference images could not be prepared.');
    }
  };

  const checkSceneQuality = async (sceneDuration: number): Promise<'ok' | 'blank' | 'static'> => {
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 1600));
      const frames: ImageBitmap[] = [];
      for (const [index, portion] of [0.15, 0.5, 0.85].entries()) frames.push(await addCaptureFrame(Math.min(sceneDuration - 0.001, sceneDuration * portion), 900 + index, 'preview', stage, 96 / stage.width));
      const quality = analyseFrames(frames);
      frames.forEach((frame) => frame.close());
      return quality?.blank ? 'blank' : quality?.static ? 'static' : 'ok';
    } catch { return 'ok'; }
  };

  const generate = async (requestedPrompt = prompt, operation: 'generate' | 'explain' = 'generate', editing = editCurrent, retried = false, baseHtml?: string) => {
    const sourceHtml = baseHtml ?? html;
    const current = (editing || operation === 'explain') && sourceHtml ? sourceHtml : undefined;
    if (!requestedPrompt.trim() && referenceFrames.length === 0) { setStatus('Describe the scene or add a reference frame first.'); return; }
    const timingKey = `${provider}:${model}`;
    const startedAt = Date.now();
    setGeneration({ estimate: readGenerationEstimate(timingKey), title: operation === 'explain' ? 'Reading the scene source…' : current ? 'Applying your changes…' : 'Designing your motion scene…' });
    setBusy('generate');
    const generationSeed = operation === 'generate' ? crypto.getRandomValues(new Uint32Array(1))[0] : randomSeed;
    if (operation === 'generate') setRandomSeed(generationSeed);
    setStockMetadata(null);
    setStatus('Designing your motion scene…');
    try {
      const token = await ensureAccessToken();
      if (!token) throw new Error('Sign in again to use Motion Studio.');
      const brand = brandEnabled ? `Brand kit: primary ${brandPrimary}, secondary ${brandSecondary}${brandFont.trim() ? `, font-family ${brandFont.trim()}` : ''}.` : '';
      const [assetDetails, palette] = await Promise.all([
        Promise.all(assets.map(describeAsset)),
        extractPalette(referenceFrames.map((image) => image.data)).catch(() => []),
      ]);
      // Keep the request under the hosting body limit: drop asset pictures once the budget is used.
      let previewBudget = 3_600_000 - referenceFrames.reduce((sum, image) => sum + image.data.length, 0);
      const assetPayload = assetDetails.map((asset) => {
        if (!('preview' in asset) || !asset.preview || asset.preview.length > previewBudget) return { ...asset, preview: undefined };
        previewBudget -= asset.preview.length;
        return asset;
      });
      const response = await fetch('/api/motion-studio/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ prompt: requestedPrompt.trim(), kind: sceneKind, operation, duration, fps, seed: generationSeed, variationKey: crypto.randomUUID(), recent: readRecentDirections(), resolution, aspectRatio, canvas: outputSize, provider, model, assets: assetPayload, references: referenceFrames.map((image) => image.data), palette, current, brand }),
      });
      const result = await response.json() as { success?: boolean; html?: string; manifest?: MotionProjectManifest; explanation?: string; error?: string; model?: string; direction?: { style?: string; palette?: string } };
      if (!response.ok) {
        const providerIsBusy = response.status === 429 || response.status >= 500 || /high demand|temporarily busy|try again later/i.test(result.error || '');
        throw new Error(providerIsBusy ? 'AI provider is busy right now. Try again in a moment.' : result.error || 'Motion generation failed.');
      }
      if (operation === 'explain') {
        if (!result.explanation) throw new Error(result.error || 'The AI explanation was empty.');
        setAiExplanation(result.explanation);
        setStatus('Source explanation ready');
        return;
      }
      if (!result.html) throw new Error(result.error || 'Motion generation failed.');
      let scene = extractMotionDocument(result.html);
      if (!/<html\b/i.test(scene) || !/<body\b/i.test(scene) || !/<\/html>/i.test(scene)) {
        throw new Error('The AI response did not contain a usable motion scene. Try again or choose another preset.');
      }
      // A new scene must show every upload; place the ones the AI left out.
      const missing = current ? [] : assets.filter((asset) => !sceneUsesAsset(scene, asset.name));
      const spots: AssetPosition[] = ['center', 'bottom', 'top', 'left', 'right', 'bottom-left', 'bottom-right', 'top-left', 'top-right'];
      missing.forEach((asset, index) => { scene = placeAsset(scene, asset.name, { position: spots[index % spots.length], size: 24, motion: 'zoom' }); });
      recordGenerationTime(timingKey, (Date.now() - startedAt) / 1000);
      setHtml(scene);
      setManifest(result.manifest || null);
      setPreviewError('');
      setGeneratedAt(Date.now());
      setCodeHistory((previous) => [...previous.slice(0, Math.max(0, historyCursor + 1)), scene].slice(-30));
      setHistoryCursor((previous) => Math.min(previous + 1, 29));
      setCurrentTime(missing.length ? Math.min(1.5, duration) : 0);
      setPlaying(false);
      setModelLabel(result.model || model);
      setStatus(missing.length ? `Scene ready · the AI left out ${missing.length} image${missing.length === 1 ? '' : 's'}, so the studio added ${missing.length === 1 ? 'it' : 'them'}; adjust below the asset list` : 'Scene ready · review it, refine if needed, then export');
      if (result.direction) rememberDirection(result.direction);
      if (!current) {
        const nextStatus = await checkSceneQuality(duration);
        const brokenWith = previewErrorRef.current;
        if ((brokenWith || nextStatus === 'blank') && !retried) {
          // Repair the scene we just got instead of starting over, so the composition is kept.
          setStatus(brokenWith ? 'The scene threw an error, so the studio is repairing it once (this uses 1 more credit).' : 'The scene came out blank, so the studio is repairing it once (this uses 1 more credit).');
          setBusy(null);
          void generate(brokenWith
            ? `Fix this preview error. Keep the existing composition and change only the code required to recover. Error: ${brokenWith}`
            : 'This scene renders blank. Keep the composition and make sure window.seek(t) draws visible, animated content on the stage from t=0, with an explicit background and no missing elements.', 'generate', true, true, scene);
          return;
        }
        if (nextStatus === 'blank') setStatus('The scene still looks blank. Try a more specific prompt or another model.');
        else if (nextStatus === 'static') setStatus('Scene ready · little movement was detected, so you may want to ask for stronger motion in the prompt');
      }
      setRevealCode(stripMotionKit(scene));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Motion generation failed.');
    } finally {
      setBusy(null);
    }
  };

  const repairPreview = () => {
    if (!previewError || busy !== null) return;
    void generate(`Fix this isolated preview error. Keep the existing composition and only change the code required to recover. Error: ${previewError}`, 'generate', true);
  };

  const addCaptureFrame = (time: number, index: number, source: 'preview' | 'render', frameStage: { width: number; height: number }, scale: number) => new Promise<ImageBitmap>((resolve, reject) => {
    const frameWindow = (source === 'render' ? renderPreviewRef : previewRef).current?.contentWindow;
    if (!frameWindow) { reject(new Error('Preview is not ready yet.')); return; }
    const id = `${Date.now()}-${index}`;
    const timeout = window.setTimeout(() => { window.removeEventListener('message', onMessage); reject(new Error('The scene could not render a frame. Check external assets and retry.')); }, source === 'render' ? 30_000 : 12_000);
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameWindow || event.data?.id !== id) return;
      window.clearTimeout(timeout);
      window.removeEventListener('message', onMessage);
      if (event.data.type === 'mcu-motion-frame-error') reject(new Error(event.data.error || 'Frame rendering failed.'));
      else if (event.data.type === 'mcu-motion-frame' && event.data.image instanceof ImageBitmap) resolve(event.data.image);
    };
    window.addEventListener('message', onMessage);
    frameWindow.postMessage({ type: 'mcu-motion-capture', id, time, width: frameStage.width, height: frameStage.height, scale }, '*');
  });

  const generateStockMetadata = async () => {
    if (!html) { setStatus('Create or choose a motion scene before generating stock metadata.'); return; }
    setBusy('metadata');
    setStatus('Capturing four frames and preparing stock metadata…');
    try {
      const times = [0.1, 0.35, 0.65, 0.9].map((portion) => Math.max(0, Math.min(duration - 0.001, duration * portion)));
      const frames = await Promise.all(times.map((time, index) => addCaptureFrame(time, index, 'preview', stage, 512 / stage.width)));
      const sheet = document.createElement('canvas');
      const cellHeight = Math.round(512 * stage.height / stage.width);
      sheet.width = 1024;
      sheet.height = cellHeight * 2;
      const context = sheet.getContext('2d');
      if (!context) throw new Error('Could not prepare a video frame sheet in this browser.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, sheet.width, sheet.height);
      frames.forEach((image, index) => {
        context.drawImage(image, (index % 2) * 512, Math.floor(index / 2) * cellHeight, 512, cellHeight);
        image.close();
      });
      const imageBlob = await new Promise<Blob>((resolve, reject) => sheet.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Video frames could not be prepared.')), 'image/jpeg', 0.86));
      const form = new FormData();
      form.append('image', imageBlob, `${projectName || 'motion'}-frames.jpg`);
      form.append('contentType', 'video');
      form.append('provider', provider);
      form.append('model', model);
      form.append('platform', stockPlatform);
      form.append('titleLength', '180');
      form.append('descriptionLength', '180');
      form.append('keywordsCount', '40');
      const token = await ensureAccessToken();
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: form,
      });
      const result = await response.json() as { success?: boolean; metadata?: StockMetadata; error?: string };
      if (!response.ok || !result.metadata) throw new Error(result.error || 'Stock metadata generation failed.');
      setStockMetadata({
        title: result.metadata.title || '',
        description: result.metadata.description || '',
        keywords: Array.isArray(result.metadata.keywords) ? result.metadata.keywords : [],
        category: result.metadata.category || 'General',
      });
      setStatus('Stock metadata is ready. Review it against the selected agency rules before submission.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Stock metadata generation failed.');
    } finally {
      setBusy(null);
    }
  };

  const createVariation = () => {
    const base = prompt.trim() || promptTemplates.find((item) => item.name === selectedTemplate)?.prompt || 'Create an original commercial abstract animation.';
    const variation = crypto.getRandomValues(new Uint32Array(1))[0];
    setPrompt(`${base}\n\nCreate a distinct alternative for this request (variation ${variation}). Keep the core intent, but invent a new composition, visual metaphor, geometry, palette relationship, movement path, timing rhythm, and layer arrangement. Avoid reusing the current scene's layout or visual motif. Make the result polished and commercially usable.`);
    setRandomSeed(variation);
    setStatus('A fresh variation brief is ready. Generate it to create a different scene.');
  };

  const importHtmlTemplate = async (file?: File) => {
    if (!file) return;
    try {
      const source = extractMotionDocument(await file.text());
      if (!/<html\b/i.test(source) || !/<\/html>/i.test(source)) throw new Error('Choose a complete HTML animation file.');
      setHtml(source);
      setProjectName(file.name.replace(/\.html?$/i, '').slice(0, 60) || 'Imported motion');
      setPrompt(''); setManifest(null); setGeneratedAt(Date.now()); setCurrentTime(0); setPlaying(false);
      setCodeHistory([source]); setHistoryCursor(0); setMode('prompt');
      setStatus('HTML animation imported and ready to preview.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not import the HTML animation.'); }
  };

  const saveAnimationTemplate = () => {
    if (!html) { setStatus('Generate or import an animation before saving a template.'); return; }
    const name = window.prompt('Name this animation template', projectName.trim() || 'My animation');
    if (!name?.trim()) return;
    const template: MotionTemplate = { id: crypto.randomUUID(), name: name.trim().slice(0, 60), html, prompt, updatedAt: Date.now() };
    setTemplates((current) => [template, ...current.filter((item) => item.name.toLowerCase() !== template.name.toLowerCase())].slice(0, 100));
    setStatus(`Template “${template.name}” saved.`);
  };

  const chooseRandomTemplate = () => {
    const pool = templates.length ? templates : promptTemplates.map((item) => ({ id: item.name, name: item.name, html: '', prompt: item.prompt, updatedAt: 0 }));
    const candidates = pool.filter((item) => templateFilter === 'All' || item.html.toLowerCase().includes(templateFilter.toLowerCase()));
    if (!candidates.length) { setStatus('No templates match this filter yet.'); return; }
    const item = candidates[crypto.getRandomValues(new Uint32Array(1))[0] % candidates.length];
    if (item.html) { setHtml(item.html); setProjectName(item.name); }
    setPrompt(item.prompt); setSelectedTemplate(item.name); setMode('prompt'); setStatus(`Loaded a random ${item.html ? 'saved template' : 'starter brief'}: ${item.name}`);
  };

  const downloadStockCsv = () => {
    if (!stockMetadata) return;
    const rows = [
      ['filename', 'platform', 'title', 'description', 'keywords', 'category'],
      [`${projectName}.${format}`, stockPlatform, stockMetadata.title, stockMetadata.description, stockMetadata.keywords.join(', '), stockMetadata.category],
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
      downloadMotionFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${projectName.trim().replace(/[^a-z0-9-_]+/gi, '-') || 'motion'}-metadata.csv`, 'text/csv');
  };

  const createRenderJob = (sizeOverride?: string): MotionRenderJob => ({
    id: crypto.randomUUID(), name: sizeOverride ? `${projectName}-${sizeOverride.replace(':', 'x')}` : projectName, html, assets: [...assets], duration, fps, resolution, format,
    aspectRatio: sizeOverride || aspectRatio, customAspectWidth, customAspectHeight, backgroundVideo, music, crf, encoderPreset, posterFrameTime, state: 'queued', prompt, provider, model, seed: randomSeed, generatedAt: generatedAt || Date.now(), referenceAssets: referenceFrames.map((reference) => reference.name), progress: 0,
  });

  const addRenderToQueue = () => {
    if (!html) { setStatus('Choose a scene before adding a render to the queue.'); return; }
    const pending = renderQueue.filter((job) => job.state === 'queued' || job.state === 'rendering').length;
    if (pending >= 5) { setStatus('The render queue can hold up to 5 pending jobs.'); return; }
    setRenderQueue((current) => [...current, createRenderJob()]);
    setStatus('Render added to the sequential queue.');
  };

  const addAllSizesToQueue = () => {
    if (!html) { setStatus('Choose a scene before adding renders to the queue.'); return; }
    const pending = renderQueue.filter((job) => job.state === 'queued' || job.state === 'rendering').length;
    if (pending + 3 > 5) { setStatus('Batch export needs room for 3 jobs; the queue holds up to 5 pending renders.'); return; }
    setRenderQueue((current) => [...current, ...['16:9', '9:16', '1:1'].map((size) => createRenderJob(size))]);
    setStatus('Added 16:9, 9:16 and 1:1 renders to the queue. Press Run queue to render them one by one.');
  };

  const retryRenderJob = (id: string) => setRenderQueue((current) => current.map((job) => job.id === id ? { ...job, state: 'queued', progress: 0, error: undefined, output: undefined, outputName: undefined, quality: undefined, originality: undefined, analysisWarning: undefined } : job));
  const cancelQueuedRenderJob = (id: string) => setRenderQueue((current) => current.map((job) => job.id === id && job.state === 'queued' ? { ...job, state: 'cancelled', error: 'Cancelled before rendering.' } : job));
  const removeRenderJob = (id: string) => {
    const job = renderQueue.find((item) => item.id === id);
    if (!job || !window.confirm(`Remove “${job.name}” and its locally stored output?`)) return;
    setRenderQueue((current) => current.filter((item) => item.id !== id));
  };

  const uploadRenderOutput = async (job: MotionRenderJob) => {
    if (!job.output || !job.outputName || uploadingJobId) return;
    if (!(await payForMotion(job.html))) return;
    setUploadingJobId(job.id); setStatus(`Uploading ${job.outputName} to configured cloud storage…`);
    const result = await uploadFileToS3(job.output, job.outputName, { folder: 'exports', onProgress: (percent) => setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, uploadProgress: percent } : item)) });
    setUploadingJobId(null);
    if (!result.success) { setStatus(result.error || 'Cloud upload failed. The local output remains available.'); return; }
    setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, cloudFileKey: result.fileKey, cloudUrl: result.publicUrl, uploadProgress: 100 } : item));
    setStatus('Cloud upload complete');
  };

  const renderVideo = async (queuedJob?: MotionRenderJob): Promise<boolean> => {
    const job = queuedJob || createRenderJob();
    const requested = resolveOutputSize(job.resolution, job.aspectRatio || '16:9', job.customAspectWidth || 1280, job.customAspectHeight || 720);
    // H.264 needs even dimensions.
    const jobResolution = { width: requested.width - (requested.width % 2), height: requested.height - (requested.height % 2) };
    const jobStage = stageSize(jobResolution.width, jobResolution.height);
    if (!job.html) { setStatus('Generate a scene or choose a preset before exporting.'); return false; }
    if (typeof VideoEncoder === 'undefined') {
      setStatus('This browser cannot encode video. Try the current desktop app or Chrome.'); return false;
    }
    setPlaying(false);
    renderCancelledRef.current = false;
    setRenderCancelled(false);
    if (!queuedJob) {
      job.state = 'rendering';
      setRenderQueue((current) => [...current.slice(-29), job]);
    }
    setBusy('render');
    setProgress(0);
    setStatus(`Rendering ${jobResolution.width}×${jobResolution.height} frames for ${job.name}… keep this window open`);
    const frameDocument = addPreviewBridge(inlineAssets(injectMotionKit(job.html), job.assets));
    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          renderFrameReady.current = null;
          reject(new Error('The render preview did not load. Try reopening the scene.'));
        }, 15_000);
        renderFrameReady.current = {
          resolve: () => { window.clearTimeout(timeout); renderFrameReady.current = null; resolve(); },
          reject: (error) => { window.clearTimeout(timeout); renderFrameReady.current = null; reject(error); },
          timeout,
        };
        setRenderFrameSource({ key: job.id, html: frameDocument, width: jobStage.width, height: jobStage.height });
      });
    } catch (error) {
      setRenderFrameSource(null);
      setBusy(null);
      setStatus(error instanceof Error ? error.message : 'The render preview could not be prepared.');
      return false;
    }
    try {
      const frames = Math.max(1, Math.round(job.duration * job.fps));
      const waitUntilVisible = async () => {
        if (document.visibilityState === 'visible') return;
        // Browsers stop drawing in hidden tabs, so wait here instead of failing; the export carries on when the tab is shown again.
        setStatus('Export paused. Open this tab again to continue.');
        await new Promise<void>((resolve) => {
          const check = () => { if (document.visibilityState === 'visible' || renderCancelledRef.current) { document.removeEventListener('visibilitychange', check); resolve(); } };
          document.addEventListener('visibilitychange', check);
        });
        if (!renderCancelledRef.current) setStatus(`Rendering ${jobResolution.width}×${jobResolution.height} frames for ${job.name}…`);
      };
      const captureFrame = async (time: number, index: number) => {
        // A frame can time out if the tab was hidden or the machine was busy, so try again a couple of times before giving up.
        for (let attempt = 0; ; attempt += 1) {
          if (renderCancelledRef.current) throw new Error('Render cancelled.');
          await waitUntilVisible();
          if (renderCancelledRef.current) throw new Error('Render cancelled.');
          try {
            return await addCaptureFrame(time, index, 'render', jobStage, jobStage.scale);
          } catch (error) {
            const timedOut = error instanceof Error && error.message.startsWith('The scene could not render a frame');
            if (!timedOut || attempt >= 2) throw error;
            await new Promise((resolve) => window.setTimeout(resolve, 500));
          }
        }
      };
      const { exportMotionVideo } = await import('./videoExport');
      const encoded = await exportMotionVideo({
        ...jobResolution, fps: job.fps, duration: job.duration, format: job.format, crf: job.crf ?? 18,
        backgroundVideo: job.backgroundVideo || null, music: job.music || null, captureFrame,
        onProgress: (fraction) => {
          const percent = Math.round(fraction * 90);
          setProgress(percent);
          if (percent % 5 === 0) setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, progress: percent } : item));
        },
      });
      let output = encoded.blob;
      let posterBlob: Blob | undefined;
      const posterTime = Math.max(0, Math.min(job.duration - 1 / job.fps, job.posterFrameTime ?? 0));
      try {
        posterBlob = await bitmapToPng(await addCaptureFrame(posterTime, frames + 1, 'render', jobStage, jobStage.scale), jobResolution);
      } catch (posterError) {
        setStatus(`Video ready; poster extraction failed: ${posterError instanceof Error ? posterError.message : 'unknown error'}`);
      }
      if (encoded.usedFallback && (job.format === 'mp4' || job.format === 'mov')) {
        setStatus(`Encoding ${job.format.toUpperCase()} (H.264)… keep this window open`);
        const { convertVideoToMov, convertVideoToMp4 } = await import('@/components/SvgMotionStudio/exportEngine');
        const convert = job.format === 'mov' ? convertVideoToMov : convertVideoToMp4;
        output = await convert(output, job.fps, (percent) => setProgress(90 + Math.round(percent * 0.1)), frames, { crf: job.crf, preset: job.encoderPreset, posterFrame: posterBlob });
      }
      const cleanName = job.name.trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'motion';
      const outputName = `${cleanName}.${job.format}`;
      // Without credits the render stays in the queue, where Download asks again.
      if (await payForMotion(job.html)) {
        downloadMotionFile(output, outputName, output.type);
        if (posterBlob) downloadMotionFile(posterBlob, `${cleanName}-poster.png`, 'image/png');
      }
      setProgress(100);
      let quality: MotionQualityReport | undefined;
      let qualityError = '';
      try {
        quality = await inspectRenderedVideo(output, job.duration, job.fps, jobResolution.width, jobResolution.height, Boolean(job.music));
        const distance = (left: string, right: string) => Array.from(left).reduce((sum, bit, index) => sum + (bit === right[index] ? 0 : 1), 0);
        let bestMatch: MotionQualityReport['potentialMatch'];
        for (const previous of (previousQueueRef.current.length ? previousQueueRef.current : renderQueue)) {
          if (previous.id === job.id || !previous.quality?.perceptualHashes.length) continue;
          const count = Math.min(quality.perceptualHashes.length, previous.quality.perceptualHashes.length);
          if (!count) continue;
          const similarity = Math.round(quality.perceptualHashes.slice(0, count).reduce((sum, hash, index) => sum + (1 - distance(hash, previous.quality!.perceptualHashes[index]) / 64), 0) / count * 100);
          if (similarity >= 88 && (!bestMatch || similarity > bestMatch.similarity)) bestMatch = { name: previous.name, similarity };
        }
        quality.potentialMatch = bestMatch;
      } catch (error) {
        qualityError = error instanceof Error ? error.message : 'Output analysis was unavailable.';
      }
      const outputHash = await hashBlobSha256(output).catch(() => 'SHA-256 unavailable');
      const originality: NonNullable<MotionRenderJob['originality']> = {
        prompt: job.prompt || '', source: job.html, provider: job.provider || '', model: job.model || '',
        generatedAt: job.generatedAt || Date.now(), seed: job.seed ?? 0, outputHash,
        exportSettings: { width: jobResolution.width, height: jobResolution.height, fps: job.fps, duration: job.duration, format: job.format },
        referenceAssets: job.referenceAssets || [],
      };
      setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, state: queuedJob ? item.state : 'done', output, outputName, quality, originality, progress: 100, completedAt: Date.now(), analysisWarning: qualityError || undefined } : item));
      setStatus(`${job.format.toUpperCase()} ready · ${quality ? `${quality.width}×${quality.height} · ${quality.measuredDuration.toFixed(2)}s · SHA-256 saved` : `quality check unavailable: ${qualityError}`}`);
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Video export failed.';
      setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, state: renderCancelledRef.current ? 'cancelled' : queuedJob ? item.state : 'failed', error: errorMessage } : item));
      setStatus(errorMessage);
      return false;
    } finally {
      setRenderFrameSource(null);
      setBusy(null);
      setRenderCancelled(false);
    }
  };

  const runRenderQueue = async () => {
    const jobs = renderQueue.filter((job) => job.state === 'queued');
    if (jobs.length === 0) { setStatus('Add a render to the queue first.'); return; }
    setQueueRunning(true);
    let completed = 0;
    let failed = 0;
    try {
      for (const job of jobs) {
        setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, state: 'rendering' } : item));
        const success = await renderVideo(job);
        if (renderCancelledRef.current) {
          setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, state: 'cancelled', error: 'Cancelled by user.' } : item));
          break;
        }
        if (success) completed += 1; else failed += 1;
        setRenderQueue((current) => current.map((item) => item.id === job.id ? { ...item, state: success ? 'done' : 'failed' } : item));
      }
      setStatus(`Render queue finished · ${completed} ready${failed ? ` · ${failed} failed` : ''}`);
    } finally {
      setQueueRunning(false);
    }
  };

  const buildProjectSnapshot = async (): Promise<StudioProject> => ({
    version: 1, prompt, html, manifest: manifest ? { ...manifest, source: { html }, duration, fps, canvas: outputSize, aspectRatio, motionParameters: { seed: randomSeed }, rendering: { ...manifest.rendering, outputResolution: resolution } } : undefined, seed: randomSeed, generatedAt: generatedAt || undefined, duration, fps, resolution, format, crf, encoderPreset, posterFrameTime, assets, references: referenceFrames,
    stockMetadata: stockMetadata || undefined, history: codeHistory,
    backgroundVideo: backgroundVideo ? { name: backgroundVideo.name, data: await fileToDataUrl(backgroundVideo) } : undefined,
    music: music ? { name: music.name, data: await fileToDataUrl(music) } : undefined,
    brand: { enabled: brandEnabled, primary: brandPrimary, secondary: brandSecondary, font: brandFont },
  });

  const saveProject = async () => {
    setStatus('Saving project to this browser…');
    try {
      const id = currentProjectId || crypto.randomUUID();
      const record: MotionSavedProject = { id, name: projectName.trim() || 'Untitled motion', updatedAt: Date.now(), project: await buildProjectSnapshot() };
      const next = [...savedProjects.filter((item) => item.id !== id), record].sort((left, right) => right.updatedAt - left.updatedAt);
      if (!await idbSyncCollection('mcustock-motion-projects', next, savedProjects)) throw new Error('Browser storage is unavailable or full. Export a project JSON backup instead.');
      setSavedProjects(next); setCurrentProjectId(id); setStatus('Project saved in this browser');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Project could not be saved.');
    }
  };

  const exportProject = async () => {
    try {
      const project = await buildProjectSnapshot();
      downloadJson(project, `${projectName.trim().replace(/[^a-z0-9-_]+/gi, '-') || 'motion-project'}.json`);
      setStatus('Project JSON backup downloaded');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Project JSON export failed.');
    }
  };

  const openSavedProject = async (id: string) => {
    const record = savedProjects.find((item) => item.id === id);
    if (!record) return;
    const file = new File([JSON.stringify(record.project)], `${record.name}.json`, { type: 'application/json' });
    await loadProject(file);
    setCurrentProjectId(record.id);
    setProjectName(record.name);
    setStatus(`Opened ${record.name}`);
  };

  const deleteSavedProject = async () => {
    const record = savedProjects.find((item) => item.id === currentProjectId);
    if (!record || !window.confirm(`Delete saved project “${record.name}”?`)) return;
    const next = savedProjects.filter((item) => item.id !== record.id);
    setSavedProjects(next);
    setCurrentProjectId(null);
    setStatus('Saved project deleted');
  };

  const loadProject = async (file: File) => {
    try {
      const project = JSON.parse(await file.text()) as Partial<StudioProject>;
      if (project.version !== 1) throw new Error('This project file version is not supported.');
      setPrompt(project.prompt || ''); setHtml(project.html || ''); setManifest(project.manifest || null); setRandomSeed(Number.isInteger(project.seed) ? Number(project.seed) : crypto.getRandomValues(new Uint32Array(1))[0]); setGeneratedAt(Number(project.generatedAt) || null);
      setManifest(project.manifest || null);
      const versions = Array.isArray(project.history) ? project.history.filter((version) => typeof version === 'string').slice(-30) : [];
      const restoredVersions = project.html && versions.at(-1) !== project.html ? [...versions, project.html].slice(-30) : versions;
      setCodeHistory(restoredVersions); setHistoryCursor(restoredVersions.length - 1); setDuration(Math.max(1, Math.min(60, Number(project.duration) || 5)));
      setFps([24, 25, 30, 50, 60].includes(Number(project.fps)) ? Number(project.fps) : 30);
      setResolution(resolutions.some((option) => option.id === project.resolution) ? project.resolution || '1080p' : '1080p');
      setFormat(project.format === 'webm' || project.format === 'mov' ? project.format : 'mp4');
      setCrf(Math.max(14, Math.min(30, Number(project.crf) || 18)));
      setEncoderPreset(['ultrafast', 'faster', 'medium', 'slow', 'slower'].includes(project.encoderPreset || '') ? project.encoderPreset! : 'medium');
      setPosterFrameTime(Math.max(0, Math.min(Number(project.duration) || 5, Number(project.posterFrameTime) || 0)));
      setAssets(Array.isArray(project.assets) ? project.assets.filter((asset) => asset?.name && asset?.data).slice(0, 10) : []);
      setReferenceFrames(Array.isArray(project.references) ? project.references.filter((frame) => frame?.name && /^data:image\/jpeg;base64,/.test(frame.data || '')).slice(0, 4) : []);
      setStockMetadata(project.stockMetadata && typeof project.stockMetadata.title === 'string' ? project.stockMetadata : null);
      setBackgroundVideo(project.backgroundVideo?.data
        ? new File([await (await fetch(project.backgroundVideo.data)).blob()], project.backgroundVideo.name || 'background-video')
        : null);
      setMusic(project.music?.data
        ? new File([await (await fetch(project.music.data)).blob()], project.music.name || 'motion-audio')
        : null);
      setBrandEnabled(Boolean(project.brand?.enabled)); setBrandPrimary(project.brand?.primary || '#16c784'); setBrandSecondary(project.brand?.secondary || '#4f8cff'); setBrandFont(project.brand?.font || '');
      setProjectName(file.name.replace(/\.json$/i, '') || 'Imported motion'); setCurrentProjectId(null); setCurrentTime(0); setStatus('Project loaded');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Project file could not be opened.');
    }
  };

  const exportHtml = async () => {
    if (!html) { setStatus('Create a scene before exporting HTML.'); return; }
    if (!(await payForMotion(html))) return;
    const cleanName = projectName.trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'motion';
    downloadMotionFile(new Blob([inlineAssets(html, assets)], { type: 'text/html;charset=utf-8' }), `${cleanName}.html`, 'text/html');
    setStatus('Standalone HTML scene downloaded');
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (editing) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveProject();
      } else if (modifier && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        const next = historyCursor + (event.shiftKey ? 1 : -1);
        if (next >= 0 && next < codeHistory.length) { setHistoryCursor(next); setHtml(codeHistory[next]); }
      } else if (event.code === 'Space' && html) {
        event.preventDefault();
        setPlaying((value) => !value);
      } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && html) {
        event.preventDefault();
        setPlaying(false);
        setCurrentTime((value) => Math.max(0, Math.min(duration, value + (event.key === 'ArrowRight' ? 1 : -1) / fps)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [duration, fps, html, historyCursor, codeHistory, currentProjectId, projectName, prompt, assets, referenceFrames, stockMetadata, brandEnabled, brandPrimary, brandSecondary, brandFont, backgroundVideo, music, resolution, format, manifest, randomSeed, savedProjects, projectLibraryReady]);

  const changeCode = (value: string) => {
    setHtml((current) => writeCodeTab(current, codeTab, value));
    setStatus('Source edited · preview updated');
  };

  const applySceneLayerAction = (layer: SceneLayer, action: 'toggle' | 'remove') => {
    const nextHtml = updateSceneLayer(html, layer.id, action, layer.visible);
    if (nextHtml === html) return;
    const previousVersions = codeHistory.slice(0, historyCursor + 1);
    const versions = [...previousVersions, ...(previousVersions.at(-1) === html ? [] : [html]), nextHtml].slice(-30);
    setCodeHistory(versions);
    setHistoryCursor(versions.length - 1);
    setHtml(nextHtml);
    setStatus(action === 'remove' ? `Removed ${layer.kind} layer` : `${layer.visible ? 'Hid' : 'Showed'} ${layer.kind} layer`);
  };

  // Entrance animations start invisible, so move the playhead past them after a change.
  const showSettledFrame = () => { if (!playing) setCurrentTime((time) => Math.max(time, Math.min(1.5, duration))); };

  const commitScene = (nextHtml: string) => {
    if (nextHtml === html) return;
    const previousVersions = codeHistory.slice(0, historyCursor + 1);
    const versions = [...previousVersions, ...(!html || previousVersions.at(-1) === html ? [] : [html]), nextHtml].slice(-30);
    setCodeHistory(versions);
    setHistoryCursor(versions.length - 1);
    setHtml(nextHtml);
    showSettledFrame();
  };

  const applySpeed = (nextHtml: string, nextDuration: number) => {
    commitScene(nextHtml);
    setDuration(nextDuration);
    setCurrentTime((time) => Math.min(time, nextDuration));
  };

  const applyAssetPlacement = (name: string, placement: AssetPlacement | null) => commitScene(placeAsset(html, name, placement));

  const removeAsset = (name: string) => {
    applyAssetPlacement(name, null);
    setAssets((current) => current.filter((asset) => asset.name !== name));
  };

  const saveCodeVersion = () => {
    if (!html || codeHistory[historyCursor] === html) return;
    const versions = [...codeHistory.slice(0, historyCursor + 1), html].slice(-30);
    setCodeHistory(versions);
    setHistoryCursor(versions.length - 1);
  };

  const restoreHistory = (direction: -1 | 1) => {
    const next = historyCursor + direction;
    if (next < 0 || next >= codeHistory.length) return;
    setHistoryCursor(next);
    const ratio = readSpeed(html) / readSpeed(codeHistory[next]);
    if (ratio !== 1) setDuration((value) => Math.max(1, Math.min(60, Math.round(value * ratio * 100) / 100)));
    setHtml(codeHistory[next]);
    setStatus(direction < 0 ? 'Previous source restored' : 'Source change restored');
  };

  const startNewProject = () => {
    if ((html || prompt || assets.length) && !window.confirm('Start a new project? Save your current project first if you want to keep it.')) return;
    setProjectName('Untitled motion'); setCurrentProjectId(null); setPrompt(''); setHtml(''); setManifest(null); setGeneratedAt(null); setAssets([]); setReferenceFrames([]); setStockMetadata(null);
    setBackgroundVideo(null); setMusic(null); setBrandEnabled(false); setDuration(5); setFps(30); setResolution('1080p'); setFormat('mp4'); setPosterFrameTime(0); setCrf(18); setEncoderPreset('medium');
    setCurrentTime(0); setPlaying(false); setCodeHistory([]); setHistoryCursor(-1); setStatus('New project');
  };

  return (
    <div className="motion-studio-shell flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--main-bg)] text-foreground">
      <input ref={uploadRef} className="hidden" type="file" accept="image/*" multiple onChange={(event) => { void addAssets(event.currentTarget.files); event.currentTarget.value = ''; }} />
      <input ref={referenceRef} className="hidden" type="file" accept="image/*" multiple onChange={(event) => { void addReferenceFrames(event.currentTarget.files); event.currentTarget.value = ''; }} />
      <input ref={loadRef} className="hidden" type="file" accept=".json,application/json" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void loadProject(file); event.currentTarget.value = ''; }} />
      <input ref={htmlTemplateRef} className="hidden" type="file" accept=".html,.htm,text/html" onChange={(event) => { void importHtmlTemplate(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
      <input ref={videoInputRef} className="hidden" type="file" accept="video/*" onChange={(event) => { setBackgroundVideo(event.currentTarget.files?.[0] || null); event.currentTarget.value = ''; }} />
      <input ref={audioInputRef} className="hidden" type="file" accept="audio/*" onChange={(event) => { setMusic(event.currentTarget.files?.[0] || null); event.currentTarget.value = ''; }} />
      {/* Kept inside the viewport: browsers stop animation frames in off-screen sandboxed iframes, which stalls capture. */}
      {renderFrameSource && <iframe
        key={renderFrameSource.key}
        ref={renderPreviewRef}
        title="Motion render source"
        aria-hidden="true"
        sandbox="allow-scripts"
        srcDoc={renderFrameSource.html}
        onLoad={() => renderFrameReady.current?.resolve()}
        style={{ width: renderFrameSource.width, height: renderFrameSource.height }}
        className="pointer-events-none fixed left-0 top-0 -z-10 border-0 opacity-0"
      />}

      <header className="motion-studio-topbar flex min-h-14 shrink-0 items-center gap-2 border-b border-[var(--card-border)] bg-[var(--card-bg)] px-3 sm:px-4">
        <div className="min-w-0">
          <div className="text-xs font-semibold tracking-wide text-[var(--text-secondary)]">Motion Studio</div>
          <input aria-label="Project name" className="motion-project-title" value={projectName} onChange={(event) => setProjectName(event.target.value)} maxLength={60} />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1">
          <button type="button" aria-pressed={showLayers} onClick={() => { setShowLayers((value) => !value); previewRef.current?.contentWindow?.postMessage({ type: 'mcu-motion-inspect' }, '*'); }} title="Show or hide scene layers" className="motion-studio-icon-button"><Layers3 className="h-4 w-4" /><span className="hidden md:inline">Layers</span></button>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={() => restoreHistory(-1)} disabled={historyCursor <= 0} title="Undo" className="motion-studio-icon-button disabled:opacity-40"><span>Undo</span></button>
          <button type="button" onClick={() => restoreHistory(1)} disabled={historyCursor >= codeHistory.length - 1} title="Redo" className="motion-studio-icon-button disabled:opacity-40"><span>Redo</span></button>
          <button type="button" onClick={() => setInspectorCollapsed((value) => !value)} title={inspectorCollapsed ? 'Show settings panel' : 'Hide settings panel'} className="motion-studio-icon-button"><Settings2 className="h-4 w-4" /></button>
          <button type="button" onClick={saveProject} title="Save project (Ctrl+S)" className="motion-studio-icon-button"><Save className="h-4 w-4" /><span className="hidden lg:inline">Save</span></button>
          <div className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setMoreOpen(false); }}>
            <button type="button" aria-expanded={moreOpen} aria-haspopup="menu" onClick={() => setMoreOpen((value) => !value)} className="motion-studio-icon-button"><span>More</span></button>
            {moreOpen && <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-48 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-xl">
              {([
                ['New project', () => startNewProject(), false],
                ['Open project file', () => loadRef.current?.click(), false],
                ['Duplicate', () => { setCurrentProjectId(null); setProjectName(`${projectName.trim() || 'Untitled motion'} copy`); setStatus('Duplicate ready · save to add it to your project library'); }, !html],
                ['Save as template', () => saveAnimationTemplate(), !html],
                ['Random template', () => chooseRandomTemplate(), false],
                ['Import HTML', () => htmlTemplateRef.current?.click(), false],
                ['Download project (JSON)', () => void exportProject(), false],
                ['Download HTML', () => exportHtml(), !html],
                [showCodeEditor ? 'Hide source code' : 'Edit source code', () => setShowCodeEditor((value) => !value), false],
                ['Render queue', () => document.getElementById('motion-render-queue')?.scrollIntoView({ block: 'nearest' }), false],
              ] as Array<[string, () => void, boolean]>).map(([name, action, off]) => <button key={name} type="button" role="menuitem" disabled={off} onMouseDown={(event) => event.preventDefault()} onClick={() => { setMoreOpen(false); action(); }} className="block w-full rounded-md px-2.5 py-1.5 text-left text-[11px] hover:bg-[var(--input-bg)] disabled:opacity-40">{name}</button>)}
            </div>}
          </div>
          {busy === 'render' && <button type="button" onClick={() => { renderCancelledRef.current = true; setRenderCancelled(true); setStatus('Cancelling render…'); }} className="motion-studio-icon-button">{renderCancelled ? 'Stopping…' : 'Cancel'}</button>}
          <button type="button" onClick={() => void renderVideo()} disabled={!html || busy !== null || queueRunning} className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-[var(--brand-ink,#071b17)] shadow-sm transition hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45">
            {busy === 'render' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}{busy === 'render' ? `${progress}%` : 'Render video'}
          </button>
        </div>
      </header>

      {busy === 'render' && <div className="h-0.5 shrink-0 bg-[var(--input-bg)]"><div className="h-full bg-primary transition-[width]" style={{ width: `${progress}%` }} /></div>}

      <div className={`motion-studio-grid min-h-0 flex-1 overflow-hidden p-1.5 ${inspectorCollapsed ? 'inspector-is-collapsed' : ''}`}>
        <aside className="motion-studio-panel min-h-0 overflow-y-auto rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-2.5" style={{ display: inspectorCollapsed ? 'none' : undefined }}>
          <div className="mb-2 flex items-center justify-between"><div className="text-xs font-semibold">Motion setup</div><WandSparkles className="h-4 w-4 text-primary" /></div>
          <label className="motion-label" htmlFor="motion-project-name">Project name</label>
          <input id="motion-project-name" className="motion-input" value={projectName} onChange={(event) => setProjectName(event.target.value)} maxLength={60} />
          <div className="mt-2 flex gap-1.5">
            <label className="sr-only" htmlFor="motion-saved-projects">Saved projects</label>
            <select id="motion-saved-projects" value={currentProjectId || ''} onChange={(event) => { if (event.target.value) void openSavedProject(event.target.value); }} className="motion-input min-w-0 flex-1 py-1.5" disabled={!projectLibraryReady}>
              <option value="">Open saved project · {savedProjects.length}</option>
              {savedProjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            {currentProjectId && <button type="button" onClick={() => void deleteSavedProject()} title="Delete saved project" className="motion-studio-icon-button">Delete</button>}
          </div>

          {showLayers && <section id="motion-scene-layers" className="mt-3 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5" aria-label="Scene layers">
            <div className="flex items-center justify-between gap-2"><div><div className="text-[10px] font-semibold">Scene layers</div></div><button type="button" disabled={!html} onClick={() => previewRef.current?.contentWindow?.postMessage({ type: 'mcu-motion-inspect' }, '*')} className="rounded-md border border-[var(--card-border)] px-2 py-1 text-[9px] text-[var(--text-secondary)] disabled:opacity-40">Refresh</button></div>
            {!html ? <p className="mt-2 text-[9px] text-[var(--text-secondary)]">Generate a scene first to inspect its layers.</p> : sceneLayers.length === 0 ? <p className="mt-2 text-[9px] text-[var(--text-secondary)]">No editable text or image layers were detected in this scene.</p> : <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">{sceneLayers.map((layer) => <div key={layer.id} className="flex min-w-0 items-center gap-1.5 rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1.5"><span className="w-8 shrink-0 text-[8px] uppercase text-[var(--text-secondary)]">{layer.kind}</span><span className="min-w-0 flex-1 truncate text-[9px]" title={layer.label}>{layer.label}</span><button type="button" aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.label}`} title={layer.visible ? 'Hide layer' : 'Show layer'} onClick={() => applySceneLayerAction(layer, 'toggle')} className="grid h-6 w-6 shrink-0 place-items-center rounded hover:bg-primary/10">{layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-primary" />}</button><button type="button" aria-label={`Remove ${layer.label}`} title="Remove layer" onClick={() => applySceneLayerAction(layer, 'remove')} className="grid h-6 w-6 shrink-0 place-items-center rounded text-red-500 hover:bg-red-500/10"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div>}
          </section>}

          <div role="tablist" aria-label="Start from" className="mt-3 grid grid-cols-2 gap-1 rounded-lg border border-[var(--card-border)] p-0.5">
            {([['prompt', 'Prompt'], ['templates', 'Templates']] as const).map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)} className={`rounded-md py-1.5 text-[11px] font-medium ${mode === id ? 'bg-primary text-[var(--brand-ink,#071b17)]' : 'text-[var(--text-secondary)]'}`}>{name}</button>)}
          </div>
          {mode === 'prompt' ? <>
            <label className="motion-label mt-3" htmlFor="motion-kind">Type</label>
            <select id="motion-kind" className="motion-input" value={sceneKind} onChange={(event) => setSceneKind(event.target.value as 'scene' | 'abstract')}>
              <option value="scene">Designed scene (text, logo, images)</option>
              <option value="abstract">Abstract background (loop)</option>
            </select>
            <label className="motion-label mt-3" htmlFor="motion-prompt">Describe it</label>
            <textarea id="motion-prompt" className="motion-input min-h-28 resize-y leading-relaxed" maxLength={4000} value={prompt} onChange={(event) => { setPrompt(event.target.value); setSelectedTemplate(''); }} placeholder="Type a keyword or title, e.g. “Eid sale”, or describe the motion…" />
            <div className="mt-1 text-right text-[9px] text-[var(--text-secondary)]">{prompt.length}/4000</div>
            {html && <label className="flex items-center gap-2 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={editCurrent} onChange={(event) => setEditCurrent(event.target.checked)} />Edit the current scene (off: design a new one)</label>}
          </> : <>
            <div className="mt-3 text-[10px] font-semibold">Ready-made scenes</div>
            <div className="mt-2 grid grid-cols-2 gap-1">{BUILT_IN_TEMPLATES.map((item) => <button key={item.id} type="button" disabled={busy !== null} onClick={() => { setHtml(item.html); setDuration(item.duration); setProjectName(item.name); setEditCurrent(true); setCurrentTime(0); setPlaying(false); setCodeHistory((previous) => [...previous.slice(0, Math.max(0, historyCursor + 1)), item.html].slice(-30)); setHistoryCursor((previous) => Math.min(previous + 1, 29)); setMode('prompt'); setStatus(`“${item.name}” loaded. Change its text and colours in Customize, or describe changes in the prompt.`); }} className="rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] p-1.5 text-left text-[10px] font-medium disabled:opacity-45">{item.name}<span className="block text-[8px] font-normal text-[var(--text-secondary)]">{item.note}</span></button>)}</div>
            <div className="mt-3 flex items-center justify-between gap-2"><span className="text-[10px] font-semibold">Animation templates</span><span className="text-[9px] text-[var(--text-secondary)]">{templates.length} saved</span></div>
            <div className="mt-2 flex flex-wrap gap-1" aria-label="Filter templates">{['All', 'CSS', 'SVG', 'Canvas'].map((filter) => <button key={filter} type="button" aria-pressed={templateFilter === filter} onClick={() => setTemplateFilter(filter)} className={`rounded-full border px-2 py-1 text-[9px] ${templateFilter === filter ? 'border-primary bg-primary/10 text-primary' : 'border-[var(--card-border)] text-[var(--text-secondary)]'}`}>{filter}</button>)}</div>
            {templates.length ? <div className="mt-2 max-h-64 space-y-1 overflow-y-auto">{templates.filter((item) => templateFilter === 'All' || (templateFilter === 'CSS' ? /<style|@keyframes/i.test(item.html) : templateFilter === 'SVG' ? /<svg\b/i.test(item.html) : /<canvas\b/i.test(item.html))).map((item) => <div key={item.id} className="flex items-center gap-1 rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] p-1.5"><button type="button" onClick={() => { setHtml(item.html); setPrompt(item.prompt); setProjectName(item.name); setMode('prompt'); setStatus(`Template “${item.name}” loaded`); }} className="min-w-0 flex-1 truncate text-left text-[10px] font-medium">{item.name}<span className="block truncate text-[8px] font-normal text-[var(--text-secondary)]">{new Date(item.updatedAt).toLocaleDateString()}</span></button><button type="button" aria-label={`Delete ${item.name}`} onClick={() => setTemplates((current) => current.filter((entry) => entry.id !== item.id))} className="rounded px-2 py-1 text-red-500 hover:bg-red-500/10">×</button></div>)}</div> : <p className="mt-2 rounded-md border border-dashed border-[var(--card-border)] p-3 text-[9px] text-[var(--text-secondary)]">Import an HTML animation or create a scene, then choose Save template. Saved templates stay on this device.</p>}
            <button type="button" onClick={createVariation} disabled={busy !== null} className="mt-2 motion-studio-icon-button">Create variation</button>
          </>}

          {html && <CustomizePanel html={html} duration={duration} currentTime={currentTime} disabled={busy !== null} onChange={commitScene} onSpeed={applySpeed} onFocusLayer={focusLayer} onSeek={(time) => { setPlaying(false); setCurrentTime(Math.max(0, Math.min(duration, time))); }} />}

          <button type="button" onClick={() => uploadRef.current?.click()} className="mt-4 flex w-full items-center justify-between rounded-lg border border-dashed border-[var(--card-border)] bg-[var(--input-bg)] px-3 py-2.5 text-left transition hover:border-primary/50">
            <span className="flex items-center gap-2"><Upload className="h-4 w-4 text-primary" /><span><span className="block text-[11px] font-medium">Add image assets</span></span></span><span className="text-[10px] text-[var(--text-secondary)]">{assets.length}</span>
          </button>
          {assets.length > 0 && <ul className="mt-2 space-y-1.5">{assets.map((asset) => {
            const placement = readAssetPlacement(html, asset.name);
            const change = (patch: Partial<AssetPlacement>) => { if (placement) applyAssetPlacement(asset.name, { ...placement, ...patch }); };
            return <li key={asset.name} className="rounded-md border border-[var(--card-border)] bg-[var(--input-bg)] p-2 text-[10px]">
              <div className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.data} alt="" className="h-7 w-7 shrink-0 rounded object-contain" />
                <span className="min-w-0 flex-1 truncate">{asset.name}</span>
                <button type="button" disabled={busy !== null} onClick={() => applyAssetPlacement(asset.name, placement ? null : { position: 'center', size: 30, motion: 'fade' })} className="text-primary disabled:opacity-50">{placement ? 'Take off' : 'Add to scene'}</button>
                <button type="button" disabled={busy !== null} onClick={() => removeAsset(asset.name)} className="text-[var(--text-secondary)] disabled:opacity-50">Delete</button>
              </div>
              {placement && <div className="mt-2 grid grid-cols-2 gap-1.5">
                <select aria-label={`${asset.name} position`} className="motion-input" value={placement.position} onChange={(event) => change({ position: event.target.value as AssetPosition })}>{Object.entries(ASSET_POSITIONS).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}</select>
                <select aria-label={`${asset.name} animation`} className="motion-input" value={placement.motion} onChange={(event) => change({ motion: event.target.value as AssetMotion })}>{Object.entries(ASSET_MOTIONS).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}</select>
                <label className="col-span-2 flex items-center gap-2 text-[var(--text-secondary)]">Size<input type="range" min={5} max={100} value={placement.size} onChange={(event) => change({ size: Number(event.target.value) })} className="flex-1" /><span className="w-8 text-right">{placement.size}%</span></label>
              </div>}
            </li>;
          })}</ul>}

          <div className="mt-3 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5">
            <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-semibold">Reference frames</span><span className="text-[9px] text-[var(--text-secondary)]">{referenceFrames.length}/4</span></div>
            <button type="button" onClick={() => referenceRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void addReferenceFrames(event.dataTransfer.files); }} onPaste={(event) => { const files = Array.from(event.clipboardData.items).map((item) => item.getAsFile()).filter((file): file is File => Boolean(file?.type.startsWith('image/'))); if (files.length) { event.preventDefault(); void addReferenceFrames(files); } }} disabled={referenceFrames.length >= 4} className="mt-2 w-full rounded-md border border-dashed border-[var(--card-border)] px-2 py-2 text-left text-[10px] text-[var(--text-secondary)] transition hover:border-primary/50 hover:text-foreground disabled:opacity-50">Choose, drop, or paste reference images</button>
            {referenceFrames.length > 0 && <div className="mt-2 grid grid-cols-4 gap-1.5">{referenceFrames.map((frame, index) => <div key={`${frame.name}-${index}`} className="group relative aspect-video overflow-hidden rounded border border-[var(--card-border)]"><img src={frame.data} alt={`Reference frame ${index + 1}`} className="h-full w-full object-cover" /><button type="button" aria-label={`Remove reference frame ${index + 1}`} onClick={() => setReferenceFrames((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/75 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100">×</button></div>)}</div>}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => videoInputRef.current?.click()} className="min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2 text-left transition hover:border-primary/50"><span className="block text-[10px] font-medium">Background video</span><span className="mt-0.5 block truncate text-[9px] text-[var(--text-secondary)]">{backgroundVideo?.name || 'Add overlay footage'}</span></button>
            <button type="button" onClick={() => audioInputRef.current?.click()} className="min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2 text-left transition hover:border-primary/50"><span className="block text-[10px] font-medium">Music / voice</span><span className="mt-0.5 block truncate text-[9px] text-[var(--text-secondary)]">{music?.name || 'Add an audio track'}</span></button>
          </div>

          <div className="my-4 h-px bg-[var(--card-border)]" />
          <div className="mb-2 text-[11px] font-semibold">Output settings</div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="motion-label" htmlFor="motion-duration">Duration</label><div className="relative"><input id="motion-duration" className="motion-input pr-9" type="number" min={1} max={60} value={duration} onChange={(event) => setDuration(Math.max(1, Math.min(60, Number(event.target.value) || 1)))} /><span className="pointer-events-none absolute right-3 top-2 text-[10px] text-[var(--text-secondary)]">sec</span></div></div>
            <div><label className="motion-label" htmlFor="motion-seed">Random seed</label><div className="flex gap-1"><input id="motion-seed" className="motion-input" type="number" min={0} max={4294967295} value={randomSeed} onChange={(event) => setRandomSeed(Math.max(0, Math.min(4294967295, Math.floor(Number(event.target.value) || 0))))} /><button type="button" onClick={() => setRandomSeed(Math.floor(Math.random() * 4294967296))} title="Generate a new seed" className="motion-studio-icon-button">New</button></div></div>
            <div><label className="motion-label" htmlFor="motion-fps">Frame rate</label><select id="motion-fps" className="motion-input" value={fps} onChange={(event) => setFps(Number(event.target.value))}><option value={24}>24 FPS</option><option value={25}>25 FPS</option><option value={30}>30 FPS</option><option value={50}>50 FPS</option><option value={60}>60 FPS</option></select></div>
            <div><label className="motion-label" htmlFor="motion-resolution">Resolution</label><select id="motion-resolution" className="motion-input" value={resolution} onChange={(event) => setResolution(event.target.value)}>{resolutions.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.width}×{item.height}</option>)}</select></div>
            <div><label className="motion-label" htmlFor="motion-format">Format</label><select id="motion-format" className="motion-input" value={format} onChange={(event) => setFormat(event.target.value as 'mp4' | 'mov' | 'webm')}><option value="mp4">MP4 · H.264</option><option value="mov">QuickTime MOV · H.264</option><option value="webm">WebM · alpha</option></select></div>
          </div>

          <section className="mt-3 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5" aria-label="Video encoding and poster options">
            <div className="text-[10px] font-semibold">Video quality & poster</div>
            <label className="motion-label mt-2 flex items-center justify-between" htmlFor="motion-crf"><span>Quality (CRF {crf})</span></label>
            <input id="motion-crf" type="range" min={14} max={30} value={crf} onChange={(event) => setCrf(Number(event.target.value))} className="w-full accent-primary" />
            <label className="motion-label mt-2" htmlFor="motion-encoder-speed">Encoder speed</label>
            <select id="motion-encoder-speed" className="motion-input" value={encoderPreset} onChange={(event) => setEncoderPreset(event.target.value)}><option value="ultrafast">Very fast · larger file</option><option value="faster">Fast</option><option value="medium">Balanced</option><option value="slow">Slow · smaller file</option><option value="slower">Very slow · smallest file</option></select>
            <label className="motion-label mt-2 flex items-center justify-between" htmlFor="motion-poster-time"><span>Poster frame · {posterFrameTime.toFixed(2)}s</span></label>
            <input id="motion-poster-time" type="range" min={0} max={Math.max(0, duration - 1 / fps)} step={1 / fps} value={Math.min(posterFrameTime, Math.max(0, duration - 1 / fps))} onChange={(event) => setPosterFrameTime(Number(event.target.value))} className="w-full accent-primary" />
          </section>
          <section id="motion-render-queue" className="mt-3 rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-2.5" aria-label="Sequential render queue">
            <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-semibold">Render queue</span><span className="rounded-full border border-[var(--card-border)] px-2 py-0.5 text-[9px] text-[var(--text-secondary)]">{renderQueue.filter((job) => job.state === 'queued' || job.state === 'rendering').length} pending</span></div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={addRenderToQueue} disabled={!queueReady || !html || queueRunning || renderQueue.filter((job) => job.state === 'queued' || job.state === 'rendering').length >= 5} className="rounded-md border border-[var(--card-border)] px-2 py-2 text-[10px] font-medium disabled:opacity-45">Add current</button>
              <button type="button" onClick={addAllSizesToQueue} disabled={!queueReady || !html || queueRunning || renderQueue.filter((job) => job.state === 'queued' || job.state === 'rendering').length > 2} className="rounded-md border border-[var(--card-border)] px-2 py-2 text-[10px] font-medium disabled:opacity-45">Add 16:9 + 9:16 + 1:1</button>
              <button type="button" onClick={() => void runRenderQueue()} disabled={!renderQueue.some((job) => job.state === 'queued') || queueRunning || busy !== null} className="rounded-md bg-primary px-2 py-2 text-[10px] font-semibold text-[var(--brand-ink,#071b17)] disabled:opacity-45">{queueRunning ? 'Queue running…' : `Render queue (${renderQueue.filter((job) => job.state === 'queued').length})`}</button>
            </div>
            {renderQueue.length > 0 && <div className="mt-2 max-h-48 space-y-2 overflow-y-auto border-t border-[var(--card-border)] pt-2">{renderQueue.slice(-8).map((job) => <div key={job.id} className="rounded-md border border-[var(--card-border)] p-2 text-[9px]">
              <div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{job.name} · {job.resolution.toUpperCase()} · {job.fps} FPS · {job.duration}s · {job.format.toUpperCase()}</span><span className={job.state === 'failed' ? 'text-red-500' : job.state === 'done' ? 'text-emerald-500' : job.state === 'cancelled' ? 'text-amber-600' : 'text-[var(--text-secondary)]'}>{job.state}</span></div>
              {(job.state === 'rendering' || job.state === 'queued') && <div className="mt-1.5 h-1 overflow-hidden rounded bg-[var(--card-border)]"><div className="h-full bg-primary transition-[width]" style={{ width: `${job.progress || 0}%` }} /></div>}
              {job.error && <p className="mt-1 text-red-500">{job.error}</p>}
              {job.analysisWarning && <p className="mt-1 text-amber-600">Analysis: {job.analysisWarning}</p>}
              <div className="mt-1 flex flex-wrap gap-1">{job.output && job.outputName && <button type="button" onClick={() => void payForMotion(job.html).then((paid) => { if (paid) downloadMotionFile(job.output!, job.outputName!, job.output!.type); })} className="rounded px-2 py-1 text-primary hover:bg-primary/10">Download</button>}{job.output && !job.cloudUrl && <button type="button" disabled={uploadingJobId !== null} onClick={() => void uploadRenderOutput(job)} className="rounded px-2 py-1 text-primary hover:bg-primary/10 disabled:opacity-40">{uploadingJobId === job.id ? `Uploading ${job.uploadProgress || 0}%` : 'Upload to S3'}</button>}{job.cloudUrl && <a href={job.cloudUrl} target="_blank" rel="noreferrer" className="rounded px-2 py-1 text-primary hover:bg-primary/10">Open cloud output</a>}{job.state === 'queued' && <button type="button" onClick={() => cancelQueuedRenderJob(job.id)} className="rounded px-2 py-1 text-[var(--text-secondary)] hover:text-foreground">Cancel</button>}{(job.state === 'failed' || job.state === 'cancelled') && <button type="button" disabled={queueRunning || busy !== null} onClick={() => retryRenderJob(job.id)} className="rounded px-2 py-1 text-primary hover:bg-primary/10 disabled:opacity-40">Retry</button>}{job.state !== 'rendering' && <button type="button" onClick={() => removeRenderJob(job.id)} className="rounded px-2 py-1 text-[var(--text-secondary)] hover:text-red-500">Remove</button>}</div>
              {job.quality && <details className="mt-1 border-t border-[var(--card-border)] pt-1"><summary className="cursor-pointer text-[var(--text-secondary)]">Production checks · {job.quality.width}×{job.quality.height} · {job.quality.codec}</summary><div className="mt-1 space-y-1 text-[var(--text-secondary)]"><div>Dimensions {job.quality.width}×{job.quality.height} (target {job.quality.expectedWidth}×{job.quality.expectedHeight}) · duration {job.quality.measuredDuration.toFixed(2)}s / {job.quality.expectedDuration}s · target {job.quality.fps} FPS</div><div>{job.quality.bitrateKbps} kb/s · {(job.quality.bytes / (1024 * 1024)).toFixed(1)} MB · audio {job.quality.audioIncluded ? 'included' : 'none selected'} · {job.quality.analyzedSamples} sampled frames</div><div>{job.quality.blackSamples} black samples · {job.quality.nearDuplicateSamples} near-duplicate pairs · {job.quality.brightnessJumps} large brightness changes</div><div>First/last perceptual similarity {job.quality.loopSimilarity}% (screening signal only)</div>{job.quality.potentialMatch && <div className="text-amber-600">Potential local similarity: {job.quality.potentialMatch.name} ({job.quality.potentialMatch.similarity}%)</div>}<div>Similarity checks only compare completed items in this local render queue. Loop similarity does not guarantee a seamless loop.</div>{job.originality && <div>SHA-256 {job.originality.outputHash} · seed {job.originality.seed} · {job.originality.provider}/{job.originality.model}</div>}</div></details>}
            </div>)}</div>}
          </section>

          <div className="my-4 h-px bg-[var(--card-border)]" />
          <section className="rounded-lg border border-[var(--card-border)] bg-[var(--input-bg)] p-3" aria-labelledby="motion-stock-metadata">
            <div className="flex items-center justify-between gap-2"><span id="motion-stock-metadata" className="text-[11px] font-semibold">Microstock metadata</span><span className="rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[9px] text-primary">AI assisted</span></div>
            <label className="motion-label mt-2" htmlFor="motion-stock-platform">Agency target</label>
            <select id="motion-stock-platform" className="motion-input" value={stockPlatform} onChange={(event) => setStockPlatform(event.target.value)}>
              <option>Adobe Stock</option><option>Shutterstock</option><option>iStock</option><option>Pond5</option>
            </select>
            <button type="button" onClick={() => void generateStockMetadata()} disabled={!html || busy !== null} className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-primary/25 px-3 text-[10px] font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-45">
              {busy === 'metadata' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{busy === 'metadata' ? 'Analyzing scene frames…' : stockMetadata ? 'Regenerate metadata' : 'Generate stock metadata'}
            </button>
            {stockMetadata && <div className="mt-3 space-y-2 border-t border-[var(--card-border)] pt-3">
              <div><label className="motion-label" htmlFor="motion-stock-title">Title</label><input id="motion-stock-title" className="motion-input" maxLength={180} value={stockMetadata.title} onChange={(event) => setStockMetadata((current) => current ? { ...current, title: event.target.value } : current)} /></div>
              <div><label className="motion-label" htmlFor="motion-stock-description">Description</label><textarea id="motion-stock-description" className="motion-input min-h-16 resize-y" maxLength={500} value={stockMetadata.description} onChange={(event) => setStockMetadata((current) => current ? { ...current, description: event.target.value } : current)} /></div>
              <div><label className="motion-label" htmlFor="motion-stock-keywords">Keywords (comma separated)</label><textarea id="motion-stock-keywords" className="motion-input min-h-16 resize-y" value={stockMetadata.keywords.join(', ')} onChange={(event) => setStockMetadata((current) => current ? { ...current, keywords: event.target.value.split(',').map((word) => word.trim()).filter(Boolean) } : current)} /></div>
              <div className="flex items-center justify-between gap-2"><span className="text-[9px] text-[var(--text-secondary)]">{stockMetadata.category}</span><button type="button" onClick={downloadStockCsv} className="rounded-md border border-primary/25 px-2.5 py-1.5 text-[10px] font-semibold text-primary hover:bg-primary/5">Download CSV</button></div>
            </div>}
          </section>

          <div className="my-4 h-px bg-[var(--card-border)]" />
          <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium"><input type="checkbox" className="accent-primary" checked={brandEnabled} onChange={(event) => setBrandEnabled(event.target.checked)} />Use brand kit</label>
          {brandEnabled && <div className="mt-2 grid grid-cols-[40px_40px_1fr] items-center gap-2"><input aria-label="Primary brand color" type="color" className="motion-color" value={brandPrimary} onChange={(event) => setBrandPrimary(event.target.value)} /><input aria-label="Secondary brand color" type="color" className="motion-color" value={brandSecondary} onChange={(event) => setBrandSecondary(event.target.value)} /><input className="motion-input" value={brandFont} onChange={(event) => setBrandFont(event.target.value)} placeholder="Brand font" /></div>}

          <button type="button" onClick={() => void generate()} disabled={busy !== null} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-[var(--brand-ink,#071b17)] transition hover:brightness-105 active:translate-y-px disabled:cursor-wait disabled:opacity-60">
            {busy === 'generate' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy === 'generate' ? 'Generating…' : html && editCurrent ? 'Apply changes' : mode === 'templates' ? 'Generate from template' : 'Generate motion'}
          </button>
        </aside>

        <section className="motion-studio-preview-panel flex min-w-0 min-h-0 flex-col overflow-hidden rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)]" style={{ gridColumn: 1, gridRow: 1 }}>
            <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b border-[var(--card-border)] px-2.5 py-1.5 sm:px-3">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" /><span className="text-[11px] font-semibold">Preview</span>
            <span className="truncate text-[9px] text-[var(--text-secondary)]">{modelLabel}</span>
            <span className="rounded border border-primary/25 bg-primary/5 px-2 py-1 font-mono text-[9px] font-semibold text-primary">{aspectRatio === 'Custom' ? `${customAspectWidth}:${customAspectHeight}` : aspectRatio} · {outputSize.width} × {outputSize.height}</span>
            <label className="sr-only" htmlFor="motion-aspect-ratio">Aspect ratio</label><select id="motion-aspect-ratio" value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)} className="motion-studio-select"><option>16:9</option><option>9:16</option><option>1:1</option><option>4:5</option><option>Custom</option></select>
            {aspectRatio === 'Custom' && <span className="flex items-center gap-1"><input aria-label="Custom aspect width" type="number" min={64} max={7680} value={customAspectWidth} onChange={(event) => setCustomAspectWidth(Math.max(64, Math.min(7680, Number(event.target.value) || 64)))} className="motion-studio-dimension" /><span>:</span><input aria-label="Custom aspect height" type="number" min={64} max={7680} value={customAspectHeight} onChange={(event) => setCustomAspectHeight(Math.max(64, Math.min(7680, Number(event.target.value) || 64)))} className="motion-studio-dimension" /></span>}
            <label className="sr-only" htmlFor="motion-preview-quality">Preview quality</label><select id="motion-preview-quality" value={previewQuality} onChange={(event) => setPreviewQuality(event.target.value)} className="motion-studio-select"><option value="draft">Draft</option><option value="standard">Standard</option><option value="high">High</option></select>
            {previewError && <button type="button" onClick={repairPreview} disabled={busy !== null} className="motion-studio-icon-button text-amber-600 disabled:opacity-40">AI Fix</button>}
            <div className="ml-auto flex shrink-0 items-center gap-1" aria-label="Preview zoom controls"><button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => setPreviewZoom((value) => Math.max(0.5, Number((value - 0.1).toFixed(2))))} className="grid h-7 w-7 place-items-center rounded border border-[var(--card-border)] text-[var(--text-secondary)] hover:text-foreground"><ZoomOut className="h-3.5 w-3.5" /></button><span className="w-10 text-center font-mono text-[9px]">{Math.round(previewZoom * 100)}%</span><button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => setPreviewZoom((value) => Math.min(2.5, Number((value + 0.1).toFixed(2))))} className="grid h-7 w-7 place-items-center rounded border border-[var(--card-border)] text-[var(--text-secondary)] hover:text-foreground"><ZoomIn className="h-3.5 w-3.5" /></button><button type="button" onClick={() => setPreviewZoom(1)} className="h-7 rounded border border-[var(--card-border)] px-2 text-[9px] text-[var(--text-secondary)] hover:text-foreground">Fit</button></div>
          </div>
          <div className="studio-preview-viewport motion-stage-wrap !min-h-0 !p-1.5 sm:!p-2.5" onWheel={(event) => { event.preventDefault(); setPreviewZoom((value) => Math.max(0.5, Math.min(2.5, Number((value + (event.deltaY < 0 ? 0.1 : -0.1)).toFixed(2))))); }} title="Scroll to zoom the preview">
            <div ref={previewWrapRef} className="studio-preview-frame">
              <div className="motion-stage relative w-full max-w-full overflow-hidden bg-[#101114]" data-quality={previewQuality} style={{ width: previewBounds.width || undefined, height: previewBounds.height || undefined, aspectRatio: aspectRatio === 'Custom' ? `${customAspectWidth} / ${customAspectHeight}` : aspectRatio.replace(':', ' / '), visibility: previewBounds.width > 0 ? 'visible' : 'hidden' }}>
              {(busy === 'generate' || revealCode) && <CodeWriter estimate={generation.estimate} title={generation.title} code={revealCode ?? undefined} onDone={() => { setRevealCode(null); setCurrentTime(0); setPlaying(true); }} />}
              <div className="absolute inset-0" style={{ transform: `scale(${previewZoom})`, transformOrigin: 'center', transition: 'transform 100ms ease-out' }}>
                {html ? <iframe ref={previewRef} key={html} title="Motion scene preview" sandbox="allow-scripts" srcDoc={previewDocument} onLoad={() => { previewRef.current?.contentWindow?.postMessage({ type: 'mcu-motion-inspect' }, '*'); previewRef.current?.contentWindow?.postMessage({ type: 'mcu-motion-seek', time: currentTime }, '*'); previewRef.current?.contentWindow?.postMessage({ type: 'mcu-motion-focus', id: focusedLayer.current }, '*'); }} className="absolute left-0 top-0 max-w-none origin-top-left border-0" style={{ width: stage.width, height: stage.height, transform: `scale(${(previewBounds.width || stage.width) / stage.width})` }} /> : <div className="motion-empty-scene absolute inset-0 grid place-items-center overflow-hidden"><div className="motion-grid-lines absolute inset-0 opacity-30" /><div className="relative text-center"><div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-primary shadow-[0_0_55px_rgba(22,199,132,.14)]"><Clapperboard className="h-6 w-6" /></div><div className="text-sm font-semibold text-white">Your canvas is ready</div><div className="mt-1 text-xs text-white/50">Describe a motion or import an animation to begin</div><div className="mx-auto mt-5 flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] text-white/60"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />{outputSize.width} × {outputSize.height} · {aspectRatio} canvas</div></div></div>}
                </div>
              </div>
            </div>
          </div>
        </section>

      </div>
      <section className="motion-timeline-dock shrink-0 border-t border-[var(--card-border)] bg-[var(--card-bg)]" style={{ height: timelineHeight }} aria-label="Animation timeline">
        <div role="separator" aria-orientation="horizontal" aria-label="Resize timeline" onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={(event) => { if (event.buttons & 1) setTimelineHeight(Math.max(100, Math.min(280, window.innerHeight - event.clientY - 60))); }} className="motion-timeline-resizer" />
        <div className="flex h-9 items-center gap-2 border-b border-[var(--card-border)] px-3">
          <span className="text-[10px] font-semibold">Timeline</span><span className="font-mono text-[9px] text-[var(--text-secondary)]">{currentTime.toFixed(2)} / {duration.toFixed(2)}s</span>
          <span className="rounded border border-[var(--card-border)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)]">{fps} FPS</span>
          <span className="rounded border border-[var(--card-border)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)]">{resolution.toUpperCase()}</span>
          <div className="ml-auto flex items-center gap-1"><button type="button" aria-label={playing ? 'Pause preview' : 'Play preview'} disabled={!html} onClick={() => setPlaying((current) => !current)} className="motion-play-button disabled:opacity-40">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button><button type="button" aria-label="Previous frame" onClick={() => { setPlaying(false); setCurrentTime((value) => Math.max(0, value - 1 / fps)); }} className="motion-studio-icon-button">−1f</button><button type="button" aria-label="Next frame" onClick={() => { setPlaying(false); setCurrentTime((value) => Math.min(duration, value + 1 / fps)); }} className="motion-studio-icon-button">+1f</button><label className="sr-only" htmlFor="motion-playback-speed">Playback speed</label><select id="motion-playback-speed" value={playbackSpeed} onChange={(event) => setPlaybackSpeed(Number(event.target.value))} className="motion-studio-select"><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={1.5}>1.5×</option><option value={2}>2×</option></select><button type="button" aria-pressed={loopPreview} onClick={() => setLoopPreview((value) => !value)} className={`motion-studio-icon-button ${loopPreview ? 'text-primary' : ''}`}>Loop</button><button type="button" onClick={() => { setPlaying(false); setCurrentTime(0); }} className="motion-studio-icon-button">Reset</button>{html && <button type="button" onClick={() => { void addCaptureFrame(currentTime, 0, 'preview', stage, stage.scale).then(async (image) => downloadMotionFile(await bitmapToPng(image, outputSize), `${projectName || 'motion'}-frame.png`, 'image/png')).catch((error) => setStatus(error instanceof Error ? error.message : 'Frame capture failed.')); }} className="motion-studio-icon-button">Frame</button>}</div>
        </div>
        <div className="motion-timeline-ruler" aria-hidden="true">{[0, 25, 50, 75, 100].map((tick) => <span key={tick} style={{ left: `${tick}%` }}>{(duration * tick / 100).toFixed(tick === 0 || tick === 100 ? 0 : 1)}s</span>)}</div>
        <input aria-label="Timeline playhead" disabled={!html} type="range" min={0} max={duration} step={1 / fps} value={Math.min(currentTime, duration)} onChange={(event) => { setPlaying(false); setCurrentTime(Number(event.target.value)); }} className="motion-scrubber motion-timeline-scrubber" />
        <div className="motion-timeline-track"><span className="motion-timeline-track-name">Scene</span><div className="motion-timeline-clip" title="Generated animation source">{html ? projectName : 'No scene'}</div></div>
        {html && keyLayerId && (() => {
          const layerKeys = readKeys(html, keyLayerId);
          if (!layerKeys.length) return null;
          const layerName = readScene(html).layers.find((item) => item.id === keyLayerId)?.label ?? 'Layer';
          return <KeyTrack keys={layerKeys} duration={duration} currentTime={currentTime} label={layerName} onSeek={(time) => { setPlaying(false); setCurrentTime(time); }} onMove={(index, time) => commitScene(setKeys(html, keyLayerId, layerKeys.map((key, at) => at === index ? { ...key, t: time } : key)))} />;
        })()}
        {backgroundVideo && <div className="motion-timeline-track"><span className="motion-timeline-track-name">Video</span><div className="motion-timeline-clip motion-timeline-media">{backgroundVideo.name}</div></div>}
        {music && <div className="motion-timeline-track"><span className="motion-timeline-track-name">Audio</span><div className="motion-timeline-clip motion-timeline-audio">{music.name}</div></div>}
      </section>
      {showCodeEditor && <section className="motion-code-dock shrink-0 border-t border-[var(--card-border)] bg-[var(--card-bg)]" aria-label="Motion source editor">
        <div className="flex h-10 items-center gap-2 border-b border-[var(--card-border)] px-3">
          <Code2 className="h-4 w-4 text-primary" /><span className="text-[11px] font-semibold">Source</span>
          {(['HTML', 'CSS', 'JavaScript'] as const).map((tab) => <button key={tab} type="button" aria-pressed={codeTab === tab} onClick={() => setCodeTab(tab)} className={`motion-code-tab ${codeTab === tab ? 'is-active' : ''}`}>{tab}</button>)}
          <div className="ml-auto flex items-center gap-1"><button type="button" disabled={!html || busy !== null} onClick={() => void generate(`Explain this ${codeTab} source. Summarize the structure and animation behavior.`, 'explain')} className="motion-studio-icon-button">AI Explain</button><button type="button" disabled={!html || busy !== null} onClick={() => void generate(`Modify the current ${codeTab} source according to this request: ${prompt || 'Improve code quality while preserving the composition.'}`, 'generate', true)} className="motion-studio-icon-button">AI Modify</button><button type="button" disabled={!html || busy !== null} onClick={() => void generate(`Fix errors in the current scene source. Preview error: ${previewError || 'Check for syntax and runtime errors.'}`, 'generate', true)} className="motion-studio-icon-button">AI Fix</button><button type="button" disabled={!html || busy !== null} onClick={() => void generate('Optimize the current source for deterministic seeking and efficient frame rendering. Preserve the exact composition and visual style.', 'generate', true) } className="motion-studio-icon-button">Optimize</button><button type="button" onClick={() => void payForMotion(html).then((paid) => { if (paid) return navigator.clipboard.writeText(html).then(() => setStatus('Source copied')); }).catch(() => setStatus('Clipboard permission was not available.'))} disabled={!html} className="motion-studio-icon-button">Copy</button><button type="button" onClick={() => exportHtml()} disabled={!html} className="motion-studio-icon-button">Download</button></div>
        </div>
        <div className="motion-code-editor-wrap" style={{ height: aiExplanation ? 'calc(100% - 6.5rem)' : undefined }}>
          <div ref={codeLineNumbersRef} className="motion-code-line-numbers" aria-hidden="true">{Array.from({ length: Math.max(1, readCodeTab(html, codeTab).split('\n').length) }, (_, index) => <span key={index}>{index + 1}</span>)}</div>
          <pre ref={codeHighlightRef} aria-hidden="true" className="motion-code-highlight"><code dangerouslySetInnerHTML={{ __html: highlightCode(readCodeTab(html, codeTab), codeTab) }} /></pre>
          <textarea aria-label={`${codeTab} source code`} spellCheck={false} value={readCodeTab(html, codeTab)} onChange={(event) => changeCode(event.target.value)} onBlur={saveCodeVersion} onScroll={(event) => { if (codeHighlightRef.current) { codeHighlightRef.current.scrollTop = event.currentTarget.scrollTop; codeHighlightRef.current.scrollLeft = event.currentTarget.scrollLeft; } if (codeLineNumbersRef.current) codeLineNumbersRef.current.scrollTop = event.currentTarget.scrollTop; }} className="motion-code-editor" placeholder="Generate a scene or enter source code…" />
        </div>
        {aiExplanation && <div className="motion-ai-explanation" aria-live="polite"><div className="flex items-center justify-between"><span>AI explanation</span><button type="button" onClick={() => setAiExplanation('')} aria-label="Close explanation">×</button></div><p>{aiExplanation}</p></div>}
      </section>}
      <div className="flex min-h-7 shrink-0 items-center gap-2 border-t border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-[9px] text-[var(--text-secondary)]"><span className="h-1.5 w-1.5 rounded-full bg-primary/80" />{busy === 'render' ? 'Rendering' : busy === 'generate' ? 'Generating' : 'Ready'}</div>
    </div>
  );
}
