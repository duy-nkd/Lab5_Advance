export function formatDateTime(date: Date): string {
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    date.getFullYear() === tomorrow.getFullYear() &&
    date.getMonth() === tomorrow.getMonth() &&
    date.getDate() === tomorrow.getDate();

  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const timeStr = `${hours}:${minutes}`;

  if (isSameDay) {
    return `Today, ${timeStr}`;
  }
  if (isTomorrow) {
    return `Tomorrow, ${timeStr}`;
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()} ${timeStr}`;
}

export function formatRelativeCountdown(targetDate: Date, nowMs: number): {
  label: string;
  isDue: boolean;
} {
  const diffMs = targetDate.getTime() - nowMs;
  if (diffMs <= 0) {
    const pastMin = Math.floor(Math.abs(diffMs) / 60000);
    if (pastMin < 1) {
      return { label: 'Due now', isDue: true };
    }
    if (pastMin < 60) {
      return { label: `Overdue ${pastMin}m`, isDue: true };
    }
    const pastHrs = Math.floor(pastMin / 60);
    return { label: `Overdue ${pastHrs}h`, isDue: true };
  }

  const totalSec = Math.ceil(diffMs / 1000);
  if (totalSec < 60) {
    return { label: `In ${totalSec}s`, isDue: false };
  }

  const totalMin = Math.ceil(diffMs / 60000);
  if (totalMin < 60) {
    return { label: `In ${totalMin}m`, isDue: false };
  }

  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours < 24) {
    return {
      label: mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`,
      isDue: false,
    };
  }

  const days = Math.floor(hours / 24);
  return { label: `In ${days}d`, isDue: false };
}

