/** Lightweight editable COCO-18 OpenPose geometry for creative-tools 22. */
export type PosePoint = { x: number; y: number; visible: boolean };
export type PosePerson = {
  id: number;
  name: string;
  joints: PosePoint[];
  visible: boolean;
  locked: boolean;
};
export type PosePreset = "standing" | "arms_up" | "walking" | "sitting" | "kneeling";

export const POSE_JOINT_LABELS = [
  "鼻", "頸", "右肩", "右肘", "右腕", "左肩", "左肘", "左腕",
  "右髖", "右膝", "右踝", "左髖", "左膝", "左踝",
  "右眼", "左眼", "右耳", "左耳",
] as const;

export const POSE_LIMBS: ReadonlyArray<readonly [number, number, string]> = [
  [1, 2, "#ff5500"], [2, 3, "#ffaa00"], [3, 4, "#ffff00"],
  [1, 5, "#aaff00"], [5, 6, "#55ff00"], [6, 7, "#00ff00"],
  [1, 8, "#00ff55"], [8, 9, "#00ffaa"], [9, 10, "#00ffff"],
  [1, 11, "#00aaff"], [11, 12, "#0055ff"], [12, 13, "#0000ff"],
  [1, 0, "#ff0000"], [0, 14, "#ff00aa"], [14, 16, "#ff0055"],
  [0, 15, "#aa00ff"], [15, 17, "#5500ff"],
];

export function createPosePerson(id: number, cx = 0.5, cy = 0.53, preset: PosePreset = "standing", aspect = 1): PosePerson {
  // All positions are normalized to the full composition, not a particular image size.
  const points: Array<[number, number]> = [
    [0, -.33], [0, -.23], [-.10, -.23], [-.15, -.05], [-.18, .10],
    [.10, -.23], [.15, -.05], [.18, .10],
    [-.075, .04], [-.09, .22], [-.10, .42],
    [.075, .04], [.09, .22], [.10, .42],
    [-.025, -.35], [.025, -.35], [-.06, -.34], [.06, -.34],
  ];
  if (preset === "arms_up") {
    points[3] = [-.16, -.40]; points[4] = [-.18, -.59];
    points[6] = [.16, -.40]; points[7] = [.18, -.59];
  } else if (preset === "walking") {
    points[3] = [-.13, -.02]; points[4] = [-.04, .10];
    points[6] = [.17, -.04]; points[7] = [.25, .05];
    points[9] = [-.19, .21]; points[10] = [-.29, .39];
    points[12] = [.16, .23]; points[13] = [.28, .41];
  } else if (preset === "sitting") {
    points[3] = [-.16, -.04]; points[4] = [-.10, .13];
    points[6] = [.16, -.04]; points[7] = [.10, .13];
    points[9] = [-.27, .12]; points[10] = [-.25, .37];
    points[12] = [.27, .12]; points[13] = [.25, .37];
  } else if (preset === "kneeling") {
    points[3] = [-.15, -.07]; points[4] = [-.08, .10];
    points[6] = [.15, -.07]; points[7] = [.08, .10];
    points[9] = [-.16, .27]; points[10] = [-.06, .36];
    points[12] = [.16, .27]; points[13] = [.06, .36];
  }
  // Keep the body proportions in pixel space on both portrait and landscape
  // canvases. Fit the entire preset inside the composition, rather than
  // clipping individual wrists/ankles (especially the raised-arms preset).
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const offsets = points.map(([x, y]) => [x / ratio, y] as const);
  const minX = Math.min(...offsets.map(p => p[0]));
  const maxX = Math.max(...offsets.map(p => p[0]));
  const minY = Math.min(...offsets.map(p => p[1]));
  const maxY = Math.max(...offsets.map(p => p[1]));
  const margin = 0.04;
  const scale = Math.min(1, (1 - margin * 2) / (maxX - minX), (1 - margin * 2) / (maxY - minY));
  const centerX = Math.max(margin - minX * scale, Math.min(1 - margin - maxX * scale, cx));
  const centerY = Math.max(margin - minY * scale, Math.min(1 - margin - maxY * scale, cy));
  return {
    id, name: `Person ${id}`, visible: true, locked: false,
    joints: offsets.map(([x, y]) => ({
      x: centerX + x * scale,
      y: centerY + y * scale,
      visible: true,
    })),
  };
}

/** Reposition the visible skeleton as a whole without distorting its proportions. */
export function fitPosePerson(person: PosePerson, margin = 0.08): PosePoint[] {
  const points = person.joints.filter(point => point.visible);
  if (!points.length) return person.joints;
  const minX = Math.min(...points.map(point => point.x));
  const maxX = Math.max(...points.map(point => point.x));
  const minY = Math.min(...points.map(point => point.y));
  const maxY = Math.max(...points.map(point => point.y));
  const extent = Math.max(maxX - minX, maxY - minY);
  if (extent < 0.001) return person.joints;
  const scale = (1 - 2 * margin) / extent;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return person.joints.map(point => point.visible ? {
    ...point, x: 0.5 + (point.x - centerX) * scale, y: 0.5 + (point.y - centerY) * scale,
  } : { ...point });
}

/** Bound the whole translation, not each visible joint individually. */
export function translatePosePerson(person: PosePerson, dx: number, dy: number): PosePoint[] {
  const visible = person.joints.filter(point => point.visible);
  if (!visible.length) return person.joints;
  const x = Math.max(-Math.min(...visible.map(p => p.x)), Math.min(1 - Math.max(...visible.map(p => p.x)), dx));
  const y = Math.max(-Math.min(...visible.map(p => p.y)), Math.min(1 - Math.max(...visible.map(p => p.y)), dy));
  return person.joints.map(point => ({
    ...point, x: Math.max(0, Math.min(1, point.x + x)), y: Math.max(0, Math.min(1, point.y + y)),
  }));
}

/** Scale a complete person about its visible bounding-box center without clipping joints. */
export function scalePosePerson(person: PosePerson, factor: number): PosePoint[] {
  if (!Number.isFinite(factor) || factor <= 0) throw new Error("人物縮放倍率無效");
  const visible = person.joints.filter(point => point.visible);
  if (!visible.length) return person.joints.map(point => ({ ...point }));
  const minX = Math.min(...visible.map(p => p.x)), maxX = Math.max(...visible.map(p => p.x));
  const minY = Math.min(...visible.map(p => p.y)), maxY = Math.max(...visible.map(p => p.y));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const limitX = maxX > minX ? 2 * Math.min(cx, 1 - cx) / (maxX - minX) : Infinity;
  const limitY = maxY > minY ? 2 * Math.min(cy, 1 - cy) / (maxY - minY) : Infinity;
  const scale = Math.min(factor, limitX, limitY);
  return person.joints.map(point => ({
    ...point,
    x: Math.max(0, Math.min(1, cx + (point.x - cx) * scale)),
    y: Math.max(0, Math.min(1, cy + (point.y - cy) * scale)),
  }));
}

/** JSON remains valid OpenPose COCO-18 and additionally retains editor flags. */
export function serializePoseDraft(people: PosePerson[]): string {
  return JSON.stringify({
    creative_pose_version: 1, canvas_width: 1, canvas_height: 1,
    people: people.map(person => ({
      name: person.name, visible: person.visible, locked: person.locked,
      pose_keypoints_2d: person.joints.flatMap(point => [point.x, point.y, point.visible ? 1 : 0]),
    })),
  }, null, 2);
}

export function hasVisiblePose(people: PosePerson[]): boolean {
  return people.some(person => person.visible && POSE_LIMBS.some(([a, b]) =>
    person.joints[a]?.visible && person.joints[b]?.visible));
}

export function parseOpenPoseJson(text: string): PosePerson[] {
  const value: unknown = JSON.parse(text);
  // ComfyUI POSE_KEYPOINT may wrap a single still-image result in a list.
  const frame = Array.isArray(value) && value.length === 1 ? value[0] : value;
  if (!frame || typeof frame !== "object" || Array.isArray(frame)) {
    throw new Error("姿勢 JSON 必須是物件或單張圖片的關節陣列");
  }
  const obj = frame as Record<string, unknown>;
  if (!Array.isArray(obj.people) || obj.people.length === 0) {
    throw new Error("姿勢 JSON 缺少 people 陣列或人物資料");
  }
  if (obj.people.length > 20) throw new Error("最多匯入 20 個人物");
  const width = Number(obj.canvas_width);
  const height = Number(obj.canvas_height);
  const editorDraft = obj.creative_pose_version === 1;
  const people = obj.people.map((raw, i) => {
    const person = raw as { pose_keypoints_2d?: unknown; name?: unknown; visible?: unknown; locked?: unknown };
    const data = person?.pose_keypoints_2d;
    if (!Array.isArray(data) || data.length !== 54 && data.length !== 75 ||
        !data.every(v => typeof v === "number" && Number.isFinite(v))) {
      throw new Error(`Person ${i + 1} 的 pose_keypoints_2d 必須是 COCO-18 或 BODY-25 數值陣列`);
    }
    const body25 = data.length === 75;
    const indices = body25
      ? [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]
      : Array.from({ length: 18 }, (_, n) => n);
    const normalized = indices.every(n => data[n * 3] <= 1 && data[n * 3 + 1] <= 1);
    if (!normalized && (!(width > 0) || !(height > 0))) {
      throw new Error("絕對座標姿勢 JSON 須提供 canvas_width 與 canvas_height，避免座標失真");
    }
    const joints = indices.map(n => {
      const x = data[n * 3] / (normalized ? 1 : width);
      const y = data[n * 3 + 1] / (normalized ? 1 : height);
      return {
        x: Math.max(0, Math.min(1, x)),
        y: Math.max(0, Math.min(1, y)),
        visible: data[n * 3 + 2] > 0,
      };
    });
    return {
      id: i + 1,
      name: editorDraft && typeof person.name === "string" && person.name.trim() ? person.name.slice(0, 80) : `Person ${i + 1}`,
      joints,
      visible: editorDraft ? person.visible !== false : true,
      locked: editorDraft ? person.locked === true : false,
    };
  });
  if (!editorDraft && !hasVisiblePose(people)) throw new Error("未辨識到可用的人體骨架，請更換照片或使用預設姿勢");
  return people;
}

export type PoseFavorite = { id: string; name: string; category: string; aspect: number; pose: string };
export const POSE_FAVORITES_KEY = "mooshie.creative.pose-favorites.v1";
export const MAX_POSE_FAVORITES = 50;

export function parsePoseFavorites(text: string | null): PoseFavorite[] {
  if (text === null) return [];
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || data.length > MAX_POSE_FAVORITES) throw new Error("姿勢收藏資料格式不正確");
  const ids = new Set<string>();
  return data.map((entry: PoseFavorite) => {
    if (!entry || typeof entry.id !== "string" || !entry.id || ids.has(entry.id) ||
        typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 80 ||
        typeof entry.category !== "string" || !entry.category.trim() || entry.category.length > 40 ||
        !Number.isFinite(entry.aspect) || entry.aspect <= 0 ||
        typeof entry.pose !== "string" || entry.pose.length > 100000) throw new Error("姿勢收藏資料格式不正確");
    const people = parseOpenPoseJson(entry.pose);
    if (!hasVisiblePose(people)) throw new Error("收藏中沒有可見姿勢");
    ids.add(entry.id);
    return entry;
  });
}

/** Fit the saved composition into another aspect ratio without stretching the skeleton. */
export function fitFavoritePose(favorite: PoseFavorite, aspect: number): PosePerson[] {
  if (!Number.isFinite(aspect) || aspect <= 0) throw new Error("畫布比例無效");
  const sx = Math.min(1, favorite.aspect / aspect);
  const sy = Math.min(1, aspect / favorite.aspect);
  return parseOpenPoseJson(favorite.pose).map(person => ({
    ...person, joints: person.joints.map(point => ({
      ...point, x: .5 + (point.x - .5) * sx, y: .5 + (point.y - .5) * sy,
    })),
  }));
}

export async function renderPosePng(people: PosePerson[], width: number, height: number): Promise<number[]> {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 64 || height < 64 ||
      width * height > 4096 * 4096) throw new Error("姿勢畫布尺寸不合法");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("無法建立姿勢畫布");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.lineCap = "round";
  const size = Math.max(3, Math.min(width, height) / 140);
  for (const person of people) {
    if (!person.visible) continue;
    ctx.lineWidth = size * 2.5;
    for (const [from, to, color] of POSE_LIMBS) {
      const a = person.joints[from], b = person.joints[to];
      if (!a.visible || !b.visible) continue;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(a.x * width, a.y * height);
      ctx.lineTo(b.x * width, b.y * height);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    for (const joint of person.joints) {
      if (!joint.visible) continue;
      ctx.beginPath();
      ctx.arc(joint.x * width, joint.y * height, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => b ? resolve(b) : reject(new Error("無法輸出骨架 PNG")), "image/png"));
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}
