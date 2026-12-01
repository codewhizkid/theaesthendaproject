'use server';
import {requireUser} from '@/lib/supabase/require-user';
import {readClientBookingTimes} from '@/lib/appointments/client-booking-times';

export async function loadClientPreviewTimes(serviceId: string, date: string) {
  const user = await requireUser();
  return readClientBookingTimes(user.id, serviceId, date);
}
