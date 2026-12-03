<script lang="ts">
  import { onDestroy } from "svelte";
  import { loadCompositeDraft, parseCompositeDraft } from "../../utils/creativeDraft.js";
  import CreativeProjectManager from "./CreativeProjectManager.svelte";
  import {
    alphaPixels, compositionFusionMask, context, CREATIVE_BLEND_MODES, drawComposition, drawCutout,
    exportCreativePng, fitRasterSize, layerContains, layerTransformHandles, loadRaster, raster, rasterBlob,
    saveCreativeGallery, type CreativeAsset, type CreativeAssetPicker, type CreativeBlendMode, type CreativeInpaint, type CreativeLayer,
    type CreativeImageSender, type CreativeImageTarget, CREATIVE_RASTER_TARGETS,
  } from "../../utils/creativeRaster.js";

  interface Props {
    canUseSource: boolean;
    loadSourceImage: () => Promise<Blob>;
    pickAsset: CreativeAssetPicker;
    blocked: boolean;
    canInpaint: boolean;
    onEditMask: (asset: CreativeAsset, apply: (updated: CreativeAsset) => Promise<void>) => Promise<boolean>;
    onInpaint: CreativeInpaint;
    shown?: boolean;
    onSendImage?: CreativeImageSender;
  }
  let { canUseSource, loadSourceImage, pickAsset, blocked, canInpaint, onEditMask, onInpaint, shown = true, onSendImage }: Props = $props();

  let layers = $state.raw<CreativeLayer[]>([]);
  let selectedId = $state<number | null>(null);
  let nextId = 1;
  let width = $state(1024), height = $state(1024);
  let requestedWidth = $state(1024), requestedHeight = $state(1024);
  let customSize = false;
  let transparent = $state(true), background = $state("#ffffff");
  let preview = $state<HTMLCanvasElement>();
  let busy = $state(false), message = $state("");
  let denoise = $state(0.45), prompt = $state("");
  let blendRadius = $state(24), blendFull = $state(false);
  let frame: number | null = null;
  let disposed = false;
  type DragState =
    | { mode: "move"; id: number; pointer: number; dx: number; dy: number; recorded: boolean }
    | { mode: "scale"; id: number; pointer: number; startDist: number; origScale: number; recorded: boolean }
    | { mode: "rotate"; id: number; pointer: number; startPointerAngle: number; origAngle: number; recorded: boolean };
  let drag: DragState | null = null;
  let sliderRecorded = false;
  type Snapshot = { layers: CreativeLayer[]; selectedId: number | null; width: number; height: number; transparent: boolean; background: string; customSize: boolean };
  let past = $state.raw<Snapshot[]>([]), future = $state.raw<Snapshot[]>([]);
  const active = $derived(layers.find(l => l.id === selectedId) ?? null);
  const locked = $derived(blocked || busy);
  const button = "rounded border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-xs hover:bg-neutral-700 disabled:opacity-40";

  function snapshot(): Snapshot { return { layers: [...layers], selectedId, width, height, transparent, background, customSize }; }
  function record() { past = [...past.slice(-19), snapshot()]; future = []; }
  function restore(s: Snapshot) {
    layers = s.layers; selectedId = s.selectedId; width = s.width; height = s.height;
    requestedWidth = width; requestedHeight = height; transparent = s.transparent; background = s.background; customSize = s.customSize;
  }
  function undo() { if (locked || !past.length) return; future = [...future.slice(-19), snapshot()]; const p = past[past.length-1]; past = past.slice(0,-1); restore(p); }
  function redo() { if (locked || !future.length) return; past = [...past.slice(-19), snapshot()]; const p = future[future.length-1]; future = future.slice(0,-1); restore(p); }

  function draw() {
    if (!preview) return;
    if (preview.width !== width) preview.width = width;
    if (preview.height !== height) preview.height = height;
    drawComposition(preview, layers, transparent ? null : background);
    if (active?.visible) {
      const ctx = context(preview), line = Math.max(1, width / Math.max(1, preview.clientWidth || Math.min(width, 800)));
      ctx.save(); ctx.translate(active.x, active.y); ctx.rotate(active.angle * Math.PI/180);
      ctx.strokeStyle = "#818cf8"; ctx.lineWidth = 2 * line; ctx.setLineDash([6*line,4*line]);
      const w = active.image.width*active.scale, h = active.image.height*active.scale;
      ctx.strokeRect(-w/2,-h/2,w,h); ctx.restore();
      if (!active.locked) {
        const handles = layerTransformHandles(active, 24 * line);
        ctx.save();
        ctx.strokeStyle = "#818cf8";
        ctx.fillStyle = "#ffffff";
        ctx.lineWidth = 2 * line;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(handles.topCenter.x, handles.topCenter.y);
        ctx.lineTo(handles.rotate.x, handles.rotate.y);
        ctx.stroke();
        const box = 10 * line;
        for (const c of handles.corners) {
          ctx.fillRect(c.x - box / 2, c.y - box / 2, box, box);
          ctx.strokeRect(c.x - box / 2, c.y - box / 2, box, box);
        }
        ctx.beginPath();
        ctx.arc(handles.rotate.x, handles.rotate.y, 6 * line, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  function queueDraw() { if (shown && !disposed && frame === null) frame = requestAnimationFrame(() => { frame=null; if (shown && !disposed) draw(); }); }
  function releasePreview() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    if (preview) { preview.width = 0; preview.height = 0; }
  }
  $effect(() => {
    if (!shown) { releasePreview(); return; }
    if (preview && width && height) { void layers; void active; void transparent; void background; queueDraw(); }
  });
  $effect(() => {
    if (!shown) return;
    function isEditableTarget(target: EventTarget | null) {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (locked || !active || active.locked) return;
      const step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowLeft") { e.preventDefault(); changeActive({ x: active.x - step }); }
      else if (e.key === "ArrowRight") { e.preventDefault(); changeActive({ x: active.x + step }); }
      else if (e.key === "ArrowUp") { e.preventDefault(); changeActive({ y: active.y - step }); }
      else if (e.key === "ArrowDown") { e.preventDefault(); changeActive({ y: active.y + step }); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  onDestroy(() => { disposed = true; releasePreview(); });

  async function work(fn: () => Promise<void>) {
    if (locked) return;
    busy = true; message = "";
    try { await fn(); }
    catch (e) { if (!disposed) message = "操作失敗：" + (e instanceof Error ? e.message : String(e)); }
    finally { busy = false; }
  }
  async function decodeAsset(input: CreativeAsset) {
    const original = await loadRaster(input.image);
    let image = original;
    let mask: Blob | undefined;
    if (input.mask) {
      const decodedMask = await loadRaster(input.mask, original);
      image = raster(original.width, original.height);
      drawCutout(image, original, decodedMask);
      mask = await rasterBlob(decodedMask);
    }
    return { image, asset: { name: input.name, image: await rasterBlob(original), mask } };
  }

  export async function addAsset(input: CreativeAsset): Promise<boolean> {
    if (locked) return false;
    if (layers.length >= 12) { message = "最多 12 個圖層"; return false; }
    busy = true; message = "";
    try {
      const decoded = await decodeAsset(input);
      if (disposed) return false;
      const total = layers.reduce((n,l) => n+l.image.width*l.image.height, 0) + decoded.image.width*decoded.image.height;
      if (total > 32*1024*1024) throw new Error("圖層總像素超出 32MP，請先減少圖層或縮小來源");
      record();
      if (!layers.length && !customSize) {
        width = decoded.image.width; height = decoded.image.height; requestedWidth = width; requestedHeight = height;
      }
      const scale = Math.min(width/decoded.image.width, height/decoded.image.height, 1);
      const layer: CreativeLayer = { ...decoded, id: nextId++, x:width/2, y:height/2, scale, angle:0, opacity:1, visible:true, locked:false };
      layers = [...layers,layer]; selectedId = layer.id;
      message = "已新增圖層：" + input.name;
      return true;
    } catch(e) { message = "圖片載入失敗：" + String(e); return false; }
    finally { busy=false; }
  }

  async function useWorkspace() {
    if (locked || !canUseSource) return;
    try { await addAsset({name:"工作區圖片", image:await loadSourceImage()}); }
    catch(e) { message=String(e); }
  }
  function patch(id:number, changes:Partial<CreativeLayer>, remember=true) {
    if (remember) record();
    layers = layers.map(l => l.id===id ? {...l,...changes} : l);
  }
  function changeActive(changes:Partial<CreativeLayer>) {
    if (locked || !active || active.locked) return;
    patch(active.id,changes);
  }
  function liveChangeActive(changes: Partial<CreativeLayer>) {
    if (locked || !active || active.locked) return;
    if (!sliderRecorded) {
      record();
      sliderRecorded = true;
    }
    patch(active.id, changes, false);
  }
  function endLiveChange() {
    sliderRecorded = false;
  }
  function duplicateLayer(id: number) {
    const layer = layers.find(l => l.id === id);
    if (locked || !layer) return;
    if (layers.length >= 12) { message = "最多 12 個圖層"; return; }
    const total = layers.reduce((n, l) => n + l.image.width * l.image.height, 0) + layer.image.width * layer.image.height;
    if (total > 32 * 1024 * 1024) { message = "圖層總像素超出 32MP，無法複製圖層"; return; }
    const copyCanvas = raster(layer.image.width, layer.image.height);
    context(copyCanvas).drawImage(layer.image, 0, 0);
    record();
    const copy: CreativeLayer = {
      ...layer,
      id: nextId++,
      asset: { ...layer.asset, name: layer.asset.name + " 副本" },
      image: copyCanvas,
      x: Math.min(width, Math.max(0, Math.round(layer.x + 24))),
      y: Math.min(height, Math.max(0, Math.round(layer.y + 24))),
      locked: false,
    };
    const idx = layers.findIndex(l => l.id === id);
    const next = [...layers];
    next.splice(idx + 1, 0, copy);
    layers = next;
    selectedId = copy.id;
    message = "已複製圖層：" + copy.asset.name;
  }
  function remove(id:number) {
    const layer=layers.find(l=>l.id===id);
    if (locked || !layer || layer.locked) return;
    record(); layers=layers.filter(l=>l.id!==id);
    if(selectedId===id) selectedId=layers[layers.length-1]?.id??null;
  }
  function reorder(id:number, direction:number) {
    if (locked) return;
    const index=layers.findIndex(l=>l.id===id), dest=index+direction;
    if (index<0 || layers[index].locked || dest<0 || dest>=layers.length) return;
    record(); const next=[...layers]; [next[index],next[dest]]=[next[dest],next[index]]; layers=next;
  }
  function resize() {
    if(locked) return;
    try {
      const size=fitRasterSize(Math.round(requestedWidth),Math.round(requestedHeight));
      record(); width=size.width; height=size.height; requestedWidth=width; requestedHeight=height; customSize=true;
      message="畫布尺寸已更新，原有圖層位置保留。";
    } catch(e) { message=String(e); }
  }
  function pointerPosition(e:PointerEvent) {
    const r=preview!.getBoundingClientRect();
    return {x:(e.clientX-r.left)*width/r.width,y:(e.clientY-r.top)*height/r.height};
  }
  function startDrag(e:PointerEvent) {
    if(locked || e.button!==0 || drag) return;
    const p=pointerPosition(e);
    if (active && active.visible && !active.locked) {
      const line = Math.max(1, width / Math.max(1, preview?.clientWidth || Math.min(width, 800)));
      const hitR = 14 * line;
      const handles = layerTransformHandles(active, 24 * line);
      if (Math.hypot(p.x - handles.rotate.x, p.y - handles.rotate.y) <= hitR) {
        e.preventDefault();
        drag = {
          mode: "rotate",
          id: active.id,
          pointer: e.pointerId,
          startPointerAngle: Math.atan2(p.y - active.y, p.x - active.x) * 180 / Math.PI,
          origAngle: active.angle,
          recorded: false,
        };
        preview?.setPointerCapture(e.pointerId);
        return;
      }
      if (handles.corners.some(c => Math.hypot(p.x - c.x, p.y - c.y) <= hitR)) {
        e.preventDefault();
        drag = {
          mode: "scale",
          id: active.id,
          pointer: e.pointerId,
          startDist: Math.max(8, Math.hypot(p.x - active.x, p.y - active.y)),
          origScale: active.scale,
          recorded: false,
        };
        preview?.setPointerCapture(e.pointerId);
        return;
      }
    }
    const layer=[...layers].reverse().find(l=>layerContains(l,p.x,p.y));
    if(!layer) return;
    selectedId=layer.id;
    if(layer.locked) return;
    e.preventDefault();
    drag={mode:"move",id:layer.id,pointer:e.pointerId,dx:p.x-layer.x,dy:p.y-layer.y,recorded:false};
    preview?.setPointerCapture(e.pointerId);
  }
  function moveDrag(e:PointerEvent) {
    if(!drag || e.pointerId!==drag.pointer) return;
    const layer = layers.find(l => l.id === drag!.id);
    if (!layer) return;
    const p=pointerPosition(e);
    if(!drag.recorded){record();drag.recorded=true;}
    if (drag.mode === "move") {
      patch(drag.id,{x:Math.round(p.x-drag.dx),y:Math.round(p.y-drag.dy)},false);
    } else if (drag.mode === "scale") {
      const dist = Math.hypot(p.x - layer.x, p.y - layer.y);
      const nextScale = Math.max(0.02, Math.min(4, Math.round(drag.origScale * (dist / drag.startDist) * 100) / 100));
      patch(drag.id, { scale: nextScale }, false);
    } else {
      const currentAngle = Math.atan2(p.y - layer.y, p.x - layer.x) * 180 / Math.PI;
      let raw = drag.origAngle + (currentAngle - drag.startPointerAngle);
      while (raw > 180) raw -= 360;
      while (raw < -180) raw += 360;
      raw = e.shiftKey ? Math.round(raw / 15) * 15 : Math.round(raw);
      patch(drag.id, { angle: Math.max(-180, Math.min(180, raw)) }, false);
    }
  }
  function endDrag(e:PointerEvent) {
    if(!drag || e.pointerId!==drag.pointer) return;
    drag=null;
    if(preview?.hasPointerCapture(e.pointerId)) preview.releasePointerCapture(e.pointerId);
  }
  function editMask() {
    if(!active || active.locked || locked) return;
    const id=active.id, old=active.asset;
    void work(async()=>{
      await onEditMask(old,async updated=>{
        const original=layers.find(l=>l.id===id);
        if(!original || original.locked || original.asset!==old) throw new Error("原圖層已變更，請重新開啟遮罩");
        const decoded=await decodeAsset(updated);
        if(disposed) return;
        patch(id,decoded);
        selectedId=id;
        message="遮罩已套用，位置、旋轉及縮放保持不變。";
      });
    });
  }
  function rendered() {
    if (!layers.some(l=>l.visible && l.opacity>0)) throw new Error("請先加入可見圖片圖層");
    const result=raster(width,height); drawComposition(result,layers,transparent?null:background);
    return result;
  }
  async function captureProject() {
    return { version: 1 as const, tool: "composite" as const,
      layers: layers.map(({ image: _canvas, ...layer }) => layer),
      selectedId, width, height, transparent, background, customSize,
      denoise, prompt, blendRadius, blendFull };
  }
  async function applySavedProject(raw: unknown) {
    if (locked) throw new Error("目前正在處理圖片");
    const draft = parseCompositeDraft(raw);
    busy = true;
    try {
      const decoded: CreativeLayer[] = [];
      let pixels = 0;
      for (const layer of draft.layers) {
        const data = await decodeAsset(layer.asset);
        if (disposed) throw new Error("合成編輯器已關閉");
        pixels += data.image.width * data.image.height;
        if (pixels > 32 * 1024 * 1024) throw new Error("草稿圖層總像素超過 32MP");
        decoded.push({ ...layer, ...data });
      }
      restore({ layers: decoded, selectedId: draft.selectedId, width: draft.width, height: draft.height,
        transparent: draft.transparent, background: draft.background, customSize: draft.customSize });
      nextId = Math.max(0, ...decoded.map(layer => layer.id)) + 1;
      denoise = draft.denoise; prompt = draft.prompt; blendRadius = draft.blendRadius; blendFull = draft.blendFull;
      past = []; future = [];
      message = "已載入合成作品；圖層、遮罩及位置可繼續編輯。";
    } finally { busy = false; }
  }
  function restoreLegacyDraft() {
    if (locked || ((layers.length || customSize) && !window.confirm("載入舊版草稿將取代目前合成，確定繼續？"))) return;
    void (async () => {
      try {
        const draft = await loadCompositeDraft();
        if (!draft) { message = "尚未找到舊版合成草稿"; return; }
        await applySavedProject(draft);
        message = "已載入舊版草稿；可使用作品管理另存新作品。";
      } catch (error) { message = "舊版草稿載入失敗：" + String(error); }
    })();
  }
  function sendTo(target: CreativeImageTarget) {
    void work(async () => {
      if (!onSendImage) return;
      await onSendImage(await rasterBlob(rendered()), target);
      message = "圖片已送往其他工具；原合成圖層保留。";
    });
  }
  function exportPng() { void work(async()=>{if(await exportCreativePng(await rasterBlob(rendered()),"mooshie-composite.png"))message="已匯出合成 PNG";}); }
  function saveGallery() { void work(async()=>{await saveCreativeGallery(await rasterBlob(rendered()),"creative-composite");message="合成圖片已另存圖庫";}); }
  function fuse() {
    void work(async()=>{
      if(!active || !active.visible || active.opacity <= 0) throw new Error("請選擇需要融合的可見圖層");
      const image=rendered();
      if(alphaPixels(image).some(a=>a<255)) throw new Error("AI 融合需要不透明畫布；請先加入背景圖或啟用底色");
      const mask=compositionFusionMask(width,height,active,blendRadius,blendFull);
      await onInpaint(await rasterBlob(image),await rasterBlob(mask),denoise,prompt);
      message="AI 融合完成；原圖層保留，結果依原生儲存設定處理。";
    });
  }
</script>

<section class="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(250px,320px)]">
  <div class="min-w-0 space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3">
    <div class="flex flex-wrap items-center gap-2">
      <label class={button}>新增本地圖片<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={locked}
        onchange={async e=>{const files=Array.from(e.currentTarget.files??[]);e.currentTarget.value="";for(const f of files){if(!await addAsset({name:f.name,image:f}))break;}}}/></label>
      <button class={button} disabled={locked} onclick={()=>pickAsset(async a=>{await addAsset(a);})}>從圖庫新增</button>
      <button class={button} disabled={locked || !canUseSource} onclick={useWorkspace}>加入工作區圖片</button>
      <span class="flex-1"></span>
      <button class={button} disabled={locked || !past.length} onclick={undo}>復原</button>
      <button class={button} disabled={locked || !future.length} onclick={redo}>重做</button>
    </div>
    <CreativeProjectManager tool="composite" defaultName="合成作品" disabled={locked} canSave={layers.length>0} hasWork={layers.length>0 || customSize}
      capture={captureProject} restore={applySavedProject} />
    <details class="text-xs text-neutral-400"><summary class="cursor-pointer">舊版單份草稿</summary>
      <button class={button + " mt-2"} disabled={locked} onclick={restoreLegacyDraft}>載入舊版草稿</button>
    </details>
    <div class="flex flex-wrap items-center gap-2 rounded-lg bg-neutral-950/60 p-2 text-xs">
      <label>寬 <input aria-label="合成寬度" type="number" min="1" max="4096" class="w-20 rounded bg-neutral-800 p-1" bind:value={requestedWidth} disabled={locked}/></label>
      <label>高 <input aria-label="合成高度" type="number" min="1" max="4096" class="w-20 rounded bg-neutral-800 p-1" bind:value={requestedHeight} disabled={locked}/></label>
      <button class={button} disabled={locked} onclick={resize}>套用尺寸</button>
      <label class="flex items-center gap-1"><input type="checkbox" checked={!transparent} disabled={locked}
        onchange={e=>{record();transparent=!e.currentTarget.checked;}}/>底色</label>
      <input aria-label="背景底色" type="color" value={background} disabled={locked || transparent}
        onchange={e=>{record();background=e.currentTarget.value;}}/>
      <span class="text-neutral-400">{width} × {height} px</span>
    </div>
    <div class="flex min-h-64 items-center justify-center overflow-auto rounded-lg border border-neutral-700 p-2"
      style="background-color:#282828;background-image:repeating-conic-gradient(#414141 0% 25%,transparent 0% 50%);background-size:20px 20px">
      <canvas bind:this={preview} class="max-h-[58vh] max-w-full cursor-move object-contain" style="touch-action:none"
        role="img" aria-label="圖片合成畫布" onpointerdown={startDrag} onpointermove={moveDrag}
        onpointerup={endDrag} onpointercancel={endDrag} onlostpointercapture={endDrag}></canvas>
    </div>
    <p class="text-xs text-neutral-400">{layers.length? "拖曳圖層移動位置；拖曳四角方塊縮放、頂端圓點旋轉（按 Shift 吸附 15°），方向鍵微調、Ctrl+Z 復原。":"先新增背景圖片、去背人物或其他素材。棋盤格為透明區域。"}</p>
    {#if message}<p role="status" class="rounded-lg bg-neutral-800 p-2 text-xs text-neutral-200">{message}</p>{/if}
  </div>
  <div class="min-w-0 space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3 text-xs">
    <h4 class="text-sm font-semibold">圖層（上方在最前）</h4>
    {#if layers.length===0}<p class="rounded border border-dashed border-neutral-700 p-3 text-neutral-400">尚無圖層</p>{/if}
    <div class="max-h-52 space-y-1 overflow-y-auto">
      {#each [...layers].reverse() as layer (layer.id)}
        <div class="flex flex-wrap items-center gap-1 rounded border p-1 {selectedId===layer.id?'border-indigo-400 bg-indigo-900/20':'border-neutral-800'}">
          <button class="min-w-0 flex-1 truncate p-1 text-left" title={layer.asset.name} onclick={()=>selectedId=layer.id}>{layer.asset.name}{layer.asset.mask?"（遮罩）":""}</button>
          <button class={button} disabled={locked} title="顯示或隱藏" aria-label={layer.visible?"隱藏圖層":"顯示圖層"}
            onclick={()=>patch(layer.id,{visible:!layer.visible})}>{layer.visible?"顯示":"隱藏"}</button>
          <button class={button} disabled={locked} aria-label={layer.locked?"解鎖圖層":"鎖定圖層"} onclick={()=>patch(layer.id,{locked:!layer.locked})}>{layer.locked?"鎖定":"解鎖"}</button>
          <button class={button} disabled={locked || layer.locked || layers[layers.length-1]?.id===layer.id} title="向上移動圖層" onclick={()=>reorder(layer.id,1)}>↑</button>
          <button class={button} disabled={locked || layer.locked || layers[0]?.id===layer.id} title="向下移動圖層" onclick={()=>reorder(layer.id,-1)}>↓</button>
          <button class={button} disabled={locked || layer.locked} title="移除圖層" onclick={()=>remove(layer.id)}>移除</button>
        </div>
      {/each}
    </div>
    {#if active}
      <section class="space-y-2 border-t border-neutral-800 pt-3">
        <h4 class="text-sm font-semibold">目前圖層</h4>
        <div class="grid grid-cols-2 gap-2">
          <label>X <input class="w-full rounded bg-neutral-800 p-1" type="number" value={active.x} disabled={locked || active.locked} onchange={e=>{if(Number.isFinite(e.currentTarget.valueAsNumber))changeActive({x:e.currentTarget.valueAsNumber});}}/></label>
          <label>Y <input class="w-full rounded bg-neutral-800 p-1" type="number" value={active.y} disabled={locked || active.locked} onchange={e=>{if(Number.isFinite(e.currentTarget.valueAsNumber))changeActive({y:e.currentTarget.valueAsNumber});}}/></label>
        </div>
        <label>縮放 {Math.round(active.scale*100)}%<input aria-label="圖層縮放" class="w-full accent-indigo-500" type="range" min="0.02" max="4" step="0.01" value={active.scale} disabled={locked || active.locked}
          onpointerdown={endLiveChange} oninput={e=>liveChangeActive({scale:e.currentTarget.valueAsNumber})} onchange={endLiveChange} onblur={endLiveChange}/></label>
        <label>旋轉 {active.angle}°<input aria-label="圖層旋轉" class="w-full accent-indigo-500" type="range" min="-180" max="180" step="1" value={active.angle} disabled={locked || active.locked}
          onpointerdown={endLiveChange} oninput={e=>liveChangeActive({angle:e.currentTarget.valueAsNumber})} onchange={endLiveChange} onblur={endLiveChange}/></label>
        <label>透明度 {Math.round(active.opacity*100)}%<input aria-label="圖層透明度" class="w-full accent-indigo-500" type="range" min="0" max="1" step="0.01" value={active.opacity} disabled={locked || active.locked}
          onpointerdown={endLiveChange} oninput={e=>liveChangeActive({opacity:e.currentTarget.valueAsNumber})} onchange={endLiveChange} onblur={endLiveChange}/></label>
        <label class="block">混合模式
          <select aria-label="圖層混合模式" class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-1.5"
            value={active.blendMode ?? "source-over"} disabled={locked || active.locked}
            onchange={e => changeActive({ blendMode: e.currentTarget.value as CreativeBlendMode })}>
            {#each CREATIVE_BLEND_MODES as mode}
              <option value={mode.id}>{mode.label}</option>
            {/each}
          </select>
        </label>
        <div class="grid grid-cols-3 gap-1.5">
          <button class={button + (active.flipX ? " !border-indigo-400 !bg-indigo-600/25" : "")} aria-pressed={!!active.flipX} disabled={locked || active.locked} onclick={() => changeActive({ flipX: !active.flipX })}>水平翻轉</button>
          <button class={button + (active.flipY ? " !border-indigo-400 !bg-indigo-600/25" : "")} aria-pressed={!!active.flipY} disabled={locked || active.locked} onclick={() => changeActive({ flipY: !active.flipY })}>垂直翻轉</button>
          <button class={button} disabled={locked || layers.length >= 12} onclick={() => duplicateLayer(active.id)}>複製圖層</button>
        </div>
        <div class="flex gap-2">
          <button class={button} disabled={locked || active.locked} onclick={()=>{if(active)changeActive({x:width/2,y:height/2,scale:Math.min(width/active.image.width,height/active.image.height),angle:0,flipX:false,flipY:false});}}>適合畫布</button>
          <button class={button} disabled={locked || active.locked} onclick={editMask}>編輯圖層遮罩</button>
        </div>
      </section>
    {/if}
    <section class="space-y-2 border-t border-neutral-800 pt-3">
      <h4 class="text-sm font-semibold">輸出</h4>
      <div class="grid grid-cols-2 gap-2">
        <button class={button} disabled={locked || !layers.length} onclick={exportPng}>匯出 PNG</button>
        <button class={button} disabled={locked || !layers.length} onclick={saveGallery}>另存圖庫</button>
      </div>
      {#if onSendImage}
        <div class="flex flex-wrap items-center gap-1">
          <span class="text-neutral-400">送往：</span>
          <button class={button} disabled={locked || !layers.length} onclick={() => sendTo("cutout")}>去背</button>
          {#each CREATIVE_RASTER_TARGETS as target}
            <button class={button} disabled={locked || !layers.length} onclick={() => sendTo(target.id)}>{target.label}</button>
          {/each}
        </div>
      {/if}
      <details class="rounded border border-neutral-800 p-2">
        <summary class="cursor-pointer">AI 融合（選用）</summary>
        <p class="mt-2 text-neutral-400">以目前圖層的透明邊界建立重繪遮罩；背景須不透明，結果另存、不覆寫圖層。</p>
        <label class="flex items-center gap-1"><input type="checkbox" bind:checked={blendFull} disabled={locked}/>重繪整個圖層（不勾選只融合邊緣）</label>
        <label>融合範圍 {blendRadius}px<input class="w-full accent-indigo-500" type="range" min="2" max="64" bind:value={blendRadius} disabled={locked}/></label>
        <label>重繪強度 {Math.round(denoise*100)}%<input class="w-full accent-indigo-500" type="range" min="0.1" max="1" step="0.05" bind:value={denoise} disabled={locked}/></label>
        <textarea aria-label="融合提示詞" placeholder="留空沿用目前提示詞" rows="2" class="w-full rounded bg-neutral-800 p-2" bind:value={prompt} disabled={locked}></textarea>
        <button class="mt-2 w-full rounded bg-indigo-600 p-2 text-white disabled:opacity-40" disabled={locked || !active || !canInpaint} onclick={fuse}>開始 AI 融合</button>
      </details>
    </section>
  </div>
</section>
