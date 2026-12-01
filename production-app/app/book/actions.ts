'use server';

import {publicBookingOwner} from '@/lib/public-booking-config';
import {readClientBookingTimes} from '@/lib/appointments/client-booking-times';
import type {AvailableTimes} from '@/app/appointments/lookup-actions';

export async function loadPublicBookingTimes(shareId: string, serviceId: string, date: string): Promise<AvailableTimes> {
  const owner = publicBookingOwner(shareId);
  if (!owner) return {result: null, message: 'This booking page is unavailable.'};
  return readClientBookingTimes(owner, serviceId, date);
}
