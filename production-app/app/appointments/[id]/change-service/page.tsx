import {AppointmentChangeServiceWorkspace} from '@/components/appointments/change-service-workspace';
export default function ChangeServicePage(props:{params:Promise<{id:string}>;searchParams:Promise<{date?:string}>}){return <AppointmentChangeServiceWorkspace {...props}/>;}
