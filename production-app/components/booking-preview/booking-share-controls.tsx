'use client';

import {useState} from 'react';
import Link from 'next/link';

export function BookingShareControls({url}: {url?: string}) {
  const [message, setMessage] = useState('');
  const embed = url
    ? `<iframe src="${url}?embed=1" title="Book an appointment" loading="lazy" style="width:100%;height:760px;border:0"></iframe>\n<p><a href="${url}">Open the booking page</a></p>`
    : '';

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(`${label} copied.`);
    } catch {
      setMessage(`Select and copy the ${label.toLowerCase()} below.`);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Link className="aw-secondary" href="/booking-preview">Preview booking page</Link>
        {url && <>
          <button className="aw-secondary" type="button" onClick={() => copy(url, 'Booking link')}>Copy booking link</button>
          <button className="aw-secondary" type="button" onClick={() => copy(embed, 'Embed code')}>Copy embed code</button>
        </>}
      </div>
      {url && <p role="status">{message}</p>}
      {message.startsWith('Select') && <textarea aria-label="Sharing text" readOnly
        value={message.includes('embed code') ? embed : url}
        onFocus={event => event.currentTarget.select()}/>}
    </div>
  );
}
