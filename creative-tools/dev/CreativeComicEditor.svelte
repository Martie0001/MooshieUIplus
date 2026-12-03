<script lang="ts">
  import { onMount, onDestroy } from "svelte";
  import Konva from "konva";
  import GalleryPickerModal from "../gallery/GalleryPickerModal.svelte";
  import { loadOutputImageForGenerationInput } from "../../utils/galleryActions.js";
  import { saveToGalleryBytes } from "../../utils/api.js";
  import { listCreativeProjects } from "../../utils/creativeProjects.js";
  import { exportCreativePng, type CreativeImageSender, type CreativeImageTarget } from "../../utils/creativeRaster.js";
  import CreativeProjectManager from "./CreativeProjectManager.svelte";
  import { gallery } from "../../stores/gallery.svelte.js";
  import type { OutputImage } from "../../types/index.js";

  interface Props {
    canUseSource?: boolean;
    loadSourceImage?: () => Promise<Blob>;
    shown?: boolean;
    onSendImage?: CreativeImageSender;
  }
  let { canUseSource = false, loadSourceImage, shown = true, onSendImage }: Props = $props();

  type Layout = "single" | "2x1" | "1x2" | "2x2" | "1x4" | "4x1";
  type BubbleStyle = "round" | "rect" | "thought" | "shout" | "caption";
  type BubbleTail = "left" | "right" | "top-left" | "top-right" | "none";
  type Panel = { src: string | null; zoom: number; dx: number; dy: number };
  type Bubble = { id: number; x: number; y: number; w: number; h: number; text: string; style: BubbleStyle; fontSize: number; tail: BubbleTail; bold?: boolean };
  type Draft = { version: number; layout: Layout; panels: Panel[]; bubbles: Bubble[] };
  const sizes: Record<Layout, { w: number; h: number; cols: number; rows: number }> = {
    single: { w: 1100, h: 760, cols: 1, rows: 1 },
    "2x1": { w: 1100, h: 640, cols: 2, rows: 1 },
    "1x2": { w: 760, h: 1100, cols: 1, rows: 2 },
    "2x2": { w: 1100, h: 1100, cols: 2, rows: 2 },
    "1x4": { w: 1800, h: 480, cols: 4, rows: 1 },
    "4x1": { w: 700, h: 2000, cols: 1, rows: 4 },
  };
  const layouts: { id: Layout; label: string }[] = [
    { id: "single", label: "單張對話" }, { id: "2x1", label: "2 × 1 雙格" },
    { id: "1x2", label: "1 × 2 上下" }, { id: "2x2", label: "2 × 2 四格" },
    { id: "1x4", label: "1 × 4 橫式" }, { id: "4x1", label: "4 × 1 直式" },
  ];
  const styles: { id: BubbleStyle; label: string }[] = [
    { id: "round", label: "一般對話" }, { id: "rect", label: "方形對話" },
    { id: "thought", label: "思考" }, { id: "shout", label: "強調" },
    { id: "caption", label: "旁白" },
  ];
  const emptyPanel = (): Panel => ({ src: null, zoom: 1, dx: 0, dy: 0 });
  let layout = $state<Layout>("2x2");
  let panels = $state<Panel[]>(Array.from({ length: 4 }, emptyPanel));
  let bubbles = $state<Bubble[]>([]);
  let panelIndex = $state(0);
  let bubbleId = $state<number | null>(null);
  let galleryOpen = $state(false);
  let galleryTarget = $state(0);
  let status = $state("");
  let loading = $state(false);
  let viewWidth = $state(700);
  let viewHeight = $state(510);
  let stageHost: HTMLDivElement;
  let viewport: HTMLDivElement;
  let stage: Konva.Stage | null = null;
  let layer: Konva.Layer | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let nextId = 1;
  const cache = new Map<string, HTMLImageElement>();
  const spec = $derived(sizes[layout]);
  const scale = $derived(Math.min(1, Math.max(0.15, Math.min((viewWidth - 24) / spec.w, (viewHeight - 24) / spec.h))));
  const chosenBubble = $derived(bubbles.find(b => b.id === bubbleId) ?? null);
  const chosenPanel = $derived(panels[panelIndex] ?? emptyPanel());
  type HistoryEntry = { draft: Draft; panelIndex: number; bubbleId: number | null };
  let past = $state<HistoryEntry[]>([]);
  let future = $state<HistoryEntry[]>([]);
  function historyEntry(): HistoryEntry {
    return { draft: project(), panelIndex, bubbleId };
  }
  function remember() {
    past = [...past.slice(-23), historyEntry()];
    future = [];
  }
  function restoreHistory(entry: HistoryEntry) {
    applyDraft(entry.draft);
    panelIndex = Math.min(entry.panelIndex, panels.length - 1);
    bubbleId = bubbles.some(b => b.id === entry.bubbleId) ? entry.bubbleId : null;
  }
  function undo() {
    if (loading || !past.length) return;
    future = [...future, historyEntry()];
    const entry = past[past.length - 1];
    past = past.slice(0, -1);
    restoreHistory(entry);
    status = "已復原上一次編輯";
  }
  function redo() {
    if (loading || !future.length) return;
    past = [...past.slice(-23), historyEntry()];
    const entry = future[future.length - 1];
    future = future.slice(0, -1);
    restoreHistory(entry);
    status = "已重做上一次編輯";
  }

  function rectFor(i: number, targetLayout: Layout = layout) {
    const target = sizes[targetLayout];
    const margin = 18, gap = 14;
    const w = (target.w - margin * 2 - gap * (target.cols - 1)) / target.cols;
    const h = (target.h - margin * 2 - gap * (target.rows - 1)) / target.rows;
    return { x: margin + (i % target.cols) * (w + gap), y: margin + Math.floor(i / target.cols) * (h + gap), w, h };
  }
  function getImage(src: string): HTMLImageElement | null {
    const existing = cache.get(src);
    if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;
    const img = new Image();
    cache.set(src, img);
    img.onload = () => { if (cache.get(src) === img) draw(); };
    img.onerror = () => { if (cache.get(src) === img) { cache.delete(src); status = "圖片解碼失敗，請更換圖片"; } };
    img.src = src;
    return null;
  }
  function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }
  function updatePanel(patch: Partial<Panel>, target = panelIndex, record = true) {
    if (record) remember();
    panels = panels.map((p, i) => i === target ? { ...p, ...patch } : p);
  }
  function updateBubble(patch: Partial<Bubble>, record = true) {
    if (loading) return;
    if (record) remember();
    bubbles = bubbles.map(b => b.id === bubbleId ? { ...b, ...patch } : b);
  }
  function changeLayout(value: Layout) {
    if (loading || layout === value) return;
    const count = sizes[value].cols * sizes[value].rows;
    const discarded = panels.slice(count).filter(panel => !!panel.src).length;
    if (discarded && !window.confirm(`變更版型將移除超出新格數的 ${discarded} 張圖片；可用復原取回。所有對話文字會保留。確定變更？`)) return;
    remember();
    const previous = sizes[layout], next = sizes[value];
    // Keep speech text and map each bubble to its original panel where possible.
    // When the original panel was removed, keep the bubble on the new page.
    bubbles = bubbles.map(b => {
      let panel = 0, distance = Infinity;
      for (let i = 0; i < panels.length; i++) {
        const r = rectFor(i);
        const d = Math.hypot(b.x + b.w / 2 - r.x - r.w / 2, b.y + b.h / 2 - r.y - r.h / 2);
        if (d < distance) { panel = i; distance = d; }
      }
      const from = panel < count ? rectFor(panel) : {x: 0, y: 0, w: previous.w, h: previous.h};
      const to = panel < count ? rectFor(panel, value) : {x: 0, y: 0, w: next.w, h: next.h};
      const sx = to.w / from.w, sy = to.h / from.h;
      const w = clamp(b.w * sx, 20, next.w), h = clamp(b.h * sy, 20, next.h);
      return {
        ...b, w, h,
        x: clamp(to.x + (b.x - from.x) * sx, 0, Math.max(0, next.w - w)),
        y: clamp(to.y + (b.y - from.y) * sy, 0, Math.max(0, next.h - h - 42)),
        fontSize: clamp(Math.round(b.fontSize * Math.min(sx, sy)), 16, 72),
      };
    });
    layout = value;
    panels = Array.from({ length: count }, (_, i) => panels[i] ?? emptyPanel());
    panelIndex = Math.min(panelIndex, panels.length - 1);
    status = "版型已變更，對話文字保留，可再調整位置。";
  }
  function draw(showSelection = true) {
    if (!stage || !layer || !shown) return;
    const activeSources = new Set(panels.map(panel => panel.src));
    for (const [src] of cache) if (!activeSources.has(src)) cache.delete(src);
    stage.listening(!loading && showSelection);
    stage.width(spec.w);
    stage.height(spec.h);
    layer.destroyChildren();
    layer.add(new Konva.Rect({ width: spec.w, height: spec.h, fill: "#ffffff", listening: false }));
    panels.forEach((p, i) => {
      const r = rectFor(i);
      const selected = showSelection && panelIndex === i && bubbleId === null;
      const group = new Konva.Group({ x: r.x, y: r.y, clipX: 0, clipY: 0, clipWidth: r.w, clipHeight: r.h });
      layer!.add(group);
      group.add(new Konva.Rect({ x: 0, y: 0, width: r.w, height: r.h, fill: showSelection ? "#e5e7eb" : "#ffffff" }));
      if (p.src) {
        const img = getImage(p.src);
        if (img) {
          const fitted = Math.max(r.w / img.naturalWidth, r.h / img.naturalHeight) * p.zoom;
          const iw = img.naturalWidth * fitted, ih = img.naturalHeight * fitted;
          const cx = (r.w - iw) / 2, cy = (r.h - ih) / 2;
          const node = new Konva.Image({
            image: img, x: clamp(cx + p.dx, r.w - iw, 0), y: clamp(cy + p.dy, r.h - ih, 0),
            width: iw, height: ih, draggable: true,
          });
          node.on("dragmove", () => { node.position({ x: clamp(node.x(), r.w - iw, 0), y: clamp(node.y(), r.h - ih, 0) }); });
          node.on("dragend", () => {
            remember();
            panelIndex = i; bubbleId = null;
            panels = panels.map((item, k) => k === i ? { ...item, dx: node.x() - cx, dy: node.y() - cy } : item);
          });
          node.on("click tap", () => { panelIndex = i; bubbleId = null; });
          group.add(node);
        }
      } else if (showSelection) {
        group.add(new Konva.Text({
          x: 0, y: r.h / 2 - 26, width: r.w, text: "第 " + (i + 1) + " 格\n點選加入圖片",
          align: "center", fontSize: Math.max(15, Math.min(25, r.w / 15)), lineHeight: 1.5, fill: "#64748b",
        }));
      }
      // Panel outline stays above images but does not intercept dragging.
      group.add(new Konva.Rect({
        x: 0, y: 0, width: r.w, height: r.h, stroke: selected ? "#6366f1" : "#111827",
        strokeWidth: selected ? 5 : 3, listening: false,
      }));
      group.on("click tap", e => {
        if (!loading && (e.target.getClassName() === "Rect" || e.target.getClassName() === "Text")) {
          panelIndex = i; bubbleId = null;
          if (!p.src) openGallery(i);
        }
      });
    });
    bubbles.forEach((b) => {
      const g = new Konva.Group({ x: b.x, y: b.y, draggable: true });
      const chosen = showSelection && b.id === bubbleId;
      const common = { fill: b.style === "caption" ? "#fff8e7" : "#ffffff", stroke: chosen ? "#4f46e5" : "#111827", strokeWidth: chosen ? 5 : 3 };
      if (b.style === "round" || b.style === "thought") {
        g.add(new Konva.Ellipse({ x: b.w / 2, y: b.h / 2, radiusX: b.w / 2, radiusY: b.h / 2, ...common }));
      } else if (b.style === "shout") {
        g.add(new Konva.Star({ x: b.w / 2, y: b.h / 2, numPoints: 11, innerRadius: Math.min(b.w, b.h) * 0.37, outerRadius: Math.min(b.w, b.h) * 0.63, ...common }));
      } else {
        g.add(new Konva.Rect({ width: b.w, height: b.h, cornerRadius: b.style === "rect" ? 16 : 2, ...common }));
      }
      if (b.style !== "caption" && b.tail !== "none") {
        const isTop = b.tail === "top-left" || b.tail === "top-right";
        const isLeft = b.tail === "left" || b.tail === "top-left";
        const tx = isLeft ? b.w * 0.3 : b.w * 0.7;
        const points = isTop
          ? [tx - 16, 15, tx + (isLeft ? -42 : 42), -40, tx + 18, 15]
          : [tx - 16, b.h - 15, tx + (isLeft ? -42 : 42), b.h + 40, tx + 18, b.h - 15];
        g.add(new Konva.Line({ points, closed: true, fill: "#fff", stroke: "#111827", strokeWidth: 3 }));
      }
      if (b.style === "thought") {
        const isTop = b.tail === "top-left" || b.tail === "top-right";
        g.add(new Konva.Circle({ x: b.w * 0.25, y: isTop ? -24 : b.h + 24, radius: 10, fill: "#fff", stroke: "#111827", strokeWidth: 2 }));
        g.add(new Konva.Circle({ x: b.w * 0.16, y: isTop ? -40 : b.h + 40, radius: 5, fill: "#fff", stroke: "#111827", strokeWidth: 2 }));
      }
      g.add(new Konva.Text({
        x: b.w * 0.12, y: b.h * 0.11, width: b.w * 0.76, height: b.h * 0.78,
        text: b.text, align: "center", verticalAlign: "middle", wrap: "char",
        fontSize: b.fontSize, fontStyle: b.bold ? "bold" : "normal",
        fontFamily: "Microsoft JhengHei, Noto Sans CJK TC, sans-serif",
        fill: "#111827", lineHeight: 1.15,
      }));
      g.on("click tap", () => { bubbleId = b.id; });
      g.on("dragend", () => {
        remember();
        bubbleId = b.id;
        bubbles = bubbles.map(item => item.id === b.id ? {
          ...item, x: clamp(g.x(), 0, Math.max(0, spec.w - item.w)),
          y: clamp(g.y(), 0, Math.max(0, spec.h - item.h - 42)),
        } : item);
      });
      layer!.add(g);
    });
    layer.draw();
  }
  $effect(() => {
    if (!shown) {
      // Keep the editable draft but release decoded images and the hidden stage buffers.
      cache.clear();
      if (stage && layer) {
        layer.destroyChildren();
        stage.width(1); stage.height(1);
        layer.clear();
      }
      return;
    }
    void layout; void panels; void bubbles; void panelIndex; void bubbleId; void loading;
    draw();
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
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && bubbleId !== null) {
        e.preventDefault();
        deleteBubble();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  onMount(() => {
    stage = new Konva.Stage({ container: stageHost, width: spec.w, height: spec.h });
    layer = new Konva.Layer();
    stage.add(layer);
    resizeObserver = new ResizeObserver(() => {
      if (!viewport) return;
      if (viewport.clientWidth > 0) viewWidth = viewport.clientWidth;
      if (viewport.clientHeight > 0) viewHeight = viewport.clientHeight;
    });
    resizeObserver.observe(viewport);
    draw();
    // Preserve access to the old single-draft store, but do not silently replace newer named projects.
    void listCreativeProjects("comic").then(saved => {
      if (!saved.length) void restoreLocalDraft();
    }).catch(() => { /* The project manager reports database errors. */ });
  });
  onDestroy(() => { resizeObserver?.disconnect(); stage?.destroy(); stage = null; cache.clear(); });

  async function blobDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("檔案讀取失敗"));
      reader.readAsDataURL(blob);
    });
  }
  async function assignImage(blob: Blob, target: number) {
    if (!blob.type.startsWith("image/")) throw new Error("請選擇圖片檔案");
    if (blob.size > 30 * 1024 * 1024) throw new Error("單張圖片不得超過 30MB");
    const src = await blobDataUrl(blob);
    const img = new Image();
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("不支援的圖片")); img.src = src; });
    await img.decode();
    if (target >= panels.length) throw new Error("漫畫格數已變更，請重新選擇格子");
    updatePanel({ src, zoom: 1, dx: 0, dy: 0 }, target);
    if (shown) cache.set(src, img);
    status = "圖片已載入第 " + (target + 1) + " 格";
  }
  async function pickLocal(file: File | undefined) {
    if (!file || loading) return;
    const target = panelIndex;
    loading = true;
    try { await assignImage(file, target); } catch (e) { status = "本地圖片載入失敗：" + String(e); }
    finally { loading = false; }
  }
  export async function receiveImage(blob: Blob): Promise<boolean> {
    if (loading) return false;
    const empty = panels.findIndex(panel => !panel.src);
    const target = panels[panelIndex]?.src && empty !== -1 ? empty : panelIndex;
    if (panels[target]?.src && !window.confirm("目前漫畫格已有圖片，確定替換？")) return false;
    loading = true;
    try {
      await assignImage(blob, target);
      panelIndex = target; bubbleId = null;
      return true;
    } catch (e) {
      status = "圖片傳遞失敗：" + String(e);
      return false;
    } finally { loading = false; }
  }
  async function useWorkspaceImage() {
    if (loading || !canUseSource || !loadSourceImage) return;
    const target = panelIndex;
    loading = true;
    try { await assignImage(await loadSourceImage(), target); }
    catch (e) { status = "工作區圖片載入失敗：" + String(e); }
    finally { loading = false; }
  }
  function openGallery(target = panelIndex) {
    if (loading || target < 0 || target >= panels.length) return;
    panelIndex = target;
    bubbleId = null;
    galleryTarget = target;
    galleryOpen = true;
  }
  async function pickGallery(images: OutputImage[]) {
    const image = images[0];
    if (!image || loading) return;
    const target = galleryTarget;
    galleryOpen = false; loading = true;
    try {
      const loaded = await loadOutputImageForGenerationInput(image);
      await assignImage(new Blob([new Uint8Array(loaded.bytes)], { type: "image/png" }), target);
    } catch (e) { status = "圖庫圖片載入失敗：" + String(e); }
    finally { loading = false; }
  }
  function addBubble(style: BubbleStyle) {
    if (loading || bubbles.length >= 300) return;
    remember();
    const r = rectFor(panelIndex);
    const w = Math.min(360, r.w * 0.75), h = Math.min(180, r.h * 0.36);
    const id = nextId++;
    bubbles = [...bubbles, {
      id, x: r.x + Math.max(0, (r.w - w) / 2), y: r.y + 16, w, h,
      text: "輸入對話文字", style, fontSize: 35, tail: style === "caption" ? "none" : "left",
    }];
    bubbleId = id;
  }
  function swapPanel(offset: -1 | 1) {
    if (loading || panels.length < 2) return;
    const target = panelIndex + offset;
    if (target < 0 || target >= panels.length) return;
    remember();
    const next = panels.map(p => ({ ...p }));
    [next[panelIndex], next[target]] = [next[target], next[panelIndex]];
    panels = next;
    panelIndex = target;
    bubbleId = null;
    status = `已與第 ${target + 1} 格交換圖片。`;
  }
  function duplicateBubble() {
    if (loading || !chosenBubble || bubbles.length >= 300) return;
    remember();
    const id = nextId++;
    const copy: Bubble = {
      ...chosenBubble,
      id,
      x: clamp(chosenBubble.x + 24, 0, Math.max(0, spec.w - chosenBubble.w)),
      y: clamp(chosenBubble.y + 24, 0, Math.max(0, spec.h - chosenBubble.h - 42)),
    };
    bubbles = [...bubbles, copy];
    bubbleId = id;
    status = "已複製對話框。";
  }
  function deleteBubble() {
    if (loading || bubbleId === null) return;
    remember();
    bubbles = bubbles.filter(b => b.id !== bubbleId);
    bubbleId = null;
  }
  function project(): Draft { return { version: 1, layout, panels: panels.map(p => ({ ...p })), bubbles: bubbles.map(b => ({ ...b })) }; }
  function readProject(raw: unknown): Draft {
    if (!raw || typeof raw !== "object") throw new Error("草稿格式不正確");
    const d = raw as Draft;
    if (d.version !== 1 || !layouts.some(item => item.id === d.layout) || !Array.isArray(d.panels) || !Array.isArray(d.bubbles)) throw new Error("不支援的漫畫草稿");
    if (d.panels.length !== sizes[d.layout].cols * sizes[d.layout].rows || d.bubbles.length > 300) throw new Error("草稿圖層數量不正確");
    for (const p of d.panels) {
      if (p.src !== null && (typeof p.src !== "string" || !/^data:image\/(png|jpeg|webp);base64,/.test(p.src))) throw new Error("草稿圖片格式不支援");
      if (![p.zoom, p.dx, p.dy].every(Number.isFinite) || p.zoom < 1 || p.zoom > 3) throw new Error("草稿圖片縮放或座標不正確");
    }
    const ids = new Set<number>();
    for (const b of d.bubbles) {
      if (!b || !Number.isSafeInteger(b.id) || b.id < 1 || ids.has(b.id)) throw new Error("草稿對話框識別碼不正確");
      ids.add(b.id);
      if (!styles.some(s => s.id === b.style) || typeof b.text !== "string" || b.text.length > 5000 ||
          ![b.x, b.y, b.w, b.h, b.fontSize, b.id].every(Number.isFinite) || b.w < 20 || b.h < 20 ||
          !["left", "right", "top-left", "top-right", "none"].includes(b.tail) ||
          (b.bold !== undefined && typeof b.bold !== "boolean")) throw new Error("草稿對話框格式不正確");
    }
    return d;
  }
  function applyDraft(d: Draft) {
    layout = d.layout;
    panels = d.panels.map(panel => ({ ...panel }));
    bubbles = d.bubbles.map(bubble => ({ ...bubble }));
    nextId = Math.max(1, ...bubbles.map(b => b.id + 1));
    panelIndex = 0; bubbleId = null;
    cache.clear();
  }
  async function captureProject(): Promise<unknown> { return project(); }
  async function applySavedProject(raw: unknown) {
    if (loading) throw new Error("漫畫編輯器正在處理圖片");
    const draft = readProject(raw);
    loading = true;
    try {
      remember();
      applyDraft(draft);
      status = "已載入漫畫作品，圖片與對話可以繼續編輯。";
    } finally { loading = false; }
  }
  function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("mooshieui-comic-v1", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("drafts");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function restoreLocalDraft(manual = false) {
    if (manual && (loading || ((panels.some(p => p.src) || bubbles.length) &&
      !window.confirm("載入已儲存的草稿將取代目前漫畫；確定繼續？")))) return;
    if (manual) loading = true;
    const initialPanels = panels;
    const initialBubbles = bubbles;
    const initialLayout = layout;
    let db: IDBDatabase | undefined;
    try {
      db = await openDb();
      const store = db.transaction("drafts", "readonly").objectStore("drafts");
      const raw = await new Promise<unknown>((resolve, reject) => {
        const request = store.get("latest");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (raw) {
        // Do not replace edits made while automatic restoration was pending.
        if (!manual && (loading || panels !== initialPanels || bubbles !== initialBubbles || layout !== initialLayout)) return;
        const draft = readProject(raw);
        if (manual) remember();
        applyDraft(draft);
        status = "已還原上次儲存的漫畫草稿";
      } else if (manual) status = "尚未儲存漫畫草稿";
    } catch (e) { status = "無法還原本機草稿：" + String(e); }
    finally { db?.close(); if (manual) loading = false; }
  }
  function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = filename;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function exportProject() {
    if (loading) return;
    loading = true;
    try {
      const json = JSON.stringify(project());
      const filename = "mooshie-comic-project.json";
      if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
        const { save } = await import("@tauri-apps/plugin-dialog");
        const { writeTextFile } = await import("@tauri-apps/plugin-fs");
        const path = await save({ defaultPath: filename, filters: [{ name: "JSON", extensions: ["json"] }] });
        if (!path) return;
        await writeTextFile(path, json);
        status = "草稿已匯出至：" + path;
      } else {
        download(new Blob([json], { type: "application/json" }), filename);
        status = "已啟動草稿 JSON 下載";
      }
    } catch (e) {
      status = "草稿匯出失敗：" + String(e);
    } finally { loading = false; }
  }
  async function importProject(file: File | undefined) {
    if (!file || loading) return;
    loading = true;
    try {
      if (file.size > 150 * 1024 * 1024) throw new Error("草稿檔案過大");
      const draft = readProject(JSON.parse(await file.text()));
      remember();
      applyDraft(draft);
      status = "已匯入漫畫草稿";
    } catch (e) { status = "草稿匯入失敗：" + String(e); }
    finally { loading = false; }
  }
  async function renderPng(): Promise<string> {
    if (!stage) throw new Error("漫畫畫布尚未載入");
    // A restored JSON draft can contain image URLs whose decoding is not yet finished.
    // Wait for every populated panel rather than silently exporting blank panels.
    const expected = panels.map(p => p.src);
    const sources = [...new Set(expected.filter((src): src is string => !!src))];
    await Promise.all(sources.map(async src => {
      if (!cache.has(src)) getImage(src);
      const img = cache.get(src);
      if (!img) throw new Error("漫畫圖片無法載入");
      try { await img.decode(); } catch { throw new Error("漫畫圖片解碼失敗，請更換圖片後再匯出"); }
      if (!img.naturalWidth || !img.naturalHeight) throw new Error("漫畫圖片無效，已取消匯出");
    }));
    if (panels.length !== expected.length || panels.some((p, i) => p.src !== expected[i])) {
      throw new Error("圖片已變更，請重新匯出");
    }
    if (!stage) throw new Error("漫畫畫布已關閉");
    // Export without selection highlights or placeholder instructions.
    draw(false);
    try { return stage.toDataURL({ mimeType: "image/png", pixelRatio: 1 }); }
    finally { draw(); }
  }
  async function exportPng() {
    if (loading) return;
    loading = true;
    try {
      const src = await renderPng();
      const blob = await (await fetch(src)).blob();
      if (await exportCreativePng(blob, "mooshie-comic.png")) {
        status = "已匯出 PNG（" + spec.w + " × " + spec.h + "）";
      }
    } catch (e) { status = "PNG 匯出失敗：" + String(e); }
    finally { loading = false; }
  }
  async function sendTo(target: CreativeImageTarget) {
    if (loading || !onSendImage) return;
    loading = true;
    try {
      const image = await (await fetch(await renderPng())).blob();
      await onSendImage(image, target);
      status = "已將漫畫圖片送往下一工具；可編輯草稿保留。";
    } catch (e) { status = "圖片傳遞失敗：" + String(e); }
    finally { loading = false; }
  }
  async function saveGallery() {
    if (loading) return;
    loading = true;
    try {
      const imageBlob = await (await fetch(await renderPng())).blob();
      const bytes = Array.from(new Uint8Array(await imageBlob.arrayBuffer()));
      const timestamp = Date.now();
      const name = "comic-" + timestamp + ".png";
      const saved = await saveToGalleryBytes(bytes, name, "comic-" + timestamp);
      await gallery.addPersistedImage(saved);
      status = "已儲存到 MooshieUI 圖庫：" + name;
    } catch (e) { status = "儲存圖庫失敗：" + String(e); }
    finally { loading = false; }
  }
</script>

<section class="flex h-full min-h-0 flex-col gap-3 text-neutral-200">
  <CreativeProjectManager tool="comic" defaultName="漫畫作品" disabled={loading}
    canSave={true} hasWork={panels.some(p => !!p.src) || bubbles.length > 0}
    capture={captureProject} restore={applySavedProject} />
  <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 lg:grid-cols-[minmax(0,1fr)_minmax(230px,290px)]">
    <div class="flex min-w-0 flex-col gap-2">
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-900/60 p-2 text-xs">
        <span class="font-medium">漫畫畫布</span>
        <span class="text-neutral-400">{spec.w} × {spec.h} px　｜　{panels.filter(p => !!p.src).length}/{panels.length} 格已放圖</span>
        <div class="flex gap-1">
          <button class="rounded border border-neutral-600 px-2 py-1 disabled:opacity-40" disabled={loading || !past.length} onclick={undo}>復原</button>
          <button class="rounded border border-neutral-600 px-2 py-1 disabled:opacity-40" disabled={loading || !future.length} onclick={redo}>重做</button>
        </div>
      </div>
      <div bind:this={viewport} class="relative min-h-[420px] min-w-0 flex-1 overflow-auto rounded-xl border border-neutral-700 bg-neutral-950 p-3">
        <div class="mx-auto" style:width={(spec.w*scale)+'px'} style:height={(spec.h*scale)+'px'}>
          <div bind:this={stageHost} class="origin-top-left shadow-lg" style:width={spec.w+'px'} style:height={spec.h+'px'} style:transform={'scale('+scale+')'}></div>
        </div>
      </div>
      <p class="px-1 text-xs text-neutral-400">點選空白格加入圖片，拖曳圖片調整裁切；點選對話框編輯文字（Ctrl+Z 復原、Delete 刪除對話框）。</p>
    </div>
    <aside class="space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/70 p-3 text-xs">
      <div class="space-y-2">
        <p class="text-sm font-semibold">漫畫版型</p>
        <div class="grid grid-cols-2 gap-2">
          {#each layouts as item}
            <button aria-pressed={layout === item.id} disabled={loading} class="flex flex-col items-center gap-2 rounded-lg border p-2 disabled:opacity-40 {layout === item.id ? 'border-indigo-400 bg-indigo-600/20' : 'border-neutral-700 bg-neutral-800 hover:bg-neutral-700'}" onclick={() => changeLayout(item.id)}>
              <div class="grid h-9 w-12 gap-0.5 rounded bg-neutral-950 p-0.5" style:grid-template-columns={'repeat('+sizes[item.id].cols+',minmax(0,1fr))'} style:grid-template-rows={'repeat('+sizes[item.id].rows+',minmax(0,1fr))'}>
                {#each Array(sizes[item.id].cols*sizes[item.id].rows) as _}<span class="rounded-sm bg-neutral-500"></span>{/each}
              </div>
              {item.label}
            </button>
          {/each}
        </div>
      </div>
      <div class="space-y-2 border-t border-neutral-800 pt-3">
        <p class="text-sm font-semibold">圖片格子</p>
        <div class="grid grid-cols-4 gap-1">{#each panels as p,i}
          <button aria-pressed={panelIndex===i && bubbleId===null} disabled={loading} class="rounded border p-2 disabled:opacity-40 {panelIndex===i && bubbleId===null?'border-indigo-400 bg-indigo-600/30':'border-neutral-600 bg-neutral-800'}" onclick={() => { panelIndex=i; bubbleId=null; }}>{i+1}{p.src?' ✓':''}</button>
        {/each}</div>
        <p class="text-neutral-400">第 {panelIndex+1} 格 {chosenPanel.src ? "已放圖" : "尚未放圖"}</p>
        {#if panels.length > 1}
          <div class="grid grid-cols-2 gap-2">
            <button class="rounded border border-neutral-700 px-2 py-1 hover:bg-neutral-800 disabled:opacity-40" disabled={loading || panelIndex === 0} onclick={() => swapPanel(-1)}>← 與上一格對調</button>
            <button class="rounded border border-neutral-700 px-2 py-1 hover:bg-neutral-800 disabled:opacity-40" disabled={loading || panelIndex === panels.length - 1} onclick={() => swapPanel(1)}>與下一格對調 →</button>
          </div>
        {/if}
        <div class="grid grid-cols-2 gap-2">
          <button class="rounded-lg border border-neutral-600 bg-neutral-800 px-2 py-2 hover:bg-neutral-700 disabled:opacity-40" onclick={() => openGallery()} disabled={loading}>{chosenPanel.src ? "更換圖庫圖片" : "從圖庫選擇"}</button>
          <label class="cursor-pointer rounded-lg border border-neutral-600 bg-neutral-800 px-2 py-2 text-center hover:bg-neutral-700">本地上傳<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={loading} onchange={e => { void pickLocal(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }} /></label>
        </div>
        {#if canUseSource}<button class="w-full rounded border border-neutral-600 px-2 py-2 hover:bg-neutral-800 disabled:opacity-40" disabled={loading} onclick={() => void useWorkspaceImage()}>使用目前工作區圖片</button>{/if}
        {#if chosenPanel.src}
          <label class="block">圖片縮放：{Math.round(chosenPanel.zoom*100)}%
            <input type="range" min="1" max="3" step="0.05" value={chosenPanel.zoom} disabled={loading} onfocus={remember} oninput={e => updatePanel({zoom:Number(e.currentTarget.value),dx:0,dy:0}, panelIndex, false)} class="mt-1 w-full accent-indigo-500"/>
          </label>
          <div class="flex flex-wrap gap-2">
            <button class="rounded border border-neutral-700 px-2 py-1.5 disabled:opacity-40" disabled={loading} onclick={() => updatePanel({zoom:1,dx:0,dy:0})}>重設裁切</button>
            <button class="rounded border border-red-800 px-2 py-1.5 text-red-300 disabled:opacity-40" disabled={loading} onclick={() => updatePanel(emptyPanel())}>移除圖片</button>
          </div>
        {/if}
      </div>
      <div class="space-y-2 border-t border-neutral-800 pt-3">
        <div class="flex items-center justify-between gap-2"><p class="text-sm font-semibold">對話框</p><button class="rounded-lg border border-indigo-500/70 bg-indigo-600/20 px-3 py-2 text-indigo-200 hover:bg-indigo-600/30 disabled:opacity-40" disabled={loading || bubbles.length >= 300} onclick={() => addBubble("round")}>＋ 新增對話</button></div>
        <details><summary class="cursor-pointer text-neutral-400">其他對話樣式</summary>
          <div class="mt-2 grid grid-cols-2 gap-1">{#each styles.filter(item=>item.id!=="round") as item}
            <button class="rounded border border-neutral-600 bg-neutral-800 px-1 py-2 hover:bg-neutral-700 disabled:opacity-40" disabled={loading || bubbles.length >= 300} onclick={() => addBubble(item.id)}>{item.label}</button>
          {/each}</div>
        </details>
        {#if chosenBubble}
          <label class="block space-y-1">文字內容
            <textarea class="h-24 w-full rounded border border-neutral-600 bg-neutral-800 p-2" value={chosenBubble.text} disabled={loading} maxlength="5000" onfocus={remember} oninput={e => updateBubble({text:e.currentTarget.value}, false)}></textarea>
          </label>
          <label class="block space-y-1">樣式
            <select class="w-full rounded border border-neutral-600 bg-neutral-800 p-2" value={chosenBubble.style} disabled={loading} onchange={e => updateBubble({style:e.currentTarget.value as BubbleStyle})}>
              {#each styles as item}<option value={item.id}>{item.label}</option>{/each}
            </select>
          </label>
          <label class="block">字體大小：{chosenBubble.fontSize}
            <input type="range" min="16" max="72" value={chosenBubble.fontSize} disabled={loading} onfocus={remember} oninput={e => updateBubble({fontSize:Number(e.currentTarget.value)}, false)} class="w-full accent-indigo-500"/>
          </label>
          <label class="flex items-center gap-1.5"><input type="checkbox" checked={!!chosenBubble.bold} disabled={loading} onchange={e => updateBubble({bold:e.currentTarget.checked})} /> 粗體文字</label>
          <details class="rounded-lg border border-neutral-800 p-2">
            <summary class="cursor-pointer text-neutral-300">對話框進階設定</summary>
            <div class="mt-2 space-y-2">
              <label class="block">寬度：{Math.round(chosenBubble.w)}<input type="range" min="120" max="600" value={chosenBubble.w} disabled={loading} onfocus={remember} oninput={e => updateBubble({w:Number(e.currentTarget.value)}, false)} class="w-full accent-indigo-500"/></label>
              <label class="block">高度：{Math.round(chosenBubble.h)}<input type="range" min="90" max="360" value={chosenBubble.h} disabled={loading} onfocus={remember} oninput={e => updateBubble({h:Number(e.currentTarget.value)}, false)} class="w-full accent-indigo-500"/></label>
              <label class="block space-y-1">尾巴方向<select class="w-full rounded border border-neutral-600 bg-neutral-800 p-2" value={chosenBubble.tail} disabled={loading} onchange={e => updateBubble({tail:e.currentTarget.value as BubbleTail})}><option value="left">左下</option><option value="right">右下</option><option value="top-left">左上</option><option value="top-right">右上</option><option value="none">不顯示</option></select></label>
            </div>
          </details>
          <div class="grid grid-cols-2 gap-2">
            <button class="rounded border border-neutral-600 px-3 py-2 hover:bg-neutral-800 disabled:opacity-40" onclick={duplicateBubble} disabled={loading || bubbles.length >= 300}>複製對話框</button>
            <button class="rounded border border-red-700 px-3 py-2 text-red-300 hover:bg-red-950/40 disabled:opacity-40" onclick={deleteBubble} disabled={loading}>刪除此對話框</button>
          </div>
        {:else}<p class="text-neutral-400">選擇畫布中的對話框，即可調整文字。</p>{/if}
      </div>
    </aside>
  </div>
  <footer class="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
    <div class="flex flex-wrap items-center gap-2">
      <details class="text-xs"><summary class="cursor-pointer text-neutral-400">舊版草稿／JSON 匯入匯出</summary>
        <div class="mt-2 flex flex-wrap gap-2">
        <button class="rounded border border-neutral-600 px-2 py-1.5 disabled:opacity-40" onclick={() => void restoreLocalDraft(true)} disabled={loading}>載入舊版草稿</button><button class="rounded border border-neutral-600 px-2 py-1.5 disabled:opacity-40" onclick={exportProject} disabled={loading}>匯出 JSON</button><label class="cursor-pointer rounded border border-neutral-600 px-2 py-1.5">載入 JSON<input class="sr-only" type="file" accept=".json,application/json" disabled={loading} onchange={e => { void importProject(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }}/></label></div></details>
    </div>
    <div class="flex flex-wrap gap-2">
      {#if onSendImage}
        <details class="text-xs">
          <summary class="cursor-pointer rounded border border-neutral-600 px-3 py-2">送往其他工具</summary>
          <div class="mt-2 flex flex-wrap gap-1">
            {#each [{ id: "cutout" as const, label: "去背" }, { id: "composite" as const, label: "合成" },
                    { id: "postprocess" as const, label: "後製" }, { id: "outpaint" as const, label: "擴圖" }] as target}
              <button class="rounded border border-neutral-600 px-2 py-1.5 disabled:opacity-40" disabled={loading} onclick={() => void sendTo(target.id)}>{target.label}</button>
            {/each}
          </div>
        </details>
      {/if}
      <button class="rounded-lg border border-indigo-500 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-950/40 disabled:opacity-40" onclick={() => { void saveGallery(); }} disabled={loading}>儲存至圖庫</button>
      <button class="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40" onclick={() => { void exportPng(); }} disabled={loading}>{loading ? "處理中…" : "匯出 PNG"}</button>
    </div>
    {#if status}<p role="status" class="w-full text-xs text-neutral-300">{status}</p>{/if}
    <p class="w-full text-xs text-neutral-500">此工具適合快速單頁漫畫。草稿保留可編輯內容；完成圖片可存入圖庫，供原生多頁漫畫選用。</p>
  </footer>
  <GalleryPickerModal open={galleryOpen} title={"選擇第 "+(galleryTarget+1)+" 格的圖片"} onselect={images => { void pickGallery(images); }} onclose={() => galleryOpen=false}/>
</section>
