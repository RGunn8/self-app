// Dragging tasks between days on the Plan tab. Hold a task to lift it; a card follows your finger.
// Drop it on a day's page to move it there. While dragging, a bar at the top offers Last week,
// Someday and Next week: drop on a week to move the task to the same weekday there, or hold over it
// to turn the page to that week and drop on a day.
import * as Haptics from 'expo-haptics';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react-native';
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { weekOver } from '@/features/planning/domain';
import { moveTask } from '@/features/tasks/actions';
import type { Task } from '@/features/tasks/model';
import { ICON_STROKE, Screen } from '@/shared/components/ui';
import { cx } from '@/shared/lib/cx';
import { today as todayKey } from '@/shared/lib/dates';
import { elevation, layout, space, useTheme } from '@/shared/theme';

type ViewRef = RefObject<ComponentRef<typeof View> | null>;
type ScrollRef = RefObject<{ scrollTo: (o: { y: number; animated: boolean }) => void } | null>;

export type DropTarget = { kind: 'day'; day: string } | { kind: 'someday' } | { kind: 'week'; dir: -1 | 1 };

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Scroll offset when measured; zones inside the list move with it. Null for the fixed bar. */
  scroll: number | null;
}

const keyOf = (t: DropTarget) => (t.kind === 'day' ? `day:${t.day}` : t.kind === 'week' ? `week:${t.dir}` : 'someday');
/** How long to hold over Last/Next week before the page turns. */
const FLIP_MS = 700;
/** How close to the top or bottom edge the list starts scrolling, and how fast at most. */
const EDGE = 90;
const MAX_SPEED = 14;
const LIFT_MS = 300;

interface DragState {
  task: Task | null;
  hover: string | null;
}

interface Ctx extends DragState {
  register: (target: DropTarget, ref: ViewRef) => () => void;
  begin: (task: Task, y: number) => void;
  move: (y: number, x: number) => void;
  end: (drop: boolean) => void;
  scrollRef: ScrollRef;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

const DragContext = createContext<Ctx | null>(null);

/** Plain undo-able move, as the task sheet does it. */
function drop(task: Task, target: DropTarget, weekStart: string) {
  if (target.kind === 'someday') {
    if (task.day !== null) moveTask(task, null);
    return;
  }
  if (target.kind === 'day') {
    if (target.day !== task.day) moveTask(task, target.day);
    return;
  }
  moveTask(task, weekOver(task.day, weekStart, target.dir, todayKey()));
}

/**
 * Wraps the week view. Its list must be a `DragScreen`, so the list can scroll when a dragged task
 * nears an edge. `onFlipWeek` turns the page while a task is held over Last/Next week.
 */
export function DragToDayProvider({
  children,
  weekStart,
  onFlipWeek,
  canGoBack,
  canGoForward,
}: {
  children: ReactNode;
  weekStart: string;
  onFlipWeek: (dir: -1 | 1) => void;
  canGoBack: boolean;
  canGoForward: boolean;
}) {
  const scrollRef: ScrollRef = useRef(null);
  const p = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [state, setState] = useState<DragState>({ task: null, hover: null });
  const zones = useRef(new Map<string, { target: DropTarget; ref: ViewRef; fixed: boolean }>());
  const rects = useRef(new Map<string, Rect>());
  const scrollY = useRef(0);
  const contentEnd = useRef(Number.MAX_SAFE_INTEGER);
  const finger = useRef({ x: 0, y: 0 });
  const hoverRef = useRef<string | null>(null);
  const taskRef = useRef<Task | null>(null);
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);
  const ghostY = useSharedValue(0);
  const ghost = useAnimatedStyle(() => ({
    transform: [{ translateY: ghostY.get() }],
  }));
  const weekRef = useRef(weekStart);
  useEffect(() => {
    weekRef.current = weekStart;
  }, [weekStart]);

  const measureAll = useCallback(() => {
    for (const [key, z] of zones.current) {
      z.ref.current?.measureInWindow((x, y, w, h) => {
        rects.current.set(key, {
          x,
          y,
          w,
          h,
          scroll: z.fixed ? null : scrollY.current,
        });
      });
    }
  }, []);

  const zoneAt = useCallback((x: number, y: number): string | null => {
    for (const [key, r] of rects.current) {
      if (!zones.current.has(key)) continue;
      const top = r.scroll === null ? r.y : r.y - (scrollY.current - r.scroll);
      if (x >= r.x && x <= r.x + r.w && y >= top && y <= top + r.h) return key;
    }
    return null;
  }, []);

  const clearFlip = () => {
    if (flipTimer.current) clearTimeout(flipTimer.current);
    flipTimer.current = null;
  };

  const setHover = useCallback(
    (key: string | null) => {
      if (key === hoverRef.current) return;
      hoverRef.current = key;
      setState((s) => ({ ...s, hover: key }));
      clearFlip();
      if (key) Haptics.selectionAsync().catch(() => {});
      const z = key ? zones.current.get(key) : null;
      if (z?.target.kind === 'week') {
        const dir = z.target.dir;
        const flip = () => {
          onFlipWeek(dir);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          // Let the new week render, then measure its pages. Keep turning while still held there.
          setTimeout(measureAll, 120);
          flipTimer.current = setTimeout(flip, FLIP_MS + 300);
        };
        flipTimer.current = setTimeout(flip, FLIP_MS);
      }
    },
    [measureAll, onFlipWeek],
  );

  // Scroll the list while the finger sits near the top or bottom edge.
  // The loop calls itself through a ref, so each frame runs the latest version.
  const tickRef = useRef<() => void>(() => {});
  const tick = useCallback(() => {
    frame.current = null;
    if (!taskRef.current) return;
    const y = finger.current.y;
    const top = insets.top + 64; // below the drop bar
    const bottom = height - insets.bottom - layout.tabBarHeight;
    const speed = y < top + EDGE ? -MAX_SPEED * (1 - (y - top) / EDGE) : y > bottom - EDGE ? MAX_SPEED * (1 - (bottom - y) / EDGE) : 0;
    if (speed !== 0) {
      const next = Math.max(0, Math.min(contentEnd.current, scrollY.current + Math.max(-MAX_SPEED, Math.min(MAX_SPEED, speed))));
      if (next !== scrollY.current) {
        scrollY.current = next;
        scrollRef.current?.scrollTo({ y: next, animated: false });
        setHover(zoneAt(finger.current.x, y));
      }
    }
    frame.current = requestAnimationFrame(() => tickRef.current());
  }, [height, insets.bottom, insets.top, scrollRef, setHover, zoneAt]);

  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const begin = useCallback(
    (task: Task, y: number) => {
      taskRef.current = task;
      finger.current.y = y;
      ghostY.set(y - 24);
      setState({ task, hover: null });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      // The drop bar mounts with the drag; measure once it's on screen.
      setTimeout(measureAll, 60);
      if (frame.current === null) frame.current = requestAnimationFrame(() => tickRef.current());
    },
    [ghostY, measureAll],
  );

  const move = useCallback(
    (y: number, x: number) => {
      if (!taskRef.current) return;
      finger.current = { x, y };
      ghostY.set(y - 24);
      setHover(zoneAt(x, y));
    },
    [ghostY, setHover, zoneAt],
  );

  const end = useCallback((shouldDrop: boolean) => {
    const task = taskRef.current;
    if (!task) return;
    const key = hoverRef.current;
    taskRef.current = null;
    hoverRef.current = null;
    clearFlip();
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    setState({ task: null, hover: null });
    const target = key ? zones.current.get(key)?.target : undefined;
    if (shouldDrop && target) {
      drop(task, target, weekRef.current);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }, []);

  useEffect(() => () => clearFlip(), []);

  const register = useCallback((target: DropTarget, ref: ViewRef) => {
    const key = keyOf(target);
    zones.current.set(key, { target, ref, fixed: target.kind !== 'day' });
    return () => {
      zones.current.delete(key);
      rects.current.delete(key);
    };
  }, []);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
    contentEnd.current = Math.max(0, e.nativeEvent.contentSize.height - e.nativeEvent.layoutMeasurement.height);
  }, []);
  const ctx = useMemo<Ctx>(() => ({ ...state, register, begin, move, end, scrollRef, onScroll }), [state, register, begin, move, end, onScroll]);

  return (
    <DragContext.Provider value={ctx}>
      <View className="flex-1">
        {children}
        {state.task ? (
          <>
            <View pointerEvents="none" className="absolute left-0 right-0 flex-row gap-2 px-gutter" style={{ top: insets.top + space.sm }}>
              {canGoBack ? <BarZone target={{ kind: 'week', dir: -1 }} label="Last week" icon="left" /> : null}
              <BarZone target={{ kind: 'someday' }} label="Someday" icon="inbox" />
              {canGoForward ? <BarZone target={{ kind: 'week', dir: 1 }} label="Next week" icon="right" /> : null}
            </View>
            <Animated.View pointerEvents="none" className="absolute left-0 right-0 top-0 px-gutter" style={ghost}>
              <View className="flex-row items-center rounded-md bg-card px-4 py-3" style={[elevation.lg, { borderWidth: 1.5, borderColor: p.accent }]}>
                <Text numberOfLines={1} className="flex-1 font-body-bold text-[15px] text-ink">
                  {state.task.title}
                </Text>
              </View>
            </Animated.View>
          </>
        ) : null}
      </View>
    </DragContext.Provider>
  );
}

/** One of the drop bar's targets: lights up while the dragged task is over it. */
function BarZone({ target, label, icon }: { target: DropTarget; label: string; icon: 'left' | 'right' | 'inbox' }) {
  const p = useTheme();
  const { hover } = useDropZone(target);
  const ref = useZoneRef(target);
  const Icon = icon === 'left' ? ChevronLeft : icon === 'right' ? ChevronRight : Inbox;
  return (
    <View
      ref={ref}
      className={cx('h-12 flex-1 flex-row items-center justify-center gap-1 rounded-pill', hover ? 'bg-selected' : 'bg-card')}
      style={
        hover
          ? null
          : [
              elevation.sm,
              {
                borderWidth: 1.5,
                borderColor: p.divider,
                borderStyle: 'dashed',
              },
            ]
      }>
      {icon === 'right' ? null : <Icon size={16} color={hover ? p.onSelected : p.text} strokeWidth={ICON_STROKE} />}
      <Text className={cx('font-body-bold text-[13px]', hover ? 'text-on-selected' : 'text-ink')}>{label}</Text>
      {icon === 'right' ? <Icon size={16} color={hover ? p.onSelected : p.text} strokeWidth={ICON_STROKE} /> : null}
    </View>
  );
}

/** Registers a view as a drop target; returns the ref to attach. */
export function useZoneRef(target: DropTarget | null) {
  const ctx = useContext(DragContext);
  const ref: ViewRef = useRef(null);
  const key = target ? keyOf(target) : null;
  const register = ctx?.register;
  useEffect(() => {
    if (!register || !target) return;
    return register(target, ref);
    // The key stands for the target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [register, key]);
  return ref;
}

/** Whether a dragged task is over this target, and whether anything is being dragged. */
export function useDropZone(target: DropTarget | null) {
  const ctx = useContext(DragContext);
  return {
    hover: !!target && ctx?.hover === keyOf(target),
    dragging: !!ctx?.task,
  };
}

/** Makes a task draggable: hold to lift it, move, let go over a day. Taps still reach the row. */
export function DraggableTask({ task, children }: { task: Task; children: ReactNode }) {
  const ctx = useContext(DragContext);
  const lifted = ctx?.task?.id === task.id;
  const gesture = useMemo(() => {
    if (!ctx) return null;
    return Gesture.Pan()
      .runOnJS(true)
      .activateAfterLongPress(LIFT_MS)
      .onStart((e) => ctx.begin(task, e.absoluteY))
      .onUpdate((e) => ctx.move(e.absoluteY, e.absoluteX))
      .onEnd(() => ctx.end(true))
      .onFinalize((_, success) => {
        if (!success) ctx.end(false);
      });
    // Rebuilt only when the task or the drag functions change, not on every hover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, ctx?.begin, ctx?.move, ctx?.end]);
  if (!gesture) return <>{children}</>;
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={lifted ? { opacity: 0.35 } : null}>
        {children}
      </View>
    </GestureDetector>
  );
}

/** The week's scrolling list: a `Screen` the drag can scroll, and that holds still while dragging. */
export function DragScreen(props: ComponentProps<typeof Screen>) {
  const ctx = useContext(DragContext);
  return <Screen {...props} ref={ctx?.scrollRef as never} onScroll={ctx?.onScroll} scrollEventThrottle={16} scrollEnabled={!ctx?.task} />;
}
