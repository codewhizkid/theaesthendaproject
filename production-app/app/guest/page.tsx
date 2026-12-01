import Link from 'next/link';
import {cookies} from 'next/headers';
import {bookingShareCookie, bookingShareId, publicBookingOwner} from '@/lib/public-booking-config';
import {guestOperation,type GuestStatus} from '@/lib/guest-booking/runtime';
import {GuestCheckout} from '@/components/booking-preview/guest-checkout';
export default async function GuestPage(){
 const share = (await cookies()).get(bookingShareCookie)?.value ?? '';
 const bookingPath = bookingShareId(share) && publicBookingOwner(share) ? `/book/${share}` : '/booking-preview';
 let booking:GuestStatus|null=null;try{booking=await guestOperation<GuestStatus>('status');}catch{}return booking?<GuestCheckout booking={booking} bookingPath={bookingPath}/>:<section className="bp-content"><h1>Start with an available time.</h1><p>Your guest booking session is unavailable, or checkout is still being prepared.</p><Link href={bookingPath}>Return to booking</Link></section>;}
