'use client';

import {useActionState} from 'react';
import {startSharedGuestBooking} from '@/app/guest/actions';

export function SharedBookingDetails({shareId, serviceId, date, startAt, serviceToken, onChangeTime}: {
  shareId: string;
  serviceId: string;
  date: string;
  startAt: string;
  serviceToken: string;
  onChangeTime: () => void;
}) {
  const [state, action, pending] = useActionState(startSharedGuestBooking.bind(null, shareId), {message: ''});

  return (
    <section aria-label="Continue to checkout">
      <button className="bp-back" type="button" onClick={onChangeTime}>← Change date or time</button>
      <h1>Ready to book?</h1>
      <p className="bp-intro">Continue to enter your contact details and review the salon’s booking terms.</p>
      <form action={action}>
        <input type="hidden" name="serviceId" value={serviceId}/>
        <input type="hidden" name="date" value={date}/>
        <input type="hidden" name="startAt" value={startAt}/>
        <input type="hidden" name="serviceToken" value={serviceToken}/>
        <button type="submit" className="bp-primary" disabled={pending}>
          {pending ? 'Checking availability…' : 'Continue to checkout'}
        </button>
        <p role="status">{state.message}</p>
      </form>
    </section>
  );
}
