<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import {
    applyColorAdjustments, COLOR_ADJUSTMENT_CONTROLS, COLOR_ADJUSTMENT_PRESETS, DEFAULT_COLOR_ADJUSTMENTS,
    normalizeColorAdjustments, type ColorAdjustments,
  } from "../../utils/creativeAdjust.js";
  import {
    context, exportCreativePng, fitRasterSize, loadRaster, raster, rasterBlob, saveCreativeGallery,
    type CreativeImageSender, type CreativeImageTarget,
  } from "../../utils/creativeRaster.js";
  import CreativeProjectManager from "./CreativeProjectManager.svelte";

  interface Props {
    shown: boolean;
    canUseSource: boolean;
    sourceKey: { width: number; height: number } | null;
    sourceUrl: string | null;
    blocked: boolean;
    loadSourceImage: () => Promise<Blob>;
    onPickImage: () => void;
    onLocalImage: (file: File) => void;
    onSendImage?: CreativeImageSender;
  }
  let { shown, canUseSource, sourceKey, sourceUrl, blocked, loadSourceImage, onPickImage, onLocalImage, onSendImage }: Props = $props();
  let source = $state.raw<HTMLCanvasElement | null>(null);
  let originalSize = $state<{ width: number; height: number } | null>(null);
  let before = $state<HTMLCanvasElement>();
  let after = $state<HTMLCanvasElement>();
  let settings = $state<Required<ColorAdjustments>>({ ...DEFAULT_COLOR_ADJUSTMENTS });
  let previewMode = $state<"split" | "compare" | "before" | "after">("compare");
  let splitPos = $state(50);
  let loading = $state(false), busy = $state(false), message = $state("");
  const locked = $derived(blocked || loading || busy);
  let disposed = false, sourceEpoch = 0;
  let frame: number | null = null;
  const button = "rounded border border-neutral-700 bg-neutral-800 px-3 py-2 text-xs hover:bg-neutral-700 disabled:opacity-40";
  const changed = $derived(COLOR_ADJUSTMENT_CONTROLS.some(control => settings[control.key] !== 0));

  function clearCanvas(canvas?: HTMLCanvasElement | null) {
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
  function releasePreview() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    clearCanvas(before); clearCanvas(after);
  }
  function releaseSource() {
    releasePreview();
    clearCanvas(source);
    source = null; originalSize = null;
  }
  async function decodeSource(epoch: number) {
    loading = true; message = "";
    try {
      const blob = await loadSourceImage();
      if (disposed || epoch !== sourceEpoch) return;
      if (blob.size > 64 * 1024 * 1024) throw new Error("單張圖片不得超過 64 MB");
      const bitmap = await createImageBitmap(blob);
      try {
        if (disposed || epoch !== sourceEpoch) return;
        const size = fitRasterSize(bitmap.width, bitmap.height);
        const next = raster(size.width, size.height);
        context(next).drawImage(bitmap, 0, 0, size.width, size.height);
        source = next;
        originalSize = { width: bitmap.width, height: bitmap.height };
      } finally { bitmap.close(); }
    } catch (error) {
      if (!disposed && epoch === sourceEpoch) message = "無法載入圖片：" + String(error);
    } finally {
      if (!disposed && epoch === sourceEpoch) loading = false;
    }
  }
  $effect(() => {
    void sourceKey; void sourceUrl;
    const active = shown && canUseSource;
    const epoch = ++sourceEpoch;
    untrack(() => {
      releaseSource();
      loading = false;
      if (active) void decodeSource(epoch);
    });
    return () => { sourceEpoch++; };
  });
  function drawPreview() {
    if (!shown || !source || !before || !after || disposed) return;
    const scale = Math.min(1, 768 / Math.max(source.width, source.height));
    const w = Math.max(1, Math.round(source.width * scale)), h = Math.max(1, Math.round(source.height * scale));
    for (const canvas of [before, after]) {
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    }
    const sourceCtx = context(before), resultCtx = context(after);
    sourceCtx.clearRect(0, 0, w, h);
    sourceCtx.drawImage(source, 0, 0, w, h);
    const image = sourceCtx.getImageData(0, 0, w, h);
    applyColorAdjustments(image.data, w, h, { ...settings });
    resultCtx.putImageData(image, 0, 0);
  }
  $effect(() => {
    void source; void before; void after;
    for (const control of COLOR_ADJUSTMENT_CONTROLS) void settings[control.key];
    if (!shown) { untrack(releasePreview); return; }
    if (source && before && after && frame === null) frame = requestAnimationFrame(() => {
      frame = null;
      try { drawPreview(); } catch (error) { if (!disposed) message = "預覽失敗：" + String(error); }
    });
  });
  onDestroy(() => { disposed = true; sourceEpoch++; releaseSource(); });
  async function resultImage() {
    if (!source) throw new Error("尚未載入來源圖");
    const output = raster(source.width, source.height);
    try {
      const ctx = context(output);
      ctx.drawImage(source, 0, 0);
      const image = ctx.getImageData(0, 0, output.width, output.height);
      applyColorAdjustments(image.data, output.width, output.height, { ...settings });
      ctx.putImageData(image, 0, 0);
      return await rasterBlob(output);
    } finally { clearCanvas(output); }
  }
  async function work(action: (blob: Blob) => Promise<void>) {
    if (locked || !source) return;
    const epoch = sourceEpoch;
    busy = true; message = "";
    try {
      const blob = await resultImage();
      if (disposed || epoch !== sourceEpoch) return;
      await action(blob);
    } catch (error) { if (!disposed) message = "操作失敗：" + String(error); }
    finally { busy = false; }
  }
  async function captureProject(): Promise<unknown> {
    if (!source) throw new Error("請先載入圖片");
    return { version: 1 as const, tool: "adjust" as const, image: await rasterBlob(source),
      originalSize: originalSize ? { ...originalSize } : { width: source.width, height: source.height },
      settings: { ...settings }, previewMode };
  }
  async function applySavedProject(raw: unknown) {
    if (locked) throw new Error("色彩編輯器正在處理");
    const d = raw as { version?: number; tool?: string; image?: Blob;
      originalSize?: { width: number; height: number };
      settings?: ColorAdjustments; previewMode?: typeof previewMode } | null;
    if (!d || d.version !== 1 || d.tool !== "adjust" ||
      !(d.image instanceof Blob) || d.image.type !== "image/png" || d.image.size === 0 || d.image.size > 64 * 1024 * 1024 ||
      !d.originalSize || !Number.isInteger(d.originalSize.width) || !Number.isInteger(d.originalSize.height) ||
      d.originalSize.width < 1 || d.originalSize.height < 1 ||
      !d.settings || ["brightness", "contrast", "saturation", "temperature", "sharpness"].some(
        k => typeof d.settings?.[k as keyof ColorAdjustments] !== "number",
      ) ||
      !["split", "before", "after", "compare"].includes(d.previewMode ?? "")) {
      throw new Error("色彩作品格式不正確或已損壞");
    }
    const normalizedSettings = normalizeColorAdjustments(d.settings);
    const epoch = ++sourceEpoch;
    loading = true;
    try {
      const decoded = await loadRaster(d.image);
      if (disposed || epoch !== sourceEpoch) throw new Error("來源圖片已變更，請重新載入作品");
      releaseSource();
      source = decoded;
      originalSize = { ...d.originalSize };
      settings = normalizedSettings;
      previewMode = d.previewMode!;
      message = "已載入色彩作品；所有調整參數可繼續修改。";
    } finally { loading = false; }
  }
  function exportResult() {
    void work(async blob => {
      if (await exportCreativePng(blob, "creative-color.png")) message = "已匯出調整後 PNG。";
    });
  }
  function saveResult() {
    void work(async blob => { await saveCreativeGallery(blob, "creative-color"); message = "已另存至圖庫，原圖保留。"; });
  }
  function sendResult(target: CreativeImageTarget) {
    if (!onSendImage) return;
    void work(async blob => { await onSendImage?.(blob, target); if (!disposed) message = "已傳送調整後圖片。"; });
  }
  function dropImage(event: DragEvent) {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (!locked && file) onLocalImage(file);
  }
</script>

<div class="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
  <section class="min-w-0 space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3">
    <CreativeProjectManager tool="adjust" defaultName="色彩後製作品" disabled={locked} canSave={!!source} hasWork={!!source}
      capture={captureProject} restore={applySavedProject} />
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-sm font-semibold">色彩調整預覽</h3>
      <div class="flex flex-wrap gap-2">
        <button class={button} onclick={onPickImage} disabled={locked}>從圖庫選擇</button>
        <label class={button + " cursor-pointer"}>本地上傳<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={locked} onchange={event => {const file=event.currentTarget.files?.[0]; if(file) onLocalImage(file); event.currentTarget.value="";}}/></label>
      </div>
    </div>
    <div class="flex flex-wrap gap-1 text-xs">
      {#each [{id:"compare" as const,label:"左右對照"},{id:"split" as const,label:"滑動對比"},{id:"before" as const,label:"原圖"},{id:"after" as const,label:"調整後"}] as option}
        <button class="rounded border px-3 py-1.5 {previewMode===option.id ? 'border-indigo-400 bg-indigo-600/25' : 'border-neutral-700'}" aria-pressed={previewMode===option.id} onclick={() => previewMode=option.id} disabled={locked}>{option.label}</button>
      {/each}
    </div>
    <div role="group" aria-label="色彩調整來源圖片拖曳區" ondragover={event => event.preventDefault()} ondrop={dropImage}
      class="min-h-48 rounded-lg border border-dashed border-neutral-700 bg-neutral-950/70 p-2">
      {#if loading}<p class="p-4 text-center text-xs text-neutral-400" role="status">讀取來源圖片中…</p>{/if}
      {#if !source && !loading}<p class="p-6 text-center text-sm text-neutral-400">選擇或拖曳圖片至此，使用目前工作區圖片進行調整。</p>{/if}
      <div class:hidden={!source} class={previewMode === 'split' ? 'relative flex flex-col items-center gap-2' : previewMode === 'compare' ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1 gap-2'}>
        <div class={previewMode === 'split' ? 'relative inline-block overflow-hidden rounded' : 'contents'}>
          <div class:hidden={previewMode === "after"}
            class={previewMode === 'split' ? 'pointer-events-none absolute inset-0 z-10 overflow-hidden' : 'min-w-0 text-center'}
            style={previewMode === 'split' ? `clip-path: inset(0 ${100 - splitPos}% 0 0);` : undefined}>
            <canvas bind:this={before}
              class={previewMode === 'split' ? 'block max-h-[55vh] max-w-full object-contain' : 'mx-auto max-h-[55vh] max-w-full object-contain'}
              style="background:repeating-conic-gradient(#404040 0% 25%,#606060 0% 50%) 50% / 16px 16px" aria-label="色彩調整原圖"></canvas>
            {#if previewMode !== 'split'}<p class="mt-1 text-xs text-neutral-400">原圖</p>{/if}
          </div>
          <div class:hidden={previewMode === "before"} class={previewMode === 'split' ? 'relative text-center' : 'min-w-0 text-center'}>
            <canvas bind:this={after}
              class={previewMode === 'split' ? 'block max-h-[55vh] max-w-full object-contain' : 'mx-auto max-h-[55vh] max-w-full object-contain'}
              style="background:repeating-conic-gradient(#404040 0% 25%,#606060 0% 50%) 50% / 16px 16px" aria-label="色彩調整結果"></canvas>
            {#if previewMode !== 'split'}<p class="mt-1 text-xs text-neutral-400">調整後</p>{/if}
          </div>
          {#if previewMode === 'split'}
            <div aria-hidden="true" class="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-indigo-400 shadow" style={`left:${splitPos}%;`}></div>
          {/if}
        </div>
        {#if previewMode === 'split'}
          <label class="flex w-full max-w-md items-center gap-2 text-xs text-neutral-300">
            <span>原圖</span>
            <input aria-label="對比分割位置" class="flex-1 accent-indigo-500" type="range" min="0" max="100" step="1" bind:value={splitPos} />
            <span>調整後（{splitPos}%）</span>
          </label>
        {/if}
      </div>
    </div>
    {#if source && originalSize}
      <p class="text-xs text-neutral-400">輸出：{source.width} × {source.height} px，PNG 保留透明度。預覽使用縮小圖，匯出以輸出尺寸運算。</p>
      {#if source.width !== originalSize.width || source.height !== originalSize.height}
        <p class="text-xs text-amber-300">原圖 {originalSize.width} × {originalSize.height} px 超出本工具 4096 px／4MP 上限，輸出會等比例縮小；不覆蓋原圖。</p>
      {/if}
    {/if}
  </section>
  <section class="space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-sm font-semibold">色彩與銳化</h3>
      <button class={button} onclick={() => settings={...DEFAULT_COLOR_ADJUSTMENTS}} disabled={locked || !changed}>還原全部</button>
    </div>
    <p class="text-xs text-neutral-400">不需要生圖模型。調整只影響輸出，不變更原圖或生圖設定；點選非零數值可單項歸零。</p>
    <div class="grid grid-cols-3 gap-1.5">
      {#each COLOR_ADJUSTMENT_PRESETS as preset}
        <button class="rounded border border-neutral-700 bg-neutral-800 px-2 py-1 text-[11px] hover:bg-neutral-700 disabled:opacity-40"
          disabled={locked || !source} onclick={() => settings = { ...preset.settings }}>{preset.label}</button>
      {/each}
    </div>
    {#each COLOR_ADJUSTMENT_CONTROLS as control}
      <div class="block text-xs">
        <div class="flex items-center justify-between gap-2">
          <label for={`adjust-${control.key}`}>{control.label}</label>
          {#if settings[control.key] !== 0}
            <button type="button" class="text-indigo-300 hover:underline disabled:opacity-40" disabled={locked || !source}
              title="點擊歸零" onclick={() => settings[control.key] = 0}>{settings[control.key]} ↺</button>
          {:else}
            <span class="text-neutral-400">{settings[control.key]}</span>
          {/if}
        </div>
        <input id={`adjust-${control.key}`} aria-label={control.label} class="mt-1 w-full accent-indigo-500" type="range" min={control.min} max={control.max} step="1" bind:value={settings[control.key]} disabled={locked || !source}/>
      </div>
    {/each}
    <div class="grid grid-cols-2 gap-2 border-t border-neutral-800 pt-3">
      <button class="rounded bg-indigo-600 px-3 py-2 text-xs font-semibold hover:bg-indigo-500 disabled:opacity-40" onclick={exportResult} disabled={locked || !source}>匯出 PNG</button>
      <button class={button} onclick={saveResult} disabled={locked || !source}>另存圖庫</button>
    </div>
    {#if onSendImage}
      <div class="space-y-2 border-t border-neutral-800 pt-3">
        <p class="text-xs font-medium">繼續使用調整後圖片</p>
        <div class="grid grid-cols-2 gap-2">
          {#each [{id:"postprocess" as const,label:"AI 放大／臉修"},{id:"outpaint" as const,label:"擴圖"},{id:"cutout" as const,label:"去背"},{id:"composite" as const,label:"合成"},{id:"comic" as const,label:"漫畫"}] as target}
            <button class={button} onclick={() => sendResult(target.id)} disabled={locked || !source}>{target.label}</button>
          {/each}
        </div>
      </div>
    {/if}
    {#if busy}<p role="status" class="text-xs text-indigo-300">正在處理圖片…</p>{/if}
    {#if message}<p role="status" class="text-xs text-neutral-300">{message}</p>{/if}
  </section>
</div>
