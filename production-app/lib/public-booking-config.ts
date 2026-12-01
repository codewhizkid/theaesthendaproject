export const bookingShareCookie = 'ae-booking-share';

// Each entry explicitly publishes a salon using an opaque, stable UUID.
export function publicBookingOwner(shareId: string): string | undefined {
  if (!process.env.AESTHENDA_PUBLIC_BOOKING_OWNERS) return;
  try {
    const owners = JSON.parse(process.env.AESTHENDA_PUBLIC_BOOKING_OWNERS) as Record<string, unknown>;
    const owner = Object.hasOwn(owners, shareId) ? owners[shareId] : undefined;
    if (typeof owner === 'string' && bookingShareId(owner)) return owner;
  } catch {
    return;
  }
}

export function bookingShareId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}

export function publicBookingShareForOwner(owner: string) {
  try {
    const owners = Object.keys(JSON.parse(process.env.AESTHENDA_PUBLIC_BOOKING_OWNERS ?? '{}'));
    return owners.find(id => bookingShareId(id) && publicBookingOwner(id) === owner);
  } catch {
    return undefined;
  }
}
