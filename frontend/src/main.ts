import './styles/main.css';
import './styles/ui_faz235.css';
import './styles/virtual_plant.css';
import './styles/scope_ux.css';
import { api } from './services/api';
import { audioEngine } from './services/audio';
import { loadSettings, saveSettings } from './services/settings_store';
import type { AppSettings, ModuleId, TickSnapshot } from './types/circuit';
import { closeContextMenu } from './ui/context_menu';
import { showConfirmDialog } from './ui/dialogs';
import { renderLauncher } from './ui/launcher';
import { MenuBar } from './ui/menubar';
import { isPlaceholderModule, renderModulePlaceholder } from './ui/plc_placeholder';
import { openSettingsModal } from './ui/settings_modal';
import { installGlobalSliderWheel } from './ui/sliders';
import { TabBar } from './ui/tabbar';
import { initGlobalTooltips } from './ui/tooltip';
import { createTabSession, nextTabTitle, titleFromPath, type TabSession } from './workspace/tab_session';
import { mountCircuitWorkspace, type WorkspaceMountHandle } from './workspace/workspace_mount';

const appRoot = document.getElementById('app') as HTMLElement;
appRoot.innerHTML = `
  <div class="app-shell">
    <header class="menubar" id="menubar"></header>
    <nav class="tabbar" id="tabbar"></nav>
    <div class="app-stage" id="app-stage"></div>
  </div>
`;

const menubarEl = document.getElementById('menubar') as HTMLElement;
const tabbarEl = document.getElementById('tabbar') as HTMLElement;
const stageEl = document.getElementById('app-stage') as HTMLElement;

let settings: AppSettings = loadSettings();
const sessions: TabSession[] = [];
let activeTabId = 'start';
let activeMount: WorkspaceMountHandle | null = null;
let tabCounter = 1;

function applyThemeAndAccent(s: AppSettings): void {
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--accent', s.accent);
  document.documentElement.style.setProperty('--accent-strong', s.accent);
}

initGlobalTooltips();
installGlobalSliderWheel();
window.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false, capture: true });
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && (['+', '-', '=', '_', '0'].includes(e.key) || ['NumpadAdd', 'NumpadSubtract', 'Numpad0', 'Equal', 'Minus', 'Digit0'].includes(e.code))) {
    e.preventDefault();
  }
}, { capture: true });
applyThemeAndAccent(settings);
audioEngine.setMuted(settings.muted);
void api.setLowSystemOptimization(settings.lowSystemOptimization);
void api.setSourceCurrentPassive(settings.sourceCurrentDirection === 'passive');
void api.setElectronicAssumption(settings.electronicAssumption);

const getActiveSession = (): TabSession | null => sessions.find((s) => s.id === activeTabId) ?? null;

const refreshTabBar = () => {
  tabbar.update(
    activeTabId,
    sessions.map((s) => ({ id: s.id, title: s.title, dirty: s.state.isDirty, running: s.lastSnapshot.status === 'running' })),
    settings.language
  );
};

const updateSettings = (next: AppSettings) => {
  const optChanged = next.lowSystemOptimization !== settings.lowSystemOptimization;
  const srcSignChanged = next.sourceCurrentDirection !== settings.sourceCurrentDirection;
  const assumptionChanged = next.electronicAssumption !== settings.electronicAssumption;
  settings = { ...next };
  saveSettings(settings);
  applyThemeAndAccent(settings);
  audioEngine.setMuted(settings.muted);
  if (optChanged) {
    if (settings.lowSystemOptimization) {
      sessions.forEach((s) => {
        if (s.id !== activeTabId && s.lastSnapshot.status === 'running') s.lastSnapshot = { ...s.lastSnapshot, status: 'paused' };
      });
    }
    void api.setLowSystemOptimization(settings.lowSystemOptimization);
  }
  if (srcSignChanged) void api.setSourceCurrentPassive(settings.sourceCurrentDirection === 'passive');
  if (assumptionChanged) void api.setElectronicAssumption(settings.electronicAssumption);
  menubar.setSettings(settings);
  activeMount?.applySettings(settings);
  refreshTabBar();
};

const unmountStage = () => {
  closeContextMenu();
  audioEngine.stopImmediate();
  activeMount?.destroy();
  activeMount = null;
};

const markPrevPausedIfOptimized = () => {
  if (!settings.lowSystemOptimization) return;
  const prev = getActiveSession();
  if (prev && prev.lastSnapshot.status === 'running') prev.lastSnapshot = { ...prev.lastSnapshot, status: 'paused' };
};

const renderNonCircuitTab = async (tabId: string, mod?: ModuleId) => {
  if (tabId === 'start') {
    await api.activateTab('');
    menubar.setCircuitActive(false);
    menubar.setHistoryState(false, false);
    renderLauncher(stageEl, (m) => { void openNewModuleTab(m); });
  } else if (mod) {
    await api.activateTab('');
    menubar.setCircuitActive(false);
    menubar.setHistoryState(false, false);
    renderModulePlaceholder(stageEl, mod, () => { void switchToTab('start'); });
  }
  refreshTabBar();
};

const switchToTab = async (tabId: string) => {
  if (tabId === activeTabId && (tabId === 'start' || activeMount)) return;
  markPrevPausedIfOptimized();
  unmountStage();
  activeTabId = tabId;
  if (tabId === 'start') { await renderNonCircuitTab('start'); return; }
  const session = getActiveSession();
  if (!session) { await switchToTab('start'); return; }
  if (isPlaceholderModule(session.moduleId)) { await renderNonCircuitTab(tabId, session.moduleId); return; }
  mountSession(session, await api.activateTab(session.id));
};

const mountSession = (session: TabSession, snap: TickSnapshot) => {
  menubar.setCircuitActive(true, snap.speed || (session.moduleId === 'electronics' ? 0.01 : 1), session.state.tool, session.moduleId);
  activeMount = mountCircuitWorkspace(stageEl, session, {
    onDirtyChange: refreshTabBar,
    onHistoryChange: () => { if (activeMount) menubar.setHistoryState(activeMount.canUndo(), activeMount.canRedo()); },
    onToolChange: (tool) => menubar.setTool(tool),
    onSnapshot: (s, prevStatus) => {
      menubar.updateSnapshot(s);
      if ((prevStatus === 'running') !== (s.status === 'running')) refreshTabBar();
    },
  });
  menubar.setHistoryState(activeMount.canUndo(), activeMount.canRedo());
  activeMount.applySnapshot(snap);
  refreshTabBar();
};

const openNewModuleTab = async (moduleId: ModuleId) => {
  markPrevPausedIfOptimized();
  unmountStage();
  const id = `tab_${Date.now().toString(36)}_${tabCounter++}`;
  const title = nextTabTitle(moduleId, sessions);
  const project = await api.openTab(id, moduleId);
  project.meta.symbolStandard = settings.standard;
  const session = createTabSession(id, title, moduleId, project, settings);
  sessions.push(session);
  activeTabId = id;
  if (isPlaceholderModule(moduleId)) { await renderNonCircuitTab(id, moduleId); return; }
  mountSession(session, await api.syncProject(id, session.state.project));
};

const handleOpenFile = async () => {
  const loaded = await api.loadProject();
  if (!loaded) return;
  markPrevPausedIfOptimized();
  unmountStage();
  const mod = (loaded.project.meta?.module as ModuleId) || 'electromechanical';
  const id = `tab_${Date.now().toString(36)}_${tabCounter++}`;
  const title = titleFromPath(loaded.path, loaded.project.meta?.name || nextTabTitle(mod, sessions));
  const session = createTabSession(id, title, mod, loaded.project, settings, loaded.path);
  sessions.push(session);
  activeTabId = id;
  if (isPlaceholderModule(mod)) { await renderNonCircuitTab(id, mod); return; }
  mountSession(session, await api.openLoadedTab(id, session.state.project));
};

const handleSaveFile = async (saveAs: boolean) => {
  const session = getActiveSession();
  if (!session || isPlaceholderModule(session.moduleId)) return;
  const savedPath = await api.saveProject(session.id, session.state.project, session.filePath, saveAs);
  if (!savedPath) return;
  session.filePath = savedPath;
  session.title = titleFromPath(savedPath, session.title);
  session.state.isDirty = false;
  await api.setTabDirty(session.id, false);
  refreshTabBar();
};

const handleCloseTab = async (tabId: string) => {
  const idx = sessions.findIndex((s) => s.id === tabId);
  if (idx < 0) return;
  const session = sessions[idx];
  if (session.state.isDirty) {
    const ok = await showConfirmDialog(
      'Kaydedilmemiş Değişiklikler',
      `"${session.title}" sekmesinde kaydedilmemiş değişiklikler var. Kapatmak istediğinize emin misiniz?`
    );
    if (!ok) return;
  }
  await api.closeTab(tabId);
  sessions.splice(idx, 1);
  if (activeTabId === tabId) {
    const next = sessions[idx] ?? sessions[idx - 1];
    await switchToTab(next ? next.id : 'start');
  } else {
    refreshTabBar();
  }
};

const menubar = new MenuBar(menubarEl, settings, {
  onOpenFile: () => { void handleOpenFile(); },
  onSaveFile: () => { void handleSaveFile(false); },
  onSaveAsFile: () => { void handleSaveFile(true); },
  onExport: async (fmt) => {
    if (!activeMount) return;
    const shot = activeMount.captureExport(fmt === 'svg' ? 'svg' : fmt === 'png' ? 'png' : 'jpg');
    await api.exportCanvas(fmt, shot.dataUrl, shot.width, shot.height);
  },
  onToolSelect: (tool) => { activeMount?.setTool(tool); menubar.setTool(tool); },
  onUndo: () => { activeMount?.undo(); },
  onRedo: () => { activeMount?.redo(); },
  onStart: async () => {
    const s = getActiveSession();
    if (!s || !activeMount) return;
    s.state.clearSelection(); s.state.wireStart = null; s.state.marqueeRect = null;
    activeMount.applySnapshot(await api.simStart(s.id));
  },
  onPause: async () => {
    const s = getActiveSession();
    if (!s || !activeMount) return;
    audioEngine.stopImmediate();
    activeMount.applySnapshot(await api.simPause(s.id));
  },
  onStep: async () => {
    const s = getActiveSession();
    if (s && activeMount) activeMount.applySnapshot(await api.simStep(s.id));
  },
  onReset: async () => {
    const s = getActiveSession();
    if (!s || !activeMount) return;
    audioEngine.stopImmediate();
    activeMount.applySnapshot(await api.simReset(s.id));
  },
  onSpeedChange: async (spd) => {
    const s = getActiveSession();
    if (s && activeMount) activeMount.applySnapshot(await api.simSetSpeed(s.id, spd));
  },
  onToggleCurrentFlow: () => { updateSettings({ ...settings, showCurrentFlow: !settings.showCurrentFlow }); },
  onToggleMute: () => { updateSettings({ ...settings, muted: !settings.muted }); },
  onOpenSettings: () => { openSettingsModal(settings, updateSettings); },
});

const tabbar = new TabBar(tabbarEl, settings.language, {
  onSelectTab: (id) => { void switchToTab(id); },
  onCloseTab: (id) => { void handleCloseTab(id); },
  onNewModule: (mod) => { void openNewModuleTab(mod); },
});

api.onSimTick((snap) => {
  if (!snap.tabId) return;
  if (snap.tabId === activeTabId && activeMount) { activeMount.applySnapshot(snap); return; }
  const target = sessions.find((s) => s.id === snap.tabId);
  if (target) {
    const runningChanged = (target.lastSnapshot.status === 'running') !== (snap.status === 'running');
    target.lastSnapshot = snap;
    if (runningChanged) refreshTabBar();
  }
});

renderLauncher(stageEl, (mod) => { void openNewModuleTab(mod); });
refreshTabBar();
