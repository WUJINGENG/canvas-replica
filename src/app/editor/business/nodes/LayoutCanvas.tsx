/**
 * 排版画布（卡片内的静态预览）：容器框 + 零件轮廓。
 *
 * 现在做什么：把「待排的零件」画出来，让用户**看得见要排什么**（形状/尺寸对不对）。
 * 有排样结果时（阶段 3）按 placements 摆放；没有时按零件包围盒居中铺开预览。
 *
 * 坐标：零件 points 是 mm 世界坐标（可能离原点很远）→ 用包围盒归零再缩放，只做显示。
 */
import { useMemo } from "react";
import { V } from "@/shared/scopes";
import type { BusinessLayoutParams } from "../types";
import type { LayoutGroup } from "../flow/queries";

/** 容器/零件统一缩放到这个盒子里显示（SVG viewBox 尺寸，无单位）*/
const VIEW_W = 320;
const VIEW_H = 170;
const PAD = 6;

export function LayoutCanvas({
    group,
    params,
    emptyText,
}: {
    group: LayoutGroup | null;
    params: BusinessLayoutParams;
    emptyText: string;
}) {
    /** 把「容器框 + 该组所有零件」合成一个 viewBox */
    const scene = useMemo(() => {
        const parts = (group?.parts ?? []).filter((p) => p.points && p.points.length >= 3);
        if (!parts.length) return null;

        /* 所有零件点 + 容器框范围 */
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const part of parts) {
            for (const [x, y] of part.points ?? []) {
                if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
                if (x < minX) minX = x;
                if (y < minY) minY = y;
                if (x > maxX) maxX = x;
                if (y > maxY) maxY = y;
            }
        }
        if (!Number.isFinite(minX)) return null;

        /* 容器框也纳入视野（板材模式显示板框）*/
        const showBin = params.containerKind === "sheet";
        const binW = params.binWidth;
        const binH = params.binLength;
        const spanX = showBin ? Math.max(maxX - minX, binW) : maxX - minX;
        const spanY = showBin ? Math.max(maxY - minY, binH) : maxY - minY;
        const scale = Math.min((VIEW_W - PAD * 2) / Math.max(1, spanX), (VIEW_H - PAD * 2) / Math.max(1, spanY));

        /** 世界坐标 → SVG 坐标（y 翻转：mm 向上，SVG 向下）*/
        const toSvg = (x: number, y: number) => ({
            x: PAD + (x - minX) * scale,
            y: PAD + (spanY - (y - minY)) * scale,
        });

        return {
            scale,
            toSvg,
            bin: showBin
                ? (() => {
                      const a = toSvg(minX, minY);
                      const b = toSvg(minX + binW, minY + binH);
                      return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
                  })()
                : null,
            polys: parts.map((part) => ({
                rid: part.rid,
                d: (part.points ?? [])
                    .map(([x, y], i) => {
                        const p = toSvg(x, y);
                        return `${i === 0 ? "M" : "L"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
                    })
                    .join(" ") + " Z",
            })),
        };
    }, [group, params.containerKind, params.binWidth, params.binLength]);

    return (
        <div className="layout-canvas" {...V}>
            {!scene ? (
                <div className="layout-canvas-empty" {...V}>
                    {emptyText}
                </div>
            ) : (
                <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid meet" {...V}>
                    {/* 容器框（板材）*/}
                    {scene.bin ? (
                        <rect
                            x={scene.bin.x}
                            y={scene.bin.y}
                            width={scene.bin.w}
                            height={scene.bin.h}
                            fill="none"
                            stroke="var(--ink-faint)"
                            strokeDasharray="4 3"
                            strokeWidth={1}
                            {...V}
                        />
                    ) : null}
                    {/* 零件轮廓 */}
                    {scene.polys.map((poly) => (
                        <path key={poly.rid} d={poly.d} fill="var(--canvas-param-fill)" stroke="var(--accent)" strokeWidth={1} {...V} />
                    ))}
                </svg>
            )}
        </div>
    );
}
