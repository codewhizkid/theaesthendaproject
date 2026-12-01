import {notFound} from 'next/navigation';
import {BookingPreview} from '@/components/booking-preview/booking-preview';
import {BookingPageHeader} from '@/components/booking-preview/booking-page-header';
import {readBookingPreviewCatalog} from '@/lib/appointments/booking-preview-catalog';
import {readClientBookingTimes} from '@/lib/appointments/client-booking-times';
import {readAvailability} from '@/lib/availability/persistence';
import {readBookingPageTheme} from '@/lib/booking-theme/persistence';
import {bookingThemeCssVariables} from '@/lib/booking-theme/input';
import {readBusinessSetup} from '@/lib/business/persistence';
import {guestConfigured} from '@/lib/guest-booking/runtime';
import {bookingShareId, publicBookingOwner} from '@/lib/public-booking-config';
import '../../booking-preview/booking-preview.css';
import '@/components/booking-preview/booking-theme.css';

export const metadata = {title: 'Book an appointment | Aesthenda', robots: {index: false, follow: false}};
export const dynamic = 'force-dynamic';

export default async function PublicBookingPage({params, searchParams}: {
  params: Promise<{shareId: string}>;
  searchParams: Promise<{embed?: string; serviceId?: string; date?: string; startAt?: string; serviceToken?: string}>;
}) {
  const {shareId} = await params;
  const owner = bookingShareId(shareId) && publicBookingOwner(shareId);
  if (!owner || !guestConfigured()) notFound();
  const business = await readBusinessSetup(owner);
  if (!business) notFound();
  const [catalog, schedule, design] = await Promise.all([
    readBookingPreviewCatalog(owner),
    readAvailability(owner),
    readBookingPageTheme(owner),
  ]);
  const {embed, serviceId, date, startAt, serviceToken} = await searchParams;
  const embedded = embed === '1';
  const selectedTimes = !embedded && serviceId && date && startAt && serviceToken &&
    catalog.some(service => service.id === serviceId) ? await readClientBookingTimes(owner, serviceId, date) : null;
  const selectedSlot = selectedTimes?.result?.service.token === serviceToken
    ? selectedTimes?.result?.slots.find(slot => slot.startAt === startAt) : undefined;
  const initialSelection = selectedSlot && serviceId && date && serviceToken
    ? {serviceId, date, startAt: selectedSlot.startAt, minute: selectedSlot.minute, serviceToken}
    : undefined;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: schedule.timezone ?? 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const theme = design && design.revision > 0 ? design.theme : null;
  return (
    <main className={theme ? 'bp-page bp-themed' : 'bp-page'}
      style={theme ? bookingThemeCssVariables(theme) : undefined}>
      <BookingPageHeader salonName={business.businessName}/>
      <div className="bp-main">
        <BookingPreview salonName={business.businessName} professionalName={business.professionalName}
          services={catalog} initialDate={today} timezone={schedule.timezone}
          publicShareId={shareId} embedded={embedded} initialSelection={initialSelection}/>
      </div>
      <footer className="bp-footer">{business.businessName}<span>Booking powered by aesthenda</span></footer>
    </main>
  );
}
