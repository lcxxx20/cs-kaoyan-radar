import { LocalNotifications } from '@capacitor/local-notifications';
import type { TimelineEvent } from '@cs-kaoyan-radar/shared';

export async function enableTimelineNotifications(
  events: TimelineEvent[]
): Promise<{ granted: boolean; scheduledCount: number }> {
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      return { granted: false, scheduledCount: 0 };
    }

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }

    const now = Date.now();
    const toSchedule = events
      .map((ev, idx) => {
        const targetMs = Date.parse(`${ev.date}T09:00:00+08:00`);
        // Remind 3 days before at 09:00
        const remindMs = targetMs - 3 * 24 * 60 * 60 * 1000;
        if (Number.isNaN(remindMs) || remindMs <= now) return null;
        return {
          id: 1000 + idx,
          title: `计研雷达日程提醒：${ev.title}`,
          body: `将于 ${ev.date} 开始，${ev.note}`,
          schedule: { at: new Date(remindMs) },
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }

    return { granted: true, scheduledCount: toSchedule.length };
  } catch {
    // Web preview environment without Capacitor bridge
    return { granted: false, scheduledCount: 0 };
  }
}

export async function disableTimelineNotifications(): Promise<void> {
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }
  } catch {
    // Ignore on web
  }
}
