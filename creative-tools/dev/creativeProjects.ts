/** Named, editable local Creative Tools projects. The legacy single-draft databases are never modified. */
export type CreativeProjectTool = "cutout" | "composite" | "comic" | "adjust";
export type CreativeProjectMeta = {
  id: string;
  tool: CreativeProjectTool;
  name: string;
  createdAt: number;
  updatedAt: number;
};

const DB_NAME = "mooshie-creative-projects-v1";
const META_STORE = "metadata";
const DATA_STORE = "content";

function openProjectsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(META_STORE, { keyPath: "id" });
      db.createObjectStore(DATA_STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("無法開啟作品資料庫"));
    request.onblocked = () => reject(new Error("作品資料庫正在使用，請關閉其他舊版視窗後重試"));
  });
}

function fromRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("作品資料庫讀取失敗"));
  });
}

function validName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) throw new Error("請輸入 1 至 80 字的作品名稱");
  return trimmed;
}

export async function listCreativeProjects(tool: CreativeProjectTool): Promise<CreativeProjectMeta[]> {
  const db = await openProjectsDb();
  try {
    const rows = await fromRequest(db.transaction(META_STORE, "readonly").objectStore(META_STORE).getAll()) as CreativeProjectMeta[];
    return rows.filter(item => item.tool === tool)
      .sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
  } finally { db.close(); }
}

export async function saveCreativeProject(tool: CreativeProjectTool, name: string, content: unknown, existingId: string | null = null): Promise<CreativeProjectMeta> {
  const title = validName(name);
  const db = await openProjectsDb();
  try {
    return await new Promise<CreativeProjectMeta>((resolve, reject) => {
      const tx = db.transaction([META_STORE, DATA_STORE], "readwrite");
      const id = existingId ?? crypto.randomUUID();
      const existing = tx.objectStore(META_STORE).get(id);
      let saved: CreativeProjectMeta | null = null;
      let reason: Error | null = null;
      existing.onsuccess = () => {
        const current = existing.result as CreativeProjectMeta | undefined;
        if (existingId && (!current || current.tool !== tool)) {
          reason = new Error("原作品已不存在，請改用「另存新作品」");
          tx.abort();
          return;
        }
        const now = Date.now();
        saved = { id, tool, name: title, createdAt: current?.createdAt ?? now, updatedAt: now };
        try {
          tx.objectStore(META_STORE).put(saved);
          tx.objectStore(DATA_STORE).put(content, id);
        } catch (error) {
          reason = error instanceof Error ? error : new Error(String(error));
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(saved!);
      tx.onabort = () => reject(reason ?? tx.error ?? new Error("作品儲存失敗，請檢查可用磁碟空間"));
      tx.onerror = () => { /* Report through onabort to avoid rejecting twice. */ };
    });
  } finally { db.close(); }
}

export async function loadCreativeProject(tool: CreativeProjectTool, id: string): Promise<unknown> {
  const db = await openProjectsDb();
  try {
    const tx = db.transaction([META_STORE, DATA_STORE], "readonly");
    const [meta, content] = await Promise.all([
      fromRequest(tx.objectStore(META_STORE).get(id)) as Promise<CreativeProjectMeta | undefined>,
      fromRequest(tx.objectStore(DATA_STORE).get(id)),
    ]);
    if (meta?.tool !== tool || content === undefined) throw new Error("選取的作品不存在或資料已損壞");
    return content;
  } finally { db.close(); }
}

export async function renameCreativeProject(tool: CreativeProjectTool, id: string, name: string): Promise<void> {
  const title = validName(name);
  const db = await openProjectsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, "readwrite");
      const req = tx.objectStore(META_STORE).get(id);
      let reason: Error | null = null;
      req.onsuccess = () => {
        const old = req.result as CreativeProjectMeta | undefined;
        if (!old || old.tool !== tool) {
          reason = new Error("找不到要重新命名的作品");
          tx.abort();
        } else tx.objectStore(META_STORE).put({ ...old, name: title, updatedAt: Date.now() });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(reason ?? tx.error ?? new Error("重新命名失敗"));
    });
  } finally { db.close(); }
}

export async function deleteCreativeProject(tool: CreativeProjectTool, id: string): Promise<void> {
  const db = await openProjectsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, DATA_STORE], "readwrite");
      const req = tx.objectStore(META_STORE).get(id);
      let reason: Error | null = null;
      req.onsuccess = () => {
        const existing = req.result as CreativeProjectMeta | undefined;
        if (!existing || existing.tool !== tool) {
          reason = new Error("找不到要刪除的作品");
          tx.abort();
        } else {
          tx.objectStore(META_STORE).delete(id);
          tx.objectStore(DATA_STORE).delete(id);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(reason ?? tx.error ?? new Error("刪除失敗"));
    });
  } finally { db.close(); }
}
