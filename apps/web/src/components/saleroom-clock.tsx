'use client';

import { useEffect, useRef, useState } from 'react';

interface Props {
  endAt: string;
  startAt?: string;
  serverNow: string;
  auctionStatus: string;
  size?: 'normal' | 'small';
}

function remainingText(ms: number, withSeconds: boolean): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (withSeconds) {
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m`;
}

export function SaleroomClock({ endAt, startAt, serverNow, auctionStatus, size = 'normal' }: Props) {
  const offsetRef = useRef(0);
  const [now, setNow] = useState<number>(() => Date.parse(serverNow));
  const [announce, setAnnounce] = useState('');
  const lastMilestone = useRef<string>('');

  useEffect(() => {
    offsetRef.current = Date.parse(serverNow) - Date.now();
    const tick = () => setNow(Date.now() + offsetRef.current);
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [serverNow]);

  const end = Date.parse(endAt);
  const start = startAt ? Date.parse(startAt) : null;
  const endedByStatus = auctionStatus === 'ENDED_SOLD' || auctionStatus === 'ENDED_UNSOLD';
  const ended = endedByStatus || now >= end;

  let text = 'Ended';
  let closing = false;
  let milestone = 'ended';
  if (!ended) {
    const rem = end - now;
    if (start != null && now < start) {
      text = `Starts in ${remainingText(start - now, false)}`;
      milestone = 'upcoming';
    } else if (rem <= 120_000) {
      text = `Closing soon — ends in ${remainingText(rem, true)}`;
      closing = true;
      milestone = rem <= 120_000 ? '2m' : 'later';
    } else {
      text = `Ends in ${remainingText(rem, rem < 3_600_000)}`;
      milestone = rem <= 600_000 ? '10m' : rem <= 3_600_000 ? '1h' : 'later';
    }
  }

  useEffect(() => {
    const order = ['later', '1h', '10m', '2m', 'ended'];
    if (
      milestone !== lastMilestone.current &&
      milestone !== 'later' &&
      milestone !== 'upcoming' &&
      order.indexOf(milestone) > order.indexOf(lastMilestone.current || 'later')
    ) {
      lastMilestone.current = milestone;
      if (milestone === 'ended') setAnnounce('Auction ended.');
      else if (milestone === '2m')
        setAnnounce(`Closing soon. ${text.replace('Closing soon — ', '').replace('ends', 'Ends')}.`);
      else setAnnounce(text);
    }
  }, [milestone, text]);

  return (
    <>
      <span
        className={`clock ${size === 'small' ? 'small' : ''} ${closing ? 'closing' : ''}`}
        style={{ display: 'inline-block' }}
      >
        <time dateTime={endAt}>{text}</time>
      </span>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </>
  );
}
