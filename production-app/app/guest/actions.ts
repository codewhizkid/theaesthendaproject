'use server';
import {bookingShareCookie, bookingShareId, publicBookingOwner} from '@/lib/public-booking-config';
import {appCookieSecure} from '@/lib/app-origin';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {requireUser} from '@/lib/supabase/require-user';
import {uuid,validDate} from '@/lib/appointments/input';
import {guestSecret,hashGuestSecret,normalizeGuestEmail} from '@/lib/guest-booking/verification';
import {accountBookingConfigured,guestConfigured,guestCookie,guestHash,guestQuery,guestOperation,guestError,encryptGuestToken,decryptGuestToken} from '@/lib/guest-booking/runtime';
import {dispatchBookingConfirmation} from '@/lib/guest-booking/confirmation';
import {sealGuestResume, openGuestResume} from '@/lib/guest-booking/email-resume';
import {deliverGuestVerification} from '@/lib/guest-booking/resend';
export type GuestActionState={message:string};
export async function startGuestBooking(_previous:GuestActionState,form:FormData):Promise<GuestActionState>{
 const user=await requireUser();
 return beginBooking(user.id, form);
}

export async function startSharedGuestBooking(shareId: string, _previous: GuestActionState, form: FormData): Promise<GuestActionState> {
 const owner = publicBookingOwner(shareId);
 if (!owner) return {message: 'This booking page is unavailable.'};
 const guestForm = new FormData();
 for (const name of ['serviceId', 'startAt', 'serviceToken', 'date']) {
  guestForm.set(name, String(form.get(name) ?? ''));
 }
 return beginBooking(owner, guestForm, shareId);
}

async function beginBooking(owner: string, form: FormData, shareId?: string): Promise<GuestActionState> {
 const mode=String(form.get('entryMode')||'guest');if(!['guest','signin','create'].includes(mode))return {message:'Choose how to continue.'};
 if(mode==='guest'?!guestConfigured():!accountBookingConfigured())return {message:'Guest checkout is being prepared. You can still use the confirmation preview below.'};
 try{const service=String(form.get('serviceId')||''),start=String(form.get('startAt')||''),token=String(form.get('serviceToken')||''),date=String(form.get('date')||'');if(!uuid(service)||!validDate(date)||!/^[a-f0-9]{32}$/.test(token)||!Number.isFinite(Date.parse(start)))throw Error('INVALID_INPUT');const store=await cookies();let secret=store.get(guestCookie)?.value||guestSecret();if(store.get(guestCookie)?.value){try{const current=await guestQuery<{state:string}>('guest_booking_v1',[hashGuestSecret(secret),'status','{}']);if(['expired','released','booked'].includes(current.state))secret=guestSecret();}catch(error){if(error instanceof Error&&error.message.includes('SESSION_UNAVAILABLE'))secret=guestSecret();else throw error;}}await guestQuery(mode==='guest'?'start_guest_booking_v1':'start_account_booking_v1',mode==='guest'?[owner,hashGuestSecret(secret),service,start,token,date]:[owner,hashGuestSecret(secret),service,start,token,date,mode]);if(mode!=='guest')store.set('ae-booking-return','1',{path:'/client',httpOnly:true,sameSite:'lax',secure:appCookieSecure(process.env),maxAge:86400});store.set(guestCookie,secret,{path:'/',httpOnly:true,sameSite:'lax',secure:appCookieSecure(process.env),maxAge:86400});
 if (shareId) {
  store.set(bookingShareCookie, shareId, {path:'/guest', httpOnly:true, sameSite:'lax', secure:appCookieSecure(process.env), maxAge:86400});
 } else {
  store.set(bookingShareCookie, '', {path:'/guest', httpOnly:true, maxAge:0});
 }
 }catch(error){return {message:guestError(error)};}redirect(mode==='guest'?'/guest':'/client/booking');
}
export async function requestGuestEmail(_previous:GuestActionState,form:FormData):Promise<GuestActionState>{
 try{const token=guestSecret();const email=normalizeGuestEmail(String(form.get('email')||''));const result=await guestOperation<{state:string;challengeId:string;email:string;encryptedToken:string}>('email',{firstName:String(form.get('firstName')||''),lastName:String(form.get('lastName')||''),phone:String(form.get('phone')||''),email,updatesEmail:form.get('updatesEmail')==='on',tokenHash:hashGuestSecret(token),encryptedToken:encryptGuestToken(token)});if(result.state==='expired')return {message:'Your hold expired. Return to booking to check availability again.'};if(result.state==='verified'){revalidatePath('/guest');return {message:'Your email is already verified.'};}const verificationToken=decryptGuestToken(result.encryptedToken);
const cookieStore=await cookies();
const shareId=cookieStore.get(bookingShareCookie)?.value ?? '';
const sessionSecret=cookieStore.get(guestCookie)?.value ?? '';
const resume=bookingShareId(shareId)&&publicBookingOwner(shareId)
 ? sealGuestResume(process.env.AESTHENDA_GUEST_TOKEN_KEY,verificationToken,shareId,sessionSecret)
 : undefined;
const delivery=await deliverGuestVerification({challengeId:result.challengeId,email:result.email,token:verificationToken,resume});if(delivery.status==='setup_required')return {message:'Email sending is not ready. No email has been sent.'};await guestOperation('email_result',{challengeId:result.challengeId,status:delivery.status});revalidatePath('/guest');return {message:delivery.status==='accepted'?'The email service accepted your request. Check your inbox for the verification link and open it in this browser.':delivery.status==='pending'?'We’re checking whether your email request went through. Wait a minute before retrying.':'The email service could not accept your request. Please try again later.'};}catch(error){return {message:guestError(error)};}
}
export async function verifyGuestEmail(_previous: GuestActionState, form: FormData): Promise<GuestActionState> {
 const token = String(form.get('token') ?? '');
 if (!/^[a-f0-9]{64}$/.test(token)) return {message:'Open the complete link from your verification email, or request a fresh one.'};
 const resumeValue = String(form.get('resume') ?? '');
 try {
  if (!guestConfigured()) throw Error('GUEST_SETUP_REQUIRED');
  const resume = resumeValue ? openGuestResume(process.env.AESTHENDA_GUEST_TOKEN_KEY, token, resumeValue) : null;
  if (resume && !publicBookingOwner(resume.shareId)) throw Error('SESSION_UNAVAILABLE');
  const result = await guestQuery<{state:string}>('guest_booking_v1', [
   resume ? hashGuestSecret(resume.secret) : await guestHash(), 'verify', JSON.stringify({tokenHash:hashGuestSecret(token)}),
  ]);
  if (result.state === 'expired') return {message:'Your time hold expired. Return to booking and choose a new time.'};
  if (result.state !== 'verified') return {message:'This link is no longer valid. Request a fresh link from your booking.'};
  if (resume) {
   const store = await cookies();
   const options = {httpOnly:true,sameSite:'lax' as const,secure:appCookieSecure(process.env),maxAge:86400};
   store.set(guestCookie,resume.secret,{...options,path:'/'});
   store.set(bookingShareCookie,resume.shareId,{...options,path:'/guest'});
  }
 } catch {
  return {message:'This link could not be verified. Try opening the most recent email link or return to the browser where you started booking.'};
 }
 redirect('/guest');
}
export async function confirmGuestBooking(_previous:GuestActionState,form:FormData):Promise<GuestActionState>{try{const result=await guestOperation<{state:string}>('confirm',{policyId:String(form.get('policyId')||''),accepted:form.get('acceptTerms')==='on'});if(result.state!=='booked')return {message:result.state==='review_required'?'Please contact your salon to review your details. No appointment or additional client profile was created.':result.state==='policy_changed'?'The salon’s terms changed. Restart booking to review the current terms.':result.state==='expired'?'Your hold expired. Check availability again.':'Your service or time changed. Check availability again.'};await dispatchBookingConfirmation();revalidatePath('/calendar');revalidatePath('/appointments');revalidatePath('/clients');revalidatePath('/guest');return {message:'Your booking was saved.'};}catch(error){return {message:guestError(error)};}}
export async function releaseGuestBooking(previous:GuestActionState):Promise<GuestActionState>{void previous;try{await guestOperation('release');(await cookies()).set(guestCookie,'',{path:'/',maxAge:0,httpOnly:true,sameSite:'lax'});revalidatePath('/guest');return {message:'Your time hold has been released.'};}catch(error){return {message:guestError(error)};}}
export async function saveGuestTerms(_previous:GuestActionState,form:FormData):Promise<GuestActionState>{const user=await requireUser();if(form.get('noPaymentRequired')!=='on')return {message:'Only enable this checkout for bookings that need no online payment. Payment collection is not connected.'};try{await guestQuery('save_guest_policy_v1',[user.id,String(form.get('terms')||'')]);return {message:'Guest booking terms saved. Each booking requires explicit acceptance.'};}catch(error){return {message:guestError(error)};}}

export async function retryBookingConfirmation(_previous:GuestActionState):Promise<GuestActionState>{
 void _previous;
 try { if ((await guestQuery<{state:string}>('guest_booking_v1', [await guestHash(), 'status', '{}'])).state !== 'booked') return {message:'No saved booking was found.'}; }
 catch { return {message:'No saved booking was found.'}; }
 if(process.env.AESTHENDA_APPOINTMENT_EMAIL_READY!=='1')return {message:'Email sending is being prepared. Your saved appointment is unchanged.'};
 await dispatchBookingConfirmation();revalidatePath('/guest');revalidatePath('/client/booking');return {message:'Email status checked. Your saved appointment is unchanged.'};
}

export async function bookGuestImmediately(_previous:GuestActionState,form:FormData):Promise<GuestActionState>{
 if(!guestConfigured())return {message:'Guest checkout is being prepared.'};
 try{const hash=await guestHash();const result=await guestQuery<{state:string}>('book_guest_immediately_v1',[hash,JSON.stringify({firstName:String(form.get('firstName')||''),lastName:String(form.get('lastName')||''),email:normalizeGuestEmail(String(form.get('email')||'')),phone:String(form.get('phone')||''),updatesEmail:form.get('updatesEmail')==='on',policyId:String(form.get('policyId')||''),accepted:form.get('acceptTerms')==='on'})]);
 if(result.state!=='booked')return {message:result.state==='review_required'?'Contact your salon to review your details. No new appointment was created.':'The service, terms or time changed. Check availability again.'};
 await dispatchBookingConfirmation();for(const path of ['/guest','/calendar','/appointments','/clients'])revalidatePath(path);return {message:'Your appointment was saved.'};
 }catch(error){return {message:guestError(error)};}
}
