<script lang="ts">
  import { onDestroy } from "svelte";
  import { checkNodeAvailable, novelaiCutoutReference } from "../../utils/api.js";
  import { imageBytesToBase64 } from "../../utils/galleryActions.js";
  import { loadCutoutDraft, parseCutoutDraft } from "../../utils/creativeDraft.js";
  import CreativeProjectManager from "./CreativeProjectManager.svelte";
  import {
    alphaPixels, blobBytes, context, drawCutout, exportCreativePng, filledMask,
    filterAlpha, grayscaleMask, loadRaster, raster, rasterBlob, relativeAlpha,
    saveCreativeGallery, setAlpha, type CreativeAsset, type CreativeAssetPicker,
    type CreativeInpaint, type CreativeImageSender, type CreativeImageTarget, CREATIVE_RASTER_TARGETS,
  } from "../../utils/creativeRaster.js";

  interface Props {
    canUseSource: boolean;
    loadSourceImage: () => Promise<Blob>;
    pickAsset: CreativeAssetPicker;
    segmentationModels: string[];
    segmentationNodeReady?: boolean | null;
    inventoryReady: boolean;
    refreshModels: () => Promise<void>;
    blocked: boolean;
    canInpaint: boolean;
    onComposite: (asset: CreativeAsset) => Promise<void>;
    onInpaint: CreativeInpaint;
    shown?: boolean;
    onSendImage?: CreativeImageSender;
  }
  let { canUseSource, loadSourceImage, pickAsset, segmentationModels, segmentationNodeReady, inventoryReady,
    refreshModels, blocked, canInpaint, onComposite, onInpaint, shown = true, onSendImage }: Props = $props();

  let source = $state.raw<HTMLCanvasElement | null>(null);
  let mask = $state.raw<HTMLCanvasElement | null>(null);
  let overlay: HTMLCanvasElement | null = null;
  let asset = $state.raw<CreativeAsset | null>(null);
  let preview = $state<HTMLCanvasElement>();
  let applyBack = $state.raw<((asset: CreativeAsset) => Promise<void>) | null>(null);
  let past = $state.raw<Uint8Array[]>([]);
  let future = $state.raw<Uint8Array[]>([]);
  let dirty = $state(false);
  let busy = $state(false);
  let message = $state("");
  let detector = $state("");
  let brush = $state<"keep" | "remove">("remove");
  let brushSize = $state(40);
  let brushHardness = $state(100);
  let radius = $state(8);
  let view = $state<"overlay" | "cutout" | "mask">("overlay");
  let denoise = $state(0.75);
  let prompt = $state("");
  let zoom = $state(1);
  let pan = $state({ x: 0, y: 0 });
  let spaceDown = $state(false);
  let viewport = $state<HTMLDivElement>();
  let panning = $state<{ id: number; startX: number; startY: number; origX: number; origY: number } | null>(null);
  let cursor = $state<{ x: number; y: number; scale: number; visible: boolean }>({ x: 0, y: 0, scale: 1, visible: false });
  let stroke: { id: number; x: number; y: number } | null = null;
  let frame: number | null = null;
  let disposed = false;
  const locked = $derived(blocked || busy);
  const cursorDiameter = $derived(Math.max(4, brushSize * cursor.scale));
  const button = "rounded border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-xs hover:bg-neutral-700 disabled:opacity-40";

  $effect(() => {
    if (!segmentationModels.includes(detector)) {
      detector = segmentationModels.find(n => /person.*seg|seg.*person/i.test(n)) ?? "";
    }
  });

  function draw() {
    if (!preview || !source || !mask) return;
    if (preview.width !== source.width) preview.width = source.width;
    if (preview.height !== source.height) preview.height = source.height;
    if (view === "cutout") {
      drawCutout(preview, source, mask);
      return;
    }
    const ctx = context(preview);
    ctx.clearRect(0, 0, preview.width, preview.height);
    if (view === "mask") {
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, preview.width, preview.height);
      ctx.drawImage(mask, 0, 0);
      return;
    }
    ctx.drawImage(source, 0, 0);
    if (!overlay || overlay.width !== source.width || overlay.height !== source.height) overlay = raster(source.width, source.height);
    const tint = context(overlay);
    tint.clearRect(0, 0, overlay.width, overlay.height);
    tint.save(); tint.fillStyle = "#f43f5e"; tint.fillRect(0, 0, overlay.width, overlay.height);
    tint.globalCompositeOperation = "destination-out"; tint.drawImage(mask, 0, 0); tint.restore();
    ctx.save(); ctx.globalAlpha = 0.45; ctx.drawImage(overlay, 0, 0); ctx.restore();
  }

  function queueDraw() {
    if (shown && !disposed && frame === null) frame = requestAnimationFrame(() => { frame = null; if (shown && !disposed) draw(); });
  }
  function releasePreview() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null; overlay = null;
    if (preview) { preview.width = 0; preview.height = 0; }
  }
  $effect(() => {
    if (!shown) { releasePreview(); return; }
    if (source && mask && preview && view) queueDraw();
  });
  onDestroy(() => { disposed = true; releasePreview(); });

  function resetView() {
    zoom = 1;
    pan = { x: 0, y: 0 };
  }
  function setZoom(nextZoom: number, pivotX = 0, pivotY = 0) {
    const next = Math.max(0.5, Math.min(6, Math.round(nextZoom * 100) / 100));
    if (next === zoom) return;
    const ratio = next / zoom;
    pan = {
      x: pivotX - (pivotX - pan.x) * ratio,
      y: pivotY - (pivotY - pan.y) * ratio,
    };
    zoom = next;
  }

  $effect(() => {
    if (!shown) {
      spaceDown = false;
      return;
    }
    function isEditableTarget(target: EventTarget | null) {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) return;
      if (e.code === "Space") {
        if (!e.repeat) spaceDown = true;
        e.preventDefault();
        return;
      }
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
      if (locked || !source) return;
      if (e.key === "[") {
        e.preventDefault();
        brushSize = Math.max(2, brushSize - (brushSize > 20 ? 6 : 2));
      } else if (e.key === "]") {
        e.preventDefault();
        brushSize = Math.min(200, brushSize + (brushSize >= 20 ? 6 : 2));
      } else if (!mod && e.key.toLowerCase() === "x") {
        e.preventDefault();
        brush = brush === "remove" ? "keep" : "remove";
      } else if (!mod && e.key === "0") {
        e.preventDefault();
        resetView();
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space") spaceDown = false;
    }
    function onBlur() { spaceDown = false; }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      spaceDown = false;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  });

  async function work(fn: () => Promise<void>) {
    if (locked) return;
    busy = true; message = "";
    try { await fn(); }
    catch (error) { if (!disposed) message = "操作失敗：" + (error instanceof Error ? error.message : String(error)); }
    finally { busy = false; }
  }

  export async function loadAsset(next: CreativeAsset, back: ((result: CreativeAsset) => Promise<void>) | null = null): Promise<boolean> {
    if (locked) return false;
    if (dirty && !window.confirm("更換圖片會清除目前未儲存的遮罩，確定繼續？")) return false;
    busy = true; message = "";
    try {
      const decoded = await loadRaster(next.image);
      const nextMask = next.mask ? await loadRaster(next.mask, decoded) : filledMask(decoded.width, decoded.height);
      const normalized = await rasterBlob(decoded);
      if (disposed) return false;
      source = decoded; mask = nextMask; overlay = null;
      asset = { name: next.name, image: normalized };
      applyBack = back;
      past = []; future = []; dirty = false;
      resetView();
      message = "已載入 " + decoded.width + " × " + decoded.height + " px；超過 4MP 的來源會等比例縮小。";
      queueDraw();
      return true;
    } catch (error) {
      message = "圖片載入失敗：" + String(error);
      return false;
    } finally { busy = false; }
  }

  async function useWorkspace() {
    if (locked || !canUseSource) return;
    try { await loadAsset({ name: "工作區圖片", image: await loadSourceImage() }); }
    catch (e) { message = String(e); }
  }
  function record() {
    if (!mask) return;
    past = [...past.slice(-23), alphaPixels(mask)];
    future = []; dirty = true;
  }
  function restore(value: Uint8Array) {
    if (!mask) return;
    setAlpha(mask, value); dirty = true; queueDraw();
  }
  function undo() {
    if (locked || !mask || !past.length) return;
    future = [...future.slice(-23), alphaPixels(mask)];
    const last = past[past.length - 1]; past = past.slice(0, -1); restore(last);
  }
  function redo() {
    if (locked || !mask || !future.length) return;
    past = [...past.slice(-23), alphaPixels(mask)];
    const next = future[future.length - 1]; future = future.slice(0, -1); restore(next);
  }
  function changeMask(op: "expand" | "contract" | "feather" | "invert" | "reset" | "empty") {
    if (locked || !mask) return;
    record();
    const values = alphaPixels(mask);
    if (op === "invert") for (let i = 0; i < values.length; i++) values[i] = 255-values[i];
    else if (op === "reset" || op === "empty") values.fill(op === "reset" ? 255 : 0);
    else { restore(filterAlpha(values, mask.width, mask.height, radius, op)); return; }
    restore(values);
  }
  function point(e: PointerEvent) {
    const rect = preview!.getBoundingClientRect();
    return { x: (e.clientX-rect.left) * preview!.width / rect.width,
      y: (e.clientY-rect.top) * preview!.height / rect.height };
  }
  function paint(a: { x: number; y: number }, b: { x: number; y: number }) {
    if (!mask) return;
    const ctx = context(mask); ctx.save();
    ctx.globalCompositeOperation = brush === "remove" ? "destination-out" : "source-over";
    if (brushHardness >= 99) {
      ctx.strokeStyle = "#fff"; ctx.fillStyle = "#fff";
      ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = brushSize;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x, b.y, brushSize / 2, 0, Math.PI*2); ctx.fill();
    } else {
      const r = Math.max(1, brushSize / 2);
      const innerR = r * (brushHardness / 100);
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const step = Math.max(1, brushSize * 0.15);
      const count = Math.ceil(dist / step);
      const stamp = (x: number, y: number) => {
        const grad = ctx.createRadialGradient(x, y, innerR, x, y, r);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      };
      if (count === 0) {
        stamp(b.x, b.y);
      } else {
        for (let i = 1; i <= count; i++) {
          const t = i / count;
          stamp(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        }
      }
    }
    ctx.restore();
    queueDraw();
  }
  function updateCursor(clientX: number, clientY: number) {
    if (!viewport || !preview || !preview.width) return;
    const vRect = viewport.getBoundingClientRect();
    const pRect = preview.getBoundingClientRect();
    const scale = pRect.width > 0 && preview.width > 0 ? pRect.width / preview.width : zoom;
    cursor = {
      x: clientX - vRect.left,
      y: clientY - vRect.top,
      scale,
      visible: true,
    };
  }
  function pointerDown(e: PointerEvent) {
    if (locked || !mask || e.button !== 0 || spaceDown || panning || stroke) return;
    e.preventDefault(); const p = point(e);
    updateCursor(e.clientX, e.clientY);
    record(); stroke = { id: e.pointerId, ...p };
    preview?.setPointerCapture(e.pointerId); paint(p, p);
  }
  function pointerMove(e: PointerEvent) {
    updateCursor(e.clientX, e.clientY);
    if (!stroke || stroke.id !== e.pointerId) return;
    const p = point(e); paint(stroke, p); stroke = { id: e.pointerId, ...p };
  }
  function endStroke(e: PointerEvent) {
    if (stroke?.id !== e.pointerId) return;
    stroke = null;
    if (preview?.hasPointerCapture(e.pointerId)) preview.releasePointerCapture(e.pointerId);
  }
  function viewportPointerDown(e: PointerEvent) {
    if (!source || panning) return;
    if (e.button === 1 || (spaceDown && e.button === 0)) {
      e.preventDefault();
      e.stopPropagation();
      panning = { id: e.pointerId, startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
      viewport?.setPointerCapture(e.pointerId);
    }
  }
  function viewportPointerMove(e: PointerEvent) {
    if (source) updateCursor(e.clientX, e.clientY);
    if (!panning || panning.id !== e.pointerId) return;
    pan = {
      x: panning.origX + (e.clientX - panning.startX),
      y: panning.origY + (e.clientY - panning.startY),
    };
  }
  function endPan(e: PointerEvent) {
    if (!panning || panning.id !== e.pointerId) return;
    panning = null;
    if (viewport?.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
  }
  function onWheel(e: WheelEvent) {
    if (!source || !viewport) return;
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const pivotX = e.clientX - (rect.left + rect.width / 2);
    const pivotY = e.clientY - (rect.top + rect.height / 2);
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoom(zoom * factor, pivotX, pivotY);
    requestAnimationFrame(() => updateCursor(e.clientX, e.clientY));
  }

  async function autoCutout() {
    await work(async () => {
      if (!source || !mask || !asset) throw new Error("請先選擇圖片");
      if (!inventoryReady || !segmentationModels.includes(detector)) throw new Error("請選擇已安裝的分割模型");
      if (!(await checkNodeAvailable("MooshieFaceDetect"))) throw new Error("缺少 MooshieFaceDetect 節點或 ComfyUI 未連線");
      const result = await novelaiCutoutReference(imageBytesToBase64(await blobBytes(asset.image)), detector, true);
      if (disposed) return;
      if (result.already_transparent) { message = "來源已包含透明背景；可直接使用筆刷細修。"; return; }
      if (!result.applied) throw new Error("分割模型未找到有效主體遮罩，原圖及原有遮罩已保留");
      const decoded = await loadRaster(new Blob([Uint8Array.from(atob(result.image), c => c.charCodeAt(0))],
        { type: "image/png" }), source);
      const next = relativeAlpha(alphaPixels(source), alphaPixels(decoded));
      record(); restore(next); view = "cutout";
      message = "已取得主體遮罩；可使用保留／移除筆刷修正。";
    });
  }

  async function currentAsset(): Promise<CreativeAsset> {
    if (!asset || !mask) throw new Error("請先選擇圖片");
    return { ...asset, mask: await rasterBlob(mask) };
  }
  async function cutoutBlob() {
    if (!source || !mask) throw new Error("請先選擇圖片");
    const output = raster(source.width, source.height);
    drawCutout(output, source, mask);
    return rasterBlob(output);
  }
  async function captureProject() {
    return { version: 1 as const, tool: "cutout" as const, asset: await currentAsset(),
      brush, brushSize, brushHardness, radius, view, denoise, prompt };
  }
  async function applySavedProject(raw: unknown) {
    if (locked) throw new Error("目前正在處理圖片");
    const draft = parseCutoutDraft(raw);
    busy = true;
    try {
      const decoded = await loadRaster(draft.asset.image);
      const decodedMask = await loadRaster(draft.asset.mask!, decoded);
      if (disposed) throw new Error("去背編輯器已關閉");
      source = decoded; mask = decodedMask; overlay = null;
      asset = { name: draft.asset.name, image: draft.asset.image };
      applyBack = null; past = []; future = []; dirty = false;
      brush = draft.brush; brushSize = draft.brushSize;
      brushHardness = draft.brushHardness ?? 100;
      radius = draft.radius;
      view = draft.view; denoise = draft.denoise; prompt = draft.prompt;
      resetView();
      queueDraw();
      message = "已載入去背作品；原圖與遮罩可繼續編輯。";
    } finally { busy = false; }
  }
  function restoreLegacyDraft() {
    if (locked || (source && !window.confirm("載入舊版草稿將取代目前編輯，確定繼續？"))) return;
    void (async () => {
      try {
        const draft = await loadCutoutDraft();
        if (!draft) { message = "尚未找到舊版去背草稿"; return; }
        await applySavedProject(draft);
        message = "已載入舊版草稿；可使用作品管理另存新作品。";
      } catch (error) { message = "舊版草稿載入失敗：" + String(error); }
    })();
  }
  function sendTo(target: CreativeImageTarget) {
    void work(async () => {
      if (!onSendImage) return;
      await onSendImage(await cutoutBlob(), target);
      message = "圖片已送往其他工具；原圖與遮罩保留。";
    });
  }
  function exportPng() {
    void work(async () => {
      if (await exportCreativePng(await cutoutBlob(), "mooshie-cutout.png")) {
        message = "已匯出透明 PNG"; dirty = false;
      }
    });
  }
  function exportMask() {
    void work(async () => {
      if (!mask) return;
      const out = grayscaleMask(mask.width, mask.height, alphaPixels(mask), true);
      if (await exportCreativePng(await rasterBlob(out), "mooshie-inpaint-mask.png")) message = "已匯出遮罩（白色＝重繪區）";
    });
  }
  function saveGallery() {
    void work(async () => {
      await saveCreativeGallery(await cutoutBlob(), "creative-cutout");
      message = "去背圖片已另存圖庫；透明 PNG 請使用匯出。"; dirty = false;
    });
  }
  function transfer() {
    void work(async () => { await onComposite(await currentAsset()); dirty = false; message = "已送往合成圖層"; });
  }
  function applyLayer() {
    void work(async () => {
      if (!applyBack) return;
      await applyBack(await currentAsset()); dirty = false;
      applyBack = null; message = "遮罩已套用至原合成圖層";
    });
  }
  function inpaint() {
    void work(async () => {
      if (!source || !mask) return;
      const values = alphaPixels(mask);
      if (!values.some(v => v < 255)) throw new Error("請先標記需要重繪的區域");
      await onInpaint(await rasterBlob(source),
        await rasterBlob(grayscaleMask(mask.width, mask.height, values, true)), denoise, prompt);
      message = "局部重繪完成；結果依原生儲存設定處理。";
    });
  }
</script>

<section class="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(245px,310px)]">
  <div class="min-w-0 space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3">
    <div class="flex flex-wrap items-center gap-2">
      <label class={button}>本地圖片<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={locked}
        onchange={e => { const f = e.currentTarget.files?.[0]; if (f) void loadAsset({name:f.name,image:f}); e.currentTarget.value=""; }}/></label>
      <button class={button} disabled={locked} onclick={() => pickAsset(async a => { await loadAsset(a); })}>從圖庫選擇</button>
      <button class={button} disabled={locked || !canUseSource} onclick={useWorkspace}>使用工作區圖片</button>
      <span class="flex-1"></span>
      <button class={button} disabled={locked || !past.length} onclick={undo}>復原</button>
      <button class={button} disabled={locked || !future.length} onclick={redo}>重做</button>
    </div>
    <CreativeProjectManager tool="cutout" defaultName="去背作品" disabled={locked} canSave={!!source} hasWork={!!source}
      capture={captureProject} restore={applySavedProject} />
    <details class="text-xs text-neutral-400"><summary class="cursor-pointer">舊版單份草稿</summary>
      <button class={button + " mt-2"} disabled={locked} onclick={restoreLegacyDraft}>載入舊版草稿</button>
    </details>
    {#if source}
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-1">
          {#each [{id:"overlay",label:"原圖＋遮罩"},{id:"cutout",label:"透明預覽"},{id:"mask",label:"保留遮罩（白＝保留）"}] as item}
            <button class={button + (view === item.id ? " !border-indigo-400 !bg-indigo-600/25" : "")}
              aria-pressed={view===item.id} onclick={() => view = item.id as typeof view}>{item.label}</button>
          {/each}
        </div>
        <div class="flex items-center gap-1 text-xs">
          <button class={button} aria-label="縮小去背畫布" onclick={() => setZoom(zoom / 1.25)}>−</button>
          <span class="min-w-12 text-center text-neutral-300">{Math.round(zoom * 100)}%</span>
          <button class={button} aria-label="放大去背畫布" onclick={() => setZoom(zoom * 1.25)}>+</button>
          <button class={button} onclick={resetView}>重設視圖</button>
        </div>
      </div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div bind:this={viewport}
        class="relative flex h-[58vh] min-h-48 items-center justify-center overflow-hidden rounded-lg border border-neutral-700 p-2 select-none"
        style="touch-action:none;background-color:#282828;background-image:repeating-conic-gradient(#414141 0% 25%,transparent 0% 50%);background-size:20px 20px"
        onwheel={onWheel}
        onpointerdown={viewportPointerDown}
        onpointermove={viewportPointerMove}
        onpointerup={endPan}
        onpointercancel={endPan}
        onpointerleave={() => { cursor = { ...cursor, visible: false }; }}>
        <div class="flex items-center justify-center"
          style={`transform: translate(${pan.x}px, ${pan.y}px) scale(${zoom}); transform-origin: center center;`}>
          <canvas bind:this={preview}
            class="max-h-[54vh] max-w-full object-contain {panning ? 'cursor-grabbing' : spaceDown ? 'cursor-grab' : locked ? 'cursor-not-allowed' : 'cursor-none'}"
            style="touch-action:none" role="img" aria-label="去背遮罩編輯畫布"
            onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={endStroke}
            onpointercancel={endStroke} onlostpointercapture={endStroke}></canvas>
        </div>
        {#if cursor.visible && !spaceDown && !panning && !locked}
          <div aria-hidden="true"
            class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 {brush === 'keep' ? 'border-emerald-400 bg-emerald-400/10' : 'border-rose-400 bg-rose-400/10'}"
            style={`left:${cursor.x}px;top:${cursor.y}px;width:${cursorDiameter}px;height:${cursorDiameter}px;`}>
            {#if brushHardness < 100}
              <div class="absolute inset-0 m-auto rounded-full border border-dashed {brush === 'keep' ? 'border-emerald-300/70' : 'border-rose-300/70'}"
                style={`width:${brushHardness}%;height:${brushHardness}%;`}></div>
            {/if}
          </div>
        {/if}
      </div>
      <p class="text-xs text-neutral-400">{asset?.name}｜{source.width} × {source.height} px｜紅色區域為移除／重繪範圍。快捷鍵：滾輪縮放、空白鍵拖曳平移、[ / ] 筆刷大小、X 切換保留／移除、Ctrl+Z 復原、0 重設視圖。</p>
    {:else}
      <div class="flex min-h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-700 text-sm text-neutral-400">
        <p>選擇人物、物件或其他需要編輯的圖片</p><p class="text-xs">先自動分割，再用筆刷修正，或直接手動畫遮罩。</p>
      </div>
    {/if}
    {#if message}<p role="status" class="rounded-lg bg-neutral-800 p-2 text-xs text-neutral-200">{message}</p>{/if}
  </div>
  <div class="min-w-0 space-y-4 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3 text-xs">
    <section class="space-y-2">
      <h4 class="text-sm font-semibold">1. 自動去背</h4>
      <select aria-label="分割模型" class="w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={detector} disabled={locked}>
        <option value="">選擇已安裝的分割模型</option>
        {#each segmentationModels as name}<option value={name}>{name}</option>{/each}
      </select>
      <div class="flex gap-2">
        <button class={button} disabled={locked} onclick={() => void work(refreshModels)}>重新整理模型</button>
        <button class="flex-1 rounded bg-indigo-600 px-2 py-2 font-medium text-white disabled:opacity-40"
          disabled={locked || !source || !inventoryReady || !detector || segmentationNodeReady === false || segmentationNodeReady === null} onclick={() => void autoCutout()}>{busy ? "處理中…" : "自動去背"}</button>
      </div>
      <p class="text-neutral-400">{!inventoryReady ? "尚未取得模型清單。" : !segmentationModels.length ? "未找到已安裝的分割模型，手動遮罩仍可用。" : segmentationNodeReady === false ? "缺少 MooshieFaceDetect 節點或後端未連線；仍可使用手動遮罩。" : segmentationNodeReady === null ? "正在確認 MooshieFaceDetect 節點…" : /face/i.test(detector) ? "提醒：目前選取的模型為臉部偵測（僅保留臉部區域）；全身去背請改用 person_seg 模型或手動筆刷。" : "分割類別取決於選用模型；目前保留偵測到的主要主體，不會自動下載。"}</p>
    </section>
    <section class="space-y-2 border-t border-neutral-800 pt-3">
      <h4 class="text-sm font-semibold">2. 遮罩細修</h4>
      <div class="grid grid-cols-2 gap-2">
        <button class={button + (brush==="keep"?" !border-indigo-400":"")} aria-pressed={brush==="keep"} disabled={locked || !source} onclick={() => brush="keep"}>保留筆刷</button>
        <button class={button + (brush==="remove"?" !border-indigo-400":"")} aria-pressed={brush==="remove"} disabled={locked || !source} onclick={() => brush="remove"}>移除筆刷</button>
      </div>
      <label class="block">筆刷大小：{brushSize} px<input class="w-full accent-indigo-500" type="range" min="2" max="200" bind:value={brushSize} disabled={locked}/></label>
      <label class="block">筆刷硬度：{brushHardness}%<input class="w-full accent-indigo-500" type="range" min="0" max="100" step="5" bind:value={brushHardness} disabled={locked}/></label>
      <label class="block">邊緣調整：{radius} px<input class="w-full accent-indigo-500" type="range" min="1" max="64" bind:value={radius} disabled={locked}/></label>
      <div class="grid grid-cols-3 gap-1">
        <button class={button} disabled={locked || !source} onclick={() => changeMask("expand")}>擴張保留</button>
        <button class={button} disabled={locked || !source} onclick={() => changeMask("contract")}>收縮保留</button>
        <button class={button} disabled={locked || !source} onclick={() => changeMask("feather")}>羽化</button>
        <button class={button} disabled={locked || !source} onclick={() => changeMask("invert")}>反轉</button>
        <button class={button} disabled={locked || !source} onclick={() => changeMask("reset")}>全部保留</button>
        <button class={button} disabled={locked || !source} onclick={() => changeMask("empty")}>全部移除</button>
      </div>
    </section>
    <section class="space-y-2 border-t border-neutral-800 pt-3">
      <h4 class="text-sm font-semibold">3. 使用結果</h4>
      <div class="grid grid-cols-2 gap-2">
        <button class={button} disabled={locked || !source} onclick={exportPng}>匯出透明 PNG</button>
        <button class={button} disabled={locked || !source} onclick={exportMask}>匯出重繪遮罩</button>
        <button class={button} disabled={locked || !source} onclick={saveGallery}>另存圖庫</button>
        <button class={button} disabled={locked || !source} onclick={transfer}>送往圖片合成</button>
      </div>
      {#if applyBack}<button class="w-full rounded bg-indigo-600 p-2 text-white disabled:opacity-40" disabled={locked || !source} onclick={applyLayer}>套用遮罩至原圖層</button>{/if}
      {#if onSendImage}
        <div class="flex flex-wrap items-center gap-1">
          <span class="text-neutral-400">送往：</span>
          {#each CREATIVE_RASTER_TARGETS as target}
            <button class={button} disabled={locked || !source} onclick={() => sendTo(target.id)}>{target.label}</button>
          {/each}
        </div>
      {/if}
      <details class="rounded border border-neutral-800 p-2">
        <summary class="cursor-pointer">局部重繪（白色遮罩區）</summary>
        <textarea aria-label="重繪提示詞" placeholder="留空沿用目前提示詞" rows="2" class="mt-2 w-full rounded bg-neutral-800 p-2" bind:value={prompt} disabled={locked}></textarea>
        <label>重繪強度 {Math.round(denoise*100)}%<input class="w-full accent-indigo-500" type="range" min="0.1" max="1" step="0.05" bind:value={denoise} disabled={locked}/></label>
        <button class="w-full rounded bg-indigo-600 p-2 text-white disabled:opacity-40" disabled={locked || !source || !canInpaint} onclick={inpaint}>執行局部重繪</button>
        <p class="mt-1 text-neutral-400">需要本地生圖模型；不改原分頁或原始圖片。</p>
      </details>
    </section>
  </div>
</section>
