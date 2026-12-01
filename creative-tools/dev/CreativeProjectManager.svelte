<script lang="ts">
  import { onMount } from "svelte";
  import {
    deleteCreativeProject, listCreativeProjects, loadCreativeProject,
    renameCreativeProject, saveCreativeProject,
    type CreativeProjectMeta, type CreativeProjectTool,
  } from "../../utils/creativeProjects.js";

  interface Props {
    tool: CreativeProjectTool;
    defaultName: string;
    disabled: boolean;
    canSave: boolean;
    hasWork: boolean;
    capture: () => Promise<unknown>;
    restore: (content: unknown) => Promise<void>;
  }
  let { tool, defaultName, disabled, canSave, hasWork, capture, restore }: Props = $props();
  let projects = $state<CreativeProjectMeta[]>([]);
  let currentId = $state<string | null>(null);
  let name = $state("");
  let processing = $state(false);
  let loadingList = $state(false);
  let status = $state("");
  const locked = $derived(disabled || processing);
  const button = "rounded border border-neutral-600 px-2.5 py-1.5 text-xs hover:bg-neutral-800 disabled:opacity-40";

  onMount(() => { name = defaultName; void refresh(); });

  async function refresh() {
    loadingList = true;
    try { projects = await listCreativeProjects(tool); }
    catch (e) { status = "作品清單讀取失敗：" + String(e); }
    finally { loadingList = false; }
  }

  async function save(asNew: boolean) {
    if (locked || !canSave) return;
    processing = true; status = "";
    try {
      const content = await capture();
      const saved = await saveCreativeProject(tool, name, content, asNew ? null : currentId);
      currentId = saved.id;
      name = saved.name;
      await refresh();
      status = asNew ? "已另存新作品；原作品保留。" : "作品已儲存，下次可繼續編輯。";
    } catch (e) { status = "儲存失敗：" + String(e); }
    finally { processing = false; }
  }

  async function load(item: CreativeProjectMeta) {
    if (locked) return;
    if (hasWork && !window.confirm("載入「" + item.name + "」將取代目前畫布中尚未儲存的變更，確定繼續？")) return;
    processing = true; status = "";
    try {
      const content = await loadCreativeProject(tool, item.id);
      await restore(content);
      currentId = item.id;
      name = item.name;
      status = "已開啟「" + item.name + "」，可繼續編輯。";
    } catch (e) { status = "載入失敗：" + String(e); }
    finally { processing = false; }
  }

  async function rename() {
    if (locked || !currentId) return;
    processing = true; status = "";
    try {
      await renameCreativeProject(tool, currentId, name);
      await refresh();
      status = "作品已重新命名。";
    } catch (e) { status = "重新命名失敗：" + String(e); }
    finally { processing = false; }
  }

  async function remove(item: CreativeProjectMeta) {
    if (locked || !window.confirm("確定刪除作品「" + item.name + "」？此操作無法復原，畫布內容不會被刪除。")) return;
    processing = true; status = "";
    try {
      await deleteCreativeProject(tool, item.id);
      if (currentId === item.id) { currentId = null; name = defaultName; }
      await refresh();
      status = "作品已刪除；目前畫布未變更。";
    } catch (e) { status = "刪除失敗：" + String(e); }
    finally { processing = false; }
  }
</script>

<section class="space-y-2 rounded-lg border border-neutral-700 bg-neutral-950/50 p-2 text-xs" aria-label="作品管理">
  <div class="flex flex-wrap items-center gap-2">
    <label class="flex min-w-[140px] flex-1 items-center gap-2 text-neutral-300">作品名稱
      <input aria-label="作品名稱" type="text" maxlength="80" bind:value={name} disabled={locked}
        class="min-w-0 flex-1 rounded border border-neutral-600 bg-neutral-900 px-2 py-1.5 text-neutral-100" />
    </label>
    <button class={button + " !border-indigo-500"} disabled={locked || !canSave || !name.trim()} onclick={() => void save(false)}>{currentId ? "儲存修改" : "儲存作品"}</button>
    <button class={button} disabled={locked || !canSave || !name.trim()} onclick={() => void save(true)}>另存新作品</button>
    {#if currentId}<button class={button} disabled={locked || !name.trim()} onclick={() => void rename()}>重新命名</button>{/if}
  </div>
  <details>
    <summary class="cursor-pointer text-neutral-300">已儲存作品（{projects.length}）{loadingList ? "，讀取中…" : ""}</summary>
    <div class="mt-2 max-h-44 space-y-1 overflow-y-auto">
      {#if !projects.length}<p class="text-neutral-500">{tool === "adjust" ? "尚無儲存作品。" : "尚無儲存作品；舊版單份草稿可在下方開啟。"}</p>{/if}
      {#each projects as item (item.id)}
        <div class="flex flex-wrap items-center gap-2 rounded border border-neutral-800 p-2">
          <div class="min-w-0 flex-1">
            <p class="truncate" title={item.name}>{item.name}{item.id === currentId ? "（目前）" : ""}</p>
            <p class="text-neutral-500">{new Date(item.updatedAt).toLocaleString("zh-TW")}</p>
          </div>
          <button class={button} disabled={locked} onclick={() => void load(item)}>載入編輯</button>
          <button class={button + " text-red-300"} disabled={locked} onclick={() => void remove(item)}>刪除</button>
        </div>
      {/each}
    </div>
  </details>
  {#if status}<p role="status" class="text-neutral-300">{status}</p>{/if}
  <p class="text-neutral-500">作品僅保存在目前裝置的應用程式資料庫；不會同步其他電腦，也不會覆寫原圖。</p>
</section>
