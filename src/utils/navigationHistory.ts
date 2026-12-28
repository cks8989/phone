import type { ActiveTab } from '../components/DashboardView';

interface TabHistoryStep {
  kind: 'tab';
  tab: ActiveTab;
  scrollY: number;
}

interface OverlayHistoryStep {
  kind: 'overlay';
  id: string;
  parentTab: ActiveTab;
  reopen: () => void;
}

type HistoryStep = TabHistoryStep | OverlayHistoryStep;

interface ActiveOverlayEntry {
  token: symbol;
  id: string;
  parentTab: ActiveTab;
  close: () => void;
  reopen?: () => void;
}

const MAX_HISTORY_ENTRIES = 50;

let currentTab: ActiveTab = 'dashboard';
let pastStack: TabHistoryStep[] = [];
let futureStack: HistoryStep[] = [];
let activeOverlays: ActiveOverlayEntry[] = [];
const closingOverlayTokens = new Set<symbol>();
let reopeningOverlayId: string | null = null;
let isApplyingHistory = false;
let applyTabHandler: ((tab: ActiveTab, scrollY: number) => void) | null = null;

export function setNavigationCurrentTab(tab: ActiveTab): void {
  currentTab = tab;
}

export function getNavigationCurrentTab(): ActiveTab {
  return currentTab;
}

export function setNavigationApplyTabHandler(
  handler: ((tab: ActiveTab, scrollY: number) => void) | null
): void {
  applyTabHandler = handler;
}

export function isNavigationApplyingHistory(): boolean {
  return isApplyingHistory;
}

export function recordNavigationTabTransition(
  prevTab: ActiveTab,
  prevScrollY: number,
  nextTab: ActiveTab
): void {
  if (prevTab === nextTab) return;
  if (isApplyingHistory) {
    currentTab = nextTab;
    return;
  }
  pastStack.push({
    kind: 'tab',
    tab: prevTab,
    scrollY: Math.max(0, Math.round(prevScrollY)),
  });
  if (pastStack.length > MAX_HISTORY_ENTRIES) {
    pastStack = pastStack.slice(-MAX_HISTORY_ENTRIES);
  }
  futureStack = [];
  currentTab = nextTab;
}

export function registerNavigationOverlay(input: {
  id: string;
  parentTab?: ActiveTab;
  close: () => void;
  reopen?: () => void;
}): () => void {
  const token = Symbol(input.id);

  if (reopeningOverlayId === input.id) {
    reopeningOverlayId = null;
  } else if (!isApplyingHistory) {
    futureStack = [];
  }

  activeOverlays.push({
    token,
    id: input.id,
    parentTab: input.parentTab ?? currentTab,
    close: input.close,
    reopen: input.reopen,
  });

  return () => {
    activeOverlays = activeOverlays.filter((entry) => entry.token !== token);
    if (closingOverlayTokens.has(token)) {
      closingOverlayTokens.delete(token);
    }
  };
}

export function hasActiveNavigationOverlay(): boolean {
  return activeOverlays.length > 0;
}

export function canNavigateBack(): boolean {
  return activeOverlays.length > 0 || pastStack.length > 0;
}

export function canNavigateForward(): boolean {
  return futureStack.length > 0;
}

export function navigateBack(): boolean {
  if (activeOverlays.length > 0) {
    const top = activeOverlays.pop()!;
    closingOverlayTokens.add(top.token);
    if (top.reopen) {
      futureStack.push({
        kind: 'overlay',
        id: top.id,
        parentTab: top.parentTab,
        reopen: top.reopen,
      });
      if (futureStack.length > MAX_HISTORY_ENTRIES) {
        futureStack = futureStack.slice(-MAX_HISTORY_ENTRIES);
      }
    }
    top.close();
    return true;
  }

  if (pastStack.length > 0) {
    const prev = pastStack.pop()!;
    const currY = typeof window !== 'undefined' ? window.scrollY : 0;
    futureStack.push({
      kind: 'tab',
      tab: currentTab,
      scrollY: Math.max(0, Math.round(currY)),
    });
    if (futureStack.length > MAX_HISTORY_ENTRIES) {
      futureStack = futureStack.slice(-MAX_HISTORY_ENTRIES);
    }
    currentTab = prev.tab;
    isApplyingHistory = true;
    try {
      applyTabHandler?.(prev.tab, prev.scrollY);
    } finally {
      isApplyingHistory = false;
    }
    return true;
  }

  return false;
}

export function navigateForward(): boolean {
  if (futureStack.length === 0) return false;

  const next = futureStack.pop()!;

  if (next.kind === 'overlay') {
    reopeningOverlayId = next.id;
    isApplyingHistory = true;
    try {
      if (next.parentTab !== currentTab) {
        const currY = typeof window !== 'undefined' ? window.scrollY : 0;
        pastStack.push({
          kind: 'tab',
          tab: currentTab,
          scrollY: Math.max(0, Math.round(currY)),
        });
        currentTab = next.parentTab;
        applyTabHandler?.(next.parentTab, 0);
        window.requestAnimationFrame(() => {
          next.reopen();
          window.setTimeout(() => {
            if (reopeningOverlayId === next.id) {
              reopeningOverlayId = null;
            }
          }, 150);
        });
      } else {
        next.reopen();
        window.setTimeout(() => {
          if (reopeningOverlayId === next.id) {
            reopeningOverlayId = null;
          }
        }, 150);
      }
    } finally {
      isApplyingHistory = false;
    }
    return true;
  }

  const currY = typeof window !== 'undefined' ? window.scrollY : 0;
  pastStack.push({
    kind: 'tab',
    tab: currentTab,
    scrollY: Math.max(0, Math.round(currY)),
  });
  if (pastStack.length > MAX_HISTORY_ENTRIES) {
    pastStack = pastStack.slice(-MAX_HISTORY_ENTRIES);
  }
  currentTab = next.tab;
  isApplyingHistory = true;
  try {
    applyTabHandler?.(next.tab, next.scrollY);
  } finally {
    isApplyingHistory = false;
  }
  return true;
}

export function clearNavigationHistory(): void {
  pastStack = [];
  futureStack = [];
  closingOverlayTokens.clear();
  reopeningOverlayId = null;
}
