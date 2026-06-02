import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/shared/PageHeader";
import { ChevronLeft, ChevronRight, Calendar as CalIcon } from "lucide-react";
import { useState, useMemo } from "react";
import { useVisibleProjects } from "@/lib/project-store";

export const Route = createFileRoute("/client/calendar")({
  head: () => ({ meta: [{ title: "Kalender — ProjectFlow" }] }),
  component: ClientCalendar,
});

const MONTH_NAMES = [
  "Januari","Februari","Maret","April","Mei","Juni",
  "Juli","Agustus","September","Oktober","November","Desember",
];

const DAY_NAMES = ["Sen","Sel","Rab","Kam","Jum","Sab","Min"];

function progressScheme(pct: number) {
  if (pct <= 39)  return { bg: "bg-red-50",    border: "border-red-200",    bar: "bg-red-500",    text: "text-red-500",    dot: "bg-red-500"    };
  if (pct <= 69)  return { bg: "bg-yellow-50",  border: "border-yellow-200", bar: "bg-yellow-400", text: "text-yellow-600", dot: "bg-yellow-400" };
  if (pct <= 89)  return { bg: "bg-blue-50",    border: "border-blue-200",   bar: "bg-blue-500",   text: "text-blue-500",   dot: "bg-blue-500"   };
  return            { bg: "bg-green-50",   border: "border-green-200",  bar: "bg-green-500",  text: "text-green-600",  dot: "bg-green-500"  };
}

function parseDate(str: string | undefined | null): Date | null {
  if (!str) return null;
  const [y, m, d] = str.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function mondayFirst(jsDay: number) {
  return (jsDay + 6) % 7;
}

function fmtDate(d: Date) {
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

function fmtShort(d: Date) {
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
}

function ClientCalendar() {
  const today = new Date();
  const [viewYear, setViewYear]   = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const projects = useVisibleProjects();

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
    setSelectedDay(null);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
    setSelectedDay(null);
  };

  const { cells } = useMemo(() => {
    const firstDow = mondayFirst(new Date(viewYear, viewMonth, 1).getDay());
    const dim      = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevDim  = new Date(viewYear, viewMonth, 0).getDate();
    const cells: { day: number; current: boolean }[] = [];
    for (let i = firstDow - 1; i >= 0; i--)
      cells.push({ day: prevDim - i, current: false });
    for (let d = 1; d <= dim; d++)
      cells.push({ day: d, current: true });
    while (cells.length < 42)
      cells.push({ day: cells.length - dim - firstDow + 1, current: false });
    return { cells };
  }, [viewYear, viewMonth]);

  // deadline map — satu kotak kalender bisa punya satu project (deadline di hari itu)
  const deadlineMap = useMemo(() => {
    const map: Record<number, typeof projects[0]> = {};
    for (const p of projects) {
      const dl = parseDate(p.deadline);
      if (dl && dl.getFullYear() === viewYear && dl.getMonth() === viewMonth) {
        map[dl.getDate()] = p;
      }
    }
    return map;
  }, [projects, viewYear, viewMonth]);

  // start map — tandai hari mulai project di kalender juga
  const startMap = useMemo(() => {
    const map: Record<number, typeof projects[0]> = {};
    for (const p of projects) {
      const st = parseDate(p.createdAt);
      if (st && st.getFullYear() === viewYear && st.getMonth() === viewMonth) {
        if (!deadlineMap[st.getDate()]) map[st.getDate()] = p;
      }
    }
    return map;
  }, [projects, viewYear, viewMonth, deadlineMap]);

  // Upcoming deadlines (90 hari ke depan)
  const upcoming = useMemo(() => {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const limit = new Date(now); limit.setDate(limit.getDate() + 90);
    return [...projects]
      .filter(p => {
        const dl = parseDate(p.deadline);
        return dl && dl >= now && dl <= limit;
      })
      .sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
  }, [projects]);

  const isToday = (day: number) =>
    day === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear();

  const selectedProject = selectedDay
    ? (deadlineMap[selectedDay] ?? startMap[selectedDay] ?? null)
    : null;

  type P = typeof projects[0];

  // Progress timeline — pakai createdAt sebagai tanggal mulai, deadline sebagai akhir
  function ProgressTimeline({ project }: { project: P }) {
    const startDate    = parseDate(project.createdAt) ?? (() => {
      // fallback: estimasi 20 hari sebelum deadline
      const dl = parseDate(project.deadline);
      if (!dl) return new Date();
      const d = new Date(dl); d.setDate(d.getDate() - 20); return d;
    })();
    const deadlineDate = parseDate(project.deadline);
    if (!deadlineDate) return null;

    const totalDays = Math.max(
      1,
      Math.round((deadlineDate.getTime() - startDate.getTime()) / 86400000)
    );
    const pct = project.progress ?? 0;

    // Buat titik checkpoint sesuai progress aktual
    const rawCheckpoints = [10, 20, 30, 40, 50, 60, 70, 75, 80, 85, 90, 95, 100];
    const checkpoints    = rawCheckpoints.filter(v => v <= pct + 5);
    if (checkpoints.length === 0 && pct > 0) checkpoints.push(pct);

    const scheme = progressScheme(pct);

    return (
      <div className="mt-4 rounded-xl border border-border bg-muted/30 p-4">
        {/* Header */}
        <div className="mb-3 flex items-start gap-3">
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${scheme.bg}`}>
            <CalIcon className={`h-4 w-4 ${scheme.text}`} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight">{project.name}</p>
            <p className="text-xs text-muted-foreground">
              📅 Mulai: <span className="font-medium text-foreground">{fmtDate(startDate)}</span>
              {" · "}
              🏁 Deadline: <span className="font-medium text-foreground">{fmtDate(deadlineDate)}</span>
            </p>
          </div>
        </div>

        {/* Overall progress bar */}
        <div className="mb-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Progress keseluruhan</span>
            <span className={`font-bold ${scheme.text}`}>{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
            <div className={`h-full rounded-full transition-all ${scheme.bar}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Timeline dots */}
        <p className="mb-2 text-xs font-medium text-muted-foreground">Progress Timeline</p>
        {checkpoints.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">Belum ada progress tercatat.</p>
        ) : (
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            {/* Titik mulai */}
            <div className="flex flex-col items-center gap-1">
              <span className="text-[11px] font-bold text-muted-foreground">0%</span>
              <div className="h-2 w-2 rounded-full bg-muted-foreground/40" />
              <span className="whitespace-nowrap text-[10px] text-muted-foreground">{fmtShort(startDate)}</span>
            </div>

            {/* Checkpoint progress */}
            {checkpoints.map((cp, idx) => {
              const cpScheme  = progressScheme(cp);
              // Distribusi tanggal proporsional dari startDate ke deadlineDate
              const ratio     = cp / 100;
              const msOffset  = ratio * totalDays * 86400000;
              const cpDate    = new Date(startDate.getTime() + msOffset);
              return (
                <div key={idx} className="flex flex-col items-center gap-1">
                  <span className={`text-[11px] font-bold ${cpScheme.text}`}>{cp}%</span>
                  <div className={`h-2 w-2 rounded-full ${cpScheme.dot}`} />
                  <span className="whitespace-nowrap text-[10px] text-muted-foreground">{fmtShort(cpDate)}</span>
                </div>
              );
            })}

            {/* Titik deadline */}
            <div className="flex flex-col items-center gap-1">
              <span className="text-[11px] font-bold text-muted-foreground">🏁</span>
              <div className="h-2 w-2 rounded-full bg-muted-foreground/40" />
              <span className="whitespace-nowrap text-[10px] text-muted-foreground">{fmtShort(deadlineDate)}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  const firstDeadlineDay = Object.keys(deadlineMap).map(Number).sort((a, b) => a - b)[0];
  const defaultProject   = firstDeadlineDay ? deadlineMap[firstDeadlineDay] : (projects[0] ?? null);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader title="Kalender Deadline" description="Pantau tenggat waktu setiap project." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">

        {/* ── Kalender ── */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm lg:col-span-2">

          {/* Navigasi bulan */}
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-base font-semibold">{MONTH_NAMES[viewMonth]} {viewYear}</h2>
            <div className="flex gap-1">
              <button onClick={prevMonth} className="rounded-lg border border-border p-1.5 transition-colors hover:bg-muted">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button onClick={nextMonth} className="rounded-lg border border-border p-1.5 transition-colors hover:bg-muted">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Header hari */}
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
            {DAY_NAMES.map(d => <div key={d} className="py-1">{d}</div>)}
          </div>

          {/* Grid tanggal */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, i) => {
              const proj      = cell.current ? (deadlineMap[cell.day] ?? undefined) : undefined;
              const startProj = cell.current ? (startMap[cell.day] ?? undefined) : undefined;
              const scheme    = proj ? progressScheme(proj.progress ?? 0) : null;
              const todayCell = cell.current && isToday(cell.day);
              const selected  = cell.current && selectedDay === cell.day;
              const isStart   = !!startProj && !proj;

              return (
                <button
                  key={i}
                  onClick={() => {
                    if (!cell.current) return;
                    setSelectedDay(prev => prev === cell.day ? null : cell.day);
                  }}
                  className={[
                    "relative flex min-h-[64px] flex-col rounded-xl border p-2 text-left text-xs transition-all",
                    cell.current ? "cursor-pointer" : "cursor-default opacity-40",
                    !scheme && !isStart && cell.current ? "border-border hover:border-primary/30 hover:bg-muted/40" : "",
                    scheme  ? `${scheme.bg} ${scheme.border}` : "",
                    isStart ? "border-dashed border-primary/40 bg-primary/5" : "",
                    todayCell && !scheme && !isStart ? "border-primary/40 ring-1 ring-primary/20" : "",
                    selected ? "ring-2 ring-primary/50" : "",
                  ].join(" ")}
                >
                  <span className={[
                    "font-medium leading-none",
                    todayCell  ? "font-bold text-primary" : "",
                    !cell.current ? "text-muted-foreground" : "",
                    scheme  ? scheme.text : "",
                    isStart ? "text-primary" : "",
                  ].join(" ")}>
                    {cell.day}
                  </span>

                  {/* Deadline marker */}
                  {proj && (
                    <div className="mt-auto w-full pt-1">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-black/10">
                        <div className={`h-full rounded-full ${scheme!.bar}`} style={{ width: `${proj.progress}%` }} />
                      </div>
                      <span className={`mt-0.5 block text-right text-[10px] font-semibold ${scheme!.text}`}>
                        {proj.progress}%
                      </span>
                    </div>
                  )}

                  {/* Start marker */}
                  {isStart && (
                    <div className="mt-auto">
                      <span className="text-[9px] font-semibold text-primary/70">▶ mulai</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {[
              { dot: "bg-red-500",    label: "Baru mulai (0–39%)" },
              { dot: "bg-yellow-400", label: "Sedang berjalan (40–69%)" },
              { dot: "bg-blue-500",   label: "Hampir selesai (70–89%)" },
              { dot: "bg-green-500",  label: "Finishing (90–100%)" },
            ].map(({ dot, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${dot}`} />
                {label}
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-dashed border-primary/60 bg-primary/5" />
              Tanggal mulai
            </div>
          </div>

          {/* Progress timeline */}
          {selectedProject ? (
            <ProgressTimeline project={selectedProject} />
          ) : defaultProject ? (
            <div className="mt-4">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Contoh Project</p>
              <ProgressTimeline project={defaultProject} />
            </div>
          ) : null}
        </div>

        {/* ── Sidebar Deadline Terdekat ── */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <h2 className="text-base font-semibold">Deadline Terdekat</h2>

          {upcoming.length === 0 ? (
            <p className="mt-6 text-center text-sm text-muted-foreground">
              Tidak ada deadline dalam 90 hari ke depan.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {upcoming.slice(0, 6).map(p => {
                const scheme      = progressScheme(p.progress ?? 0);
                const deadlineDate = parseDate(p.deadline);
                const startDate   = parseDate(p.createdAt);
                return (
                  <li key={p.id} className="rounded-xl border border-border bg-card p-3 transition-all hover:border-primary/30 hover:shadow-sm">
                    <div className="flex items-start gap-3">
                      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${scheme.bg}`}>
                        <CalIcon className={`h-4 w-4 ${scheme.text}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold leading-tight">{p.name}</p>
                        {/* Tampilkan range tanggal mulai → deadline */}
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {startDate ? `${fmtShort(startDate)} → ` : ""}
                          {deadlineDate ? fmtDate(deadlineDate) : p.deadline}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Progress</span>
                        <span className={`font-semibold ${scheme.text}`}>{p.progress}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className={`h-full rounded-full transition-all ${scheme.bar}`} style={{ width: `${p.progress}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <Link
            to="/client/projects"
            className="mt-4 flex w-full items-center justify-center gap-1 rounded-xl border border-border py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5"
          >
            Lihat semua project
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

      </div>
    </div>
  );
}