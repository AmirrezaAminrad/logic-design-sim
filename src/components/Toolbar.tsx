import { useEffect, useState } from 'react';
import {
  Undo2, Redo2, Play, Pause, StepForward, SkipForward, RotateCcw, MousePointer2, Hand, Timer, Zap, Route, Activity, Table2, Package,
  Network, LayoutTemplate, Cpu, FolderOpen, HelpCircle, Sun, Moon, CircuitBoard, FilePlus2, SquarePen, Ellipsis, X,
} from 'lucide-react';
import { useStore, simReset, simStep } from '../lib/store';
import { isBreakable } from '../lib/breakdown';
import { titleOf } from '../lib/geometry';
import { useLang } from '../lib/lang';
import HoldButton from './HoldButton';

/*
 * Layout rules (so nothing "moves around"):
 *  - every control has a width that depends only on the screen size, never on app state
 *    (Run/Pause is one fixed-width button, the speed readout has a fixed width, the selection
 *    actions are always present and merely disabled);
 *  - rows never wrap: they scroll sideways instead if a very narrow window cannot fit them;
 *  - labels appear at fixed breakpoints (xl: key buttons, 2xl: everything).
 * Below 1024px a compact bar plus a "more" menu replaces the two rows.
 */

const xl = (s: React.ReactNode) => <span className="hidden xl:inline">{s}</span>;
const xxl = (s: React.ReactNode) => <span className="hidden 2xl:inline">{s}</span>;
/** icon button that grows a label at 2xl */
const WIDE = '2xl:w-auto! 2xl:px-2.5!';

// Fine-grained selectors: the toolbar must not re-render on every simulation frame.
function useBar() {
  const lang = useLang();
  const { tf } = lang;
  const circuitName = useStore((s) => s.circuitName);
  const circuitEmpty = useStore((s) => s.circuit.comps.length === 0);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const tool = useStore((s) => s.tool);
  const running = useStore((s) => s.running);
  const mode = useStore((s) => s.mode);
  const tps = useStore((s) => s.tps);
  const scale = useStore((s) => s.scale);
  const showCrit = useStore((s) => s.showCrit);
  const showWave = useStore((s) => s.showWave);
  const hasSel = useStore((s) => s.sel.comps.length > 0);
  const canBreak = useStore((s) => s.circuit.comps.some((c) => s.sel.comps.includes(c.id) && isBreakable(c, s.circuit.defs)));
  const canEdit = useStore((s) => s.sel.comps.length === 1 && s.circuit.comps.some((c) => c.id === s.sel.comps[0] && isBreakable(c, s.circuit.defs)));
  const editing = useStore((s) => !!s.editing);
  const theme = useStore((s) => s.theme);
  const selLabel = useStore((s) => {
    const n = s.sel.comps.length;
    const nw = s.sel.wires.length;
    if (n === 0) return nw ? (nw > 1 ? tf("{n} wires selected", { n: nw }) : tf("{n} wire selected", { n: nw })) : tf("Nothing selected", {});
    if (n > 1) return tf("{n} components selected", { n });
    const c = s.circuit.comps.find((x) => x.id === s.sel.comps[0]);
    if (!c) return '';
    const ttl = lang.ts(titleOf(c, s.circuit.defs));
    return c.name ? `${c.name} · ${ttl}` : ttl;
  });
  const st = useStore.getState;
  return {
    ...lang, circuitName, circuitEmpty, canUndo, canRedo, tool, running, mode, tps, scale, showCrit, showWave, hasSel, canBreak, canEdit, editing, theme, selLabel,
    patch: useStore((s) => s.patch),
    setMode: useStore((s) => s.setMode),
    undo: useStore((s) => s.undo),
    redo: useStore((s) => s.redo),
    newCircuit: () => st().newCircuit(),
    breakdown: () => st().breakdown(),
    editInternals: () => st().editInternals(),
  };
}
type Bar = ReturnType<typeof useBar>;

function Brand({ b, className = '' }: { b: Bar; className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0" style={{ background: 'linear-gradient(135deg,#38bdf8,#818cf8)' }}>
        <CircuitBoard size={16} color="#04121c" />
      </div>
      <div className="leading-tight min-w-0 w-full">
        <div className="text-sm font-bold truncate">{b.t("Logic Design Sim")}</div>
        <div className="text-[10px] truncate" style={{ color: b.editing ? '#d946ef' : 'var(--muted)' }} title={b.ts(b.circuitName)}>{b.editing ? b.ts("Editing IC") + ' · ' : ''}{b.ts(b.circuitName)}</div>
      </div>
    </div>
  );
}

function RunButton({ b }: { b: Bar }) {
  return (
    <button className={`btn ${b.running ? 'pause' : 'run'} sq xl:w-[92px]!`} title={b.running ? b.ts("Pause the simulation clock") : b.ts("Run the simulation clock")} onClick={() => b.patch({ running: !b.running })}>
      {b.running ? <Pause size={14} /> : <Play size={14} />}
      {xl(b.running ? b.t("Pause") : b.t("Run"))}
    </button>
  );
}

function SpeedControl({ b }: { b: Bar }) {
  const delay = b.mode === 'delay';
  return (
    <label className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--muted)' }} title={delay ? b.ts("Ticks per second") : b.ts("Clock speed multiplier")}>
      <span className="hidden 2xl:inline-block w-[46px]">{delay ? b.t("ticks/s") : b.t("speed")}</span>
      {delay
        ? <input type="range" min={1} max={120} value={b.tps} onChange={(e) => b.patch({ tps: +e.target.value })} className="w-20" aria-label={b.ts("ticks per second")} />
        : <input type="range" min={0.25} max={8} step={0.25} value={b.scale} onChange={(e) => b.patch({ scale: +e.target.value })} className="w-20" aria-label={b.ts("clock speed")} />}
      <span className="w-9 text-end tabular-nums" style={{ color: 'var(--text)' }}>{delay ? b.tps : b.scale + '×'}</span>
    </label>
  );
}

function ModeSwitch({ b, labels }: { b: Bar; labels?: boolean }) {
  return (
    <div className="flex rounded-md overflow-hidden shrink-0" style={{ border: '1px solid var(--border)' }} title={b.ts("Instant: circuits settle immediately. Delay: realistic gate propagation delays.")}>
      <button className={`btn rounded-none! border-0! ${labels ? 'px-3!' : `sq ${WIDE}`} ${b.mode === 'instant' ? 'active' : ''}`} title={b.ts("Instant mode")} onClick={() => b.setMode('instant')}>
        <Zap size={13} />{labels ? <> {b.t("Instant")}</> : xxl(b.t("Instant"))}
      </button>
      <button className={`btn rounded-none! border-0! ${labels ? 'px-3!' : `sq ${WIDE}`} ${b.mode === 'delay' ? 'active' : ''}`} title={b.ts("Propagation-delay mode")} onClick={() => b.setMode('delay')}>
        <Timer size={13} />{labels ? <> {b.t("Delay")}</> : xxl(b.t("Delay"))}
      </button>
    </div>
  );
}

function SelectionTools({ b, onDone }: { b: Bar; onDone?: () => void }) {
  const d = (f: () => void) => () => { f(); onDone?.(); };
  return (
    <>
      <button className="btn" title={b.ts("Truth table of the selected sub-circuit")} disabled={!b.hasSel} onClick={d(() => b.patch({ dialog: 'tt' }))}><Table2 size={14} /> {b.t("Truth table")}</button>
      <button className="btn" title={b.editing ? b.ts("Not available while editing an IC") : b.ts("Package the selection into a reusable IC")} disabled={!b.hasSel || b.editing} onClick={d(() => b.patch({ dialog: 'pkg' }))}><Package size={14} /> {b.t("Package IC")}</button>
      <button className="btn" title={b.ts("Delete the selected IC / complex part and put its internals on the canvas (B)")} disabled={!b.canBreak} onClick={d(b.breakdown)}><Network size={14} /> {b.t("Break down")}</button>
      <button className="btn" title={b.ts("Open the internals of the selected IC for editing — a built-in part first becomes a custom IC (E)")} disabled={!b.canEdit} onClick={d(b.editInternals)}><SquarePen size={14} /> {b.t("Edit IC internals")}</button>
    </>
  );
}

function Desktop({ b }: { b: Bar }) {
  return (
    <div className="hidden lg:block">
      <div className="tb-row">
        <Brand b={b} className="w-[160px] 2xl:w-[200px]" />
        <div className="sep" />
        <HoldButton className="btn sq" label={b.ts("New empty circuit — press and hold to confirm")} onConfirm={b.newCircuit}><FilePlus2 size={14} /></HoldButton>
        <button className="btn sq" title={b.ts("Undo (Ctrl+Z)")} disabled={!b.canUndo} onClick={b.undo}><Undo2 size={14} /></button>
        <button className="btn sq" title={b.ts("Redo (Ctrl+Y)")} disabled={!b.canRedo} onClick={b.redo}><Redo2 size={14} /></button>
        <div className="sep" />
        <button className={`btn sq ${b.tool === 'select' ? 'active' : ''}`} title={b.ts("Select tool: drag the background to box-select")} onClick={() => b.patch({ tool: 'select' })}><MousePointer2 size={14} /></button>
        <button className={`btn sq ${b.tool === 'pan' ? 'active' : ''}`} title={b.ts("Pan tool (or hold Space / middle mouse)")} onClick={() => b.patch({ tool: 'pan' })}><Hand size={14} /></button>
        <div className="sep" />
        <RunButton b={b} />
        <button className={`btn sq ${WIDE}`} title={b.mode === 'delay' ? b.ts("Advance 1 tick (1 ns)") : b.ts("Step the clock by half a period (one edge)")} onClick={() => simStep(false)}><StepForward size={14} />{xxl(b.t("Step"))}</button>
        <button className={`btn sq ${WIDE}`} title={b.mode === 'delay' ? b.ts("Advance one clock period") : b.ts("Step one full clock cycle")} onClick={() => simStep(true)}><SkipForward size={14} />{xxl(b.t("Cycle"))}</button>
        <button className={`btn sq ${WIDE}`} title={b.ts("Reset all state (registers, latches, memory) and time")} onClick={simReset}><RotateCcw size={14} />{xxl((b.isFa ? b.t("Reset (simulation)") : "Reset"))}</button>
        <div className="sep" />
        <ModeSwitch b={b} />
        <SpeedControl b={b} />
        <div className="flex-1" />
        <button className="btn sq xl:w-auto! xl:px-2.5!" title={b.ts("Example circuits")} onClick={() => b.patch({ dialog: 'templates' })}><LayoutTemplate size={14} />{xl(b.t("Examples"))}</button>
        <button className="btn sq xl:w-auto! xl:px-2.5!" title={b.ts("Assembler for the toy CPU")} onClick={() => b.patch({ dialog: 'asm' })}><Cpu size={14} />{xl(b.t("Assembler"))}</button>
        <button className="btn sq xl:w-auto! xl:px-2.5!" title={b.ts("Save, load and export")} onClick={() => b.patch({ dialog: 'files' })}><FolderOpen size={14} />{xl(b.t("Save / Export"))}</button>
        <button className="btn sq" title={b.ts("Help")} onClick={() => b.patch({ dialog: 'help' })}><HelpCircle size={15} /></button>
        <button className="btn sq" title={b.ts("Toggle dark / light mode")} onClick={() => b.patch({ theme: b.theme === 'dark' ? 'light' : 'dark' })}>{b.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button>
      </div>
      <div className="tb-row" style={{ borderTop: '1px solid var(--border)' }}>
        <button className={`btn ${b.showCrit ? 'active' : ''}`} title={b.ts("Highlight the critical (longest delay) path")} onClick={() => b.patch({ showCrit: !b.showCrit })}><Route size={14} /> {b.t("Critical path")}</button>
        <button className={`btn ${b.showWave ? 'active' : ''}`} title={b.ts("Timing diagram")} onClick={() => b.patch({ showWave: !b.showWave })}><Activity size={14} /> {b.t("Waveform")}</button>
        <div className="sep" />
        <SelectionTools b={b} />
        <div className="flex-1" />
        <div className="w-[220px] text-end text-[11px] truncate" style={{ color: 'var(--muted)' }} title={b.selLabel}>{b.selLabel}</div>
      </div>
    </div>
  );
}

function Compact({ b }: { b: Bar }) {
  const [open, setOpen] = useState(false);
  const closeMenu = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  const go = (f: () => void) => () => { f(); setOpen(false); };
  return (
    <div className="lg:hidden relative z-40 safe-t">
      <div className="tb-row">
        <Brand b={b} className="flex-1 min-w-0 shrink!" />
        <button className="btn sq" title={b.ts("Undo")} disabled={!b.canUndo} onClick={b.undo}><Undo2 size={15} /></button>
        <button className="btn sq" title={b.ts("Redo")} disabled={!b.canRedo} onClick={b.redo}><Redo2 size={15} /></button>
        <button className={`btn ${b.running ? 'pause' : 'run'} sq`} title={b.running ? b.ts("Pause") : b.ts("Run")} onClick={() => b.patch({ running: !b.running })}>{b.running ? <Pause size={15} /> : <Play size={15} />}</button>
        <button className="btn sq" title={b.ts("Step one clock edge")} onClick={() => simStep(false)}><StepForward size={15} /></button>
        <button className={`btn sq ${open ? 'active' : ''}`} title={b.ts("More")} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={16} /> : <Ellipsis size={16} />}</button>
      </div>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={closeMenu} />
          <div className="absolute end-2 top-full mt-1 z-40 w-[min(24rem,calc(100%-1rem))] max-h-[calc(100dvh-4.5rem)] overflow-y-auto rounded-xl shadow-2xl p-3 space-y-3" style={{ background: 'var(--panel2)', border: '1px solid var(--border)' }}>
            <div>
              <div className="label">{b.t("Circuit")}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <HoldButton label={b.ts("New empty circuit — press and hold to confirm")} onConfirm={go(b.newCircuit)}><FilePlus2 size={14} /> {b.t("New")}</HoldButton>
                <button className="btn" onClick={go(() => b.patch({ dialog: 'templates' }))}><LayoutTemplate size={14} /> {b.t("Examples")}</button>
                <button className="btn" onClick={go(() => b.patch({ dialog: 'asm' }))}><Cpu size={14} /> {b.t("Assembler")}</button>
                <button className="btn" onClick={go(() => b.patch({ dialog: 'files' }))}><FolderOpen size={14} /> {b.t("Save / Export")}</button>
              </div>
            </div>
            <div>
              <div className="label">{b.t("Simulation")}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button className="btn" onClick={() => simStep(true)}><SkipForward size={14} /> {b.t("Cycle")}</button>
                <button className="btn" onClick={simReset}><RotateCcw size={14} /> {(b.isFa ? b.t("Reset (simulation)") : "Reset")}</button>
              </div>
              <div className="flex items-center justify-between gap-3 mt-2">
                <ModeSwitch b={b} labels />
                <SpeedControl b={b} />
              </div>
            </div>
            <div>
              <div className="label">{b.t("View & analysis")}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button className={`btn ${b.showCrit ? 'active' : ''}`} onClick={() => b.patch({ showCrit: !b.showCrit })}><Route size={14} /> {b.t("Critical path")}</button>
                <button className={`btn ${b.showWave ? 'active' : ''}`} onClick={go(() => b.patch({ showWave: !b.showWave }))}><Activity size={14} /> {b.t("Waveform")}</button>
              </div>
            </div>
            <div>
              <div className="label">{b.t("Selection")} · {b.selLabel}</div>
              <div className="grid grid-cols-2 gap-1.5"><SelectionTools b={b} onDone={closeMenu} /></div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button className="btn" onClick={go(() => b.patch({ dialog: 'help' }))}><HelpCircle size={14} /> {b.t("Help")}</button>
              <button className="btn" onClick={() => b.patch({ theme: b.theme === 'dark' ? 'light' : 'dark' })}>{b.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />} {b.theme === 'dark' ? b.t("Light mode") : b.t("Dark mode")}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function Toolbar() {
  const b = useBar();
  return (
    <header className="shrink-0" style={{ background: 'var(--panel)', borderBottom: '1px solid var(--border)' }}>
      <Desktop b={b} />
      <Compact b={b} />
    </header>
  );
}
