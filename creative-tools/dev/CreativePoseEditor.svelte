<script lang="ts">
  import { untrack } from "svelte";
  import {
    createPosePerson, parseOpenPoseJson, renderPosePng, fitPosePerson, translatePosePerson, scalePosePerson, serializePoseDraft, hasVisiblePose, POSE_LIMBS, POSE_JOINT_LABELS,
    parsePoseFavorites, fitFavoritePose, movePoseJoint, mirrorPosePerson, mergePoseFavorites, POSE_FAVORITES_KEY, MAX_POSE_FAVORITES,
    type PosePerson, type PosePreset, type PoseFavorite,
  } from "../../utils/creativePose.js";

  interface Props {
    width: number;
    height: number;
    sourceUrl?: string | null;
    sourceSize?: { width: number; height: number } | null;
    busy?: boolean;
    shown?: boolean;
    canApply: boolean;
    availability?: string | null;
    canDetect: boolean;
    detectAvailability?: string | null;
    onPickImage: () => void;
    onLocalImage: (file: File) => void;
    onDetect: () => Promise<string>;
    onApply: (bytes: number[], strength: number, targetTab?: "new" | "current") => Promise<void>;
  }

  let {
    width, height, sourceUrl = null, sourceSize = null, busy = false, shown = true, canApply, availability = null,
    canDetect, detectAvailability = null, onPickImage, onLocalImage, onDetect, onApply,
  }: Props = $props();
  let people = $state<PosePerson[]>([untrack(() => createPosePerson(1, 0.5, 0.53, "standing", width / height))]);
  let activeId = $state(1);
  let preset = $state<PosePreset>("standing");
  let zoom = $state(1);
  let panX = $state(50);
  let panY = $state(50);
  let referenceVisible = $state(true);
  let applying = $state(false);
  let detecting = $state(false);
  let importing = $state(false);
  const locked = $derived(busy || detecting || applying || importing);
  let message = $state<string | null>(null);
  let svg: SVGSVGElement;
  let drag = $state<{ personId: number; jointIndex: number; recorded: boolean } | null>(null);
  let nextId = 2;
  let strength = $state(1);
  let fkEnabled = $state(true);
  let targetTab = $state<"new" | "current">("new");
  let favorites = $state<PoseFavorite[]>([]);
  let favoriteName = $state("");
  let favoriteCategory = $state("未分類");
  let favoriteFilter = $state("");
  let favoriteError = $state("");
  let favoriteId = $state("");
  const favoriteCategories = $derived([...new Set(favorites.map(item => item.category))].sort());
  const filteredFavorites = $derived(favorites.filter(item => !favoriteFilter || item.category === favoriteFilter));
  const selectedFavorite = $derived(favorites.find(item => item.id === favoriteId) ?? null);
  const favoritePreview = $derived(selectedFavorite ? fitFavoritePose(selectedFavorite, 1) : []);
  function refreshFavorites() {
    try {
      favorites = parsePoseFavorites(localStorage.getItem(POSE_FAVORITES_KEY));
      favoriteError = "";
      if (favoriteId && !favorites.some(item => item.id === favoriteId)) favoriteId = "";
      if (favoriteFilter && !favorites.some(item => item.category === favoriteFilter)) favoriteFilter = "";
    } catch (error) {
      favoriteError = "無法讀取姿勢收藏：" + String(error);
    }
  }
  function writeFavorites(change: (items: PoseFavorite[]) => PoseFavorite[]) {
    try {
      const updated = change(parsePoseFavorites(localStorage.getItem(POSE_FAVORITES_KEY)));
      const serialized = JSON.stringify(updated);
      parsePoseFavorites(serialized);
      localStorage.setItem(POSE_FAVORITES_KEY, serialized);
      refreshFavorites();
      return true;
    } catch (error) {
      favoriteError = "無法儲存姿勢收藏：" + String(error);
      return false;
    }
  }
  function selectFavorite(id: string) {
    favoriteId = id;
    const item = favorites.find(entry => entry.id === id);
    if (item) { favoriteName = item.name; favoriteCategory = item.category; }
  }
  function saveFavorite(update = false) {
    if (locked || !hasVisiblePose(people)) return;
    const name = favoriteName.trim(), category = favoriteCategory.trim() || "未分類";
    if (!name) { favoriteError = "請輸入收藏名稱。"; return; }
    const id = update && selectedFavorite ? selectedFavorite.id : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const item: PoseFavorite = { id, name, category, aspect: width / height, pose: serializePoseDraft(people) };
    if (writeFavorites(items => {
      if (!update && items.length >= MAX_POSE_FAVORITES) throw new Error("收藏上限為 50 筆，請先移除不需要的收藏");
      return update ? items.map(entry => entry.id === id ? item : entry) : [...items, item];
    })) { favoriteFilter = ""; favoriteId = id; message = update ? "已更新姿勢收藏。" : "已收藏目前骨架。"; }
  }
  function renameFavorite() {
    if (locked || !selectedFavorite) return;
    const name = favoriteName.trim(), category = favoriteCategory.trim() || "未分類";
    if (!name) { favoriteError = "請輸入收藏名稱。"; return; }
    const id = favoriteId;
    if (writeFavorites(items => items.map(entry => entry.id === id ? { ...entry, name, category } : entry))) {
      favoriteFilter = ""; message = "已更新名稱與分類。";
    }
  }
  function applyFavorite() {
    if (locked || !selectedFavorite) return;
    remember();
    people = fitFavoritePose(selectedFavorite, width / height);
    nextId = people.length + 1;
    activeId = people[0]?.id ?? 0;
    zoom = 1;
    referenceVisible = false;
    message = "已套用收藏姿勢，可復原並繼續編輯。";
  }
  function deleteFavorite() {
    if (locked || !selectedFavorite || !confirm(`移除姿勢收藏「${selectedFavorite.name}」？`)) return;
    const id = favoriteId;
    if (writeFavorites(items => items.filter(entry => entry.id !== id))) {
      favoriteId = ""; favoriteName = ""; message = "已移除收藏；目前畫布不受影響。";
    }
  }
  type PoseSnapshot = { people: PosePerson[]; activeId: number; nextId: number };
  let past = $state<PoseSnapshot[]>([]);
  let future = $state<PoseSnapshot[]>([]);
  const presets: { id: PosePreset; label: string }[] = [
    { id: "standing", label: "站立" }, { id: "arms_up", label: "舉手" },
    { id: "walking", label: "走路" }, { id: "sitting", label: "坐姿" },
    { id: "kneeling", label: "跪姿" }, { id: "wave", label: "揮手" },
    { id: "looking_back", label: "回眸" }, { id: "running", label: "奔跑" },
  ];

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
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function exportFavorites() {
    refreshFavorites();
    if (!favorites.length) { favoriteError = "尚無可匯出的姿勢收藏。"; return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(favorites, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "mooshie-pose-favorites.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = `已匯出 ${favorites.length} 筆姿勢收藏。`;
  }

  async function importFavorites(file: File) {
    if (locked) return;
    favoriteError = "";
    try {
      const incoming = parsePoseFavorites(await file.text());
      let stats = { added: 0, skipped: 0 };
      if (writeFavorites(items => {
        const res = mergePoseFavorites(items, incoming);
        stats = { added: res.added, skipped: res.skipped };
        return res.merged;
      })) {
        message = `已匯入 ${stats.added} 筆姿勢收藏` + (stats.skipped ? `（略過 ${stats.skipped} 筆重複或超限）` : "。");
      }
    } catch (error) {
      favoriteError = "匯入收藏失敗：" + (error instanceof Error ? error.message : String(error));
    }
  }
  function snapshot(): PoseSnapshot {
    return { people: people.map(person => ({ ...person, joints: person.joints.map(joint => ({ ...joint })) })), activeId, nextId };
  }
  function remember() {
    past = [...past.slice(-29), snapshot()];
    future = [];
  }
  function restore(state: PoseSnapshot) {
    people = state.people.map(person => ({ ...person, joints: person.joints.map(joint => ({ ...joint })) }));
    activeId = state.activeId;
    nextId = state.nextId;
    drag = null;
    message = null;
  }
  function undo() {
    if (locked || !past.length) return;
    future = [...future, snapshot()];
    const state = past[past.length - 1];
    past = past.slice(0, -1);
    restore(state);
  }
  function redo() {
    if (locked || !future.length) return;
    past = [...past.slice(-29), snapshot()];
    const state = future[future.length - 1];
    future = future.slice(0, -1);
    restore(state);
  }
  function savePose() {
    if (locked || !people.length) return;
    const url = URL.createObjectURL(new Blob([serializePoseDraft(people)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "creative-pose.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = "已匯出可再次編輯的姿勢 JSON。";
  }
  function resizePerson(factor: number) {
    if (locked || !activePerson || activePerson.locked) return;
    remember();
    activePerson.joints = scalePosePerson(activePerson, factor);
  }

  const activePerson = $derived(people.find(p => p.id === activeId) ?? null);
  const viewWidth = $derived(width / zoom);
  const viewHeight = $derived(height / zoom);
  const viewX = $derived((width - viewWidth) * panX / 100);
  const viewY = $derived((height - viewHeight) * panY / 100);
  const view = $derived(`${viewX} ${viewY} ${viewWidth} ${viewHeight}`);

  function addPerson() {
    if (locked || people.length >= 20) return;
    remember();
    const id = nextId++;
    const cx = people.length % 2 === 0 ? 0.3 : 0.7;
    people.push(createPosePerson(id, cx, 0.53, preset, width / height));
    activeId = id;
    message = null;
  }

  function removePerson(id: number) {
    if (locked) return;
    remember();
    people = people.filter(p => p.id !== id);
    if (activeId === id) activeId = people[0]?.id ?? 0;
  }

  function setPreset(value: PosePreset) {
    if (locked || activePerson?.locked) return;
    remember();
    preset = value;
    const current = activePerson;
    if (!current) {
      const id = nextId++;
      people.push(createPosePerson(id, 0.5, 0.53, preset, width / height));
      activeId = id;
      return;
    }
    if (current.locked) return;
    const neck = current.joints[1];
    const fresh = createPosePerson(current.id, neck.x, neck.y + .23, preset, width / height);
    current.joints = fresh.joints;
    message = null;
  }

  function centerPerson() {
    if (locked || !activePerson || activePerson.locked) return;
    remember();
    activePerson.joints = fitPosePerson(activePerson);
    referenceVisible = false;
    zoom = 1;
    message = "已將選取人物等比例置中。若照片未拍到全身，請先補點並手動調整。";
  }

  function mirrorPerson() {
    if (locked || !activePerson || activePerson.locked) return;
    remember();
    activePerson.joints = mirrorPosePerson(activePerson);
    message = "已將選取人物水平鏡像翻轉。";
  }

  function restoreMissingJoints() {
    const current = activePerson;
    if (locked || !current || current.locked) return;
    remember();
    const neck = current.joints[1];
    const fallback = createPosePerson(current.id, neck.x, neck.y + .23, "standing", width / height);
    let count = 0;
    for (let i = 0; i < current.joints.length; i++) {
      if (current.joints[i].visible) continue;
      current.joints[i] = { ...fallback.joints[i] };
      count++;
    }
    message = count ? `已用預設站姿補上 ${count} 個未辨識關節（估計位置），可拖曳修正。` : "沒有需要補齊的關節。";
  }

  function shift(dx: number, dy: number) {
    if (locked || !activePerson || activePerson.locked) return;
    remember();
    activePerson.joints = translatePosePerson(activePerson, dx, dy);
  }

  function beginDrag(e: PointerEvent, personId: number, jointIndex: number) {
    const person = people.find(p => p.id === personId);
    if (locked || !person || !person.visible || person.locked) return;
    activeId = personId;
    drag = { personId, jointIndex, recorded: false };
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function moveDrag(e: PointerEvent) {
    if (locked || !drag) return;
    const person = people.find(p => p.id === drag!.personId);
    const matrix = svg.getScreenCTM();
    if (!person || !matrix) return;
    const local = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    if (!drag.recorded) { remember(); drag.recorded = true; }
    person.joints = movePoseJoint(person, drag.jointIndex, local.x / width, local.y / height, fkEnabled && !e.altKey);
  }

  function nudgeJoint(event: KeyboardEvent, personId: number, jointIndex: number) {
    if (locked || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    const person = people.find(item => item.id === personId);
    if (!person || person.locked || !person.visible) return;
    event.preventDefault();
    activeId = personId;
    remember();
    const point = person.joints[jointIndex];
    const step = event.shiftKey ? 0.025 : 0.005;
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    person.joints = movePoseJoint(person, jointIndex, point.x + dx, point.y + dy, fkEnabled && !event.altKey);
  }

  async function importJson(file: File) {
    if (locked) return;
    importing = true;
    message = null;
    try {
      const parsed = parseOpenPoseJson(await file.text());
      remember();
      people = parsed;
      nextId = parsed.length + 1;
      activeId = parsed[0].id;
      message = `已匯入 ${parsed.length} 個人物的關節座標，可繼續編輯。`;
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    } finally {
      importing = false;
    }
  }

  async function detectPhoto() {
    if (!sourceUrl || !sourceSize || locked || !canDetect) return;
    detecting = true;
    message = null;
    try {
      let parsed = parseOpenPoseJson(await onDetect());
      // The photo is displayed with SVG "meet" (letterboxed), not stretched
      // across the generation canvas. Map detected photo-relative keypoints
      // into that same visible rectangle before they become editable joints.
      if (sourceSize?.width && sourceSize.height) {
        const fit = Math.min(width / sourceSize.width, height / sourceSize.height);
        const photoWidth = sourceSize.width * fit;
        const photoHeight = sourceSize.height * fit;
        const left = (width - photoWidth) / 2;
        const top = (height - photoHeight) / 2;
        parsed = parsed.map(person => ({
          ...person,
          joints: person.joints.map(point => ({
            ...point,
            x: (left + point.x * photoWidth) / width,
            y: (top + point.y * photoHeight) / height,
          })),
        }));
      }
      remember();
      people = parsed;
      nextId = parsed.length + 1;
      activeId = parsed[0].id;
      referenceVisible = true;
      zoom = 1;
      message = `已從照片辨識 ${parsed.length} 個人物，可逐人拖曳關節調整。`;
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    } finally {
      detecting = false;
    }
  }

  async function apply() {
    if (!canApply || locked || !hasVisiblePose(people)) return;
    applying = true;
    message = null;
    try {
      await onApply(await renderPosePng(people, width, height), strength, targetTab);
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    } finally {
      applying = false;
    }
  }
</script>

<div class="flex h-full min-h-0 flex-col gap-3">
  <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 lg:grid-cols-[minmax(0,1fr)_minmax(240px,290px)]">
    <section class="min-w-0 space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-semibold">姿勢畫布</h3>
        <div class="flex items-center gap-2 text-xs">
          <span class="text-neutral-400">{width} × {height} px</span>
          <button class="rounded border border-neutral-700 px-2 py-1 disabled:opacity-40" disabled={locked || !past.length} onclick={undo}>復原</button>
          <button class="rounded border border-neutral-700 px-2 py-1 disabled:opacity-40" disabled={locked || !future.length} onclick={redo}>重做</button>
        </div>
      </div>
      <div class="mx-auto w-full overflow-hidden rounded-lg border border-neutral-700 bg-black" style={`aspect-ratio:${width}/${height};max-width:min(700px, ${Math.round(60 * width / height)}vh)`}>
      <svg bind:this={svg} xmlns="http://www.w3.org/2000/svg" viewBox={view}
        class="h-full w-full touch-none" role="img" aria-label="可編輯的多人骨架畫布"
        onpointermove={moveDrag} onpointerup={() => drag = null} onpointercancel={() => drag = null}>
        <rect x="0" y="0" {width} {height} fill="#000" />
        {#if sourceUrl && referenceVisible}
          <image href={sourceUrl} x="0" y="0" {width} {height} opacity="0.35" preserveAspectRatio="xMidYMid meet" />
        {/if}
        {#each people as person (person.id)}
          {#if person.visible}
            {#each POSE_LIMBS as limb}
              {@const start = person.joints[limb[0]]}
              {@const end = person.joints[limb[1]]}
              {#if start.visible && end.visible}
                <line x1={start.x * width} y1={start.y * height} x2={end.x * width} y2={end.y * height}
                  stroke={limb[2]} stroke-width={Math.max(3, Math.min(width, height) / 52)} stroke-linecap="round"
                  opacity={person.id === activeId ? 1 : 0.65} />
              {/if}
            {/each}
            {#each person.joints as joint, index}
              {#if joint.visible}
                <circle cx={joint.x * width} cy={joint.y * height}
                  r={Math.max(6, Math.min(width, height) / 65) / zoom}
                  fill={person.id === activeId ? "#fff" : "#c6c6c6"}
                  stroke={person.id === activeId ? "#6366f1" : "#222"}
                  stroke-width={Math.max(2, 3 / zoom)}
                  class={locked || person.locked ? "cursor-not-allowed" : "cursor-grab"}
                  role="button" tabindex={locked || person.locked ? -1 : 0}
                  aria-label={person.name + "｜" + POSE_JOINT_LABELS[index]}
                  aria-disabled={locked || person.locked}
                  onkeydown={(event) => nudgeJoint(event, person.id, index)}
                  onpointerdown={(event) => beginDrag(event, person.id, index)}>
                  <title>{person.name}｜{POSE_JOINT_LABELS[index]}</title>
                </circle>
              {/if}
            {/each}
          {/if}
        {/each}
      </svg>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-3">
          <label class="flex items-center gap-1"><input type="checkbox" bind:checked={referenceVisible} disabled={!sourceUrl || locked} /> 顯示參考照片</label>
          <label class="flex items-center gap-1" title="拖曳肩膀／手肘／骨盆／膝蓋／脖子時自動帶動子關節（按住 Alt 暫時單點微調）"><input type="checkbox" bind:checked={fkEnabled} disabled={locked} /> 骨架連動 (FK)</label>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button class="rounded border border-neutral-600 px-3 py-1.5 hover:bg-neutral-800 disabled:opacity-40" disabled={locked || !activePerson || activePerson.locked} onclick={mirrorPerson}>水平鏡像</button>
          <button class="rounded border border-neutral-600 px-3 py-1.5 hover:bg-neutral-800 disabled:opacity-40" disabled={locked || !activePerson || activePerson.locked} onclick={centerPerson}>人物置中</button>
        </div>
      </div>
      <p class="text-xs text-neutral-400">拖曳白色關節點調整姿勢，亦可按方向鍵微調、按 Alt 拖曳僅動單點、Ctrl+Z 復原。參考照片不會寫入生成用骨架。</p>
      <details class="rounded-lg border border-neutral-800 p-2 text-xs">
        <summary class="cursor-pointer text-neutral-300">畫布縮放與檢視</summary>
        <div class="mt-2 grid gap-2 sm:grid-cols-2">
          <label>縮放 {zoom.toFixed(1)} 倍<input class="block w-full accent-indigo-500" type="range" min="1" max="3" step=".25" bind:value={zoom} disabled={locked} /></label>
          <div class="flex items-center gap-2">
            <label class="flex-1">水平<input class="w-full accent-indigo-500" type="range" min="0" max="100" step="5" bind:value={panX} disabled={locked || zoom === 1} /></label>
            <label class="flex-1">垂直<input class="w-full accent-indigo-500" type="range" min="0" max="100" step="5" bind:value={panY} disabled={locked || zoom === 1} /></label>
          </div>
        </div>
      </details>
    </section>
    <div class="space-y-3">
      <section class="space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3">
        <h3 class="text-sm font-semibold">選擇姿勢</h3>
        <p class="text-xs text-neutral-400">使用預設姿勢，或從圖片辨識。</p>
        <div class="grid grid-cols-2 gap-2">
          {#each presets as item}
            {@const sample = createPosePerson(0, .5, .53, item.id, 1)}
            <button class="flex flex-col items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 p-2 text-xs hover:bg-neutral-700 disabled:opacity-40" disabled={locked || !!activePerson?.locked} onclick={() => setPreset(item.id)}>
              <svg viewBox="0 0 100 100" class="h-12 w-12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
                {#each POSE_LIMBS as [from,to,color]}
                  <line x1={sample.joints[from].x*100} y1={sample.joints[from].y*100} x2={sample.joints[to].x*100} y2={sample.joints[to].y*100} stroke={color}/>
                {/each}
              </svg>
              {item.label}
            </button>
          {/each}
        </div>
        <details class="rounded-lg border border-neutral-700 p-2 text-xs" ontoggle={event => { if (event.currentTarget.open) refreshFavorites(); }}>
          <summary class="cursor-pointer font-medium">姿勢收藏（{favorites.length}）</summary>
          <div class="mt-3 space-y-2">
            <label class="block">分類篩選
              <select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={favoriteFilter} onchange={() => favoriteId = ""} disabled={locked}>
                <option value="">全部分類</option>{#each favoriteCategories as category}<option value={category}>{category}</option>{/each}
              </select>
            </label>
            <label class="block">已收藏姿勢
              <select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" value={favoriteId} onchange={event => selectFavorite(event.currentTarget.value)} disabled={locked}>
                <option value="">選擇收藏</option>{#each filteredFavorites as item (item.id)}<option value={item.id}>{item.name}（{item.category}）</option>{/each}
              </select>
            </label>
            {#if selectedFavorite}
              <svg viewBox="0 0 100 100" class="mx-auto h-24 w-24 rounded bg-black" aria-label="收藏姿勢預覽" role="img">
                {#each favoritePreview.filter(person => person.visible) as person}
                  {#each POSE_LIMBS as [from,to,color]}
                    {#if person.joints[from].visible && person.joints[to].visible}
                      <line x1={person.joints[from].x*100} y1={person.joints[from].y*100} x2={person.joints[to].x*100} y2={person.joints[to].y*100} stroke={color} stroke-width="2" stroke-linecap="round"/>
                    {/if}
                  {/each}
                {/each}
              </svg>
              <button class="w-full rounded bg-indigo-600 px-2 py-2 font-medium disabled:opacity-40" onclick={applyFavorite} disabled={locked}>套用收藏姿勢</button>
            {/if}
            <label class="block">收藏名稱<input class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={favoriteName} maxlength="80" placeholder="例如：雙人合照" disabled={locked}/></label>
            <label class="block">分類<input class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={favoriteCategory} maxlength="40" placeholder="例如：日常" disabled={locked}/></label>
            <button class="w-full rounded border border-indigo-500 px-2 py-2 text-indigo-200 disabled:opacity-40" onclick={() => saveFavorite()} disabled={locked || !hasVisiblePose(people)}>收藏目前姿勢</button>
            {#if selectedFavorite}
              <div class="flex flex-wrap gap-2">
                <button class="rounded border border-neutral-700 px-2 py-1" onclick={renameFavorite} disabled={locked}>修改名稱／分類</button>
                <button class="rounded border border-neutral-700 px-2 py-1" onclick={() => {if (confirm("以目前骨架更新此收藏？")) saveFavorite(true);}} disabled={locked || !hasVisiblePose(people)}>更新骨架</button>
                <button class="text-red-300" onclick={deleteFavorite} disabled={locked}>移除收藏</button>
              </div>
            {/if}
            {#if favoriteError}<p role="alert" class="text-amber-300">{favoriteError}</p>{/if}
            <div class="grid grid-cols-2 gap-2 pt-1">
              <button class="rounded border border-neutral-700 px-2 py-1.5 hover:bg-neutral-800 disabled:opacity-40" onclick={exportFavorites} disabled={locked || !favorites.length}>匯出收藏包 JSON</button>
              <label class="cursor-pointer rounded border border-neutral-700 px-2 py-1.5 text-center hover:bg-neutral-800">匯入收藏包 JSON
                <input class="sr-only" type="file" accept=".json,application/json" disabled={locked} onchange={event => { const file = event.currentTarget.files?.[0]; if (file) void importFavorites(file); event.currentTarget.value = ""; }} />
              </label>
            </div>
            <p class="text-neutral-500">收藏保存在本機應用資料中，最多 50 筆；跨比例套用時會等比例縮放。套用後仍可復原。</p>
          </div>
        </details>
        <div class="space-y-2 border-t border-neutral-800 pt-3">
          <p class="text-xs font-medium">從照片取得姿勢</p>
          <div class="grid grid-cols-2 gap-2 text-xs">
            <button class="rounded-lg border border-neutral-600 bg-neutral-800 px-2 py-2 hover:bg-neutral-700 disabled:opacity-40" disabled={locked} onclick={onPickImage}>從圖庫選擇</button>
            <label class="cursor-pointer rounded-lg border border-neutral-600 bg-neutral-800 px-2 py-2 text-center hover:bg-neutral-700">本地上傳<input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={locked} onchange={event => {const file = event.currentTarget.files?.[0]; if (file) onLocalImage(file); event.currentTarget.value = "";}} /></label>
          </div>
          <button class="w-full rounded-lg border border-indigo-500/70 bg-indigo-600/15 px-3 py-2 text-xs text-indigo-200 hover:bg-indigo-600/25 disabled:opacity-40"
            disabled={!sourceUrl || !sourceSize || locked || !canDetect} onclick={detectPhoto}>{detecting ? "正在辨識人物關節…" : "辨識照片姿勢"}</button>
          {#if detectAvailability}<p role="status" class="text-xs text-amber-300">{detectAvailability}</p>{/if}
          {#if sourceUrl}<p class="text-xs text-neutral-400">已選擇參考照片；辨識失敗會保留目前骨架。</p>{:else}<p class="text-xs text-neutral-500">尚未選擇參考照片。</p>{/if}
        </div>
        {#if activePerson && activePerson.joints.some(joint => !joint.visible)}
          <div class="space-y-1 rounded-lg border border-amber-800/60 p-2"><button class="text-xs text-amber-200 disabled:opacity-40" onclick={restoreMissingJoints} disabled={locked || activePerson.locked}>補齊未辨識關節</button><p class="text-xs text-neutral-500">補點為估計位置，須手動確認。</p></div>
        {/if}
      </section>
      <details class="rounded-xl border border-neutral-700 bg-neutral-900/60 p-3">
        <summary class="cursor-pointer text-sm font-medium">進階設定與人物管理（{people.length}）</summary>
        <div class="mt-3 space-y-3 text-xs">
          <button class="w-full rounded border border-neutral-600 px-3 py-2 hover:bg-neutral-800 disabled:opacity-40" onclick={addPerson} disabled={locked || people.length >= 20}>新增人物</button>
          {#each people as person (person.id)}
            <div class="flex flex-wrap items-center gap-2 rounded-lg border p-2 {activeId === person.id ? 'border-indigo-500' : 'border-neutral-700'}">
              <button class="min-w-0 flex-1 truncate text-left" disabled={locked} onclick={() => activeId = person.id}>人物 {person.id}</button>
              <label><input type="checkbox" checked={person.visible} disabled={locked} onchange={e => { remember(); person.visible = e.currentTarget.checked; }} /> 顯示</label>
              <label><input type="checkbox" checked={person.locked} disabled={locked} onchange={e => { remember(); person.locked = e.currentTarget.checked; }} /> 鎖定</label>
              <button class="text-red-300" disabled={locked} onclick={() => removePerson(person.id)}>移除</button>
            </div>
          {/each}
          <div class="flex flex-wrap items-center gap-1">
            <span class="text-neutral-400">移動人物：</span>
            {#each [{dx:-.03,dy:0,label:"←"},{dx:0,dy:-.03,label:"↑"},{dx:0,dy:.03,label:"↓"},{dx:.03,dy:0,label:"→"}] as move}
              <button class="rounded border border-neutral-600 px-3 py-1 disabled:opacity-40" onclick={() => shift(move.dx,move.dy)} disabled={locked || !activePerson || activePerson.locked}>{move.label}</button>
            {/each}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-neutral-400">人物縮放：</span>
            <button class="rounded border border-neutral-600 px-3 py-1.5 disabled:opacity-40" onclick={() => resizePerson(.9)} disabled={locked || !activePerson || activePerson.locked}>縮小</button>
            <button class="rounded border border-neutral-600 px-3 py-1.5 disabled:opacity-40" onclick={() => resizePerson(1.1)} disabled={locked || !activePerson || activePerson.locked}>放大</button>
          </div>
          <button class="w-full rounded border border-neutral-600 px-3 py-2 disabled:opacity-40" disabled={locked || !people.length} onclick={savePose}>匯出姿勢 JSON</button>
          <label class="block cursor-pointer rounded border border-neutral-600 px-3 py-2 text-center">匯入姿勢 JSON（COCO-18／BODY-25）
            <input class="sr-only" type="file" accept=".json,application/json" disabled={locked} onchange={event => {const file = event.currentTarget.files?.[0]; if (file) void importJson(file); event.currentTarget.value = "";}} />
          </label>
        </div>
      </details>
    </div>
  </div>
  <footer class="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
    <div class="min-w-0 flex-1 space-y-1 text-xs">
      {#if availability}<p class={canApply ? "text-neutral-400" : "text-amber-300"}>{availability}</p>{/if}
      {#if message}<p role="status" class="text-neutral-300">{message}</p>{/if}
      {#if !hasVisiblePose(people)}<p class="text-amber-300">請建立至少一個可見人體骨架。</p>{/if}
      <label class="block text-neutral-300">姿勢引導強度：{Math.round(strength * 100)}%<input class="mt-1 block max-w-48 w-full accent-indigo-500" type="range" min=".1" max="1" step=".05" bind:value={strength} disabled={locked}/></label>
      <label class="flex items-center gap-1.5 text-neutral-300"><input type="checkbox" checked={targetTab === "current"} onchange={e => targetTab = e.currentTarget.checked ? "current" : "new"} disabled={locked} /> 套用到目前分頁（可與 08 參考圖並用）</label>
      <p class="text-neutral-500">{targetTab === "current" ? "直接寫入目前工作分頁的姿勢控制設定，保留既有的提示詞與 08 參考圖。" : "帶入新的生圖分頁，保留原設定。"}手部／臉部細節受目前控制模型限制。</p>
    </div>
    <button class="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
      disabled={!canApply || locked || !hasVisiblePose(people)} onclick={apply}>{applying ? "準備中…" : "帶入生圖"}</button>
  </footer>
</div>
