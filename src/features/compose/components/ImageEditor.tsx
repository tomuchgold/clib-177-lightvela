import { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { readBlockImageBase64, saveBlockImageEdit, resolveAssetPath } from "@/shared/api";
import type { Block } from "@/shared/types";

interface Props {
  block: Block;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * 图片编辑器：裁剪（拖拽选区）+ 画笔标注（颜色/线宽/撤销）
 * 全部在 canvas 上完成，保存时 toDataURL 交给后端替换块图片。
 */
export default function ImageEditor({ block, onClose, onSaved }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"annotate" | "text" | "crop">("annotate");
  const [color, setColor] = useState("#ff3b30");
  const [width, setWidth] = useState(4);
  const [fontSize, setFontSize] = useState(36);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(true);
  const undoStack = useRef<ImageData[]>([]);
  const drawing = useRef(false);
  const lastPt = useRef<{ x: number; y: number } | null>(null);
  const cropStart = useRef<{ x: number; y: number } | null>(null);
  const [cropRect, setCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // 加载链：①asset 协议（与页面图片显示同链路）→ ②base64 命令 → ③显示具体错误
    const loadVia = (src: string, label: string, next: (() => void) | null) => {
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        const cv = canvasRef.current!;
        cv.width = img.naturalWidth;
        cv.height = img.naturalHeight;
        cv.getContext("2d")!.drawImage(img, 0, 0);
        setBusy(false);
      };
      img.onerror = () => {
        if (cancelled) return;
        if (next) next();
        else {
          setLoadErr(`两种方式都加载失败（${label}）。块图片路径: ${block.imagePath ?? "(空)"}。可截图此提示反馈。`);
          setBusy(false);
        }
      };
      img.src = src;
    };
    (async () => {
      if (block.imagePath) {
        try {
          const abs = await resolveAssetPath(block.imagePath);
          loadVia(convertFileSrc(abs), "asset 协议", () =>
            loadVia(convertFileSrc(abs) + "?t=" + Date.now(), "asset 协议(带时间戳)", () => {
              setBusy(true);
              readBlockImageBase64(block.id)
                .then((d) => loadVia(d, "base64", null))
                .catch((e) => { setLoadErr(`图片文件读取失败: ${e}，路径: ${block.imagePath}`); setBusy(false); });
            }),
          );
          return;
        } catch { /* 落到 base64 */ }
      }
      try {
        const d = await readBlockImageBase64(block.id);
        loadVia(d, "base64", null);
      } catch (e) {
        setLoadErr(`读取图片失败: ${e}（块图片路径: ${block.imagePath ?? "(空)"}）`);
        setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [block.id]);

  // 显示缩放：CSS 宽度限制
  const scale = () => {
    const cv = canvasRef.current!;
    const disp = cv.getBoundingClientRect();
    return cv.width / disp.width;
  };

  const toCanvasPt = (e: React.MouseEvent) => {
    const cv = canvasRef.current!;
    const rect = cv.getBoundingClientRect();
    const s = scale();
    return {
      x: ((e.clientX - rect.left) * s),
      y: ((e.clientY - rect.top) * s),
    };
  };

  const pushUndo = () => {
    const cv = canvasRef.current!;
    try {
      undoStack.current.push(cv.getContext("2d")!.getImageData(0, 0, cv.width, cv.height));
      if (undoStack.current.length > 20) undoStack.current.shift();
    } catch { /* 忽略 */ }
  };

  const undo = () => {
    const cv = canvasRef.current!;
    const snap = undoStack.current.pop();
    if (snap) cv.getContext("2d")!.putImageData(snap, 0, 0);
  };

  const onDown = (e: React.MouseEvent) => {
    const pt = toCanvasPt(e);
    if (mode === "annotate") {
      pushUndo();
      drawing.current = true;
      lastPt.current = pt;
    } else if (mode === "text") {
      // 点击落点 → 键盘输入文字 → 画到图上（撤销栈支持）
      const text = prompt("输入要添加的文字（空=取消）：");
      if (!text) return;
      pushUndo();
      const ctx = canvasRef.current!.getContext("2d")!;
      ctx.fillStyle = color;
      ctx.font = `${fontSize}px "Microsoft YaHei", sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillText(text, pt.x, pt.y);
    } else {
      cropStart.current = pt;
      setCropRect(null);
    }
  };
  const onMove = (e: React.MouseEvent) => {
    const pt = toCanvasPt(e);
    if (mode === "annotate" && drawing.current) {
      const ctx = canvasRef.current!.getContext("2d")!;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(lastPt.current!.x, lastPt.current!.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastPt.current = pt;
    } else if (mode === "crop" && cropStart.current) {
      const s0 = cropStart.current;
      setCropRect({
        x: Math.min(s0.x, pt.x), y: Math.min(s0.y, pt.y),
        w: Math.abs(pt.x - s0.x), h: Math.abs(pt.y - s0.y),
      });
    }
  };
  const onUp = () => {
    drawing.current = false;
    lastPt.current = null;
    cropStart.current = null;
  };

  const applyCrop = () => {
    if (!cropRect || cropRect.w < 8 || cropRect.h < 8) return;
    pushUndo();
    const cv = canvasRef.current!;
    const r = cropRect;
    const tmp = document.createElement("canvas");
    tmp.width = Math.round(r.w);
    tmp.height = Math.round(r.h);
    tmp.getContext("2d")!.drawImage(cv, Math.round(r.x), Math.round(r.y), tmp.width, tmp.height, 0, 0, tmp.width, tmp.height);
    cv.width = tmp.width;
    cv.height = tmp.height;
    cv.getContext("2d")!.drawImage(tmp, 0, 0);
    setCropRect(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const dataUrl = canvasRef.current!.toDataURL("image/png");
      await saveBlockImageEdit(block.id, dataUrl);
      onSaved();
      onClose();
    } catch (e) {
      alert(`保存失败: ${e}`);
    } finally {
      setSaving(false);
    }
  };

  const dispScale = cropRect ? 1 / scale() : 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6">
      <div className="flex max-h-full flex-col rounded-xl border border-neutral-700 bg-neutral-900 p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-neutral-100">编辑图片</span>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as "annotate" | "text" | "crop")}
            className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 outline-none"
          >
            <option value="annotate">✏️ 画笔标注</option>
            <option value="text">🅰 添加文字</option>
            <option value="crop">✂️ 裁剪</option>
          </select>
          {mode === "annotate" && (
            <>
              {["#ff3b30", "#ffcc00", "#34c759", "#00c7be", "#ffffff", "#000000"].map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  style={{ background: c }}
                  className={`h-6 w-6 rounded-full border-2 ${color === c ? "border-sky-400" : "border-neutral-600"}`}
                  title={c}
                />
              ))}
              <select
                value={width}
                onChange={(e) => setWidth(parseInt(e.target.value, 10))}
                className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 outline-none"
              >
                <option value={2}>细</option>
                <option value={4}>中</option>
                <option value={8}>粗</option>
              </select>
              <button onClick={undo} className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-700">↩ 撤销</button>
            </>
          )}
          {mode === "text" && (
            <>
              {["#ff3b30", "#ffcc00", "#34c759", "#00c7be", "#ffffff", "#000000"].map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  style={{ background: c }}
                  className={`h-6 w-6 rounded-full border-2 ${color === c ? "border-sky-400" : "border-neutral-600"}`}
                  title={c}
                />
              ))}
              <select
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 outline-none"
              >
                <option value={24}>小字</option>
                <option value={36}>中字</option>
                <option value={60}>大字</option>
                <option value={96}>特大</option>
              </select>
              <button onClick={undo} className="rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-700">↩ 撤销</button>
            </>
          )}
          {mode === "crop" && (
            <button onClick={applyCrop} className="rounded bg-amber-700 px-2 py-1 text-xs text-white hover:bg-amber-600">
              应用裁剪
            </button>
          )}
          <span className="flex-1" />
          <button onClick={save} disabled={saving || busy} className="rounded bg-emerald-700 px-3 py-1 text-xs text-white hover:bg-emerald-600 disabled:opacity-50">
            {saving ? "保存中…" : "✓ 保存"}
          </button>
          <button onClick={onClose} className="rounded border border-neutral-600 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800">关闭</button>
        </div>
        <div ref={wrapRef} className="min-h-0 flex-1 overflow-auto rounded bg-neutral-800 p-2">
          {busy ? (
            <p className="p-8 text-center text-xs text-neutral-400">加载中…</p>
          ) : loadErr ? (
            <div className="p-8 text-center">
              <p className="text-sm text-red-400">⚠ {loadErr}</p>
              <button onClick={onClose} className="mt-3 rounded bg-neutral-700 px-3 py-1 text-xs text-neutral-200 hover:bg-neutral-600">关闭</button>
            </div>
          ) : (
            <div className="relative" style={{ maxWidth: 820 }}>
              <canvas
                ref={canvasRef}
                onMouseDown={onDown}
                onMouseMove={onMove}
                onMouseUp={onUp}
                onMouseLeave={onUp}
                style={{ maxWidth: 800, cursor: mode === "crop" ? "crosshair" : "crosshair" }}
                className="block rounded"
              />
              {cropRect && (
                <div
                  className="pointer-events-none absolute border-2 border-sky-400 bg-sky-400/10"
                  style={{
                    left: cropRect.x * dispScale,
                    top: cropRect.y * dispScale,
                    width: cropRect.w * dispScale,
                    height: cropRect.h * dispScale,
                  }}
                />
              )}
            </div>
          )}
        </div>
        <p className="mt-2 text-[10px] text-neutral-500">
          {mode === "crop"
            ? "在图上拖出矩形，点「应用裁剪」。"
            : mode === "text"
              ? "在图上点击落点 → 弹出输入框，用键盘输入文字后确认即画上图；可撤销。"
              : "按住鼠标画线。保存后原图被替换（旧文件保留在数据目录）。"}
        </p>
      </div>
    </div>
  );
}
